CREATE OR REPLACE FUNCTION public.chess_rd_aged(p_rd numeric, p_last timestamptz)
RETURNS numeric LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT least(350, sqrt(p_rd*p_rd + 326 * greatest(0, extract(epoch from (now() - coalesce(p_last, now())))/86400)))::numeric
$$;
REVOKE ALL ON FUNCTION public.chess_rd_aged(numeric, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.rate_chess_computer(p_player uuid, p_event uuid, p_bot numeric, p_score numeric)
 RETURNS TABLE(rating integer, delta integer, games integer)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE me record; n record; v_delta integer;
BEGIN
 SELECT p.rating, p.rating_rd, p.rated_games, p.last_played INTO me FROM public.players p WHERE p.id=p_player FOR UPDATE;
 IF me IS NULL THEN RETURN; END IF;
 SELECT c.delta INTO v_delta FROM public.computer_ratings c WHERE c.event_id=p_event AND c.player=p_player;
 IF FOUND THEN RETURN QUERY SELECT round(me.rating)::integer, v_delta, me.rated_games; RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.computer_ratings c WHERE c.event_id=p_event) THEN RETURN; END IF;
 n := public.chess_glicko(me.rating, public.chess_rd_aged(me.rating_rd, me.last_played), p_bot, 50, p_score);
 v_delta := round(n.r)-round(me.rating);
 UPDATE public.players SET rating=n.r, rating_rd=n.rd, rated_games=rated_games+1, last_played=now() WHERE id=p_player;
 INSERT INTO public.computer_ratings(event_id,player,delta,score) VALUES(p_event,p_player,v_delta,p_score);
 RETURN QUERY SELECT round(n.r)::integer, v_delta, me.rated_games+1;
END $function$;

CREATE OR REPLACE FUNCTION public.record_chess_completion()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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
   VALUES(NEW.id,NEW.white,NEW.black,NEW.result,NEW.end_reason <> 'resign',round(nw.r)-round(w.rating),round(nb.r)-round(b.rating));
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