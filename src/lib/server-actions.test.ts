import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ db: { from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }, limit: vi.fn(), subject: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: () => ({ handler: (fn: unknown) => fn }) }) }));
vi.mock("./server/core", async () => {
  const { z } = await import("zod");
  return { Cred: z.object({}), auth: async () => ({ a: mocks.db, me: "me" }), db: async () => mocks.db,
    allMatches: vi.fn(), enforceAbuseLimit: mocks.limit, requestSubject: mocks.subject, sha256: vi.fn(), stockholmDay: vi.fn(),
    deliverPushBatch: vi.fn(), finishGame: vi.fn(), finishTimedOutGame: vi.fn(), nameOf: vi.fn(), notify: vi.fn(), sweepGames: vi.fn(), PLAYER_COLS: "id" };
});
import { rateComputerGame, registerPlayer, respondFriend, saveProfilePhoto, setPush } from "./players.functions";
import { abandonQuickMatch, getLeaderboard } from "./online.functions";

// In this isolated test the server-function builder exposes handlers directly.
const call = <T>(handler: unknown, data: object) => (handler as (input: { data: object }) => Promise<T>)({ data });
const chain = (response: object) => {
  const query = { select: () => query, eq: () => query, in: () => query, or: () => query,
    update: () => query, delete: () => query, insert: () => query,
    maybeSingle: async () => response, single: async () => response,
    then: (resolve: (value: object) => unknown) => Promise.resolve(response).then(resolve) };
  return query;
};
beforeEach(() => { vi.clearAllMocks(); mocks.db.rpc.mockResolvedValue({ data: null, error: null }); });

it("keeps database rating failures retryable instead of acknowledging them", async () => {
  mocks.db.rpc.mockReturnValue({ maybeSingle: async () => ({ error: { message: "temporary" }, data: null }) });
  await expect(call(rateComputerGame, { gameId: "game", level: "medium", score: 1 })).rejects.toThrow("computer_rating_failed");
});
it("submits a resignation as a counted computer loss", async () => {
  mocks.db.rpc.mockReturnValue({ maybeSingle: async () => ({ error: null, data: { rating: 1400, delta: -100, games: 1 } }) });
  expect(await call(rateComputerGame, { gameId: "game", level: "medium", score: 0, counts: true })).toEqual({ rating: 1400, delta: -100, games: 1 });
  expect(mocks.db.rpc).toHaveBeenCalledWith("rate_chess_computer_finished", { p_player: "me", p_event: "game", p_bot: 1650, p_score: 0, p_counts: true });
});

it("does not acknowledge failed notification preference writes", async () => {
  mocks.db.from.mockReturnValue(chain({ error: { message: "temporary" } }));
  await expect(call(setPush, { notify: false })).rejects.toThrow("notification_save_failed");
});

it("does not acknowledge failed friend removal", async () => {
  mocks.db.from.mockReturnValueOnce(chain({ data: { id: "friend", requester: "me", addressee: "other" } }))
    .mockReturnValueOnce(chain({ error: { message: "temporary" } }));
  await expect(call(respondFriend, { fid: "friend", action: "remove" })).rejects.toThrow("friend_remove_failed");
});

it("does not clear the avatar marker when photo removal fails", async () => {
  mocks.db.storage.from.mockReturnValue({ remove: async () => ({ error: { message: "temporary" } }) });
  await expect(call(saveProfilePhoto, { jpeg: null })).rejects.toThrow("photo_delete_failed");
  expect(mocks.db.from).not.toHaveBeenCalled();
});

it("registers new identities against the network quota without their chosen UUID", async () => {
  mocks.db.from.mockReturnValue(chain({ data: null, error: { message: "stop_after_quota" } }));
  await expect(call(registerPlayer, { id: "chosen-id", secret: "test" })).rejects.toThrow();
  expect(mocks.subject).toHaveBeenCalledWith();
  expect(mocks.limit).toHaveBeenCalledWith("register", undefined);
});

it("retries cancelling when pairing commits between the waiting read and delete", async () => {
  const waiting = { id: "game", status: "waiting", host: "me", kind: "quick", white: null, black: null, pgn: "" };
  const active = { ...waiting, status: "active", white: "me", black: "other" };
  const deletion = chain({ data: [], error: null });
  const successful = chain({ data: [{ id: "game" }], error: null });
  mocks.db.from.mockReturnValueOnce(chain({ data: waiting, error: null })).mockReturnValueOnce(deletion)
    .mockReturnValueOnce(chain({ data: active, error: null })).mockReturnValueOnce(successful);
  expect(await call(abandonQuickMatch, { gameId: "game" })).toEqual({ status: "expired" });
  expect(mocks.db.from).toHaveBeenCalledTimes(4);
});

it("keeps a paired game if the first move wins the cancellation race", async () => {
  const waiting = { id: "game", status: "waiting", host: "me", kind: "quick", white: null, black: null, pgn: "" };
  mocks.db.from.mockReturnValueOnce(chain({ data: waiting, error: null })).mockReturnValueOnce(chain({ data: [], error: null }))
    .mockReturnValueOnce(chain({ data: { ...waiting, status: "active", white: "me", black: "other", pgn: "1. e4" }, error: null }));
  expect(await call(abandonQuickMatch, { gameId: "game" })).toEqual({ status: "active" });
  expect(mocks.db.from).toHaveBeenCalledTimes(3);
});
 it("reads rating-ranked lists with played counts from the new service-only routine", async () => {
  const row = { player: "me", name: "Player", avatar: "♞", country: "SE", player_number: 1, score: 1450, played: 4 };
  mocks.db.rpc.mockResolvedValue({ data: [row], error: null });
  mocks.db.from.mockReturnValue(chain({ data: [{ id: "me", rating: 1450 }], error: null }));
  expect(await call(getLeaderboard, { kind: "year", country: null })).toEqual([{ ...row, rating: 1450 }]);
  expect(mocks.db.rpc).toHaveBeenCalledWith("chess_statistics_leaderboard", { p_kind: "year", p_country: null });
});
