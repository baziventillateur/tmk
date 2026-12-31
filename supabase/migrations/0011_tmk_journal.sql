/* Journal des échanges, annoncé aux visiteurs : question et réponse, sans compte ni e-mail, effacées après 30 jours. */
create table public.tmk_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  question text not null default '',
  answer text not null default '',
  verdict text not null default 'ok',
  paid boolean not null default false,
  photos int not null default 0
);
create index tmk_log_at on public.tmk_log (at);
alter table public.tmk_log enable row level security;
revoke all on public.tmk_log from anon, authenticated;
grant select, insert, delete on public.tmk_log to service_role;
/* Personne en détresse : on note seulement qu'un message d'aide est parti, jamais ce qu'elle a écrit. */
create function public.tmk_log_add(p_question text, p_answer text, p_verdict text, p_paid boolean, p_photos int) returns void language sql security definer set search_path = public as $$
  delete from tmk_log where at < now() - interval '30 days';
  insert into tmk_log(question, answer, verdict, paid, photos) values (case when p_verdict = 'aide' then '' else left(p_question, 2000) end, case when p_verdict = 'aide' then '' else left(p_answer, 8000) end, p_verdict, p_paid, p_photos);
$$;
create function public.tmk_panel_log(p_blocked boolean default false, p_find text default '', p_limit int default 9) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_agg(x order by x.id desc), '[]') from (select * from tmk_log where at > now() - interval '30 days' and (not p_blocked or verdict <> 'ok')
    and (btrim(p_find) = '' or position(lower(btrim(p_find)) in lower(question || ' ' || answer)) > 0) order by id desc limit least(greatest(p_limit, 1), 300)) x);
end $$;
/* Efface un échange, ou tout le journal si p_id est vide. */
create function public.tmk_panel_log_clear(p_id bigint default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  delete from tmk_log where p_id is null or id = p_id;
end $$;
revoke all on function public.tmk_log_add(text, text, text, boolean, int), public.tmk_panel_log(boolean, text, int), public.tmk_panel_log_clear(bigint) from public, anon, authenticated;
grant execute on function public.tmk_log_add(text, text, text, boolean, int) to service_role;
grant execute on function public.tmk_panel_log(boolean, text, int), public.tmk_panel_log_clear(bigint) to authenticated;
/* Le ménage des 30 jours tourne aussi quand personne n'écrit. */
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('tmk-journal', '20 3 * * *', 'delete from public.tmk_log where at < now() - interval ''30 days'''); end if; end $$;
