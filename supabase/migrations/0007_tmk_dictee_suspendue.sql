/* Compte suspendu ou en pause : pas de dictée non plus. */
create or replace function public.tmk_voice_take(p_user uuid, p_ip text) returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  if exists (select 1 from tmk_accounts where user_id = p_user and (blocked or paused_until > now())) then return false; end if;
  delete from tmk_voice where slot < now() - interval '1 day'; delete from tmk_free_ip where day < current_date - 7;
  insert into tmk_voice(ip_hash, slot, n) values (p_ip, date_bin('15 minutes', now(), '2026-01-01'), 1) on conflict (ip_hash, slot) do update set n = tmk_voice.n + 1 returning n into used;
  return used <= 12;
end $$;
