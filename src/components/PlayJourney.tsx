import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { allowsGameplayRuntime, isNative } from "@/lib/native";
import { createPlayJourney, playScreenForPath, safePlayAction } from "@/lib/play-journey";
import { reportPlay } from "@/lib/report";

const journey = createPlayJourney(reportPlay);

/** Records which screens and tagged controls are used. Text, names and typed values are never read. */
export function PlayJourney() {
  const { pathname } = useLocation();
  useEffect(() => { if (allowsGameplayRuntime()) journey.screen(playScreenForPath(pathname)); }, [pathname]);
  useEffect(() => {
    if (!allowsGameplayRuntime()) return;
    const click = (event: MouseEvent) => {
      const origin = event.target instanceof Element ? event.target : null;
      const screen = playScreenForPath(window.location.pathname);
      if (!origin || !screen) return;
      const tagged = safePlayAction(origin.closest("[data-play-action]")?.getAttribute("data-play-action"));
      if (tagged) { journey.action(tagged); return; }
      if (origin.closest(".board-grid")) { journey.action("board"); return; }
      const control = origin.closest('button,a,[role="button"],[role="switch"]');
      if (!control) return;
      const link = control instanceof HTMLAnchorElement ? playScreenForPath(control.pathname) : undefined;
      journey.action(link ? `go_${link}` : screen === "local_game" || screen === "online_game" ? "game_control" : "other_control");
    };
    const visibility = () => { if (document.visibilityState === "hidden") journey.hide("background"); else journey.resume(); };
    const pagehide = () => journey.hide("pagehide");
    const pageshow = () => journey.resume();
    document.addEventListener("click", click, true);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pagehide);
    window.addEventListener("pageshow", pageshow);
    let disposed = false;
    let remove: (() => void) | undefined;
    if (isNative()) {
      void import("@capacitor/app").then(({ App }) => App.addListener("appStateChange", ({ isActive }) => { if (isActive) journey.resume(); else journey.hide("background"); }))
        .then((handle) => { if (disposed) void handle.remove(); else remove = () => { void handle.remove(); }; })
        .catch(() => { /* the web lifecycle events above still apply */ });
    }
    return () => {
      disposed = true;
      remove?.();
      document.removeEventListener("click", click, true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pagehide);
      window.removeEventListener("pageshow", pageshow);
    };
  }, []);
  return null;
}
