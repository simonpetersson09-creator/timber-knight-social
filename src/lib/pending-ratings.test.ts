import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn(), owner: "owner-a" }));
vi.mock("./identity", () => ({ getCred: () => ({ id: mocks.owner, secret: "test-only" }), prepareIdentity: async () => {} }));
vi.mock("./players.functions", () => ({ rateComputerGame: mocks.send }));
const item = (n: number) => ({ gameId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, level: "medium" as const, score: 1 as const });
const result = { rating: 1510, delta: 10, games: 1 };

beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks(); localStorage.clear(); mocks.owner = "owner-a";
  mocks.send.mockResolvedValue(result);
});

it("retains a failed rating and delivers it on the next retry", async () => {
  const queue = await import("./pending-ratings");
  mocks.send.mockRejectedValueOnce(new Error("computer_rating_failed"));
  expect(await queue.submitRating(item(1))).toBeUndefined();
  expect(await queue.flushPendingRatings()).toBe(true);
  expect(mocks.send).toHaveBeenCalledTimes(2);
  expect(await queue.flushPendingRatings()).toBe(false);
});
it("retains a resignation's statistics exclusion through offline retry", async () => {
  const queue = await import("./pending-ratings");
  mocks.send.mockRejectedValueOnce(new Error("offline"));
  await queue.submitRating({ ...item(1), score: 0, counts: false });
  await queue.flushPendingRatings();
  expect(mocks.send).toHaveBeenLastCalledWith({ data: { id: "owner-a", secret: "test-only", ...item(1), score: 0, counts: false } });
});

it("keeps all 31 offline results instead of dropping the oldest", async () => {
  const queue = await import("./pending-ratings");
  mocks.send.mockRejectedValue(new Error("offline"));
  for (let n = 1; n <= 31; n++) await queue.submitRating(item(n));
  mocks.send.mockClear().mockResolvedValue(result);
  expect(await queue.flushPendingRatings()).toBe(true);
  expect(mocks.send).toHaveBeenCalledTimes(31);
  expect(mocks.send.mock.calls[0]?.[0].data.gameId).toBe(item(1).gameId);
});

it("retains the queue in memory when storage writes fail", async () => {
  const queue = await import("./pending-ratings");
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  try {
    mocks.send.mockRejectedValueOnce(new Error("offline"));
    await queue.submitRating(item(1));
    expect(await queue.flushPendingRatings()).toBe(true);
    expect(mocks.send).toHaveBeenCalledTimes(2);
  } finally { spy.mockRestore(); }
});

it("restores queued results after reload and migrates the old key", async () => {
  localStorage.setItem("chess.pendingRatings", JSON.stringify([item(1)]));
  let queue = await import("./pending-ratings");
  mocks.send.mockRejectedValueOnce(new Error("offline"));
  expect(await queue.flushPendingRatings()).toBe(false);
  expect(localStorage.getItem("chess.pendingRatings")).toBeNull();
  vi.resetModules(); queue = await import("./pending-ratings");
  expect(await queue.flushPendingRatings()).toBe(true);
  expect(mocks.send).toHaveBeenCalledTimes(2);
});

it("isolates identities and erases both current and legacy rating queues", async () => {
  const queue = await import("./pending-ratings");
  queue.queueRating(item(1));
  mocks.owner = "owner-b";
  expect(await queue.flushPendingRatings()).toBe(false);
  expect(mocks.send).not.toHaveBeenCalled();
  queue.queueRating(item(2));
  localStorage.setItem("chess.pendingRatings", JSON.stringify([item(3)]));
  queue.clearPendingRatings();
  expect(await queue.flushPendingRatings()).toBe(false);
  expect(localStorage.getItem("chess.pendingRatings")).toBeNull();
});

it("shares one delivery when submission and foreground flush overlap", async () => {
  const queue = await import("./pending-ratings");
  let resolve: ((value: typeof result) => void) | undefined;
  mocks.send.mockImplementation(() => new Promise((done) => { resolve = done; }));
  const submitting = queue.submitRating(item(1));
  const flushing = queue.flushPendingRatings();
  await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1)); // both wait for the restored identity first
  if (!resolve) throw new Error("Expected pending request");
  resolve(result);
  await Promise.all([submitting, flushing]);
  expect(await queue.flushPendingRatings()).toBe(false);
});

it("discards malformed legacy entries without blocking valid ratings", async () => {
  localStorage.setItem("chess.pendingRatings", JSON.stringify([{ ...item(1), score: 8 }, { ...item(2), level: "bad" }, { gameId: "bad" }, item(3)]));
  const queue = await import("./pending-ratings");
  expect(await queue.flushPendingRatings()).toBe(true);
  expect(mocks.send).toHaveBeenCalledTimes(1);
  expect(mocks.send.mock.calls[0]?.[0].data.gameId).toBe(item(3).gameId);
});