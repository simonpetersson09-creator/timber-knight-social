CREATE OR REPLACE FUNCTION public.chess_glicko(p_r numeric, p_rd numeric, p_or numeric, p_ord numeric, p_s numeric, OUT r numeric, OUT rd numeric)
LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE q numeric := ln(10)/400; g numeric; e numeric; d2inv numeric; denom numeric;
BEGIN
  g := 1/sqrt(1 + 3*q*q*p_ord*p_ord/(pi()*pi()));
  e := 1/(1 + power(10::numeric, -g*(p_r-p_or)/400));
  d2inv := q*q*g*g*e*(1-e);
  denom := 1/(p_rd*p_rd) + d2inv;
  r := greatest(100, p_r + greatest(-100, least(100, (q/denom)*g*(p_s-e))));
  rd := greatest(60, sqrt(1/denom));
END $$;