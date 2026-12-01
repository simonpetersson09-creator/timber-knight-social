import { getCred } from "@/lib/identity";
import { rateComputerGame } from "@/lib/players.functions";

export type PendingRating = { gameId: string; level: "beginner" | "medium" | "hard" | "master"; score: 0 | 0.5 | 1 };
type RatingResult = Awaited<ReturnType<typeof rateComputerGame>>;

const KEY = "chess.pendingRatings";
const MAX = 30;

function read(): PendingRating[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? (v as PendingRating[]).filter((x) => x && typeof x.gameId === "string") : [];
  } catch { return []; }
}
function write(list: PendingRating[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch { /* storage full: keep in memory only */ }
}

/** Queues a finished computer game; the server dedupes by game id, so resending is always safe. */
export function queueRating(item: PendingRating) {
  write([...read().filter((x) => x.gameId !== item.gameId), item]);
}

async function send(item: PendingRating): Promise<RatingResult> {
  const r = await rateComputerGame({ data: { ...getCred(), ...item } });
  write(read().filter((x) => x.gameId !== item.gameId)); // any server answer is final; only failures to reach it stay queued
  return r;
}

/** Sends one game now, leaving it queued if the network is down. */
export async function submitRating(item: PendingRating): Promise<RatingResult | undefined> {
  queueRating(item);
  try { return await send(item); } catch { return undefined; }
}

let flushing = false;
/** Delivers results saved while offline, oldest first, stopping at the first network failure. */
export async function flushPendingRatings(): Promise<boolean> {
  if (flushing) return false;
  flushing = true;
  let sent = false;
  try {
    for (const item of read()) { await send(item); sent = true; }
  } catch { /* retry on next foreground/online */ } finally { flushing = false; }
  return sent;
}
