/** Coarse, privacy-safe journey: screen names and tagged choices only — never labels, names, typed text or URLs. */
export type PlayScreen = "home" | "local_game" | "online_game" | "online_menu" | "friends" | "add_friend" | "statistics" | "settings" | "join" | "rules";
type Emit = (name: string, data: Record<string, unknown>) => void;

// Admin and legal pages are deliberately absent: nothing is recorded there.
const SCREENS: Record<string, PlayScreen> = {
  "/": "home", "/play": "local_game", "/match": "online_game", "/online": "online_menu", "/friends": "friends",
  "/add": "add_friend", "/leaderboard": "statistics", "/settings": "settings", "/profile": "settings", "/join": "join", "/rules": "rules",
};
export const MAX_JOURNEY_ACTIONS = 30;

export function playScreenForPath(path: string): PlayScreen | undefined {
  return SCREENS[path.length > 1 ? path.replace(/\/+$/, "") : path];
}

/** Only short code-defined tags pass; anything resembling free text is dropped. */
export function safePlayAction(value: string | null | undefined): string | undefined {
  return value && /^[a-z][a-z0-9_]{0,31}$/.test(value) ? value : undefined;
}

/** Ordered actions with consecutive repeats collapsed ("board*12"), newest kept when the list is full. */
export function compactActions(actions: string[]): string[] {
  const runs: { name: string; count: number }[] = [];
  for (const name of actions) {
    const last = runs[runs.length - 1];
    if (last && last.name === name) last.count++;
    else runs.push({ name, count: 1 });
  }
  return runs.slice(-MAX_JOURNEY_ACTIONS).map((run) => (run.count > 1 ? `${run.name}*${run.count}` : run.name));
}

export function createPlayJourney(emit: Emit, now: () => number = Date.now) {
  let screen: PlayScreen | undefined;
  let screenAt = now();
  let screenActions: string[] = [];
  let openedAt = now();
  let hiddenAt: number | null = null;
  let firstAction: string | null = null;
  let lastAction: string | null = null;
  let actionCount = 0;
  const leave = () => {
    if (!screen) return;
    emit("screen_left", { screen, ms: now() - screenAt, actionCount: screenActions.length, actions: compactActions(screenActions) });
  };
  return {
    screen(next: PlayScreen | undefined) {
      if (next === screen) return;
      const from = screen ?? null;
      if (hiddenAt === null) leave();
      screen = next;
      screenAt = now();
      screenActions = [];
      if (next) emit("screen_viewed", { screen: next, from });
    },
    action(action: string) {
      if (!screen || hiddenAt !== null) return;
      screenActions.push(action);
      // Bound memory during very long games; the summary keeps the newest runs anyway.
      if (screenActions.length > 2000) screenActions = screenActions.slice(-1000);
      lastAction = action;
      actionCount++;
      if (!firstAction) {
        firstAction = action;
        emit("first_action", { screen, action, ms: now() - openedAt });
      }
    },
    hide(reason: "background" | "pagehide") {
      if (hiddenAt !== null) return;
      hiddenAt = now();
      if (!screen) return;
      emit("app_backgrounded", {
        screen, reason, ms: hiddenAt - openedAt, screenMs: hiddenAt - screenAt, actionCount, firstAction, lastAction,
        actions: compactActions(screenActions),
      });
    },
    resume() {
      if (hiddenAt === null) return;
      const awayMs = now() - hiddenAt;
      hiddenAt = null;
      openedAt = now();
      screenAt = now();
      screenActions = [];
      firstAction = lastAction = null;
      actionCount = 0;
      if (screen) emit("app_resumed", { screen, awayMs });
    },
  };
}
