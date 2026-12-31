/* Dictée en direct : plusieurs petits envois par dictée, comptés par tranches de 10 secondes. Le plafond gratuit du jour (3 $) reste le même. */
drop function public.tmk_voice_take(uuid, text);
create function public.tmk_voice_take(p_user uuid, p_ip text, p_parts int default 1) returns boolean language plpgsql security definer set search_path = public as $$
declare used int; parts int := least(greatest(p_parts, 1), 30); client boolean := exists (select 1 from tmk_accounts where user_id = p_user and paid > 0);
begin
  if not exists (select 1 from tmk_accounts where user_id = p_user and adult_at is not null and not blocked and coalesce(paused_until, now()) <= now()) then return false; end if;
  if coalesce((select free_micros from tmk_days where day = current_date), 0) >= 3000000 and not client then return false; end if;
  delete from tmk_voice where slot < now() - interval '1 day'; delete from tmk_free_ip where day < current_date - 7;
  if (select coalesce(sum(n), 0) from tmk_voice) >= 2500 and not client or (select coalesce(sum(n), 0) from tmk_voice where ip_hash = p_ip) >= 400 then return false; end if;
  insert into tmk_voice(ip_hash, slot, n) values (p_ip, date_bin('15 minutes', now(), '2026-01-01'), parts) on conflict (ip_hash, slot) do update set n = tmk_voice.n + parts returning n into used;
  return used <= 120;
end $$;
revoke all on function public.tmk_voice_take(uuid, text, int) from public, anon, authenticated;
grant execute on function public.tmk_voice_take(uuid, text, int) to service_role;
