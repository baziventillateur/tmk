-- Mode séduction dans /admin/ : photos ajoutées par l'administrateur, consigne générale et consigne par profil.
create table if not exists public.tmk_vues (
  perso text not null check (perso in ('lucie', 'ines', 'jade', 'romy', 'carla', 'maxime', 'theo')),
  vue text not null check (vue ~ '^x[a-z]{7}$'),
  niveau smallint not null check (niveau between 0 and 2),
  texte text not null check (length(btrim(texte)) between 3 and 120),
  created_at timestamptz not null default now(),
  primary key (perso, vue));
alter table public.tmk_vues enable row level security;
drop policy if exists tmk_vues_lire on public.tmk_vues;
create policy tmk_vues_lire on public.tmk_vues for select to anon, authenticated using (true);
revoke all on public.tmk_vues from anon, authenticated;
grant select on public.tmk_vues to anon, authenticated;

create or replace function public.tmk_suis_admin() returns boolean language sql stable security definer set search_path to '' as $$ select public.tmk_is_admin(auth.uid()) $$;
revoke all on function public.tmk_suis_admin() from public, anon; grant execute on function public.tmk_suis_admin() to authenticated;

drop policy if exists tmk_profils_ajouter on storage.objects;
create policy tmk_profils_ajouter on storage.objects for insert to authenticated with check (bucket_id = 'tmk-profils' and name ~ '^[a-z]+-x[a-z]{7}$' and (select public.tmk_suis_admin()));
drop policy if exists tmk_profils_lire on storage.objects;
create policy tmk_profils_lire on storage.objects for select to authenticated using (bucket_id = 'tmk-profils' and (select public.tmk_suis_admin()));
drop policy if exists tmk_profils_effacer on storage.objects;
create policy tmk_profils_effacer on storage.objects for delete to authenticated using (bucket_id = 'tmk-profils' and name ~ '^[a-z]+-x[a-z]{7}$' and (select public.tmk_suis_admin()));

create or replace function public.tmk_panel_vue(p_perso text, p_vue text, p_niveau int default null, p_texte text default null) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_niveau is null then delete from tmk_vues where perso = p_perso and vue = p_vue;
  else
    if (select count(*) from tmk_vues where perso = p_perso) >= 40 then raise exception 'FULL'; end if;
    insert into tmk_vues(perso, vue, niveau, texte) values (p_perso, p_vue, p_niveau, btrim(regexp_replace(p_texte, '[\[\]\n\r]', ' ', 'g')));
  end if;
end $$;
revoke all on function public.tmk_panel_vue(text, text, int, text) from public, anon; grant execute on function public.tmk_panel_vue(text, text, int, text) to authenticated;

create or replace function public.tmk_panel_text(p_key text, p_text text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_key not in ('prompt', 'criteres', 'regles', 'fixe', 'socle', 'rappel', 'refus_danger', 'refus_sexe', 'refus_mineur', 'refus_aide', 'seduction') and p_key !~ '^seduction_(lucie|ines|jade|romy|carla|maxime|theo)$' then raise exception 'KEY'; end if;
  if length(p_text) > 6000 or ((p_key like 'refus%' or p_key like 'seduction\_%') and length(p_text) > 1500) then raise exception 'LONG'; end if;
  if btrim(p_text) = '' then delete from tmk_settings where key = p_key;
  else insert into tmk_settings(key, value) values (p_key, btrim(p_text)) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
end $$;

create or replace function public.tmk_panel_texts() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_object_agg(key, jsonb_build_object('texte', value, 'le', updated_at)), '{}') from tmk_settings where key in ('prompt', 'criteres', 'regles', 'fixe', 'socle', 'rappel') or key like 'refus\_%' or key like 'seduction%');
end $$;
