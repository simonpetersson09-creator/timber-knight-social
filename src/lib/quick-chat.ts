export const QUICK_CHAT_MS = 3500;

/** Expiry follows when the message was sent, not when its history was fetched. */
export function quickChatRemaining(createdAt: string | number, now = Date.now()): number {
  const sent = typeof createdAt === "number" ? createdAt : Date.parse(createdAt);
  if (!Number.isFinite(sent)) return 0;
  return Math.max(0, Math.min(QUICK_CHAT_MS, sent + QUICK_CHAT_MS - now));
}