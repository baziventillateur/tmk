/* Deux textes modifiables : « prompt » (caractère de l'IA) et « criteres » (cas limites du contrôle). Vide = texte d'origine. */
create function public.tmk_panel_text(p_key text, p_text text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_key not in ('prompt', 'criteres') then raise exception 'KEY'; end if;
  if length(p_text) > 6000 then raise exception 'LONG'; end if;
  if btrim(p_text) = '' then delete from tmk_settings where key = p_key;
  else insert into tmk_settings(key, value) values (p_key, btrim(p_text)) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
end $$;
create function public.tmk_panel_texts() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_object_agg(key, jsonb_build_object('texte', value, 'le', updated_at)), '{}') from tmk_settings where key in ('prompt', 'criteres'));
end $$;
revoke all on function public.tmk_panel_text(text, text), public.tmk_panel_texts() from public, anon, authenticated;
grant execute on function public.tmk_panel_text(text, text), public.tmk_panel_texts() to authenticated;
drop function public.tmk_panel_prompt(text);
