/* D'où viennent les visiteurs : liens « ?de=snap ». Une ligne par visiteur, la première provenance seulement. */
create table public.tmk_sources (user_id uuid primary key, source text not null, at timestamptz not null default now());
create index tmk_sources_source on public.tmk_sources (source);
alter table public.tmk_sources enable row level security;
revoke all on public.tmk_sources from anon, authenticated;
/* Un compte déjà ancien qui touche une pub n'est pas compté comme venu d'elle. */
create function public.tmk_visit(p_source text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_source !~ '^[a-z0-9][a-z0-9-]{0,39}$' then return; end if;
  if exists (select 1 from tmk_accounts where user_id = auth.uid() and created_at < now() - interval '1 day') then return; end if;
  insert into tmk_sources(user_id, source) values (auth.uid(), p_source) on conflict (user_id) do nothing;
end $$;
create function public.tmk_panel_sources() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_agg(x order by x.arrives desc), '[]') from (
    select coalesce(s.source, '') source, count(*) arrives, count(*) filter (where a.asked > 0) essais, count(*) filter (where u.is_anonymous is false and u.email is not null) inscrits, coalesce(sum(a.asked), 0) questions,
      count(*) filter (where o.cents > 0) acheteurs, coalesce(sum(o.cents), 0) cents, coalesce(sum(a.cost_micros), 0) cout, max(coalesce(s.at, a.created_at)) dernier
    from tmk_sources s full join tmk_accounts a on a.user_id = s.user_id left join auth.users u on u.id = coalesce(s.user_id, a.user_id)
      left join (select user_id, sum(amount_cents) cents from tmk_orders where not refunded group by 1) o on o.user_id = coalesce(s.user_id, a.user_id)
    group by 1) x);
end $$;
revoke all on function public.tmk_visit(text), public.tmk_panel_sources() from public, anon, authenticated;
grant execute on function public.tmk_visit(text), public.tmk_panel_sources() to authenticated;
