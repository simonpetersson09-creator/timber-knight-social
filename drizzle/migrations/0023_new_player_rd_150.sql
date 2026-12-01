ALTER TABLE public.players ALTER COLUMN rating_rd SET DEFAULT 150;
UPDATE public.players SET rating_rd = 150 WHERE rating_rd > 150;
CREATE OR REPLACE FUNCTION public.chess_rd_aged(p_rd numeric, p_last timestamp with time zone)
 RETURNS numeric LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT least(150, sqrt(p_rd*p_rd + 326 * greatest(0, extract(epoch from (now() - coalesce(p_last, now())))/86400)))::numeric
$function$;