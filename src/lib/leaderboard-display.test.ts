import { expect, it } from "vitest";
import { visibleLeaderboardRows } from "./leaderboard-display";

const rows = Array.from({ length: 20 }, (_, i) => ({ player: `player-${i + 1}` }));
it("shows the first five by default", () => {
  expect(visibleLeaderboardRows(rows, undefined, false).map(r => r.rank)).toEqual([1, 2, 3, 4, 5]);
});
it("also shows the viewer outside the first five with the real rank", () => {
  expect(visibleLeaderboardRows(rows, "player-12", false).map(r => r.rank)).toEqual([1, 2, 3, 4, 5, 12]);
});
it("never duplicates a viewer in the first five or invents an absent viewer", () => {
  expect(visibleLeaderboardRows(rows, "player-3", false)).toHaveLength(5);
  expect(visibleLeaderboardRows(rows, "missing", false)).toHaveLength(5);
});
it("expands all available entries and keeps short lists intact", () => {
  expect(visibleLeaderboardRows(rows, "player-12", true).map(r => r.rank)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  expect(visibleLeaderboardRows(rows.slice(0, 3), undefined, false)).toHaveLength(3);
});