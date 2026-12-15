import { describe, expect, it } from "vitest";
import { PUSH_OFFER_PAUSE_MS, allowsNotification, shouldOfferPush } from "./notification-preferences";
const prefs = { notify: true, notify_turn: true, notify_reminders: true, notify_play: true };
describe("independent notification choices", () => {
  it("turn notifications can be disabled without disabling invites", () => {
    expect(allowsNotification("pushTurn", { ...prefs, notify_turn: false })).toBe(false);
    expect(allowsNotification("pushInvite", { ...prefs, notify_turn: false })).toBe(true);
  });
  it("move reminders follow their own choice", () => expect(allowsNotification("pushRemindMove", { ...prefs, notify_reminders: false })).toBe(false));
  it("play reminders follow their own choice", () => expect(allowsNotification("pushPlayReminder", { ...prefs, notify_play: false })).toBe(false));
  it("master switch disables all notifications", () => expect(allowsNotification("pushInvite", { ...prefs, notify: false })).toBe(false));
});
describe("own notification question", () => {
  const now = 1_800_000_000_000;
  it("waits for the first finished game", () => {
    expect(shouldOfferPush("prompt", 0, 0, now)).toBe(false);
    expect(shouldOfferPush("prompt", 1, 0, now)).toBe(true);
  });
  it("is never shown once the phone has an answer or cannot ask", () => {
    for (const state of ["granted", "denied", "unsupported"] as const) expect(shouldOfferPush(state, 5, 0, now)).toBe(false);
  });
  it("returns a week after Not now", () => {
    expect(shouldOfferPush("prompt", 3, now - PUSH_OFFER_PAUSE_MS + 1, now)).toBe(false);
    expect(shouldOfferPush("prompt", 3, now - PUSH_OFFER_PAUSE_MS, now)).toBe(true);
  });
  it("friend requests follow the master switch only", () => {
    expect(allowsNotification("pushFriendRequest", { ...prefs, notify_turn: false, notify_reminders: false, notify_play: false })).toBe(true);
    expect(allowsNotification("pushFriendRequest", { ...prefs, notify: false })).toBe(false);
  });
});
