import { Chess } from "chess.js";
import wasm from "@/assets/stockfish-wasm.asset.json";
import { bestMove, type Level } from "./engine";
import { reportError } from "./report";

/**
 * UCI settings per level. Beginner and Medium search several candidate lines (MultiPV)
 * at full strength and pick among the near-best ones, so they make human-sized
 * inaccuracies but never deliberate blunders. `maxLoss` is in centipawns.
 */
export const SF_CFG: Partial<Record<Level, { options: Record<string, string | number>; movetime: number; depth?: number; pick?: { maxLoss: number; spread: number } }>> = {
  beginner: { options: { "Skill Level": 20, UCI_LimitStrength: "false", MultiPV: 6 }, movetime: 400, depth: 5, pick: { maxLoss: 170, spread: 70 } },
  medium: { options: { "Skill Level": 20, UCI_LimitStrength: "false", MultiPV: 4 }, movetime: 800, depth: 10, pick: { maxLoss: 60, spread: 25 } },
  hard: { options: { "Skill Level": 20, UCI_LimitStrength: "true", UCI_Elo: 1900, MultiPV: 1 }, movetime: 650 },
  expert: { options: { "Skill Level": 17, UCI_LimitStrength: "false", MultiPV: 1 }, movetime: 1200 },
  master: { options: { "Skill Level": 20, UCI_LimitStrength: "false", MultiPV: 1 }, movetime: 15000, depth: 20 },
};

export type Candidate = { move: string; cp: number };

/**
 * Choose among engine candidates: never a move losing more than maxLoss versus the best,
 * a forced mate is always taken, and better moves are exponentially more likely.
 */
export function pickCandidate(cands: Candidate[], maxLoss: number, spread: number, rand: () => number = Math.random): string | null {
  if (!cands.length) return null;
  const best = Math.max(...cands.map((c) => c.cp));
  if (best >= 50000) return cands.find((c) => c.cp === best)!.move;
  const ok = cands.filter((c) => best - c.cp <= maxLoss);
  const weights = ok.map((c) => Math.exp(-(best - c.cp) / spread));
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ok.length; i++) { r -= weights[i]!; if (r <= 0) return ok[i]!.move; }
  return ok[ok.length - 1]!.move;
}

/** Parse a UCI "info ... multipv N score cp|mate X ... pv MOVE" line. */
export function parseInfo(line: string): { idx: number; cand: Candidate } | null {
  const m = /\bmultipv (\d+)\b.*?\bscore (cp|mate) (-?\d+)\b.*?\bpv (\S+)/.exec(line);
  if (!m || / (lower|upper)bound/.test(line)) return null;
  const v = Number(m[3]);
  const cp = m[2] === "mate" ? (v > 0 ? 100000 - v : -100000 - v) : v;
  return { idx: Number(m[1]), cand: { move: m[4]!, cp } };
}

let worker: Worker | null = null;
let ready: Promise<Worker> | null = null;

/** Set once the device proves it cannot run the engine; it never recovers within a session. */
let unsupported = false;
/** Start failures already reported for the current game, so retries per move do not flood the log. */
const reportedBootFailures = new Set<string>();

/** The engine is WebAssembly-only; some devices (e.g. iOS Lockdown Mode) remove it entirely. */
export function engineSupported(): boolean {
  return !unsupported && typeof Worker !== "undefined" && typeof WebAssembly === "object";
}

function bootFailureText(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  if (typeof reason === "string") return reason;
  const message = (reason as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message : "stockfish unavailable";
}

function reportBootFailure(name: string, reason: unknown) {
  const key = `${name}:${bootFailureText(reason)}`;
  if (reportedBootFailures.has(key)) return;
  reportedBootFailures.add(key);
  reportError(name, reason);
}

function discard(w: Worker) {
  w.onmessage = null;
  w.onerror = null;
  w.terminate();
  if (worker === w) worker = null;
  ready = null;
}

function boot(): Promise<Worker> {
  if (ready) return ready;
  if (!engineSupported()) {
    unsupported = true;
    reportBootFailure("computer_engine_unsupported", "WebAssembly unavailable");
    return Promise.reject(new Error("stockfish unsupported"));
  }
  const promise = new Promise<Worker>((resolve, reject) => {
    const w = new Worker(`/engine/stockfish.js#${encodeURIComponent(location.origin + wasm.url)}`);
    let settled = false;
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      discard(w);
      // Handled here; stops the same worker error surfacing again as an uncaught app error.
      (reason as { preventDefault?: () => void } | null)?.preventDefault?.();
      if (/WebAssembly/i.test(bootFailureText(reason))) unsupported = true;
      reportBootFailure("computer_engine_boot_failed", reason);
      reject(reason instanceof Error ? reason : new Error("stockfish unavailable"));
    };
    const timer = setTimeout(() => fail(new Error("stockfish timeout")), 15000);
    w.onerror = fail;
    w.onmessage = (event) => {
      if (event.data !== "readyok" || settled) return;
      settled = true;
      clearTimeout(timer);
      worker = w;
      resolve(w);
    };
    try {
      w.postMessage("uci");
      w.postMessage("setoption name Hash value 32");
      w.postMessage("isready");
    } catch (error) { fail(error); }
  });
  ready = promise;
  promise.catch(() => { if (ready === promise) ready = null; });
  return promise;
}

/** Warm the engine early so the first computer move isn't delayed. */
export function preloadStockfish() {
  reportedBootFailures.clear();
  if (typeof Worker !== "undefined") boot().catch(() => {});
}

let queue: Promise<unknown> = Promise.resolve();
let generation = 0;
let activeCancel: (() => void) | null = null;

/** Abort active and queued searches when the game route is no longer active. */
export function cancelStockfish() {
  generation++;
  activeCancel?.();
  activeCancel = null;
}

/** Preserve the initial position and every ply, including repeated positions. */
export function stockfishPosition(game: Chess): string {
  const moves = game.history({ verbose: true });
  const initial = moves[0]?.before ?? game.fen();
  const base = initial === new Chess().fen() ? "startpos" : `fen ${initial}`;
  return `position ${base}${moves.length ? ` moves ${moves.map((m) => m.from + m.to + (m.promotion ?? "")).join(" ")}` : ""}`;
}

/** A failed rated engine must never silently substitute a weaker opponent. */
export async function computerMove(game: Chess, level: Level): Promise<{ from: string; to: string; promotion?: string } | null> {
  const local = () => {
    const move = bestMove(game.fen(), level);
    return move ? { from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) } : null;
  };
  // Beginner is unrated-strength-sensitive enough to fall back to the safe local engine.
  if (level === "beginner" && !engineSupported()) return local();
  const uci = await stockfishMove(game, level);
  if (!uci && level === "beginner") return local();
  if (!uci) return null;
  const move = { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) };
  try { new Chess(game.fen()).move(move); } catch {
    reportError("computer_engine_invalid_move", `level=${level}`);
    return null;
  }
  return move;
}

/** Best move in UCI form, or null after a fully cleaned-up engine failure/timeout. */
export function stockfishMove(position: string | Chess, level: Level): Promise<string | null> {
  const cfg = SF_CFG[level];
  if (!cfg) return Promise.resolve(null);
  if (typeof Worker === "undefined") {
    reportError("computer_engine_unavailable", `level=${level}`);
    return Promise.resolve(null);
  }
  const command = typeof position === "string" ? `position fen ${position}` : stockfishPosition(position);
  const requestGeneration = generation;
  const attempt = async () => {
    if (requestGeneration !== generation) return null;
    const w = await boot();
    if (requestGeneration !== generation) return null;
    return new Promise<string | null>((resolve) => {
      let settled = false;
      const finish = (move: string | null, dispose = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        w.onmessage = null;
        w.onerror = null;
        if (activeCancel === cancel) activeCancel = null;
        if (dispose) discard(w);
        resolve(move);
      };
      const fail = (reason: unknown) => {
        reportError("computer_engine_search_failed", `level=${level}; ${reason instanceof Error ? reason.message : "worker error"}`);
        finish(null, true);
      };
      const cancel = () => finish(null, true);
      const timer = setTimeout(() => fail(new Error("search timeout")), cfg.movetime + 4000);
      activeCancel = cancel;
      w.onerror = fail;
      const cands = new Map<number, Candidate>();
      w.onmessage = (event) => {
        const line = String(event.data);
        if (cfg.pick && line.startsWith("info")) {
          const info = parseInfo(line);
          if (info) cands.set(info.idx, info.cand);
          return;
        }
        if (!line.startsWith("bestmove")) return;
        const engineBest = line.split(" ")[1];
        const move = cfg.pick && engineBest && engineBest !== "(none)" ? (pickCandidate([...cands.values()], cfg.pick.maxLoss, cfg.pick.spread) ?? engineBest) : engineBest;
        if (!move || move === "(none)") reportError("computer_engine_no_move", `level=${level}`);
        finish(move && move !== "(none)" ? move : null, !move || move === "(none)");
      };
      try {
        for (const [key, value] of Object.entries(cfg.options)) w.postMessage(`setoption name ${key} value ${value}`);
        w.postMessage("ucinewgame");
        w.postMessage(command);
        w.postMessage(cfg.depth ? `go depth ${cfg.depth} movetime ${cfg.movetime}` : `go movetime ${cfg.movetime}`);
      } catch (error) { fail(error); }
    });
  };
  // Retry the same position once on a fresh worker, never retry intentional exits.
  // Keep both attempts in the queue so another search cannot change engine options.
  const run = queue.then(async () => {
    for (let tries = 0; tries < 2; tries++) {
      if (requestGeneration !== generation) return null;
      if (tries > 0 && unsupported) return null;
      try {
        const move = await attempt();
        if (requestGeneration !== generation) return null;
        if (move) return move;
      } catch {
        // boot() already disposes and reports initialization errors.
      }
    }
    return null;
  });
  queue = run;
  return run;
}
