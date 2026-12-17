import { useCallback, useEffect, useRef, useState } from "react";
import { isNative } from "./native";
import { createNetworkWatch, SLOW_CALL_MS } from "./play-network";
import { reportPlay } from "./report";

/** Times online calls and reports connection trouble during one online game. Never alters the call's result. */
export function usePlayNetwork(game: string, finished: boolean) {
  const [slow, setSlow] = useState(false);
  const watch = useRef<ReturnType<typeof createNetworkWatch> | null>(null);
  const signals = useRef({ offline: false, slow: false, finished });
  const sync = useCallback(() => {
    signals.current.offline = typeof navigator !== "undefined" && !navigator.onLine;
    watch.current?.update({ ...signals.current });
  }, []);

  useEffect(() => {
    const current = createNetworkWatch(game, reportPlay);
    watch.current = current;
    signals.current.slow = false;
    setSlow(false);
    sync();
    const hidden = () => { if (document.visibilityState === "hidden") current.exit("background"); else current.foreground(); };
    const pagehide = () => current.exit("background");
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("pagehide", pagehide);
    document.addEventListener("visibilitychange", hidden);
    let disposed = false;
    let remove: (() => void) | undefined;
    if (isNative()) {
      void import("@capacitor/app").then(({ App }) => App.addListener("appStateChange", ({ isActive }) => { if (isActive) current.foreground(); else current.exit("background"); }))
        .then((handle) => { if (disposed) void handle.remove(); else remove = () => { void handle.remove(); }; })
        .catch(() => { /* web lifecycle events still apply */ });
    }
    return () => {
      current.exit("screen_left");
      disposed = true;
      remove?.();
      watch.current = null;
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("pagehide", pagehide);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [game, sync]);

  useEffect(() => { signals.current.finished = finished; signals.current.slow = slow; sync(); }, [finished, slow, sync]);

  /** Runs the call unchanged; a slow or failed call is logged with its duration. */
  const timed = useCallback(async <T,>(call: string, run: () => Promise<T>): Promise<T> => {
    const startedAt = Date.now();
    let ok = false;
    try { const result = await run(); ok = true; return result; }
    finally {
      const ms = Date.now() - startedAt;
      if (ms > SLOW_CALL_MS) reportPlay("online_slow_call", { game, call, ms, ok });
      if (watch.current) setSlow(ms > SLOW_CALL_MS);
    }
  }, [game]);
  return timed;
}
