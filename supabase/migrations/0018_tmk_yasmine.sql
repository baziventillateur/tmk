-- Nouveau profil : Yasmine.
alter table public.tmk_vues drop constraint if exists tmk_vues_perso_check;
alter table public.tmk_vues add constraint tmk_vues_perso_check check (perso in ('lucie', 'ines', 'jade', 'romy', 'carla', 'maxime', 'theo', 'yasmine'));
