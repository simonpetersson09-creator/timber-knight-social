import { getCred, prepareIdentity } from "@/lib/identity";
import { rateComputerGame } from "@/lib/players.functions";
import { reportError } from "./report";

export type PendingRating = { gameId: string; level: "beginner" | "medium" | "hard" | "master"; score: 0 | 0.5 | 1; counts?: boolean };
type RatingResult = Awaited<ReturnType<typeof rateComputerGame>>;

const KEY = "mrbchess.pending-ratings.v1";
const LEGACY_KEY = "chess.pendingRatings";
let owner: string | null = null;
let pending: PendingRating[] = [];
const inFlight = new Map<string, Promise<RatingResult>>();

function validItem(value: unknown): value is PendingRating {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<PendingRating>;
  return typeof v.gameId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.gameId)
    && ["beginner", "medium", "hard", "master"].includes(v.level ?? "") && (v.score === 0 || v.score === 0.5 || v.score === 1)
    && (v.counts === undefined || typeof v.counts === "boolean");
}
function read(): PendingRating[] {
  const id = getCred().id;
  if (owner === id) return pending;
  owner = id;
  pending = [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const record = saved && typeof saved === "object" ? saved as { owner?: unknown; items?: unknown } : null;
    const legacy: unknown = record ? [] : JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]");
    const items = record?.owner === id ? record.items : legacy;
    if (Array.isArray(items)) pending = [...new Map(items.filter(validItem).map((x) => [x.gameId, x])).values()];
    write(pending);
    localStorage.removeItem(LEGACY_KEY);
  } catch { /* unavailable storage: the session queue is still usable */ }
  return pending;
}
function write(list: PendingRating[]) {
  pending = list;
  try { localStorage.setItem(KEY, JSON.stringify({ owner, items: list })); } catch { /* retain every unsent result in memory */ }
}

/** Called only after remote data deletion has succeeded. */
export function clearPendingRatings() {
  pending = [];
  owner = null;
  localStorage.removeItem(KEY);
  localStorage.removeItem(LEGACY_KEY);
}

/** Queues a finished computer game; the server dedupes by game id, so resending is always safe. */
export function queueRating(item: PendingRating) {
  write([...read().filter((x) => x.gameId !== item.gameId), item]);
}

function send(item: PendingRating): Promise<RatingResult> {
  const cred = getCred();
  const key = `${cred.id}:${item.gameId}`;
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = (async () => {
    const r = await rateComputerGame({ data: { ...cred, ...item } });
    // Database/network failures reject and remain queued. A terminal null means
    // this event cannot be rated; do not mutate a newly created player's queue.
    if (owner === cred.id && getCred().id === cred.id) write(pending.filter((x) => x.gameId !== item.gameId));
    return r;
  })().catch((error: unknown) => { if (typeof navigator !== "undefined" && navigator.onLine) reportError("computer_rating_delivery_failed", error); throw error; }).finally(() => { inFlight.delete(key); });
  inFlight.set(key, request);
  return request;
}

/** Sends one game now, leaving it queued if the network is down. */
export async function submitRating(item: PendingRating): Promise<RatingResult | undefined> {
  // A game that ends the moment the app opens must still be queued under the restored identity.
  await prepareIdentity().catch(() => {});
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
    // Native startup must restore Keychain/Keystore before selecting a queue owner.
    await prepareIdentity();
    for (const item of read()) { await send(item); sent = true; }
  } catch { /* retry on next foreground/online */ } finally { flushing = false; }
  return sent;
}
