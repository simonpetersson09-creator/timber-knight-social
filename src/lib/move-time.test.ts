import { describe, expect, it } from "vitest";
import { moveTimeLeft } from "./move-time";

describe("online card move deadline", () => {
  const now = Date.UTC(2026, 11, 1, 14, 17);
  const after = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
  it("shows the existing 48-hour move allowance", () => {
    expect(moveTimeLeft(after(48 * 60), now)).toEqual({ hours: 48, minutes: 0, expired: false });
  });
  it("uses the actual deadline, not a fresh allowance on returning home", () => {
    expect(moveTimeLeft(after(24 * 60 + 15), now)).toEqual({ hours: 24, minutes: 15, expired: false });
  });
  it("does not show expired before the last minute is over", () => {
    expect(moveTimeLeft(new Date(now + 1000).toISOString(), now)).toEqual({ hours: 0, minutes: 1, expired: false });
    expect(moveTimeLeft(after(0), now)).toEqual({ hours: 0, minutes: 0, expired: true });
  });
  it("does not invent time for an invalid deadline", () => {
    expect(moveTimeLeft("invalid", now)).toBeNull();
  });
});