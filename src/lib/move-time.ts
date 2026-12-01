import { MOVE_LIMIT_MS } from "./online-rules";

/** Presentation only: the server's deadline remains authoritative. */
export function moveTimeLeft(expiresAt: string, now: number) {
  const deadline = Date.parse(expiresAt);
  if (!Number.isFinite(deadline)) return null;
  const remaining = Math.max(0, Math.min(MOVE_LIMIT_MS, deadline - now));
  const totalMinutes = Math.ceil(remaining / 60_000);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60, expired: remaining === 0 };
}