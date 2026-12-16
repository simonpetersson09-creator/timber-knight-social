CREATE OR REPLACE FUNCTION public.record_game_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE recipient uuid; actor uuid; actor_name text; event text; kind text; params jsonb := '{}'::jsonb;
  winner uuid; loser uuid; game_data jsonb := jsonb_build_object('game', NEW.id::text);
BEGIN
  -- A finished game tells whoever did not end it themselves; an inactivity close tells both.
  IF TG_OP = 'UPDATE' AND NEW.status = 'finished' AND OLD.status = 'active' AND NEW.white IS NOT NULL AND NEW.black IS NOT NULL THEN
    IF NEW.result IN ('w', 'b') THEN
      winner := CASE NEW.result WHEN 'w' THEN NEW.white ELSE NEW.black END;
      loser := CASE NEW.result WHEN 'w' THEN NEW.black ELSE NEW.white END;
      IF NEW.end_reason IN ('checkmate', 'timeout') THEN
        PERFORM public.enqueue_push('end:' || NEW.id::text || ':lost', loser, 'pushGameLost',
          jsonb_build_object('name', coalesce((SELECT coalesce(name, '#' || player_number::text) FROM public.players WHERE id = winner), '?')), game_data);
      END IF;
      IF NEW.end_reason IN ('resign', 'timeout') THEN
        PERFORM public.enqueue_push('end:' || NEW.id::text || ':won', winner, 'pushGameWon',
          jsonb_build_object('name', coalesce((SELECT coalesce(name, '#' || player_number::text) FROM public.players WHERE id = loser), '?')), game_data);
      END IF;
    ELSIF NEW.result = 'd' THEN
      IF NEW.end_reason = 'agreed' THEN
        recipient := CASE OLD.draw_offer WHEN 'w' THEN OLD.white WHEN 'b' THEN OLD.black END;
      ELSE
        recipient := CASE split_part(NEW.fen, ' ', 2) WHEN 'w' THEN NEW.white ELSE NEW.black END;
      END IF;
      IF recipient IS NOT NULL THEN
        actor := CASE WHEN recipient = NEW.white THEN NEW.black ELSE NEW.white END;
        PERFORM public.enqueue_push('end:' || NEW.id::text || ':draw', recipient, 'pushGameDraw',
          jsonb_build_object('name', coalesce((SELECT coalesce(name, '#' || player_number::text) FROM public.players WHERE id = actor), '?')), game_data);
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.kind = 'invite' AND NEW.status = 'waiting' AND NEW.invitee IS NOT NULL THEN
    event := 'invite:' || NEW.id::text; kind := 'pushInvite'; recipient := NEW.invitee; actor := NEW.host;
  ELSIF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') AND NEW.invitee IS NOT NULL THEN
    event := 'joined:' || NEW.id::text; kind := 'pushLobbyJoined'; recipient := NEW.host; actor := NEW.invitee;
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'active' AND NEW.pgn IS DISTINCT FROM OLD.pgn THEN
    event := 'turn:' || NEW.id::text || ':' || md5(NEW.fen); kind := 'pushTurn';
    actor := CASE split_part(OLD.fen, ' ', 2) WHEN 'w' THEN OLD.white ELSE OLD.black END;
    recipient := CASE split_part(OLD.fen, ' ', 2) WHEN 'w' THEN OLD.black ELSE OLD.white END;
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'active' AND NEW.draw_offer IN ('w', 'b') AND NEW.draw_offer IS DISTINCT FROM OLD.draw_offer THEN
    event := 'draw:' || NEW.id::text || ':' || NEW.draw_offer || ':' || (NEW.draw_offers_w + NEW.draw_offers_b)::text; kind := 'pushDrawOffer';
    actor := CASE NEW.draw_offer WHEN 'w' THEN NEW.white ELSE NEW.black END;
    recipient := CASE NEW.draw_offer WHEN 'w' THEN NEW.black ELSE NEW.white END;
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'active' AND NEW.reminded AND NOT OLD.reminded THEN
    event := 'remind:' || NEW.id::text || ':' || NEW.last_move_at::text; kind := 'pushRemindMove';
    recipient := CASE split_part(NEW.fen, ' ', 2) WHEN 'w' THEN NEW.white ELSE NEW.black END; actor := NULL;
  ELSE RETURN NEW;
  END IF;
  IF actor IS NOT NULL THEN
    SELECT coalesce(name, '#' || player_number::text) INTO actor_name FROM public.players WHERE id = actor;
    params := jsonb_build_object('name', coalesce(actor_name, '?'));
  END IF;
  IF recipient IS NOT NULL THEN PERFORM public.enqueue_push(event, recipient, kind, params, game_data); END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_game_push() FROM PUBLIC, anon, authenticated;