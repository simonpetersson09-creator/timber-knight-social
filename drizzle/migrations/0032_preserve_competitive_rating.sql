CREATE OR REPLACE FUNCTION public.preserve_chess_rating()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $function$
BEGIN
  IF NEW.rated_games < OLD.rated_games THEN
    NEW.rating := OLD.rating;
    NEW.rating_rd := OLD.rating_rd;
    NEW.rated_games := OLD.rated_games;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.preserve_chess_rating() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preserve_chess_rating() TO service_role;
CREATE TRIGGER preserve_chess_rating BEFORE UPDATE OF rating, rating_rd, rated_games ON public.players FOR EACH ROW EXECUTE FUNCTION public.preserve_chess_rating();
COMMENT ON FUNCTION public.preserve_chess_rating() IS 'Preserve competitive rating on legacy reset attempts; normal completed-game increments remain allowed.';
DO $test$
DECLARE r record;
BEGIN
 CREATE TEMP TABLE rating_guard_test (rating numeric, rating_rd numeric, rated_games integer, month_stats_since timestamptz) ON COMMIT DROP;
 CREATE TRIGGER rating_guard_test BEFORE UPDATE ON rating_guard_test FOR EACH ROW EXECUTE FUNCTION public.preserve_chess_rating();
 INSERT INTO rating_guard_test VALUES(1250,82,20,NULL);
 UPDATE rating_guard_test SET rating=1500,rating_rd=150,rated_games=0,month_stats_since='2026-12-17T21:00:00Z';
 SELECT * INTO r FROM rating_guard_test;
 IF r.rating<>1250 OR r.rating_rd<>82 OR r.rated_games<>20 OR r.month_stats_since IS DISTINCT FROM '2026-12-17T21:00:00Z'::timestamptz THEN RAISE EXCEPTION 'Legacy reset must preserve rating and still allow month reset'; END IF;
 UPDATE rating_guard_test SET rating=1210,rating_rd=79,rated_games=21;
 SELECT * INTO r FROM rating_guard_test;
 IF r.rating<>1210 OR r.rating_rd<>79 OR r.rated_games<>21 THEN RAISE EXCEPTION 'Completed-game rating update must remain allowed'; END IF;
 UPDATE rating_guard_test SET rating=1500,rating_rd=150,rated_games=0;
 SELECT * INTO r FROM rating_guard_test;
 IF r.rating<>1210 OR r.rating_rd<>79 OR r.rated_games<>21 THEN RAISE EXCEPTION 'Repeated reset must preserve rating'; END IF;
END;
$test$;