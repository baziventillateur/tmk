/* Coût IA par compte, pause temporaire, nombre de questions gratuites réglable (0 à 20). */
alter table public.tmk_accounts add column cost_micros bigint not null default 0, add column paused_until timestamptz;

/* Lisible par tous : l'accueil affiche l'offre du moment. */
create function public.tmk_free() returns int language sql stable security definer set search_path = public as $$
  select coalesce((select value::int from tmk_settings where key = 'gratuites'), 3);
$$;
create function public.tmk_spend(p_user uuid, p_asked int, p_refused int, p_cost bigint) returns void language sql security definer set search_path = public as $$
  select tmk_count(p_asked, p_refused, p_cost);
  update tmk_accounts set cost_micros = cost_micros + p_cost where user_id = p_user;
$$;
create function public.tmk_panel_free(p_n int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_n is null or p_n not between 0 and 20 then raise exception 'RANGE'; end if;
  insert into tmk_settings(key, value) values ('gratuites', p_n::text) on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
/* Pause de 1 à 90 jours ; 0 = reprendre tout de suite. */
create function public.tmk_panel_pause(p_user uuid, p_days int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_days is null or p_days not between 0 and 90 then raise exception 'RANGE'; end if;
  if p_days > 0 and tmk_is_admin(p_user) then raise exception 'SELF'; end if;
  update tmk_accounts set paused_until = case when p_days = 0 then null else now() + make_interval(days => p_days) end where user_id = p_user;
  if not found then raise exception 'UNKNOWN'; end if;
end $$;
create or replace function public.tmk_panel() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object(
    'visiteurs', (select count(*) from tmk_accounts), 'gratuites', tmk_free(),
    'inscrits', (select count(*) from tmk_accounts a join auth.users u on u.id = a.user_id where not u.is_anonymous),
    'acheteurs', (select count(distinct user_id) from tmk_orders where not refunded),
    'ventes_cents', (select coalesce(sum(amount_cents), 0) from tmk_orders where not refunded),
    'sans_compte', (select jsonb_build_object('personnes', count(*), 'posees', coalesce(sum(a.asked), 0), 'cout', coalesce(sum(a.cost_micros), 0)) from tmk_accounts a join auth.users u on u.id = a.user_id where u.is_anonymous),
    'jours', (select coalesce(jsonb_agg(d order by d.day), '[]') from (select * from tmk_days where day > current_date - 30) d),
    'comptes', (select coalesce(jsonb_agg(x order by x.last_at desc), '[]') from (
      select a.user_id as id, u.email, a.free_used, a.paid as restantes, a.asked, a.gifted, a.blocked, case when a.paused_until > now() then a.paused_until end as pause, a.cost_micros as cout, a.created_at, a.last_at,
        (select coalesce(sum(o.amount_cents), 0) from tmk_orders o where o.user_id = a.user_id and not o.refunded) as cents,
        (select coalesce(sum(o.questions), 0) from tmk_orders o where o.user_id = a.user_id and not o.refunded) as achetees
      from tmk_accounts a join auth.users u on u.id = a.user_id where not u.is_anonymous order by a.last_at desc limit 1000) x),
    'achats', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (select coalesce(u.email, 'compte supprimé') as email, o.questions, o.amount_cents, o.refunded, o.created_at from tmk_orders o left join auth.users u on u.id = o.user_id order by o.created_at desc limit 200) x));
end $$;
create or replace function public.tmk_take(p_user uuid, p_anon boolean, p_ip text, p_device text, p_day_cap_micros bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a tmk_accounts; free int := tmk_free();
begin
  insert into tmk_accounts(user_id) values (p_user) on conflict do nothing;
  select * into a from tmk_accounts where user_id = p_user for update;
  if a.blocked then return 'blocked'; end if;
  if a.paused_until > now() then return 'paused'; end if;
  if a.asked > 0 and a.last_at > now() - interval '2 seconds' then return 'slow'; end if;
  if a.paid > 0 then
    update tmk_accounts set paid = paid - 1, asked = asked + 1, last_at = now() where user_id = p_user; return 'paid';
  end if;
  -- Deux fenêtres ouvertes en même temps passent l'une après l'autre.
  perform pg_advisory_xact_lock(hashtext('tmk' || p_ip));
  if a.free_used >= free
    or coalesce((select sum(n) from tmk_free_ip where ip_hash = p_device and day > current_date - 7), 0) >= free
    or coalesce((select n from tmk_free_ip where ip_hash = p_ip and day = current_date), 0) >= free * 3
  then return case when p_anon then 'login' else 'pay' end; end if;
  if coalesce((select cost_micros from tmk_days where day = current_date), 0) >= p_day_cap_micros then return 'full'; end if;
  insert into tmk_free_ip as f (ip_hash, n) values (p_ip, 1), (p_device, 1) on conflict (ip_hash, day) do update set n = f.n + 1;
  update tmk_accounts set free_used = free_used + 1, asked = asked + 1, last_at = now() where user_id = p_user;
  return 'free';
end $$;
revoke all on function public.tmk_free(), public.tmk_spend(uuid, int, int, bigint), public.tmk_panel_free(int), public.tmk_panel_pause(uuid, int) from public, anon, authenticated;
grant execute on function public.tmk_free() to anon, authenticated, service_role;
grant execute on function public.tmk_spend(uuid, int, int, bigint) to service_role;
grant execute on function public.tmk_panel_free(int), public.tmk_panel_pause(uuid, int) to authenticated;
