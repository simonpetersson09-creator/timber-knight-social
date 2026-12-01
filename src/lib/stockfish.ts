import { Chess } from "chess.js";
import wasm from "@/assets/stockfish-wasm.asset.json";
import { bestMove, type Level } from "./engine";
import { reportError } from "./report";

/** UCI settings per level. Beginner stays on the light local engine (see engine.ts). */
export const SF_CFG: Partial<Record<Level, { options: Record<string, string | number>; movetime: number; depth?: number }>> = {
  medium: { options: { "Skill Level": 20, UCI_LimitStrength: "true", UCI_Elo: 1400 }, movetime: 900 },
  hard: { options: { "Skill Level": 20, UCI_LimitStrength: "true", UCI_Elo: 1900 }, movetime: 650 },
  expert: { options: { "Skill Level": 17, UCI_LimitStrength: "false" }, movetime: 1200 },
  master: { options: { "Skill Level": 20, UCI_LimitStrength: "false" }, movetime: 15000, depth: 20 },
};

let worker: Worker | null = null;
let ready: Promise<Worker> | null = null;

function discard(w: Worker) {
  w.onmessage = null;
  w.onerror = null;
  w.terminate();
  if (worker === w) worker = null;
  ready = null;
}

function boot(): Promise<Worker> {
  if (ready) return ready;
  const promise = new Promise<Worker>((resolve, reject) => {
    const w = new Worker(`/engine/stockfish.js#${encodeURIComponent(location.origin + wasm.url)}`);
    let settled = false;
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      discard(w);
      reportError("computer_engine_boot_failed", reason);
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
export function preloadStockfish() { if (typeof Worker !== "undefined") boot().catch(() => {}); }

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
  if (level === "beginner") {
    const move = bestMove(game.fen(), level);
    return move ? { from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) } : null;
  }
  const uci = await stockfishMove(game, level);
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
      w.onmessage = (event) => {
        const line = String(event.data);
        if (!line.startsWith("bestmove")) return;
        const move = line.split(" ")[1];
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
