CREATE OR REPLACE FUNCTION public.chess_online_result_counts(p_reason text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT coalesce(p_reason,'checkmate') IN ('checkmate','draw','agreed','resign') $$;
REVOKE ALL ON FUNCTION public.chess_online_result_counts(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chess_online_result_counts(text) TO service_role;

CREATE OR REPLACE FUNCTION public.record_chess_completion() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE w record; b record; nw record; nb record; s numeric; wrd numeric; brd numeric;
BEGIN
 IF NEW.status = 'finished' AND OLD.status = 'active' AND NEW.white IS NOT NULL AND NEW.black IS NOT NULL THEN
  s := CASE NEW.result WHEN 'w' THEN 1 WHEN 'b' THEN 0 ELSE 0.5 END;
  SELECT rating, rating_rd, last_played INTO w FROM public.players WHERE id=NEW.white FOR UPDATE;
  SELECT rating, rating_rd, last_played INTO b FROM public.players WHERE id=NEW.black FOR UPDATE;
  wrd := public.chess_rd_aged(w.rating_rd, w.last_played);
  brd := public.chess_rd_aged(b.rating_rd, b.last_played);
  nw := public.chess_glicko(w.rating, wrd, b.rating, brd, s);
  nb := public.chess_glicko(b.rating, brd, w.rating, wrd, 1-s);
  UPDATE public.players SET rating=nw.r, rating_rd=nw.rd, rated_games=rated_games+1 WHERE id=NEW.white;
  UPDATE public.players SET rating=nb.r, rating_rd=nb.rd, rated_games=rated_games+1 WHERE id=NEW.black;
  INSERT INTO public.matches(game_id,white,black,result,counts,rating_delta_w,rating_delta_b)
   VALUES(NEW.id,NEW.white,NEW.black,NEW.result,public.chess_online_result_counts(NEW.end_reason),round(nw.r)-round(w.rating),round(nb.r)-round(b.rating));
  UPDATE public.players SET last_played=now() WHERE id IN (NEW.white,NEW.black);
 END IF;
 IF (NEW.pgn IS DISTINCT FROM OLD.pgn) OR (NEW.status IS DISTINCT FROM OLD.status) THEN
  INSERT INTO public.client_events(player,platform,kind,name,detail,event_id)
  SELECT NEW.host,p.platform,'play',CASE WHEN NEW.status IS DISTINCT FROM OLD.status THEN 'game_' || NEW.status ELSE 'move_committed' END,
   json_build_object('game',NEW.id,'kind',NEW.kind,'reason',NEW.end_reason,'move',split_part(NEW.fen,' ',6))::text,gen_random_uuid()
  FROM public.players p WHERE p.id=NEW.host;
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.rate_chess_computer_finished(p_player uuid,p_event uuid,p_bot numeric,p_score numeric,p_counts boolean) RETURNS TABLE(rating integer,delta integer,games integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE r record;
BEGIN
 PERFORM 1 FROM public.players p WHERE p.id=p_player FOR UPDATE;
 SELECT * INTO r FROM public.rate_chess_computer(p_player,p_event,p_bot,p_score);
 IF r IS NULL THEN RETURN; END IF;
 UPDATE public.computer_ratings SET counts=true WHERE event_id=p_event AND player=p_player AND score IN (0,0.5,1) AND NOT counts;
 RETURN QUERY SELECT r.rating::integer,r.delta::integer,r.games::integer;
END $function$;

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
  SELECT f.p,count(*) AS played,count(*) FILTER(WHERE f.t >= (date_trunc('month',now() AT TIME ZONE 'Europe/Stockholm') AT TIME ZONE 'Europe/Stockholm')) AS month_played FROM finishes f GROUP BY f.p
 ), ranked AS (
  SELECT pl.id,pl.name,pl.avatar,pl.country,pl.player_number,CASE WHEN p_kind='month' THEN t.month_played ELSE round(pl.rating)::bigint END AS score,t.played
  FROM totals t JOIN public.players pl ON pl.id=t.p WHERE pl.platform IN ('ios','android') AND NOT pl.is_test AND pl.deleted_at IS NULL AND t.played>0 AND (p_country IS NULL OR pl.country=p_country)
  AND (p_kind<>'month' OR t.month_played>0)
 ) SELECT * FROM ranked ORDER BY score DESC,player_number LIMIT CASE WHEN p_kind='month' THEN 10 ELSE 50 END
$function$;
REVOKE ALL ON FUNCTION public.chess_statistics_leaderboard(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chess_statistics_leaderboard(text,text) TO service_role;