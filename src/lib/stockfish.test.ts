import { describe, it, expect, vi } from "vitest";
import { SF_CFG, computerMove } from "./stockfish";
import * as engine from "./engine";
import { bestMove, LOCAL_LEVEL_CFG } from "./engine";
import { Chess } from "chess.js";
const telemetry = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("./report", () => ({ reportError: telemetry.error }));

describe("computer levels", () => {
  it.each(["medium", "hard", "master"] as const)("%s never falls back to local minimax when Stockfish is unavailable", async (level) => {
    vi.stubGlobal("Worker", undefined);
    const local = vi.spyOn(engine, "bestMove");
    const game = new Chess(); game.move("e4");
    const before = game.pgn();
    try {
      await expect(computerMove(game, level)).resolves.toBeNull();
      expect(local).not.toHaveBeenCalled();
      expect(game.pgn()).toBe(before);
    } finally { local.mockRestore(); vi.unstubAllGlobals(); }
  });
  it("beginner falls back to local play without Stockfish", async () => {
    vi.stubGlobal("Worker", undefined);
    try {
      const game = new Chess(); game.move("e4");
      const move = await computerMove(game, "beginner");
      expect(move).not.toBeNull();
      if (!move) throw new Error("Expected beginner move");
      game.move(move);
      expect(game.history()).toHaveLength(2);
    } finally { vi.unstubAllGlobals(); }
  });
  it("Proffs plays at full Stockfish strength", () => {
    expect(SF_CFG.master?.options["Skill Level"]).toBe(20);
    expect(SF_CFG.master?.options["UCI_LimitStrength"]).toBe("false");
    expect(SF_CFG.master?.depth).toBe(20);
  });
  it("each level is stronger than the one below", () => {
    expect(SF_CFG.beginner!.pick!.maxLoss).toBeGreaterThan(SF_CFG.medium!.pick!.maxLoss);
    expect(SF_CFG.beginner!.depth!).toBeLessThan(SF_CFG.medium!.depth!);
    expect(SF_CFG.hard?.options["UCI_LimitStrength"]).toBe("true");
  });
  it("Nybörjare looks one reply ahead and makes fewer random moves", () => {
    expect(LOCAL_LEVEL_CFG.beginner.depth).toBe(2);
    expect(LOCAL_LEVEL_CFG.beginner.random).toBe(0.10);
  });
  it("Nybörjare never skips mate in one even when randomness would trigger", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const game = new Chess("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1");
      const move = bestMove(game.fen(), "beginner");
      if (!move) throw new Error("Expected a legal move");
      game.move(move);
      expect(game.isCheckmate()).toBe(true);
    } finally { random.mockRestore(); }
  });
  it("Nybörjare avoids donating its knight for the e5 pawn, including random moves", () => {
    const random = vi.spyOn(Math, "random");
    try {
      const game = new Chess();
      game.loadPgn("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5");
      for (const sample of [0, 0.05, 0.5, 0.99]) {
        random.mockReturnValue(sample);
        const move = bestMove(game.fen(), "beginner");
        expect(move).not.toBeNull();
        expect(move?.san).not.toBe("Nxe5");
      }
    } finally { random.mockRestore(); }
  });
  it("Nybörjare avoids donating its bishop for the a6 pawn", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const game = new Chess();
      game.loadPgn("1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6");
      const move = bestMove(game.fen(), "beginner");
      expect(move).not.toBeNull();
      expect(move?.san).not.toBe("Bxa6");
    } finally { random.mockRestore(); }
  });
  it("Nybörjare still accepts a safe queen capture", () => {
    const game = new Chess("6k1/5ppp/8/8/8/4q3/4RPPP/6K1 w - - 0 1");
    const move = bestMove(game.fen(), "beginner");
    expect(move?.captured).toBe("q");
  });
  it("Nybörjare keeps the safety filter when search runs out of time", () => {
    const game = new Chess();
    game.loadPgn("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5");
    const now = vi.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValue(10000);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const move = bestMove(game.fen(), "beginner");
      expect(move).not.toBeNull();
      expect(move?.san).not.toBe("Nxe5");
      if (!move) throw new Error("Expected a safe legal move after timeout");
      expect(() => game.move(move)).not.toThrow();
    } finally { now.mockRestore(); random.mockRestore(); }
  });
  it("Svår and Proffs have distinct local reserve search levels", () => {
    expect(LOCAL_LEVEL_CFG.hard.depth).toBe(3);
    expect(LOCAL_LEVEL_CFG.master.depth).toBe(5);
    expect(LOCAL_LEVEL_CFG.hard.ms).toBe(2500);
    expect(LOCAL_LEVEL_CFG.master.ms).toBe(5000);
  });
  it("Svår plays around 1900 rating", () => {
    expect(SF_CFG.hard?.options).toMatchObject({ UCI_LimitStrength: "true", UCI_Elo: 1900 });
  });
  it("terminates a timed-out search and reboots cleanly for the next move", async () => {
    telemetry.error.mockClear();
    vi.useFakeTimers();
    vi.resetModules();
    class FakeWorker {
      static instances: FakeWorker[] = [];
      static answer = false;
      onmessage: ((event: { data: string }) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      terminated = false;
      messages: string[] = [];
      constructor(_url: string) { FakeWorker.instances.push(this); }
      postMessage(message: string) {
        this.messages.push(message);
        if (message === "isready") queueMicrotask(() => this.onmessage?.({ data: "readyok" }));
        if (message.startsWith("go ") && FakeWorker.answer) queueMicrotask(() => this.onmessage?.({ data: "bestmove e2e4" }));
      }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal("Worker", FakeWorker);
    try {
      const { stockfishMove: isolatedMove, cancelStockfish: isolatedCancel, SF_CFG: isolatedCfg } = await import("./stockfish");
      const first = isolatedMove(new (await import("chess.js")).Chess().fen(), "medium");
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync((isolatedCfg.medium?.movetime ?? 0) + 4000);
      expect(FakeWorker.instances).toHaveLength(2);
      expect(FakeWorker.instances[0]?.terminated).toBe(true);
      await vi.advanceTimersByTimeAsync((isolatedCfg.medium?.movetime ?? 0) + 4000);
      await expect(first).resolves.toBeNull();
      expect(telemetry.error).toHaveBeenCalledWith("computer_engine_search_failed", "level=medium; search timeout");
      expect(FakeWorker.instances[0]?.terminated).toBe(true);

      FakeWorker.answer = true;
      const position = new (await import("chess.js")).Chess();
      position.move("Nf3"); position.move("Nf6");
      const second = isolatedMove(position, "medium");
      await vi.advanceTimersByTimeAsync(0);
      await expect(second).resolves.toBe("e2e4");
      expect(FakeWorker.instances).toHaveLength(3);
      expect(FakeWorker.instances[2]?.messages).toContain("position startpos moves g1f3 g8f6");

      FakeWorker.answer = false;
      telemetry.error.mockClear();
      const active = isolatedMove(position, "hard");
      await vi.advanceTimersByTimeAsync(0);
      const queued = isolatedMove(position, "master");
      isolatedCancel();
      await expect(active).resolves.toBeNull();
      await expect(queued).resolves.toBeNull();
      expect(telemetry.error).not.toHaveBeenCalled();
      expect(FakeWorker.instances[2]?.terminated).toBe(true);

      FakeWorker.answer = true;
      const restarted = isolatedMove(position, "medium");
      await vi.advanceTimersByTimeAsync(0);
      await expect(restarted).resolves.toBe("e2e4");
      expect(FakeWorker.instances).toHaveLength(4);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
  it.each(["boot", "search", "no_move", "timeout"])("restarts once after %s failure with the same Proffs settings and position", async (failure) => {
    vi.useFakeTimers();
    vi.resetModules();
    class RestartWorker {
      static instances: RestartWorker[] = [];
      onmessage: ((event: { data: string }) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      terminated = false;
      messages: string[] = [];
      constructor(_url: string) { RestartWorker.instances.push(this); }
      postMessage(message: string) {
        this.messages.push(message);
        const first = RestartWorker.instances[0] === this;
        if (message === "isready") queueMicrotask(() => {
          if (first && failure === "boot") this.onerror?.(new Error("boot failure"));
          else this.onmessage?.({ data: "readyok" });
        });
        if (message.startsWith("go ")) queueMicrotask(() => {
          if (first && failure === "search") this.onerror?.(new Error("search failure"));
          else if (first && failure === "no_move") this.onmessage?.({ data: "bestmove (none)" });
          else if (!first || failure !== "timeout") this.onmessage?.({ data: "bestmove e7e5" });
        });
      }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal("Worker", RestartWorker);
    try {
      const { stockfishMove, cancelStockfish } = await import("./stockfish");
      const game = new Chess(); game.move("e4");
      const move = stockfishMove(game, "master");
      await vi.advanceTimersByTimeAsync(failure === "timeout" ? 19000 : 0);
      await expect(move).resolves.toBe("e7e5");
      expect(RestartWorker.instances).toHaveLength(2);
      expect(RestartWorker.instances[0]?.terminated).toBe(true);
      const messages = RestartWorker.instances[1]?.messages ?? [];
      expect(messages).toContain("position startpos moves e2e4");
      expect(messages).toContain("setoption name UCI_LimitStrength value false");
      expect(messages).toContain("setoption name Skill Level value 20");
      expect(messages).toContain("go depth 20 movetime 15000");
      cancelStockfish();
    } finally {
      vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules();
    }
  });
});

import { pickCandidate, parseInfo } from "./stockfish";
describe("device without engine support", () => {
  class BrokenWorker {
    static instances = 0;
    onmessage: ((event: { data: string }) => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    constructor(_url: string) { BrokenWorker.instances++; }
    postMessage(message: string) {
      if (message === "isready") queueMicrotask(() => this.onerror?.({ message: "ReferenceError: Can't find variable: WebAssembly", preventDefault: prevented }));
    }
    terminate() {}
  }
  const prevented = vi.fn();
  const load = async () => { vi.resetModules(); return import("./stockfish"); };

  it("stops starting the engine after the first WebAssembly failure and reports it once per game", async () => {
    telemetry.error.mockClear(); prevented.mockClear(); BrokenWorker.instances = 0;
    vi.stubGlobal("Worker", BrokenWorker);
    try {
      const sf = await load();
      const game = new Chess(); game.move("e4");
      for (let i = 0; i < 3; i++) expect(await sf.computerMove(game, "beginner")).not.toBeNull();
      expect(BrokenWorker.instances).toBe(1);
      expect(prevented).toHaveBeenCalledTimes(1);
      expect(sf.engineSupported()).toBe(false);
      expect(telemetry.error.mock.calls.filter((c) => c[0] === "computer_engine_boot_failed")).toHaveLength(1);
      await expect(sf.computerMove(game, "medium")).resolves.toBeNull();
      expect(BrokenWorker.instances).toBe(1);
      expect(telemetry.error.mock.calls.filter((c) => c[0] === "computer_engine_unsupported")).toHaveLength(1);
      sf.preloadStockfish();
      await sf.computerMove(game, "medium");
      expect(telemetry.error.mock.calls.filter((c) => c[0] === "computer_engine_unsupported")).toHaveLength(2);
      expect(BrokenWorker.instances).toBe(1);
    } finally { vi.unstubAllGlobals(); }
  });
  it("never creates a worker when WebAssembly is missing", async () => {
    telemetry.error.mockClear(); BrokenWorker.instances = 0;
    vi.stubGlobal("Worker", BrokenWorker);
    vi.stubGlobal("WebAssembly", undefined);
    try {
      const sf = await load();
      const game = new Chess(); game.move("e4");
      expect(await sf.computerMove(game, "beginner")).not.toBeNull();
      await expect(sf.computerMove(game, "hard")).resolves.toBeNull();
      await expect(sf.computerMove(game, "hard")).resolves.toBeNull();
      expect(BrokenWorker.instances).toBe(0);
      expect(telemetry.error.mock.calls.filter((c) => c[0] === "computer_engine_unsupported")).toHaveLength(1);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("Nybörjare/Medel blunder guard", () => {
  const cands = [{ move: "a", cp: 50 }, { move: "b", cp: 0 }, { move: "c", cp: -400 }];
  it("never picks a move losing more than maxLoss", () => {
    for (let r = 0; r < 1; r += 0.01) expect(pickCandidate(cands, 170, 70, () => r)).not.toBe("c");
  });
  it("Medel only allows small inaccuracies", () => {
    for (let r = 0; r < 1; r += 0.01) expect(["a", "b"]).toContain(pickCandidate([{ move: "a", cp: 50 }, { move: "b", cp: 10 }, { move: "c", cp: -60 }], SF_CFG.medium!.pick!.maxLoss, 25, () => r));
  });
  it("always takes a forced mate", () => {
    expect(pickCandidate([{ move: "x", cp: 10 }, { move: "m", cp: 99999 }], 170, 70, () => 0)).toBe("m");
  });
  it("parses multipv info lines", () => {
    expect(parseInfo("info depth 8 seldepth 10 multipv 2 score cp -34 nodes 100 pv e2e4 e7e5")).toEqual({ idx: 2, cand: { move: "e2e4", cp: -34 } });
    expect(parseInfo("info depth 8 multipv 1 score mate 2 pv d1h5")?.cand.cp).toBe(99998);
  });
});
