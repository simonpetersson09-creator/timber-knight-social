CREATE OR REPLACE FUNCTION public.enforce_chess_chat_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_game public.games%ROWTYPE; v_now timestamptz;
BEGIN
  SELECT g.* INTO v_game FROM public.games AS g WHERE g.id = NEW.game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_active'; END IF;
  v_now := clock_timestamp();
  IF v_game.status <> 'active' OR v_game.expires_at <= v_now OR NEW.player IS NULL OR (NEW.player IS DISTINCT FROM v_game.white AND NEW.player IS DISTINCT FROM v_game.black) THEN RAISE EXCEPTION 'not_active'; END IF;
  IF NEW.phrase IS NULL OR NEW.phrase NOT BETWEEN 0 AND 15 THEN RAISE EXCEPTION 'invalid_phrase'; END IF;
  IF (SELECT count(*) FROM public.game_chat AS c WHERE c.game_id = NEW.game_id AND c.player = NEW.player AND c.created_at > v_now - interval '10 seconds') >= 3 THEN RAISE EXCEPTION 'chat_rate_limit'; END IF;
  NEW.created_at := v_now;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_chess_chat_insert() FROM PUBLIC, anon, authenticated;