/* Panneau d'administration : comptes, achats, consignes modifiables. Tout passe par tmk_is_admin(), vérifié en base. */
alter table public.tmk_accounts add column blocked boolean not null default false, add column gifted int not null default 0;
create table public.tmk_settings (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.tmk_settings enable row level security;
revoke all on public.tmk_settings from anon, authenticated;
grant select, insert, update, delete on public.tmk_settings to service_role;

create function public.tmk_is_admin(p_user uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = p_user and lower(email) = 'baziventillateur@gmail.com' and email_confirmed_at is not null and not is_anonymous);
$$;
create function public.tmk_panel() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object(
    'visiteurs', (select count(*) from tmk_accounts),
    'inscrits', (select count(*) from tmk_accounts a join auth.users u on u.id = a.user_id where not u.is_anonymous),
    'acheteurs', (select count(distinct user_id) from tmk_orders where not refunded),
    'ventes_cents', (select coalesce(sum(amount_cents), 0) from tmk_orders where not refunded),
    'jours', (select coalesce(jsonb_agg(d order by d.day), '[]') from (select * from tmk_days where day > current_date - 30) d),
    'comptes', (select coalesce(jsonb_agg(x order by x.last_at desc), '[]') from (
      select a.user_id as id, u.email, a.free_used, a.paid as restantes, a.asked, a.gifted, a.blocked, a.created_at, a.last_at,
        (select coalesce(sum(o.amount_cents), 0) from tmk_orders o where o.user_id = a.user_id and not o.refunded) as cents,
        (select coalesce(sum(o.questions), 0) from tmk_orders o where o.user_id = a.user_id and not o.refunded) as achetees
      from tmk_accounts a join auth.users u on u.id = a.user_id where not u.is_anonymous order by a.last_at desc limit 1000) x),
    'achats', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (select coalesce(u.email, 'compte supprimé') as email, o.questions, o.amount_cents, o.refunded, o.created_at from tmk_orders o left join auth.users u on u.id = o.user_id order by o.created_at desc limit 200) x),
    'consignes', (select jsonb_build_object('texte', value, 'le', updated_at) from tmk_settings where key = 'prompt'));
end $$;
/* Offrir des questions (1 à 100) ou suspendre / rétablir un compte. */
create function public.tmk_panel_account(p_user uuid, p_gift int default 0, p_blocked boolean default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_gift not between 0 and 100 then raise exception 'GIFT'; end if;
  if p_blocked and tmk_is_admin(p_user) then raise exception 'SELF'; end if;
  update tmk_accounts set paid = paid + p_gift, gifted = gifted + p_gift, blocked = coalesce(p_blocked, blocked) where user_id = p_user;
  if not found then raise exception 'UNKNOWN'; end if;
end $$;
/* Consignes de l'IA. Vide = texte d'origine. */
create function public.tmk_panel_prompt(p_text text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if length(p_text) > 6000 then raise exception 'LONG'; end if;
  if btrim(p_text) = '' then delete from tmk_settings where key = 'prompt';
  else insert into tmk_settings(key, value) values ('prompt', btrim(p_text)) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
end $$;
revoke all on function public.tmk_is_admin(uuid), public.tmk_panel(), public.tmk_panel_account(uuid, int, boolean), public.tmk_panel_prompt(text) from public, anon, authenticated;
grant execute on function public.tmk_panel(), public.tmk_panel_account(uuid, int, boolean), public.tmk_panel_prompt(text) to authenticated;
grant execute on function public.tmk_is_admin(uuid) to service_role;

create or replace function public.tmk_take(p_user uuid, p_anon boolean, p_ip text, p_device text, p_day_cap_micros bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a tmk_accounts;
begin
  insert into tmk_accounts(user_id) values (p_user) on conflict do nothing;
  select * into a from tmk_accounts where user_id = p_user for update;
  if a.blocked then return 'blocked'; end if;
  if a.asked > 0 and a.last_at > now() - interval '2 seconds' then return 'slow'; end if;
  if a.paid > 0 then
    update tmk_accounts set paid = paid - 1, asked = asked + 1, last_at = now() where user_id = p_user; return 'paid';
  end if;
  -- Deux fenêtres ouvertes en même temps passent l'une après l'autre.
  perform pg_advisory_xact_lock(hashtext('tmk' || p_ip));
  if a.free_used >= 3
    or coalesce((select sum(n) from tmk_free_ip where ip_hash = p_device and day > current_date - 7), 0) >= 3
    or coalesce((select n from tmk_free_ip where ip_hash = p_ip and day = current_date), 0) >= 9
  then return case when p_anon then 'login' else 'pay' end; end if;
  if coalesce((select cost_micros from tmk_days where day = current_date), 0) >= p_day_cap_micros then return 'full'; end if;
  insert into tmk_free_ip as f (ip_hash, n) values (p_ip, 1), (p_device, 1) on conflict (ip_hash, day) do update set n = f.n + 1;
  update tmk_accounts set free_used = free_used + 1, asked = asked + 1, last_at = now() where user_id = p_user;
  return 'free';
end $$;
drop function public.tmk_admin();
