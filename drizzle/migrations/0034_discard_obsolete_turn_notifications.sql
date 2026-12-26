CREATE FUNCTION public.chess_move_push_current(p_key text, p_event text, p_player uuid, p_game uuid, p_status text, p_fen text, p_white uuid, p_black uuid, p_last_move timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT coalesce(p_status = 'active' AND p_player = CASE split_part(p_fen, ' ', 2) WHEN 'w' THEN p_white WHEN 'b' THEN p_black END AND p_event = CASE p_key WHEN 'pushTurn' THEN 'turn:' || p_game::text || ':' || md5(p_fen) WHEN 'pushRemindMove' THEN 'remind:' || p_game::text || ':' || p_last_move::text END, false);
$$;
REVOKE ALL ON FUNCTION public.chess_move_push_current(text,text,uuid,uuid,text,text,uuid,uuid,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chess_move_push_current(text,text,uuid,uuid,text,text,uuid,uuid,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_push_deliveries(p_limit integer DEFAULT 25)
RETURNS SETOF public.push_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.push_outbox o SET status = 'failed'
 WHERE (o.status = 'pending' OR (o.status = 'sending' AND o.available_at <= now()))
 AND o.message_key IN ('pushTurn','pushRemindMove')
 AND NOT EXISTS (SELECT 1 FROM public.games g WHERE g.id::text = o.data->>'game'
 AND public.chess_move_push_current(o.message_key,o.event_key,o.player,g.id,g.status,g.fen,g.white,g.black,g.last_move_at));
 RETURN QUERY WITH picked AS (
 SELECT o.id FROM public.push_outbox o
 WHERE o.status IN ('pending','sending') AND o.available_at <= now() AND o.attempts < 8
 ORDER BY o.created_at LIMIT greatest(1, least(p_limit, 100)) FOR UPDATE SKIP LOCKED
 ), claimed AS (
 UPDATE public.push_outbox o SET status = 'sending', attempts = o.attempts + 1, available_at = now() + interval '5 minutes'
 FROM picked WHERE o.id = picked.id RETURNING o.*
 ) SELECT * FROM claimed;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_push_deliveries(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_push_deliveries(integer) TO service_role;
DO $$
DECLARE g uuid := '00000000-0000-0000-0000-000000000001'; w uuid := '00000000-0000-0000-0000-000000000002'; b uuid := '00000000-0000-0000-0000-000000000003'; fen text := 'position w - - 0 8'; moved timestamptz := '2026-12-26T21:36:23Z'; event text;
BEGIN
 event := 'turn:' || g::text || ':' || md5(fen);
 IF NOT public.chess_move_push_current('pushTurn',event,w,g,'active',fen,w,b,moved) THEN RAISE EXCEPTION 'current turn must deliver'; END IF;
 IF public.chess_move_push_current('pushTurn','turn:' || g::text || ':' || md5('position w - - 0 7'),w,g,'active',fen,w,b,moved) THEN RAISE EXCEPTION 'old turn must be discarded'; END IF;
 IF public.chess_move_push_current('pushTurn',event,b,g,'active',fen,w,b,moved) THEN RAISE EXCEPTION 'opponent turn must be discarded'; END IF;
 IF public.chess_move_push_current('pushTurn',event,w,g,'finished',fen,w,b,moved) THEN RAISE EXCEPTION 'finished game must be discarded'; END IF;
 IF NOT public.chess_move_push_current('pushRemindMove','remind:' || g::text || ':' || moved::text,w,g,'active',fen,w,b,moved) THEN RAISE EXCEPTION 'current reminder must deliver'; END IF;
 IF public.chess_move_push_current('pushRemindMove','remind:' || g::text || ':' || (moved - interval '1 minute')::text,w,g,'active',fen,w,b,moved) THEN RAISE EXCEPTION 'old reminder must be discarded'; END IF;
END;
$$;