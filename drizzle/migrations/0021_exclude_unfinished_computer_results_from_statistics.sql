ALTER TABLE public.computer_ratings ADD COLUMN counts boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.computer_ratings.counts IS 'True only for checkmate/draw; resignation and clock loss still affect rating but not played statistics.';
CREATE OR REPLACE FUNCTION public.rate_chess_computer_finished(p_player uuid, p_event uuid, p_bot numeric, p_score numeric, p_counts boolean)
RETURNS TABLE(rating integer, delta integer, games integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $function$
DECLARE r record; existed boolean;
BEGIN
 PERFORM 1 FROM public.players p WHERE p.id=p_player FOR UPDATE;
 SELECT EXISTS(SELECT 1 FROM public.computer_ratings c WHERE c.event_id=p_event AND c.player=p_player) INTO existed;
 SELECT * INTO r FROM public.rate_chess_computer(p_player,p_event,p_bot,p_score);
 IF r IS NULL THEN RETURN; END IF;
 IF NOT existed THEN UPDATE public.computer_ratings SET counts=p_counts WHERE event_id=p_event AND player=p_player; END IF;
 RETURN QUERY SELECT r.rating::integer,r.delta::integer,r.games::integer;
END $function$;
REVOKE ALL ON FUNCTION public.rate_chess_computer_finished(uuid,uuid,numeric,numeric,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rate_chess_computer_finished(uuid,uuid,numeric,numeric,boolean) TO service_role;
DO $block$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.leaderboard(text,text)'::regprocedure) INTO definition;
 definition := replace(definition, 'WHERE c.created_at >= since.t', 'WHERE c.counts AND c.created_at >= since.t');
 EXECUTE definition;
END $block$;