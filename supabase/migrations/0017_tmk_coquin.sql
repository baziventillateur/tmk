alter table public.tmk_vues drop constraint if exists tmk_vues_niveau_check;
alter table public.tmk_vues add constraint tmk_vues_niveau_check check (niveau between 0 and 3); -- 3 : Coquin
