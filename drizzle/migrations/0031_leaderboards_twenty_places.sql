DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.chess_statistics_leaderboard(text,text)'::regprocedure) INTO definition;
 IF position('LIMIT CASE WHEN p_kind=''month'' THEN 10 ELSE 50 END' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected leaderboard limit'; END IF;
 EXECUTE replace(definition, 'LIMIT CASE WHEN p_kind=''month'' THEN 10 ELSE 50 END', 'LIMIT 20');
END
$migration$;
REVOKE ALL ON FUNCTION public.chess_statistics_leaderboard(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chess_statistics_leaderboard(text,text) TO service_role;