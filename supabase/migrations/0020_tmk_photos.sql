-- Photos créées à la demande : gardées dans tmk_vues (demande = vrai) et resservies à tous. 3 questions payées, budget par jour.
alter table public.tmk_vues add column if not exists demande boolean not null default false;
create table if not exists public.tmk_photos (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users on delete cascade,
  perso text not null, vue text, prix int not null, cout bigint not null, statut text not null default 'encours' check (statut in ('encours', 'faite', 'rendue')), at timestamptz not null default now());
create index if not exists tmk_photos_at on public.tmk_photos (at);
create index if not exists tmk_photos_user on public.tmk_photos (user_id, statut);
alter table public.tmk_photos enable row level security;
revoke all on public.tmk_photos from anon, authenticated;

create or replace function public.tmk_photos_budget() returns bigint language sql stable security definer set search_path to 'public' as $$ select coalesce((select value::int from tmk_settings where key = 'photos_jour' and value ~ '^\d{1,5}$'), 200) * 10000::bigint $$;

create or replace function public.tmk_photo_take(p_user uuid, p_perso text, p_prix int, p_cout bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a tmk_accounts; perdu int; n bigint;
begin
  select * into a from tmk_accounts where user_id = p_user for update;
  if not found then return jsonb_build_object('e', 'PAY'); end if;
  if a.blocked or a.paused_until > now() then return jsonb_build_object('e', 'BLOCKED'); end if;
  -- Création interrompue (plus de 4 minutes) : questions rendues.
  with r as (update tmk_photos set statut = 'rendue' where user_id = p_user and statut = 'encours' and at < now() - interval '4 minutes' returning prix) select coalesce(sum(prix), 0) into perdu from r;
  if perdu > 0 then update tmk_accounts set paid = paid + perdu where user_id = p_user returning * into a; end if;
  if exists (select 1 from tmk_photos where user_id = p_user and statut = 'encours') then return jsonb_build_object('e', 'SLOW'); end if;
  if a.paid < p_prix then return jsonb_build_object('e', 'PAY'); end if;
  perform pg_advisory_xact_lock(hashtext('tmk_photos'));
  if (select coalesce(sum(cout), 0) from tmk_photos where statut <> 'rendue' and at >= date_trunc('day', now())) + p_cout > tmk_photos_budget() then return jsonb_build_object('e', 'FULL'); end if;
  update tmk_accounts set paid = paid - p_prix where user_id = p_user;
  insert into tmk_photos(user_id, perso, prix, cout) values (p_user, p_perso, p_prix, p_cout) returning id into n;
  return jsonb_build_object('id', n);
end $$;

/* Fin : photo rangée, ou questions rendues si « p_vue » est vide. */
create or replace function public.tmk_photo_end(p_id bigint, p_vue text default null, p_texte text default null) returns boolean language plpgsql security definer set search_path to 'public' as $$
declare r tmk_photos;
begin
  update tmk_photos set statut = case when p_vue is null then 'rendue' else 'faite' end, vue = p_vue where id = p_id and statut = 'encours' returning * into r;
  if not found then return false; end if;
  if p_vue is null then update tmk_accounts set paid = paid + r.prix where user_id = r.user_id;
  else insert into tmk_vues(perso, vue, niveau, texte, demande) values (r.perso, p_vue, 0, left(btrim(regexp_replace(p_texte, '[\[\]\n\r]', ' ', 'g')), 120), true); end if;
  return true;
end $$;

create or replace function public.tmk_panel_photos(p_cents int default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_cents is not null then
    if p_cents not between 0 and 5000 then raise exception 'RANGE'; end if;
    insert into tmk_settings(key, value) values ('photos_jour', p_cents::text) on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  return (select jsonb_build_object('cents', tmk_photos_budget() / 10000, 'jour', count(*) filter (where at >= date_trunc('day', now())), 'jour_micros', coalesce(sum(cout) filter (where at >= date_trunc('day', now())), 0), 'total', count(*)) from tmk_photos where statut = 'faite');
end $$;
revoke all on function public.tmk_photos_budget(), public.tmk_photo_take(uuid, text, int, bigint), public.tmk_photo_end(bigint, text, text), public.tmk_panel_photos(int) from public, anon, authenticated;
grant execute on function public.tmk_photo_take(uuid, text, int, bigint), public.tmk_photo_end(bigint, text, text), public.tmk_photos_budget() to service_role;
grant execute on function public.tmk_panel_photos(int) to authenticated;

create or replace function public.tmk_panel_vue(p_perso text, p_vue text, p_niveau int default null, p_texte text default null) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_niveau is null then delete from tmk_vues where perso = p_perso and vue = p_vue;
  else
    if (select count(*) from tmk_vues where perso = p_perso and not demande) >= 40 then raise exception 'FULL'; end if;
    insert into tmk_vues(perso, vue, niveau, texte) values (p_perso, p_vue, p_niveau, btrim(regexp_replace(p_texte, '[\[\]\n\r]', ' ', 'g')));
  end if;
end $$;
