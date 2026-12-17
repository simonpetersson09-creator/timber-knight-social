/** Online connection diagnostics. Correlation only: leaving during a problem does not prove why the player left. */
export const SLOW_CALL_MS = 3000;
export type NetworkSignals = { offline: boolean; slow: boolean; finished: boolean };
type Emit = (name: string, data: Record<string, unknown>) => void;

export function networkIssueReason(signals: NetworkSignals): "offline" | "slow_response" | null {
  return signals.offline ? "offline" : signals.slow ? "slow_response" : null;
}

export function createNetworkWatch(game: string, emit: Emit, now: () => number = Date.now) {
  let issueAt: number | null = null;
  let current: NetworkSignals = { offline: false, slow: false, finished: false };
  let exited = false;
  const detail = (reason: string) => ({
    game, reason, offline: current.offline, slow: current.slow, issueMs: issueAt === null ? 0 : now() - issueAt, causeConfirmed: false,
  });
  return {
    update(next: NetworkSignals) {
      current = next;
      const reason = networkIssueReason(next);
      if (reason && issueAt === null) { issueAt = now(); emit("online_network_issue", detail(reason)); }
      else if (!reason && issueAt !== null) { emit("online_network_recovered", detail("signals_cleared")); issueAt = null; }
    },
    /** Leaving or backgrounding an unfinished game while a problem is visible. */
    exit(reason: "background" | "screen_left") {
      if (exited || current.finished || issueAt === null) return;
      exited = true;
      emit("online_network_exit", detail(reason));
    },
    foreground() { exited = false; },
  };
}
