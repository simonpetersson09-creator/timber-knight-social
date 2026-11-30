ALTER TABLE public.computer_ratings ADD COLUMN IF NOT EXISTS score numeric;

CREATE OR REPLACE FUNCTION public.rate_chess_computer(p_player uuid, p_event uuid, p_bot numeric, p_score numeric)
 RETURNS TABLE(rating integer, delta integer, games integer)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE me record; n record; v_delta integer;
BEGIN
 SELECT p.rating, p.rating_rd, p.rated_games INTO me FROM public.players p WHERE p.id=p_player FOR UPDATE;
 IF me IS NULL THEN RETURN; END IF;
 SELECT c.delta INTO v_delta FROM public.computer_ratings c WHERE c.event_id=p_event AND c.player=p_player;
 IF FOUND THEN RETURN QUERY SELECT round(me.rating)::integer, v_delta, me.rated_games; RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.computer_ratings c WHERE c.event_id=p_event) THEN RETURN; END IF;
 n := public.chess_glicko(me.rating, me.rating_rd, p_bot, 50, p_score);
 v_delta := round(n.r)-round(me.rating);
 UPDATE public.players SET rating=n.r, rating_rd=n.rd, rated_games=rated_games+1, last_played=now() WHERE id=p_player;
 INSERT INTO public.computer_ratings(event_id,player,delta,score) VALUES(p_event,p_player,v_delta,p_score);
 RETURN QUERY SELECT round(n.r)::integer, v_delta, me.rated_games+1;
END $function$;

CREATE OR REPLACE FUNCTION public.leaderboard(p_kind text, p_country text)
 RETURNS TABLE(player uuid, name text, avatar text, country text, player_number bigint, score bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 WITH since AS (
   SELECT (CASE p_kind
     WHEN 'week' THEN date_trunc('week',now() AT TIME ZONE 'Europe/Stockholm')
     WHEN 'month' THEN date_trunc('month',now() AT TIME ZONE 'Europe/Stockholm')
     ELSE date_trunc('year',now() AT TIME ZONE 'Europe/Stockholm') END AT TIME ZONE 'Europe/Stockholm') AS t
 ), rows AS (
   SELECT m.white AS p, m.black AS opponent, (m.result='w') AS won, m.finished_at, m.counts FROM public.matches AS m
   UNION ALL
   SELECT m.black AS p, m.white AS opponent, (m.result='b') AS won, m.finished_at, m.counts FROM public.matches AS m
 ), online AS (
   SELECT r.p, r.won FROM rows AS r, since
   JOIN public.players AS other ON true
   WHERE other.id = r.opponent AND other.platform IN ('ios','android') AND NOT other.is_test
     AND r.counts AND r.finished_at >= since.t
 ), computer AS (
   SELECT c.player AS p, (c.score = 1 OR (c.score IS NULL AND c.delta > 0)) AS won
   FROM public.computer_ratings AS c, since WHERE c.created_at >= since.t
 ), scored AS (
   SELECT a.p, CASE WHEN p_kind='month' THEN count(*) ELSE count(*) FILTER(WHERE a.won) END AS score
   FROM (SELECT * FROM online UNION ALL SELECT * FROM computer) AS a
   JOIN public.players AS self ON self.id = a.p
     AND self.platform IN ('ios','android') AND NOT self.is_test AND self.deleted_at IS NULL
   GROUP BY a.p
 )
 SELECT pl.id, pl.name, pl.avatar, pl.country, pl.player_number, s.score
 FROM scored AS s JOIN public.players AS pl ON pl.id=s.p
 WHERE s.score>0 AND (p_country IS NULL OR pl.country=p_country)
 ORDER BY s.score DESC, pl.player_number
 LIMIT CASE WHEN p_kind IN ('week','month') THEN 10 ELSE 50 END
$function$;