// Glicko-1 single-game update. Mirrors public.chess_glicko in the database (server is authoritative).
import type { Level } from "./engine";

export const START_RATING = 1500;
export const PROVISIONAL_GAMES = 10;
export const START_RD = 150;

/** What "Nollställ statistik" changes on the server: only the parts the player ticked. Match history is always kept. */
export function serverResetPatch(choice: { rating: boolean; month: boolean }, now: Date) {
  return {
    ...(choice.rating ? { rating: START_RATING, rating_rd: START_RD, rated_games: 0 } : {}),
    ...(choice.month ? { month_stats_since: now.toISOString() } : {}),
  };
}
/** Fixed opponent ratings for the computer levels (calibrated Stockfish settings). */
export const COMPUTER_RATINGS: Record<Level, number> = { beginner: 1100, medium: 1650, hard: 1900, master: 2500 } as Record<Level, number>;

export const MAX_RATING_CHANGE = 100;

export function glicko(r: number, rd: number, oppR: number, oppRd: number, score: number) {
  const q = Math.log(10) / 400;
  const g = 1 / Math.sqrt(1 + (3 * q * q * oppRd * oppRd) / (Math.PI * Math.PI));
  const e = 1 / (1 + 10 ** ((-g * (r - oppR)) / 400));
  const denom = 1 / (rd * rd) + q * q * g * g * e * (1 - e);
  return { r: Math.max(100, r + Math.max(-MAX_RATING_CHANGE, Math.min(MAX_RATING_CHANGE, (q / denom) * g * (score - e)))), rd: Math.max(60, Math.sqrt(1 / denom)) };
}

export function formatRating(rating: number | null | undefined, games: number | null | undefined): string {
  void games;
  return `${Math.round(rating ?? START_RATING)}`;
}

export const formatDelta = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "±0");

/** Rating deviation grows with inactivity (Glicko-1 step 1) so long-idle ratings can move again; mirrors public.chess_rd_aged. */
export function agedRd(rd: number, daysIdle: number) {
  return Math.min(150, Math.sqrt(rd * rd + 326 * Math.max(0, daysIdle)));
}
