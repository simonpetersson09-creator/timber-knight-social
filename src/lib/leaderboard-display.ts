/** Preserve server ranks when the compact view also includes the viewer. */
export function visibleLeaderboardRows<T extends { player: string }>(rows: T[], me: string | undefined, expanded: boolean) {
  return rows.map((row, index) => ({ row, rank: index + 1 }))
    .filter(({ row, rank }) => expanded || rank <= 5 || (me !== undefined && row.player === me));
}