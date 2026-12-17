ALTER TABLE public.players ADD COLUMN month_stats_since timestamptz;
COMMENT ON COLUMN public.players.month_stats_since IS 'Optional personal cutoff for monthly activity only; preserves shared match history and lifetime rankings.';
CREATE OR REPLACE FUNCTION public.chess_statistics_leaderboard(p_kind text,p_country text) RETURNS TABLE(player uuid,name text,avatar text,country text,player_number bigint,score bigint,played bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 WITH online AS (
  SELECT m.white AS p,m.finished_at AS t FROM public.matches m JOIN public.players other ON other.id=m.black LEFT JOIN public.games g ON g.id=m.game_id
  WHERE (m.counts OR g.end_reason='resign') AND public.chess_online_result_counts(g.end_reason) AND other.platform IN ('ios','android') AND NOT other.is_test
  UNION ALL
  SELECT m.black,m.finished_at FROM public.matches m JOIN public.players other ON other.id=m.white LEFT JOIN public.games g ON g.id=m.game_id
  WHERE (m.counts OR g.end_reason='resign') AND public.chess_online_result_counts(g.end_reason) AND other.platform IN ('ios','android') AND NOT other.is_test
 ), finishes AS (
  SELECT * FROM online UNION ALL SELECT c.player,c.created_at FROM public.computer_ratings c WHERE c.counts OR c.score IN (0,0.5,1)
 ), totals AS (
  SELECT f.p,count(*) AS played,count(*) FILTER(WHERE f.t >= greatest((date_trunc('month',now() AT TIME ZONE 'Europe/Stockholm') AT TIME ZONE 'Europe/Stockholm'),pl.month_stats_since)) AS month_played FROM finishes f JOIN public.players pl ON pl.id=f.p GROUP BY f.p
 ), ranked AS (
  SELECT pl.id,pl.name,pl.avatar,pl.country,pl.player_number,CASE WHEN p_kind='month' THEN t.month_played ELSE round(pl.rating)::bigint END AS score,t.played
  FROM totals t JOIN public.players pl ON pl.id=t.p WHERE pl.platform IN ('ios','android') AND NOT pl.is_test AND pl.deleted_at IS NULL AND t.played>0 AND (p_country IS NULL OR pl.country=p_country)
  AND (p_kind<>'month' OR t.month_played>0)
 ) SELECT * FROM ranked ORDER BY score DESC,player_number LIMIT CASE WHEN p_kind='month' THEN 10 ELSE 50 END
$function$;
REVOKE ALL ON FUNCTION public.chess_statistics_leaderboard(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chess_statistics_leaderboard(text,text) TO service_role;