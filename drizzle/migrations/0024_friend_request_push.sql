CREATE FUNCTION public.record_friend_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor_name text;
BEGIN
  IF NEW.status = 'pending' THEN
    SELECT coalesce(name, '#' || player_number::text) INTO actor_name FROM public.players WHERE id = NEW.requester;
    PERFORM public.enqueue_push('friend:' || NEW.id::text, NEW.addressee, 'pushFriendRequest',
      jsonb_build_object('name', coalesce(actor_name, '?')), jsonb_build_object('open', 'friends'));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_friend_push() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER chess_friend_push AFTER INSERT ON public.friendships FOR EACH ROW EXECUTE FUNCTION public.record_friend_push();