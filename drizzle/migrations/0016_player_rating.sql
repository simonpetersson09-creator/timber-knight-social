ALTER TABLE public.players ADD COLUMN rating numeric NOT NULL DEFAULT 1500, ADD COLUMN rating_rd numeric NOT NULL DEFAULT 350, ADD COLUMN rated_games integer NOT NULL DEFAULT 0;
ALTER TABLE public.matches ADD COLUMN rating_delta_w integer, ADD COLUMN rating_delta_b integer;

CREATE TABLE public.computer_ratings (
  event_id uuid PRIMARY KEY,
  player uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX computer_ratings_player ON public.computer_ratings(player, created_at DESC);
GRANT ALL ON public.computer_ratings TO service_role;
ALTER TABLE public.computer_ratings ENABLE ROW LEVEL SECURITY;

-- Glicko-1 single-game update; mirrored and tested in src/lib/rating.ts.
CREATE OR REPLACE FUNCTION public.chess_glicko(p_r numeric, p_rd numeric, p_or numeric, p_ord numeric, p_s numeric, OUT r numeric, OUT rd numeric)
LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE q numeric := ln(10)/400; g numeric; e numeric; d2inv numeric; denom numeric;
BEGIN
  g := 1/sqrt(1 + 3*q*q*p_ord*p_ord/(pi()*pi()));
  e := 1/(1 + power(10::numeric, -g*(p_r-p_or)/400));
  d2inv := q*q*g*g*e*(1-e);
  denom := 1/(p_rd*p_rd) + d2inv;
  r := greatest(100, p_r + (q/denom)*g*(p_s-e));
  rd := greatest(60, sqrt(1/denom));
END $$;

CREATE OR REPLACE FUNCTION public.record_chess_completion() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w record; b record; nw record; nb record; s numeric;
BEGIN
 IF NEW.status = 'finished' AND OLD.status = 'active' AND NEW.white IS NOT NULL AND NEW.black IS NOT NULL THEN
  s := CASE NEW.result WHEN 'w' THEN 1 WHEN 'b' THEN 0 ELSE 0.5 END;
  SELECT rating, rating_rd INTO w FROM public.players WHERE id=NEW.white FOR UPDATE;
  SELECT rating, rating_rd INTO b FROM public.players WHERE id=NEW.black FOR UPDATE;
  nw := public.chess_glicko(w.rating, w.rating_rd, b.rating, b.rating_rd, s);
  nb := public.chess_glicko(b.rating, b.rating_rd, w.rating, w.rating_rd, 1-s);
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
END $$;
REVOKE ALL ON FUNCTION public.record_chess_completion() FROM PUBLIC,anon,authenticated;

-- Idempotent per local game id: retries return the first result.
CREATE OR REPLACE FUNCTION public.rate_chess_computer(p_player uuid, p_event uuid, p_bot numeric, p_score numeric)
RETURNS TABLE(rating integer, delta integer, games integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
 INSERT INTO public.computer_ratings(event_id,player,delta) VALUES(p_event,p_player,v_delta);
 RETURN QUERY SELECT round(n.r)::integer, v_delta, me.rated_games+1;
END $$;
REVOKE ALL ON FUNCTION public.rate_chess_computer(uuid,uuid,numeric,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rate_chess_computer(uuid,uuid,numeric,numeric) TO service_role;