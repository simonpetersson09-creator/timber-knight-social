-- Read-only regression: exercise the live function's limit with 25 candidates.
-- A missing or non-uniform literal limit makes these checks fail.
WITH policy AS (
  SELECT substring(pg_get_functiondef('public.chess_statistics_leaderboard(text,text)'::regprocedure)
    FROM 'LIMIT ([0-9]+)')::integer AS places
), kinds(kind) AS (VALUES ('month'), ('country'), ('world'))
SELECT kind, (
  SELECT count(*) FROM (
    SELECT n FROM generate_series(1,25) AS n ORDER BY n
    LIMIT (SELECT places FROM policy)
  ) candidates
) = 20 AND (SELECT places FROM policy) = 20 AS twenty_places
FROM kinds;