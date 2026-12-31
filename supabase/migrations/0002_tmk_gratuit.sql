/* Questions gratuites : 3 par navigateur et connexion sur 7 jours (la navigation privée n'en redonne pas), 9 par connexion et par jour pour les réseaux partagés.
   Une question refusée ou sans réponse rend aussi ces compteurs. */
create function public.tmk_take(p_user uuid, p_anon boolean, p_ip text, p_device text, p_day_cap_micros bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a tmk_accounts;
begin
  insert into tmk_accounts(user_id) values (p_user) on conflict do nothing;
  select * into a from tmk_accounts where user_id = p_user for update;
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
create function public.tmk_give_back(p_user uuid, p_kind text, p_ip text, p_device text) returns void language sql security definer set search_path = public as $$
  update tmk_accounts set paid = paid + (p_kind = 'paid')::int, free_used = greatest(0, free_used - (p_kind = 'free')::int), asked = greatest(0, asked - 1) where user_id = p_user;
  update tmk_free_ip set n = greatest(0, n - 1) where p_kind = 'free' and day = current_date and ip_hash in (p_ip, p_device);
$$;
revoke all on function public.tmk_take(uuid, boolean, text, text, bigint), public.tmk_give_back(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.tmk_take(uuid, boolean, text, text, bigint), public.tmk_give_back(uuid, text, text, text) to service_role;
