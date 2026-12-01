CREATE OR REPLACE FUNCTION public.record_chess_completion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
   VALUES(NEW.id,NEW.white,NEW.black,NEW.result,NEW.end_reason IN ('checkmate','draw','agreed'),round(nw.r)-round(w.rating),round(nb.r)-round(b.rating));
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

CREATE OR REPLACE FUNCTION public.leaderboard(p_kind text, p_country text)
RETURNS TABLE(player uuid, name text, avatar text, country text, player_number bigint, score bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
 WITH since AS (
   SELECT (CASE p_kind
     WHEN 'week' THEN date_trunc('week',now() AT TIME ZONE 'Europe/Stockholm')
     WHEN 'month' THEN date_trunc('month',now() AT TIME ZONE 'Europe/Stockholm')
     ELSE date_trunc('year',now() AT TIME ZONE 'Europe/Stockholm') END AT TIME ZONE 'Europe/Stockholm') AS t
 ), rows AS (
   SELECT m.white AS p, m.black AS opponent, (m.result='w') AS won, m.finished_at, m.counts FROM public.matches AS m
   LEFT JOIN public.games AS g ON g.id=m.game_id WHERE coalesce(g.end_reason,'checkmate') NOT IN ('resign','timeout')
   UNION ALL
   SELECT m.black AS p, m.white AS opponent, (m.result='b') AS won, m.finished_at, m.counts FROM public.matches AS m
   LEFT JOIN public.games AS g ON g.id=m.game_id WHERE coalesce(g.end_reason,'checkmate') NOT IN ('resign','timeout')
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

CREATE OR REPLACE FUNCTION public.quick_match(p_player uuid, p_game uuid DEFAULT NULL::uuid)
RETURNS TABLE(id uuid, status text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_game public.games%ROWTYPE; v_other public.games%ROWTYPE; v_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('mrbchess_quick_match_v1'));
 IF p_game IS NOT NULL THEN
  SELECT * INTO v_game FROM public.games WHERE games.id=p_game AND games.kind='quick' AND games.host=p_player FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT p_game, 'expired'; RETURN; END IF;
  IF v_game.status <> 'waiting' THEN RETURN QUERY SELECT v_game.id, v_game.status; RETURN; END IF;
  IF v_game.expires_at <= now() THEN
   UPDATE public.games SET status='expired', updated_at=now() WHERE games.id=v_game.id AND games.status='waiting';
   RETURN QUERY SELECT v_game.id, 'expired'; RETURN;
  END IF;
 END IF;
 SELECT * INTO v_other FROM public.games
 WHERE games.kind='quick' AND games.status='waiting' AND games.host<>p_player AND games.expires_at>now()
 ORDER BY games.created_at LIMIT 1 FOR UPDATE;
 IF FOUND THEN
  UPDATE public.games SET status='active', white=v_other.host, black=p_player, invitee=p_player,
   last_move_at=now(), expires_at=now()+interval '48 hours', updated_at=now()
  WHERE games.id=v_other.id AND games.status='waiting' AND games.expires_at>now() RETURNING * INTO v_other;
  IF v_other.id IS NOT NULL THEN
   IF p_game IS NOT NULL THEN UPDATE public.games SET status='expired',updated_at=now() WHERE games.id=v_game.id AND games.status='waiting'; END IF;
   RETURN QUERY SELECT v_other.id, 'active'; RETURN;
  END IF;
 END IF;
 IF p_game IS NOT NULL THEN RETURN QUERY SELECT v_game.id, v_game.status; RETURN; END IF;
 UPDATE public.games SET status='expired',updated_at=now() WHERE games.kind='quick' AND games.status='waiting' AND games.host=p_player;
 INSERT INTO public.games(kind,host,expires_at) VALUES('quick',p_player,now()+interval '25 seconds') RETURNING games.id INTO v_id;
 RETURN QUERY SELECT v_id, 'waiting';
END $function$;
REVOKE ALL ON FUNCTION public.quick_match(uuid,uuid), public.leaderboard(text,text), public.record_chess_completion() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quick_match(uuid,uuid), public.leaderboard(text,text), public.record_chess_completion() TO service_role;