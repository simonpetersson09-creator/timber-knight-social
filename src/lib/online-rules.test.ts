import { describe, expect, it, vi } from "vitest";
import { canCloseOnlineGame, DAY, HOUR, INVITE_TTL_MS, LOBBY_TTL_MS, moveDeadline, QUICK_WAIT_MS, shouldFallbackQuick, shouldAskRating, shouldSendPlayReminder, startSequentialPolling, statsFor, webPathAllowed } from "./online-rules";

const m = (white: string, black: string, result: "w" | "b" | "d", counts = true) => ({ white, black, result, counts, finished_at: "" });
describe("online rules", () => {
  it("searches for an online opponent for exactly 20 seconds before computer fallback", () => { expect(QUICK_WAIT_MS).toBe(20_000); });
  it("automatically falls back after an unanswered search but keeps a late paired opponent", () => {
    expect(shouldFallbackQuick("quick", "waiting", 19_999)).toBe(false);
    expect(shouldFallbackQuick("quick", "waiting", 20_000)).toBe(true);
    expect(shouldFallbackQuick("quick", "expired", 0)).toBe(true);
    expect(shouldFallbackQuick("quick", "active", 20_000)).toBe(false);
    expect(shouldFallbackQuick("invite", "waiting", 20_000)).toBe(false);
  });
  it("invites last 24 h, lobbies 48 h", () => { expect(INVITE_TTL_MS).toBe(24 * HOUR); expect(LOBBY_TTL_MS).toBe(48 * HOUR); });
  it("lets participants delete waiting and active games, but never finished history", () => {
    const game = { status: "waiting", host: "host", invitee: "guest", white: null, black: null };
    expect(canCloseOnlineGame(game, "host")).toBe(true);
    expect(canCloseOnlineGame(game, "guest")).toBe(true);
    expect(canCloseOnlineGame(game, "stranger")).toBe(false);
    expect(canCloseOnlineGame({ ...game, status: "active", white: "host", black: "guest" }, "guest")).toBe(true);
    expect(canCloseOnlineGame({ ...game, status: "finished" }, "host")).toBe(false);
  });
  it("persisted excluded games do not affect stats", () => {
    const s = statsFor("a", [m("a", "b", "w"), m("a", "b", "b", false), m("b", "a", "b"), m("a", "c", "d")]);
    expect(s).toEqual({ played: 3, wins: 2, losses: 0, draws: 1, winRate: 67, streak: 2 });
  });
  it("online statistics include the full lifetime history, not only this year or month", () => {
    const rows = [
      { ...m("a", "b", "w"), finished_at: "2026-12-01T08:00:00Z" },
      { ...m("b", "a", "w"), finished_at: "2025-01-01T08:00:00Z" },
      { ...m("a", "b", "d"), finished_at: "2024-01-01T08:00:00Z" },
    ];
    expect(statsFor("a", rows)).toEqual({ played: 3, wins: 1, losses: 1, draws: 1, winRate: 33, streak: 1 });
  });
  it("counts more than 1000 results and ignores other players' games", () => {
    const rows = Array.from({ length: 1001 }, () => m("b", "a", "b"));
    rows.push(m("b", "c", "w"));
    expect(statsFor("a", rows)).toEqual({ played: 1001, wins: 1001, losses: 0, draws: 0, winRate: 100, streak: 1001 });
  });
  it("inactive player is reminded after 24 h and loses after 48 h", () => {
    expect(moveDeadline(0, 23 * HOUR)).toBe("ok");
    expect(moveDeadline(0, 24 * HOUR)).toBe("remind");
    expect(moveDeadline(0, 48 * HOUR)).toBe("timeout");
  });
  it("play reminder after 7 days, at 18 local time, max once a week", () => {
    const at18 = new Date("2026-11-18T17:00:00Z"); // 18:00 Stockholm
    const old = new Date(at18.getTime() - 8 * DAY).toISOString();
    const base = { last_played: old, last_reminder: null, tz: "Europe/Stockholm", created_at: old };
    expect(shouldSendPlayReminder(base, at18)).toBe(true);
    expect(shouldSendPlayReminder(base, new Date("2026-11-18T16:00:00Z"))).toBe(false);
    expect(shouldSendPlayReminder({ ...base, last_played: new Date(at18.getTime() - 6 * DAY).toISOString() }, at18)).toBe(false);
    expect(shouldSendPlayReminder({ ...base, last_reminder: new Date(at18.getTime() - 3 * DAY).toISOString() }, at18)).toBe(false);
  });
  it("asks for rating after 5, 15 and 35 games, max 3 times", () => {
    expect(shouldAskRating(4, 0)).toBe(false);
    expect(shouldAskRating(5, 0)).toBe(true);
    expect(shouldAskRating(14, 1)).toBe(false);
    expect(shouldAskRating(15, 1)).toBe(true);
    expect(shouldAskRating(35, 2)).toBe(true);
    expect(shouldAskRating(500, 3)).toBe(false);
  });
  it("web shows only join and legal pages", () => {
    expect(webPathAllowed("/join")).toBe(true);
    expect(webPathAllowed("/legal")).toBe(true);
    expect(webPathAllowed("/")).toBe(false);
    expect(webPathAllowed("/play")).toBe(false);
  });
  it("never overlaps slow polls or schedules another poll after disposal", async () => {
    vi.useFakeTimers();
    let release: (() => void) | undefined;
    const task = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
    const stop = startSequentialPolling(task, 2000);
    try {
      await vi.advanceTimersByTimeAsync(10_000);
      expect(task).toHaveBeenCalledTimes(1);
      release?.();
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1999);
      expect(task).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(task).toHaveBeenCalledTimes(2);
      stop();
      release?.();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(task).toHaveBeenCalledTimes(2);
    } finally {
      stop();
      vi.useRealTimers();
    }
  });
});

import { canAbandonQuick } from "./online-rules";
describe("canAbandonQuick", () => {
  const base = { kind: "quick", host: "a", white: "a", black: "b", pgn: "" };
  it("lets the host withdraw a waiting search", () => { expect(canAbandonQuick({ ...base, status: "waiting", white: null, black: null }, "a")).toBe(true); });
  it("cancels a paired match for either player before the first move", () => {
    expect(canAbandonQuick({ ...base, status: "active" }, "a")).toBe(true);
    expect(canAbandonQuick({ ...base, status: "active" }, "b")).toBe(true);
  });
  it("keeps a match once a move is played", () => { expect(canAbandonQuick({ ...base, status: "active", pgn: "1. e4" }, "a")).toBe(false); });
  it("ignores outsiders and other game kinds", () => {
    expect(canAbandonQuick({ ...base, status: "active" }, "c")).toBe(false);
    expect(canAbandonQuick({ ...base, kind: "lobby", status: "active" }, "a")).toBe(false);
  });
});

import { computerMatchRows, mergeMatchRows, statsFor as statsFor2 } from "./online-rules";
it("Din statistik counts finished computer games together with online games", () => {
  const cpu = computerMatchRows("me", [{ score: 1, created_at: "2026-12-01T18:40:00Z" }, { score: "0.5", created_at: "2026-11-01T00:00:00Z" }]);
  const online = [{ white: "x", black: "me", result: "b" as const, counts: true, finished_at: "2026-11-20T00:00:00Z" }];
  const s = statsFor2("me", mergeMatchRows(online, cpu));
  expect(s).toMatchObject({ played: 3, wins: 2, draws: 1, losses: 0, streak: 2 });
});

describe("rematch colours", () => {
  it("gives the host white in an ordinary game and the joining player white when a rematch reserved it", async () => {
    const { hostPlaysWhite } = await import("./online-rules");
    expect(hostPlaysWhite(null, "guest")).toBe(true);
    expect(hostPlaysWhite("host", "guest")).toBe(true);
    expect(hostPlaysWhite("guest", "guest")).toBe(false);
  });
});
