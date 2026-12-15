CREATE FUNCTION public.rematch_chess_game(p_player uuid, p_game uuid)
RETURNS TABLE(id uuid, event text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old public.games%ROWTYPE; v_game public.games%ROWTYPE; v_opp uuid; v_white uuid; v_now timestamptz;
BEGIN
  SELECT g.* INTO v_old FROM public.games AS g WHERE g.id = p_game AND g.status = 'finished' AND (g.white = p_player OR g.black = p_player);
  IF NOT FOUND OR v_old.white IS NULL OR v_old.black IS NULL OR v_old.white = v_old.black THEN RAISE EXCEPTION 'rematch_unavailable'; END IF;
  v_opp := CASE WHEN v_old.white = p_player THEN v_old.black ELSE v_old.white END;
  PERFORM pg_advisory_xact_lock(hashtextextended('mrbchess_invite_v1:' || least(p_player, v_opp)::text || ':' || greatest(p_player, v_opp)::text, 0));
  SELECT g.* INTO v_game FROM public.games AS g WHERE g.kind = 'invite' AND g.status = 'active' AND least(g.host, g.invitee) = least(p_player, v_opp) AND greatest(g.host, g.invitee) = greatest(p_player, v_opp) AND g.expires_at > clock_timestamp() ORDER BY g.created_at, g.id LIMIT 1 FOR UPDATE;
  IF FOUND THEN RETURN QUERY SELECT v_game.id, 'reused'::text; RETURN; END IF;
  SELECT g.* INTO v_game FROM public.games AS g WHERE g.kind = 'invite' AND g.status = 'waiting' AND least(g.host, g.invitee) = least(p_player, v_opp) AND greatest(g.host, g.invitee) = greatest(p_player, v_opp) ORDER BY g.created_at, g.id LIMIT 1 FOR UPDATE;
  v_now := clock_timestamp();
  IF FOUND THEN
    IF v_game.expires_at <= v_now THEN
      UPDATE public.games AS g SET status = 'expired', updated_at = v_now WHERE g.id = v_game.id;
    ELSIF v_game.host = p_player THEN
      RETURN QUERY SELECT v_game.id, 'reused'::text; RETURN;
    ELSE
      v_white := CASE WHEN v_game.white = p_player THEN p_player ELSE v_game.host END;
      UPDATE public.games AS g SET status = 'active', white = v_white, black = CASE WHEN v_white = p_player THEN v_game.host ELSE p_player END, invitee = p_player, last_move_at = v_now, expires_at = v_now + interval '48 hours', updated_at = v_now WHERE g.id = v_game.id;
      RETURN QUERY SELECT v_game.id, 'started'::text; RETURN;
    END IF;
  END IF;
  -- The colours swap: whoever had black in the finished game gets white in the rematch.
  INSERT INTO public.games(kind, host, invitee, white, expires_at) VALUES ('invite', p_player, v_opp, v_old.black, v_now + interval '24 hours') RETURNING * INTO v_game;
  RETURN QUERY SELECT v_game.id, 'created'::text;
END;
$$;
REVOKE ALL ON FUNCTION public.rematch_chess_game(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rematch_chess_game(uuid,uuid) TO service_role;