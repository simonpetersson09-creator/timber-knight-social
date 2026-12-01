import { expect, it, vi } from "vitest";
import { createOnceTask } from "./once-task";

it("creates just one game when the same start effect runs twice", async () => {
  const once = createOnceTask<string>();
  const createGame = vi.fn(async () => "one-game");
  const first = once(createGame);
  const replay = once(createGame);
  expect(replay).toBe(first);
  expect(await Promise.all([first, replay])).toEqual(["one-game", "one-game"]);
  expect(createGame).toHaveBeenCalledTimes(1);
  expect(await once(createGame)).toBe("one-game");
  expect(createGame).toHaveBeenCalledTimes(1);
});

it("allows a separate create-game action to create its own game", async () => {
  const createGame = vi.fn(async () => "new-game");
  await createOnceTask<string>()(createGame);
  await createOnceTask<string>()(createGame);
  expect(createGame).toHaveBeenCalledTimes(2);
});