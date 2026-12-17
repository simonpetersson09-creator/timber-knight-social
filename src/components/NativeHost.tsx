import { useCallback, useEffect, useRef } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { allowsGameplayRuntime, isNative } from "@/lib/native";
import { isBackSwipe, type SwipePoint } from "@/lib/swipe-back";
import { runTopBackHandler } from "@/lib/back-handler";
import {
  cancelScheduledAppOpen, initAds, maybeShowAppOpen, preloadInterstitial, scheduleAppOpen, setAdForeground, setAdLocation, showPendingPostMatchAd,
} from "@/lib/ads";
import { resumePush } from "@/lib/push";
import { adForegroundActive } from "@/lib/ad-rules";
import { flushReports, report, reportError, setReportAppInfo } from "@/lib/report";
import { loadMe } from "@/lib/identity";
import { flushPendingRatings } from "@/lib/pending-ratings";

/** App-wide native behaviour: navigation, ads, push and error reports. */
export function NativeHost() {
  const router = useRouter();
  const { pathname } = useLocation();
  const path = useRef(pathname);
  const opened = useRef(false);
  path.current = pathname;

  useEffect(() => { setAdLocation(pathname); }, [pathname]);

  const leaveMatch = useCallback(async () => {
    if (path.current !== "/play" && path.current !== "/match") return false;
    const matchId = new URLSearchParams(window.location.search).get("id");
    if (matchId) await showPendingPostMatchAd(matchId);
    await router.navigate({ to: "/" });
    return true;
  }, [router]);

  useEffect(() => {
    if (!allowsGameplayRuntime()) return;
    if (!opened.current) {
      opened.current = true;
      // Coarse device context only: no model, name or identifier.
      report("play", "app_opened", JSON.stringify({
        language: document.documentElement.lang || "unknown", viewport: `${window.innerWidth}x${window.innerHeight}`,
        dpr: Math.round(window.devicePixelRatio * 10) / 10, online: navigator.onLine, webBuild: import.meta.env["VITE_CHESS_BUILD"] ?? "development",
      }));
    }
    const syncRatings = () => { void flushPendingRatings().then((sent) => { if (sent) void loadMe(true).catch(() => {}); }); };
    void loadMe().catch(() => {});
    syncRatings();
    const foreground = () => { if (document.visibilityState === "visible") { void loadMe(true).catch(() => {}); void flushReports(); syncRatings(); } };
    const heartbeat = setInterval(foreground, 60_000);
    window.addEventListener("online", foreground);
    document.addEventListener("visibilitychange", foreground);
    const onErr = (e: ErrorEvent) => {
      // Engine worker failures are reported once by stockfish.ts, not again as app crashes.
      if ((e.filename || "").includes("/engine/stockfish.js")) return;
      reportError("app_uncaught_error", e.error ?? `${e.message || "error"}\n${e.filename}:${e.lineno}`);
    };
    const onRej = (e: PromiseRejectionEvent) => reportError("app_unhandled_rejection", e.reason);
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { clearInterval(heartbeat); window.removeEventListener("online", foreground); document.removeEventListener("visibilitychange", foreground); window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);

  useEffect(() => {
    if (!isNative()) return;
    let disposed = false;
    let nativeActive = true;
    let pageVisible = document.visibilityState === "visible";
    const syncForeground = () => {
      const active = adForegroundActive(nativeActive, pageVisible);
      setAdForeground(active);
      if (active) { void maybeShowAppOpen(path.current); void preloadInterstitial(); }
    };
    void resumePush();
    setAdForeground(adForegroundActive(nativeActive, pageVisible));
    void initAds().then(() => {
      if (disposed) return;
      void preloadInterstitial();
      scheduleAppOpen(() => path.current);
    });
    const foregroundAds = () => {
      pageVisible = document.visibilityState === "visible";
      syncForeground();
    };
    document.addEventListener("visibilitychange", foregroundAds);
    let remove: (() => void) | undefined;
    void import("@capacitor/app").then(async ({ App }) => {
      try { const info = await App.getInfo(); if (!disposed) setReportAppInfo({ version: info.version, build: info.build }); } catch { /* old shells may not supply app information */ }
      const listen = async (register: () => Promise<{ remove: () => void | Promise<void> }>) => {
        try { return await register(); } catch { return null; }
      };
      const handles = (await Promise.all([
        listen(() => App.addListener("backButton", async () => {
          if (runTopBackHandler()) return; // close popups first
          if (path.current === "/") void App.minimizeApp();
          else if (await leaveMatch()) return;
          else if (window.history.length > 1) router.history.back();
          else void router.navigate({ to: "/" });
        })),
        listen(() => App.addListener("appStateChange", ({ isActive }) => {
          nativeActive = isActive;
          syncForeground();
        })),
      ])).filter((handle) => handle !== null);
      const cleanup = () => handles.forEach((handle) => { void Promise.resolve(handle.remove()).catch(() => {}); });
      if (disposed) cleanup();
      else remove = cleanup;
    }).catch(() => { /* native lifecycle is optional when the plugin is unavailable */ });
    return () => {
      disposed = true;
      setAdForeground(false);
      cancelScheduledAppOpen();
      document.removeEventListener("visibilitychange", foregroundAds);
      remove?.();
    };
  }, [router, leaveMatch]);

  // All touch devices: edge swipe goes back, including saved/online games.
  useEffect(() => {
    let start: SwipePoint | null = null;
    const s = (e: TouchEvent) => { const t = e.touches[0]; start = t && e.touches.length === 1 && t.clientX <= 28 ? { x: t.clientX, y: t.clientY } : null; };
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (!start || !t) return;
      const valid = isBackSwipe(start, { x: t.clientX, y: t.clientY });
      start = null;
      if (!valid) return;
      if (runTopBackHandler()) return;
      if (path.current === "/") return;
      if (path.current === "/play" || path.current === "/match") { void leaveMatch(); return; }
      if (!router.history.canGoBack()) void router.navigate({ to: "/" });
      else router.history.back();
    };
    const cancel = () => { start = null; };
    window.addEventListener("touchstart", s, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    window.addEventListener("touchcancel", cancel, { passive: true });
    return () => { window.removeEventListener("touchstart", s); window.removeEventListener("touchend", end); window.removeEventListener("touchcancel", cancel); };
  }, [router, leaveMatch]);

  return null;
}
