import { describe, expect, it } from "vitest";
import { agedRd, COMPUTER_RATINGS, formatDelta, formatRating, glicko, serverResetPatch } from "./rating";

describe("rating", () => {
  it("new players start at 1500 and rating shows without question mark", () => {
    expect(formatRating(undefined, 0)).toBe("1500");
    expect(formatRating(1612.4, 1)).toBe("1612");
  });
  it("a win raises and a loss lowers the rating", () => {
    expect(glicko(1500, 350, 1500, 350, 1).r).toBeGreaterThan(1500);
    expect(glicko(1500, 350, 1500, 350, 0).r).toBeLessThan(1500);
    expect(Math.round(glicko(1500, 350, 1500, 350, 0.5).r)).toBe(1500);
  });
  it("new players move fast, established players slowly", () => {
    const fresh = glicko(1500, 350, 1500, 350, 1).r - 1500;
    const settled = glicko(1500, 60, 1500, 60, 1).r - 1500;
    expect(fresh).toBeGreaterThan(50);
    expect(settled).toBeLessThan(15);
  });
  it("uncertainty shrinks after each game", () => {
    expect(glicko(1500, 350, 1500, 350, 1).rd).toBeLessThan(350);
  });
  it("beating a stronger computer level gives more", () => {
    const vsHard = glicko(1500, 100, COMPUTER_RATINGS.hard, 50, 1).r;
    const vsBeginner = glicko(1500, 100, COMPUTER_RATINGS.beginner, 50, 1).r;
    expect(vsHard).toBeGreaterThan(vsBeginner);
  });
  it("formats changes", () => {
    expect(formatDelta(12)).toBe("+12");
    expect(formatDelta(-7)).toBe("−7");
    expect(formatDelta(0)).toBe("±0");
  });
});

it("rating changes at most 100 per game", () => {
  expect(glicko(1500, 350, 800, 50, 0).r).toBeCloseTo(1400);
  expect(glicko(1500, 350, 2500, 50, 1).r).toBeCloseTo(1600);
});

it("uncertainty grows back after inactivity, capped at start level", () => {
  expect(agedRd(60, 0)).toBe(60);
  expect(agedRd(60, 30)).toBeGreaterThan(110);
  expect(agedRd(60, 400)).toBe(150);
});

test("new player losing to an equal opponent drops clearly less than 100", () => {
  const d = glicko(1500, 150, 1500, 50, 0).r - 1500;
  expect(d).toBeLessThan(-20);
  expect(d).toBeGreaterThan(-70);
});

describe("choosing what to reset", () => {
  const now = new Date("2026-12-17T21:00:00.000Z");
  it("never resets rating even when a legacy app requests it", () => {
    expect(serverResetPatch({ rating: true, month: false }, now)).toEqual({});
  });
  it("restarts only this month's activity from now", () => {
    expect(serverResetPatch({ rating: false, month: true }, now)).toEqual({ month_stats_since: "2026-12-17T21:00:00.000Z" });
  });
  it("changes nothing on the server when neither is chosen", () => {
    expect(serverResetPatch({ rating: false, month: false }, now)).toEqual({});
  });
  it("resets the month without resetting rating when both legacy flags are set", () => {
    expect(serverResetPatch({ rating: true, month: true }, now)).toEqual({ month_stats_since: "2026-12-17T21:00:00.000Z" });
  });
  it("does not require a rating choice from updated apps", () => {
    expect(serverResetPatch({ month: true }, now)).toEqual({ month_stats_since: "2026-12-17T21:00:00.000Z" });
  });
});
