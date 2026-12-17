import { beforeEach, expect, it, vi } from "vitest";
import { Chess } from "chess.js";
import { allMatches, requestSubject, sweepGames, type DB } from "./core";

const mocks = vi.hoisted(() => ({ headers: new Map<string, string>() }));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeader: (name: string) => mocks.headers.get(name) }));
beforeEach(() => { mocks.headers.clear(); });

it("uses the network subject rather than a caller-chosen identity for registration quotas", () => {
  mocks.headers.set("cf-connecting-ip", "192.0.2.4");
  expect(requestSubject()).toBe(":192.0.2.4");
  expect(requestSubject("player-a")).not.toBe(requestSubject("player-b"));
});

it("filters timeout matches before friend or personal statistics consume them", async () => {
  const rows = [
    { white: "me", black: "other", result: "w", counts: true, finished_at: "", game_id: "timeout" },
    { white: "me", black: "other", result: "d", counts: true, finished_at: "", game_id: "draw" },
    { white: "me", black: "other", result: "w", counts: true, finished_at: "", game_id: "resign" },
  ];
  const db = { from: (table: string) => {
    const response = { data: table === "matches" ? rows : [{ id: "timeout", end_reason: "timeout" }, { id: "draw", end_reason: "draw" }, { id: "resign", end_reason: "resign" }], error: null };
    const query = { select: () => query, or: () => query, eq: () => query, order: () => query,
      range: async () => response, in: async () => response };
    return query;
  } } as unknown as DB;
  expect(await allMatches(db, "me")).toEqual([{ ...rows[1], end_reason: "draw" }, { ...rows[2], end_reason: "resign" }]);
});

it("does not send a stale reminder after the player has moved", async () => {
  const lastMove = new Date(Date.now() - 25 * 3600_000).toISOString();
  const fen = new Chess().fen();
  const equalities: [string, unknown][] = [];
  const query = {
    update: () => query,
    eq: (key: string, value: unknown) => { equalities.push([key, value]); return query; },
    select: async () => ({ data: equalities.some(([key]) => key === "last_move_at") ? [] : [{ id: "game" }], error: null }),
  };
  const db = { from: () => query } as unknown as DB;
  expect(await sweepGames(db, [{ id: "game", status: "active", white: "me", black: "other", fen,
    last_move_at: lastMove, reminded: false, expires_at: new Date(Date.now() + 23 * 3600_000).toISOString(), kind: "lobby", host: "me" }])).toBe(0);
  expect(equalities).toContainEqual(["fen", fen]);
  expect(equalities).toContainEqual(["last_move_at", lastMove]);
});