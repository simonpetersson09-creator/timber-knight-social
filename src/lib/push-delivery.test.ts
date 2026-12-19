import { describe, expect, it } from "vitest";
import { anonDigits } from "./profile";
import { ACTIVE_IN_APP_MS, activeInApp, dropsWhenActive, pushText, pushSenderName, canClearPushToken, pushRetrySeconds, shouldInvalidatePushToken, shouldRetryPush } from "./push-delivery";

describe("push delivery rules", () => {
  it("invalidates only provider-confirmed stale tokens", () => {
    expect(shouldInvalidatePushToken(400)).toBe(true);
    expect(shouldInvalidatePushToken(404)).toBe(true);
    expect(shouldInvalidatePushToken(401)).toBe(false);
    expect(shouldInvalidatePushToken(500)).toBe(false);
  });

  it("retries network, throttling and server failures but not other client failures", () => {
    expect(shouldRetryPush(null)).toBe(true);
    expect(shouldRetryPush(429)).toBe(true);
    expect(shouldRetryPush(503)).toBe(true);
    expect(shouldRetryPush(403)).toBe(false);
  });

  it("uses bounded exponential retry delays", () => {
    expect(pushRetrySeconds(1)).toBe(30);
    expect(pushRetrySeconds(2)).toBe(60);
    expect(pushRetrySeconds(8)).toBe(3600);
  });

  it("never clears a newer token because an older delivery failed", () => {
    expect(canClearPushToken("new-token", "old-token")).toBe(false);
    expect(canClearPushToken("old-token", "old-token")).toBe(true);
    expect(canClearPushToken(null, "old-token")).toBe(false);
  });
});

describe("no notifications while the player is in the app", () => {
  const now = Date.parse("2026-12-15T21:00:00Z");
  it("holds a notification for a player who just checked in", () => expect(activeInApp(new Date(now - 30_000).toISOString(), now)).toBe(true));
  it("delivers once the app has been closed longer than the check-in window", () => expect(activeInApp(new Date(now - ACTIVE_IN_APP_MS).toISOString(), now)).toBe(false));
  it("delivers to a player never seen or with an unreadable time", () => { expect(activeInApp(null, now)).toBe(false); expect(activeInApp("x", now)).toBe(false); });
});

describe("sender name in notifications", () => {
  it("keeps a chosen player name", () => expect(pushSenderName("Simon P", "Spelare {n}")).toBe("Simon P"));
  it("shows a nameless player as in the app, not as a raw number", () => expect(pushSenderName("#1111", "Spelare {n}")).toBe(`Spelare ${anonDigits(1111)}`));
});

describe("game-end and draw-offer notifications", () => {
  it("never arrive late for a player who saw the event in the open app", () => {
    for (const key of ["pushDrawOffer", "pushGameWon", "pushGameLost", "pushGameDraw"]) expect(dropsWhenActive(key)).toBe(true);
  });
  it("still hold move and invitation notifications until the player has left", () => {
    for (const key of ["pushTurn", "pushInvite", "pushFriendRequest", "pushRemindMove"]) expect(dropsWhenActive(key)).toBe(false);
  });
  it("word a draw offer with the sender's name", () => {
    expect(pushText("pushDrawOffer", { name: "Alva" })).toEqual({ key: "drawOffer", params: { name: "Alva", side: "Alva" } });
    expect(pushText("pushGameWon", { name: "Alva" })).toEqual({ key: "pushGameWon", params: { name: "Alva" } });
  });
});

describe("admin test notifications", () => {
  it("reach only devices marked as test devices", async () => {
    const { canReceiveTestPush } = await import("./push-delivery");
    expect(canReceiveTestPush({ is_test: true })).toBe(true);
    expect(canReceiveTestPush({ is_test: false })).toBe(false);
  });
});
