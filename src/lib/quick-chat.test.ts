import { describe, expect, it } from "vitest";
import { QUICK_CHAT_MS, quickChatRemaining } from "./quick-chat";

describe("quick chat expiry", () => {
  const sent = Date.parse("2026-12-19T21:00:00Z");
  it("does not replay old messages when reopening the game", () => {
    expect(quickChatRemaining(sent, sent + 60_000)).toBe(0);
  });
  it("shows fresh messages only for their remaining lifetime", () => {
    expect(quickChatRemaining("2026-12-19T21:00:00Z", sent + 1000)).toBe(2500);
    expect(quickChatRemaining(sent, sent + QUICK_CHAT_MS)).toBe(0);
  });
  it("expires an already displayed message after time in the background", () => {
    expect(quickChatRemaining(sent, sent)).toBe(QUICK_CHAT_MS);
    expect(quickChatRemaining(sent, sent + 10_000)).toBe(0);
  });
  it("rejects invalid timestamps and caps clock skew", () => {
    expect(quickChatRemaining("invalid", sent)).toBe(0);
    expect(quickChatRemaining(sent + 1000, sent)).toBe(QUICK_CHAT_MS);
  });
});