-- Après la mise en ligne de tmk-chat (0002) : anciennes signatures retirées.
drop function public.tmk_take(uuid, boolean, text, bigint);
drop function public.tmk_give_back(uuid, text);
