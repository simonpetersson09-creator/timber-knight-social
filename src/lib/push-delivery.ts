/** Provider responses that prove the attempted registration token is stale. */
export function shouldInvalidatePushToken(status: number): boolean {
  return status === 400 || status === 404;
}

/** Only transient provider failures are retried; other 4xx responses are terminal. */
export function shouldRetryPush(status: number | null): boolean {
  return status === null || status === 429 || status >= 500;
}

/** Bounded exponential backoff, starting at 30 seconds and capped at one hour. */
export function pushRetrySeconds(attempt: number): number {
  return Math.min(3600, 30 * 2 ** Math.max(0, attempt - 1));
}

/** A stale response may clear only the exact token that was attempted. */
export function canClearPushToken(currentToken: string | null, attemptedToken: string): boolean {
  return currentToken === attemptedToken;
}

/** The open app checks in at least once a minute, so a newer check-in means the player is looking at it. */
export const ACTIVE_IN_APP_MS = 90_000;
/** How long a notification waits before the next look at whether the player has left the app. */
export const ACTIVE_DEFER_SECONDS = 120;
export function activeInApp(lastSeen: string | null, now: number): boolean {
  if (!lastSeen) return false;
  const seen = new Date(lastSeen).getTime();
  return Number.isFinite(seen) && now - seen < ACTIVE_IN_APP_MS;
}
