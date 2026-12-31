/* Anti-abus. 3 questions gratuites par personne : la 1re sans compte, les 2 suivantes avec une adresse e-mail.
   Changer d'adresse internet (VPN) ou ouvrir une fenêtre privée ne redonne donc au mieux qu'une question. */

/* Même boîte aux lettres = même clé : majuscules, « +mot », points de Gmail. */
create function public.tmk_mail_key(p_email text) returns text language sql immutable set search_path = '' as $$
  select case when d in ('gmail.com', 'googlemail.com') then replace(l, '.', '') || '@gmail.com' else l || '@' || d end
  from (select split_part(split_part(lower(p_email), '@', 1), '+', 1) as l, split_part(lower(p_email), '@', 2) as d) x;
$$;
create table public.tmk_throwaway (domain text primary key);
alter table public.tmk_throwaway enable row level security;
revoke all on public.tmk_throwaway from anon, authenticated;
grant select, insert, delete on public.tmk_throwaway to service_role;
insert into public.tmk_throwaway(domain) select unnest(array['yopmail.com','yopmail.fr','yopmail.net','cool.fr.nf','jetable.org','jetable.com','jetable.net','mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamail.org','guerrillamail.info','guerrillamailblock.com','sharklasers.com','grr.la','10minutemail.com','10minutemail.net','10minutemail.org','10minemail.com','temp-mail.org','temp-mail.io','tempmail.com','tempmail.net','tempmail.dev','tempmailo.com','tempail.com','tempr.email','temp-mail.com','minutemail.com','trashmail.com','trashmail.de','trashmail.net','trash-mail.com','trash-mail.fr','throwawaymail.com','getnada.com','nada.email','maildrop.cc','mailnesia.com','mailcatch.com','mailsac.com','mohmal.com','emailondeck.com','fakeinbox.com','fakemail.net','discard.email','discardmail.com','dispostable.com','spamgourmet.com','spam4.me','moakt.com','moakt.cc','mytemp.email','burnermail.io','inboxkitten.com','emailfake.com','generator.email','mail-temp.com','mail-temporaire.fr','mailtemp.fr','email-temp.com','tmpmail.org','tmpmail.net','1secmail.com','1secmail.org','1secmail.net','dropmail.me','mail.tm','internxt.com','mailpoof.com','minuteinbox.com','luxusmail.org','smailpro.com','linshiyouxiang.net','haribu.net','ephemail.net','mintemail.com','crazymailing.com','tempinbox.com','incognitomail.com','anonbox.net','mailexpire.com','spambog.com','mvrht.net','wegwerfmail.de','byom.de'])
on conflict do nothing;

/* Ce qu'il reste de gratuit ici et maintenant : [maintenant, en plus après connexion]. */
create function public.tmk_free_left(p_user uuid, p_anon boolean, p_ip text, p_device text) returns int[]
language plpgsql stable security definer set search_path = public as $$
declare mine int; mail text; device int; net int; room int;
begin
  select u.email into mail from auth.users u where u.id = p_user;
  if p_anon or mail is null then select free_used into mine from tmk_accounts where user_id = p_user;
  else select sum(a.free_used) into mine from tmk_accounts a join auth.users u on u.id = a.user_id where tmk_mail_key(u.email) = tmk_mail_key(mail); end if;
  mine := coalesce(mine, 0);
  select coalesce(sum(n), 0) into device from tmk_free_ip where ip_hash = p_device and day > current_date - 7;
  select coalesce(sum(n), 0) into net from tmk_free_ip where ip_hash = p_ip and day = current_date;
  room := greatest(0, least(3 - greatest(mine, device), 9 - net));
  if not p_anon then return array[case when exists (select 1 from tmk_throwaway t where split_part(lower(mail), '@', 2) = t.domain or split_part(lower(mail), '@', 2) like '%.' || t.domain) then 0 else room end, 0]; end if;
  return case when greatest(mine, device) = 0 and net < 3 and room > 0 then array[1, room - 1] else array[0, room] end;
end $$;

create or replace function public.tmk_take(p_user uuid, p_anon boolean, p_ip text, p_device text, p_day_cap_micros bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a tmk_accounts;
begin
  insert into tmk_accounts(user_id) values (p_user) on conflict do nothing;
  select * into a from tmk_accounts where user_id = p_user for update;
  if a.blocked then return 'blocked'; end if;
  if a.asked > 0 and a.last_at > now() - interval '2 seconds' then return 'slow'; end if;
  -- Demandes refusées en rafale : elles ne coûtent rien à la personne, mais elles nous coûtent un contrôle.
  if coalesce((select n from tmk_free_ip where ip_hash = 'r' || p_ip and day = current_date), 0) >= 25
    or coalesce((select n from tmk_free_ip where ip_hash = 'r' || p_user and day = current_date), 0) >= 25 then return 'stop'; end if;
  if a.paid > 0 then
    update tmk_accounts set paid = paid - 1, asked = asked + 1, last_at = now() where user_id = p_user; return 'paid';
  end if;
  -- Deux fenêtres ouvertes en même temps passent l'une après l'autre.
  perform pg_advisory_xact_lock(hashtext('tmk' || p_ip));
  if (tmk_free_left(p_user, p_anon, p_ip, p_device))[1] < 1 then return case when p_anon then 'login' else 'pay' end; end if;
  if coalesce((select cost_micros from tmk_days where day = current_date), 0) >= p_day_cap_micros then return 'full'; end if;
  insert into tmk_free_ip as f (ip_hash, n) values (p_ip, 1), (p_device, 1) on conflict (ip_hash, day) do update set n = f.n + 1;
  update tmk_accounts set free_used = free_used + 1, asked = asked + 1, last_at = now() where user_id = p_user;
  return 'free';
end $$;
create function public.tmk_refused(p_user uuid, p_ip text) returns void language sql security definer set search_path = public as $$
  update tmk_accounts set last_at = now() where user_id = p_user;
  insert into tmk_free_ip as f (ip_hash, n) values ('r' || p_ip, 1), ('r' || p_user, 1) on conflict (ip_hash, day) do update set n = f.n + 1;
$$;

/* Dictées : 12 par quart d'heure et 40 par jour et par connexion, 300 par jour au total ; compte majeur et non suspendu. */
create or replace function public.tmk_voice_take(p_user uuid, p_ip text) returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  if not exists (select 1 from tmk_accounts where user_id = p_user and adult_at is not null and not blocked) then return false; end if;
  delete from tmk_voice where slot < now() - interval '1 day'; delete from tmk_free_ip where day < current_date - 7;
  if (select coalesce(sum(n), 0) from tmk_voice) >= 300 or (select coalesce(sum(n), 0) from tmk_voice where ip_hash = p_ip) >= 40 then return false; end if;
  insert into tmk_voice(ip_hash, slot, n) values (p_ip, date_bin('15 minutes', now(), '2026-01-01'), 1) on conflict (ip_hash, slot) do update set n = tmk_voice.n + 1 returning n into used;
  return used <= 12;
end $$;

/* Remboursement ou litige Stripe : les questions restantes de cet achat sont retirées, une seule fois. */
create function public.tmk_refund(p_session text) returns boolean language plpgsql security definer set search_path = public as $$
declare o tmk_orders;
begin
  update tmk_orders set refunded = true where session_id = p_session and not refunded returning * into o;
  if not found then return false; end if;
  update tmk_accounts set paid = greatest(0, paid - o.questions) where user_id = o.user_id;
  return true;
end $$;
revoke all on function public.tmk_mail_key(text), public.tmk_free_left(uuid, boolean, text, text), public.tmk_refused(uuid, text), public.tmk_refund(text) from public, anon, authenticated;
grant execute on function public.tmk_mail_key(text), public.tmk_free_left(uuid, boolean, text, text), public.tmk_refused(uuid, text), public.tmk_refund(text) to service_role;

/* Textes modifiables en plus : règles ajoutées aux consignes et messages de refus. Les blocages eux-mêmes et le message d'aide restent dans le code. */
create or replace function public.tmk_panel_text(p_key text, p_text text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_key not in ('prompt', 'criteres', 'regles', 'refus_mineur', 'refus_danger', 'refus_sexe') then raise exception 'KEY'; end if;
  if length(p_text) > (case when p_key like 'refus%' then 1000 else 6000 end) then raise exception 'LONG'; end if;
  if btrim(p_text) = '' then delete from tmk_settings where key = p_key;
  else insert into tmk_settings(key, value) values (p_key, btrim(p_text)) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
end $$;
create or replace function public.tmk_panel_texts() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_object_agg(key, jsonb_build_object('texte', value, 'le', updated_at)), '{}') from tmk_settings where key in ('prompt', 'criteres', 'regles', 'refus_mineur', 'refus_danger', 'refus_sexe'));
end $$;
