/* Notifications : appareils abonnés et clés d'envoi (créées par la fonction tmk-push, jamais affichées). */
create table public.tmk_push (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index tmk_push_user on public.tmk_push (user_id);
create table public.tmk_push_keys (id int primary key default 1 check (id = 1), pub text not null, priv text not null);
alter table public.tmk_push enable row level security;
alter table public.tmk_push_keys enable row level security;
revoke all on public.tmk_push, public.tmk_push_keys from anon, authenticated;
grant select, insert, update, delete on public.tmk_push, public.tmk_push_keys to service_role;
