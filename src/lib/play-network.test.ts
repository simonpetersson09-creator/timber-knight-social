import { expect, it } from "vitest";
import { createNetworkWatch } from "./play-network";

function setup() {
  let time = 0;
  const events: { name: string; data: Record<string, unknown> }[] = [];
  const watch = createNetworkWatch("game-1", (name, data) => events.push({ name, data }), () => time);
  return { events, watch, tick: (ms: number) => { time += ms; } };
}
const ok = { offline: false, slow: false, finished: false };

it("reports one issue and its recovery with the duration", () => {
  const { events, watch, tick } = setup();
  watch.update(ok);
  watch.update({ ...ok, offline: true });
  watch.update({ ...ok, offline: true, slow: true });
  tick(4000);
  watch.update(ok);
  expect(events.map((event) => event.name)).toEqual(["online_network_issue", "online_network_recovered"]);
  expect(events[0]?.data).toMatchObject({ game: "game-1", reason: "offline", causeConfirmed: false });
  expect(events[1]?.data).toMatchObject({ issueMs: 4000 });
});

it("reports leaving only during a problem in an unfinished game", () => {
  const { events, watch } = setup();
  watch.update(ok);
  watch.exit("screen_left");
  expect(events).toEqual([]);
  watch.update({ ...ok, slow: true });
  watch.exit("background");
  watch.exit("screen_left");
  expect(events.map((event) => event.name)).toEqual(["online_network_issue", "online_network_exit"]);
  expect(events[1]?.data).toMatchObject({ reason: "background", slow: true });
});

it("does not blame the connection once the game is over", () => {
  const { events, watch } = setup();
  watch.update({ offline: true, slow: false, finished: true });
  watch.exit("screen_left");
  expect(events.map((event) => event.name)).toEqual(["online_network_issue"]);
});
