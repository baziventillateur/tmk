/* Historique synchronisé entre les appareils d'un même compte (connecté par e-mail). Chacun n'accède qu'au sien ; aucun accès depuis le panneau d'administration. */
alter table public.tmk_accounts add column if not exists sync_off boolean not null default false;
create table public.tmk_chats (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  title text not null default '',
  turns jsonb not null default '[]',
  at timestamptz not null default now(),
  rev int not null default 1,
  primary key (user_id, id)
);
create index tmk_chats_at on public.tmk_chats (user_id, at desc);
alter table public.tmk_chats enable row level security;
revoke all on public.tmk_chats from anon, authenticated;
create function public.tmk_known() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users where id = auth.uid() and is_anonymous is not true and email is not null);
$$;
/* Sommaire : l'appareil compare les numéros et ne demande que ce qui a changé. */
create function public.tmk_chats_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_known() then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object('off', coalesce((select sync_off from tmk_accounts where user_id = auth.uid()), false),
    'chats', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'rev', rev)), '[]') from tmk_chats where user_id = auth.uid()));
end $$;
create function public.tmk_chats_get(p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_known() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'turns', turns, 'at', at, 'rev', rev)), '[]') from tmk_chats where user_id = auth.uid() and id = any(p_ids[1:20]));
end $$;
/* Enregistre une discussion. Si un autre appareil l'a changée entre-temps, rien n'est écrasé : sa version est renvoyée. 200 discussions gardées par compte. */
create function public.tmk_chat_push(p_id uuid, p_title text, p_turns jsonb, p_at timestamptz, p_rev int) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); old tmk_chats; r int; gone jsonb;
begin
  if not tmk_known() then raise exception 'FORBIDDEN'; end if;
  if (select sync_off from tmk_accounts where user_id = me) then return '{"off":true}'; end if;
  if jsonb_typeof(p_turns) is distinct from 'array' or octet_length(p_turns::text) > 1500000 then return '{"trop":true}'; end if;
  perform pg_advisory_xact_lock(hashtextextended('tmk' || me::text, 0));
  select * into old from tmk_chats where user_id = me and id = p_id;
  if found and old.rev is distinct from p_rev then return jsonb_build_object('conflit', jsonb_build_object('id', old.id, 'title', old.title, 'turns', old.turns, 'at', old.at, 'rev', old.rev)); end if;
  insert into tmk_chats(user_id, id, title, turns, at) values (me, p_id, left(p_title, 80), p_turns, least(coalesce(p_at, now()), now()))
    on conflict (user_id, id) do update set title = excluded.title, turns = excluded.turns, at = excluded.at, rev = tmk_chats.rev + 1 returning rev into r;
  with d as (delete from tmk_chats where user_id = me and id in (select id from tmk_chats where user_id = me order by at desc offset 200) returning turns)
    select coalesce(jsonb_agg(pic), '[]') into gone from d, jsonb_array_elements(d.turns) t, jsonb_array_elements(case jsonb_typeof(t->'pics') when 'array' then t->'pics' else '[]' end) pic;
  return jsonb_build_object('rev', r, 'photos', gone);
end $$;
create function public.tmk_chat_del(p_id uuid) returns void language sql security definer set search_path = public as $$ delete from tmk_chats where user_id = auth.uid() and id = p_id; $$;
/* Coupe ou remet la synchronisation pour tout le compte ; la couper efface la copie en ligne. */
create function public.tmk_sync(p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_known() then raise exception 'FORBIDDEN'; end if;
  insert into tmk_accounts(user_id, sync_off) values (auth.uid(), not p_on) on conflict (user_id) do update set sync_off = not p_on;
  if not p_on then delete from tmk_chats where user_id = auth.uid(); end if;
end $$;
/* Photos : espace privé, un dossier par compte, 300 photos au plus. */
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values ('tmk-photos', 'tmk-photos', false, 2000000, '{image/jpeg}') on conflict (id) do nothing;
create function public.tmk_photo_ok() returns boolean language sql stable security definer set search_path = public as $$
  select tmk_known() and not coalesce((select sync_off from tmk_accounts where user_id = auth.uid()), false)
    and (select count(*) from storage.objects where bucket_id = 'tmk-photos' and (storage.foldername(name))[1] = auth.uid()::text) < 300;
$$;
create policy tmk_photos_lire on storage.objects for select to authenticated using (bucket_id = 'tmk-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy tmk_photos_ajouter on storage.objects for insert to authenticated with check (bucket_id = 'tmk-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and public.tmk_photo_ok());
create policy tmk_photos_effacer on storage.objects for delete to authenticated using (bucket_id = 'tmk-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
revoke all on function public.tmk_known(), public.tmk_photo_ok(), public.tmk_chats_list(), public.tmk_chats_get(uuid[]), public.tmk_chat_push(uuid, text, jsonb, timestamptz, int), public.tmk_chat_del(uuid), public.tmk_sync(boolean) from public, anon, authenticated;
grant execute on function public.tmk_photo_ok(), public.tmk_chats_list(), public.tmk_chats_get(uuid[]), public.tmk_chat_push(uuid, text, jsonb, timestamptz, int), public.tmk_chat_del(uuid), public.tmk_sync(boolean) to authenticated;
