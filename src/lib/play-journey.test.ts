import { describe, expect, it } from "vitest";
import { compactActions, createPlayJourney, playScreenForPath, safePlayAction } from "./play-journey";

function setup() {
  let time = 1000;
  const events: { name: string; data: Record<string, unknown> }[] = [];
  const journey = createPlayJourney((name, data) => events.push({ name, data }), () => time);
  return { events, journey, tick: (ms: number) => { time += ms; } };
}

describe("play journey", () => {
  it("never records admin or legal pages", () => {
    expect(playScreenForPath("/admin")).toBeUndefined();
    expect(playScreenForPath("/legal")).toBeUndefined();
    expect(playScreenForPath("/match")).toBe("online_game");
    expect(playScreenForPath("/friends/")).toBe("friends");
  });

  it("accepts only short code tags as actions", () => {
    expect(safePlayAction("resign")).toBe("resign");
    expect(safePlayAction("Simon P")).toBeUndefined();
    expect(safePlayAction("a".repeat(40))).toBeUndefined();
    expect(safePlayAction(null)).toBeUndefined();
  });

  it("collapses repeated actions and keeps their order", () => {
    expect(compactActions(["board", "board", "board", "resign", "board"])).toEqual(["board*3", "resign", "board"]);
  });

  it("summarises a screen when the player leaves it", () => {
    const { events, journey, tick } = setup();
    journey.screen("home");
    tick(400);
    journey.action("quick_toggle");
    journey.action("start_quick");
    tick(600);
    journey.screen("online_game");
    expect(events.map((event) => event.name)).toEqual(["screen_viewed", "first_action", "screen_left", "screen_viewed"]);
    expect(events[1]?.data).toEqual({ screen: "home", action: "quick_toggle", ms: 400 });
    expect(events[2]?.data).toEqual({ screen: "home", ms: 1000, actionCount: 2, actions: ["quick_toggle", "start_quick"] });
    expect(events[3]?.data).toEqual({ screen: "online_game", from: "home" });
  });

  it("reports backgrounding once and starts a fresh visit on resume", () => {
    const { events, journey, tick } = setup();
    journey.screen("local_game");
    journey.action("board");
    tick(5000);
    journey.hide("background");
    journey.hide("pagehide");
    journey.action("board");
    tick(60_000);
    journey.resume();
    journey.action("resign");
    const names = events.map((event) => event.name);
    expect(names).toEqual(["screen_viewed", "first_action", "app_backgrounded", "app_resumed", "first_action"]);
    expect(events[2]?.data).toMatchObject({ screen: "local_game", reason: "background", ms: 5000, actionCount: 1, lastAction: "board" });
    expect(events[3]?.data).toEqual({ screen: "local_game", awayMs: 60_000 });
  });

  it("stays silent on screens that are not recorded", () => {
    const { events, journey } = setup();
    journey.screen(undefined);
    journey.action("board");
    journey.hide("background");
    expect(events).toEqual([]);
  });
});
