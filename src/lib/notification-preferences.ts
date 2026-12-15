export function allowsNotification(key: string, prefs: { notify: boolean; notify_turn: boolean; notify_reminders: boolean; notify_play: boolean }) {
  if (!prefs.notify) return false;
  if (key === "pushTurn") return prefs.notify_turn;
  if (key === "pushRemindMove") return prefs.notify_reminders;
  if (key === "pushPlayReminder") return prefs.notify_play;
  return true;
}

export type PushState = "granted" | "denied" | "prompt" | "unsupported";
/** "Not now" pauses our own question for a week; the phone's question is never spent on it. */
export const PUSH_OFFER_PAUSE_MS = 7 * 24 * 60 * 60 * 1000;
/** Our own question comes after the first finished game, only while the phone can still ask. */
export function shouldOfferPush(state: PushState, finished: number, laterAt: number, now: number) {
  return state === "prompt" && finished >= 1 && (!laterAt || now - laterAt >= PUSH_OFFER_PAUSE_MS);
}
