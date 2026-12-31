-- TMK : le serveur ne garde que les comptes, les questions restantes et les achats. Jamais les conversations.
create table public.tmk_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  free_used int not null default 0 check (free_used >= 0),
  paid int not null default 0 check (paid >= 0),
  asked int not null default 0,
  adult_at timestamptz,
  last_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.tmk_orders (
  session_id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  questions int not null,
  amount_cents int not null,
  refunded boolean not null default false,
  created_at timestamptz not null default now()
);
-- Questions gratuites par connexion internet et par jour (empreinte, jamais l'adresse).
create table public.tmk_free_ip (ip_hash text not null, day date not null default current_date, n int not null default 0, primary key (ip_hash, day));
create table public.tmk_days (day date primary key default current_date, asked int not null default 0, refused int not null default 0, cost_micros bigint not null default 0);

alter table public.tmk_accounts enable row level security;
alter table public.tmk_orders enable row level security;
alter table public.tmk_free_ip enable row level security;
alter table public.tmk_days enable row level security;
create policy own_account on public.tmk_accounts for select to authenticated using (user_id = (select auth.uid()));
create policy own_orders on public.tmk_orders for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.tmk_accounts, public.tmk_orders, public.tmk_free_ip, public.tmk_days from anon, authenticated;
grant select on public.tmk_accounts, public.tmk_orders to authenticated;

/* Réserve une question. 'free' | 'paid' = accordée ; 'login' | 'pay' | 'slow' | 'full' = refusée. */
create function public.tmk_take(p_user uuid, p_anon boolean, p_ip text, p_day_cap_micros bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a tmk_accounts; used int;
begin
  insert into tmk_accounts(user_id) values (p_user) on conflict do nothing;
  select * into a from tmk_accounts where user_id = p_user for update;
  if coalesce((select cost_micros from tmk_days where day = current_date), 0) >= p_day_cap_micros and a.paid = 0 then return 'full'; end if;
  if a.asked > 0 and a.last_at > now() - interval '2 seconds' then return 'slow'; end if;
  if a.paid > 0 then
    update tmk_accounts set paid = paid - 1, asked = asked + 1, last_at = now() where user_id = p_user;
    return 'paid';
  end if;
  if a.free_used >= 3 then return case when p_anon then 'login' else 'pay' end; end if;
  insert into tmk_free_ip(ip_hash, n) values (p_ip, 1) on conflict (ip_hash, day) do update set n = tmk_free_ip.n + 1 returning n into used;
  if used > 9 then return case when p_anon then 'login' else 'pay' end; end if;
  update tmk_accounts set free_used = free_used + 1, asked = asked + 1, last_at = now() where user_id = p_user;
  return 'free';
end $$;
create function public.tmk_give_back(p_user uuid, p_kind text) returns void language sql security definer set search_path = public as $$
  update tmk_accounts set paid = paid + (p_kind = 'paid')::int, free_used = greatest(0, free_used - (p_kind = 'free')::int), asked = greatest(0, asked - 1) where user_id = p_user;
$$;
create function public.tmk_count(p_asked int, p_refused int, p_cost bigint) returns void language sql security definer set search_path = public as $$
  insert into tmk_days as d (day, asked, refused, cost_micros) values (current_date, p_asked, p_refused, p_cost)
  on conflict (day) do update set asked = d.asked + excluded.asked, refused = d.refused + excluded.refused, cost_micros = d.cost_micros + excluded.cost_micros;
$$;
/* Crédite un achat une seule fois, même si Stripe envoie deux fois l'événement. */
create function public.tmk_credit(p_session text, p_user uuid, p_questions int, p_cents int) returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into tmk_orders(session_id, user_id, questions, amount_cents) values (p_session, p_user, p_questions, p_cents) on conflict do nothing;
  if not found then return false; end if;
  insert into tmk_accounts(user_id, paid) values (p_user, p_questions) on conflict (user_id) do update set paid = tmk_accounts.paid + excluded.paid;
  return true;
end $$;
create function public.tmk_adult() returns void language sql security definer set search_path = public as $$
  insert into tmk_accounts(user_id, adult_at) select auth.uid(), now() where auth.uid() is not null
  on conflict (user_id) do update set adult_at = coalesce(tmk_accounts.adult_at, now());
$$;
/* Tableau de bord : réservé au compte administrateur, adresse vérifiée. */
create function public.tmk_admin() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from auth.users where id = auth.uid() and lower(email) = 'baziventillateur@gmail.com' and email_confirmed_at is not null and not is_anonymous) then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object(
    'visiteurs', (select count(*) from tmk_accounts), 'inscrits', (select count(*) from tmk_accounts a join auth.users u on u.id = a.user_id where not u.is_anonymous),
    'clients', (select count(distinct user_id) from tmk_orders where not refunded), 'ventes_cents', (select coalesce(sum(amount_cents), 0) from tmk_orders where not refunded),
    'jours', (select coalesce(jsonb_agg(d order by d.day desc), '[]') from (select * from tmk_days order by day desc limit 30) d),
    'comptes', (select coalesce(jsonb_agg(x), '[]') from (select u.email, a.asked, a.paid, a.last_at from tmk_accounts a join auth.users u on u.id = a.user_id where not u.is_anonymous order by a.last_at desc limit 100) x));
end $$;
revoke all on function public.tmk_take(uuid, boolean, text, bigint), public.tmk_give_back(uuid, text), public.tmk_count(int, int, bigint), public.tmk_credit(text, uuid, int, int), public.tmk_adult(), public.tmk_admin() from public, anon, authenticated;
grant execute on function public.tmk_take(uuid, boolean, text, bigint), public.tmk_give_back(uuid, text), public.tmk_count(int, int, bigint), public.tmk_credit(text, uuid, int, int) to service_role;
grant execute on function public.tmk_adult(), public.tmk_admin() to authenticated;
/* Dictées : 12 par quart d'heure et par connexion. */
create table public.tmk_voice (ip_hash text not null, slot timestamptz not null, n int not null default 0, primary key (ip_hash, slot));
alter table public.tmk_voice enable row level security;
revoke all on public.tmk_voice from anon, authenticated;
create function public.tmk_voice_take(p_user uuid, p_ip text) returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  delete from tmk_voice where slot < now() - interval '1 day'; delete from tmk_free_ip where day < current_date - 7;
  insert into tmk_voice(ip_hash, slot, n) values (p_ip, date_bin('15 minutes', now(), '2026-01-01'), 1) on conflict (ip_hash, slot) do update set n = tmk_voice.n + 1 returning n into used;
  return used <= 12;
end $$;
revoke all on function public.tmk_voice_take(uuid, text) from public, anon, authenticated;
grant execute on function public.tmk_voice_take(uuid, text) to service_role;
grant select, insert, update, delete on public.tmk_accounts, public.tmk_orders, public.tmk_free_ip, public.tmk_days, public.tmk_voice to service_role;
