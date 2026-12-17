import { isNative } from "./native";
import { getCred, loadMe } from "./identity";
import { getMeta, setMeta } from "./meta";
import { setPush } from "./players.functions";
import { report, reportPlay, reportPlayOnce } from "./report";
import type { PushState } from "./notification-preferences";
import type { PluginListenerHandle } from "@capacitor/core";

let listeners: Promise<void> | undefined;
let registering: Promise<void> | undefined;
let asking: Promise<void> | undefined;
let tokenUpdates = Promise.resolve();

function updateToken(token: string) {
  if (!token || token.length > 4096) return;
  // Serialize rotations so a slower old request cannot overwrite the newest token.
  tokenUpdates = tokenUpdates.then(async () => {
    await loadMe();
    await setPush({ data: { ...getCred(), token } });
    // Once per token, so a daily re-registration does not repeat it. The token itself is never logged.
    reportPlayOnce("push_token_registered", {}, `push-token:${token.slice(-12)}`);
  }).catch(() => report("error", "push_token_update", "Token upload failed"));
}

async function ensureListeners() {
  if (!listeners) listeners = (async () => {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const handles: PluginListenerHandle[] = [];
    try {
      handles.push(await PushNotifications.addListener("registration", (t) => updateToken(t.value)));
      handles.push(await PushNotifications.addListener("registrationError", () => report("error", "push_registration", "Native registration failed")));
      handles.push(await PushNotifications.addListener("pushNotificationActionPerformed", (a) => {
        const data = a.notification.data as { game?: unknown; open?: unknown } | undefined;
        const game = data?.game;
        reportPlay("push_opened", { target: typeof game === "string" && game ? "game" : data?.open === "friends" ? "friends" : "home" });
        location.href = typeof game === "string" && game ? `/match?id=${encodeURIComponent(game)}` : data?.open === "friends" ? "/friends" : "/";
      }));
    } catch (error) {
      await Promise.allSettled(handles.map((handle) => handle.remove()));
      throw error;
    }
  })().catch((error) => {
    listeners = undefined;
    throw error;
  });
  return listeners;
}

function register() {
  if (!registering) registering = (async () => {
    await ensureListeners();
    const { PushNotifications } = await import("@capacitor/push-notifications");
    await PushNotifications.register();
  })().finally(() => { registering = undefined; });
  return registering;
}

function requestPush() {
  if (!asking) asking = (async () => {
    try {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      const p = await PushNotifications.requestPermissions();
      reportPlay("push_permission_answered", { state: p.receive });
      if (p.receive === "granted" || p.receive === "denied") setMeta({ pushAsked: true });
      if (p.receive === "granted") await register();
    } catch {
      report("error", "push_permission", "Permission or registration failed");
    }
  })().finally(() => { asking = undefined; });
  return asking;
}

/** The phone's own question, once, when the player opens an invitation or a notification switch. */
export async function askPushOnFirstOnline() {
  if (!isNative() || getMeta().pushAsked) return;
  return requestPush();
}

/** What the phone currently allows; the web and missing plugins count as unsupported. */
export async function pushState(): Promise<PushState> {
  if (!isNative()) return "unsupported";
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const receive = (await PushNotifications.checkPermissions()).receive;
    return receive === "granted" || receive === "denied" ? receive : "prompt";
  } catch { return "unsupported"; }
}

/** The player pressed our own "turn on" button: ask the phone and report where that left us. */
export async function enablePush(): Promise<PushState> {
  if (!isNative()) return "unsupported";
  await requestPush();
  return pushState();
}

/** At launch: re-register only if permission was already granted earlier. */
export async function resumePush() {
  if (!isNative()) return;
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    if ((await PushNotifications.checkPermissions()).receive === "granted") await register();
  } catch { /* plugin missing or temporarily unavailable; retry next foreground */ }
}
