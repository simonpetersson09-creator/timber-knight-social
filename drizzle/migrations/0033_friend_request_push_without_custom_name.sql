CREATE OR REPLACE FUNCTION public.record_friend_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE actor_label text;
BEGIN
  IF NEW.status = 'pending' THEN
    -- A stranger only needs a friend code to reach this device, so the notification never carries
    -- sender-chosen text: only the system-assigned player label ("#<number>", shown as "Player 1234").
    SELECT '#' || player_number::text INTO actor_label FROM public.players WHERE id = NEW.requester;
    PERFORM public.enqueue_push('friend:' || NEW.id::text, NEW.addressee, 'pushFriendRequest',
      jsonb_build_object('name', coalesce(actor_label, '?')), jsonb_build_object('open', 'friends'));
  END IF;
  RETURN NEW;
END;
$function$;