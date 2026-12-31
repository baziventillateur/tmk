/* Socle, rappel et fin des consignes modifiables aussi. Le verrou reste dans la fonction tmk-chat. */
create or replace function public.tmk_panel_text(p_key text, p_text text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_key not in ('prompt', 'criteres', 'regles', 'fixe', 'socle', 'rappel', 'refus_danger', 'refus_sexe', 'refus_mineur', 'refus_aide') then raise exception 'KEY'; end if;
  if length(p_text) > 6000 or (p_key like 'refus%' and length(p_text) > 1500) then raise exception 'LONG'; end if;
  if btrim(p_text) = '' then delete from tmk_settings where key = p_key;
  else insert into tmk_settings(key, value) values (p_key, btrim(p_text)) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
end $$;
create or replace function public.tmk_panel_texts() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  return (select coalesce(jsonb_object_agg(key, jsonb_build_object('texte', value, 'le', updated_at)), '{}') from tmk_settings where key in ('prompt', 'criteres', 'regles', 'fixe', 'socle', 'rappel') or key like 'refus\_%');
end $$;
