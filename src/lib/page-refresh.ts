/** Native resume supplements browser focus/visibility, which some app shells omit. */
export const APP_RESUMED = "mrbchess:app-resumed";

/** Keep rendered content while refreshing; never overlap reads or poll hidden pages. */
export function startPageRefresh(task: () => Promise<void>, intervalMs: number | null = null, events: string[] = []): () => void {
  let stopped = false;
  let pending = false;
  let queued = false;
  let lastWake = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = async () => {
    if (stopped || pending || document.visibilityState === "hidden") return;
    if (timer) clearTimeout(timer);
    timer = null;
    pending = true;
    try { await task(); } catch { /* the caller reports errors and keeps its readback */ }
    finally {
      pending = false;
      if (!stopped) {
        if (queued) { queued = false; void run(); }
        else if (intervalMs !== null) timer = setTimeout(() => { void run(); }, intervalMs);
      }
    }
  };
  const wake = (event: Event) => {
    if (stopped || document.visibilityState === "hidden") return;
    const now = Date.now();
    if (!events.includes(event.type)) {
      if (now - lastWake < 250) return;
      lastWake = now;
    }
    if (pending) queued = true;
    else void run();
  };
  const windowEvents = ["focus", "online", APP_RESUMED, ...events];
  windowEvents.forEach((event) => window.addEventListener(event, wake));
  document.addEventListener("visibilitychange", wake);
  void run();
  return () => {
    stopped = true;
    queued = false;
    if (timer) clearTimeout(timer);
    windowEvents.forEach((event) => window.removeEventListener(event, wake));
    document.removeEventListener("visibilitychange", wake);
  };
}