-- Nouveau profil : Victoria.
alter table public.tmk_vues drop constraint if exists tmk_vues_perso_check;
alter table public.tmk_vues add constraint tmk_vues_perso_check check (perso in ('lucie', 'ines', 'jade', 'romy', 'carla', 'maxime', 'theo', 'yasmine', 'victoria'));

create or replace function public.tmk_panel_text(p_key text, p_text text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not tmk_is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_key not in ('prompt', 'criteres', 'regles', 'fixe', 'socle', 'rappel', 'refus_danger', 'refus_sexe', 'refus_mineur', 'refus_aide', 'seduction') and p_key !~ '^seduction_(lucie|ines|jade|romy|carla|maxime|theo|yasmine|victoria)$' then raise exception 'KEY'; end if;
  if length(p_text) > 6000 or ((p_key like 'refus%' or p_key like 'seduction\_%') and length(p_text) > 1500) then raise exception 'LONG'; end if;
  if btrim(p_text) = '' then delete from tmk_settings where key = p_key;
  else insert into tmk_settings(key, value) values (p_key, btrim(p_text)) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
end $$;
