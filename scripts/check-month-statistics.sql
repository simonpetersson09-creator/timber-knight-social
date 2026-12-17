-- Read-only regression checks for the monthly leaderboard's personal cutoff.
-- Each returned check must be true; no live player or match is changed.
WITH fixtures(player, finished_at, month_stats_since) AS (
  VALUES
    ('self', '2026-12-01 19:00Z'::timestamptz, '2026-12-17 20:00Z'::timestamptz),
    ('opponent', '2026-12-01 19:00Z'::timestamptz, NULL::timestamptz),
    ('self_new', '2026-12-17 20:01Z'::timestamptz, '2026-12-17 20:00Z'::timestamptz),
    ('next_month', '2027-01-01 12:00Z'::timestamptz, '2026-12-17 20:00Z'::timestamptz)
), counted AS (
  SELECT player, finished_at >= greatest(
    (date_trunc('month', CASE WHEN player='next_month' THEN '2027-01-02 12:00Z'::timestamptz ELSE '2026-12-17 21:00Z'::timestamptz END AT TIME ZONE 'Europe/Stockholm') AT TIME ZONE 'Europe/Stockholm'),
    month_stats_since
  ) AS included FROM fixtures
)
SELECT
  NOT (SELECT included FROM counted WHERE player='self') AS old_self_results_excluded,
  (SELECT included FROM counted WHERE player='opponent') AS opponent_unchanged,
  (SELECT included FROM counted WHERE player='self_new') AS new_result_counts,
  (SELECT included FROM counted WHERE player='next_month') AS next_month_counts;