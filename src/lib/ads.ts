/**
 * Native AdMob for iOS and Android. UMP consent is gathered before ATT/SDK initialization.
 * App Open is restricted to the home screen; post-match Interstitials are shown only
 * by an explicit replay or exit action. A 300×250 banner shows only on the quick-search screen. No web ads or rewarded ads.
 */
import { Capacitor } from "@capacitor/core";
import { isNative, platform } from "./native";
import { report } from "./report";
import { getMeta } from "./meta";
import {
  APP_OPEN_LOAD_TIMEOUT_MS, APP_OPEN_NO_FILL_RETRY_MS,
  canPresentAppOpen, canShowAppOpen, canShowPostMatchInterstitial, createAdMutex, noFillRetryAt,
} from "./ad-rules";

type Ids = { appId: string | null; appOpen: string | null; interstitial: string | null };
type AdKind = "appOpen" | "interstitial";
type AdModule = typeof import("@capacitor-community/admob");

export const ADMOB_IDS: Record<"ios" | "android", Ids> = {
  ios: {
    appId: "ca-app-pub-7448540924654868~9129867558",
    appOpen: "ca-app-pub-7448540924654868/5190622544",
    interstitial: "ca-app-pub-7448540924654868/3006865222",
  },
  android: {
    appId: "ca-app-pub-7448540924654868~3769729660",
    appOpen: "ca-app-pub-7448540924654868/2997246035",
    interstitial: "ca-app-pub-7448540924654868/6064273400",
  },
};
export const ADMOB_TEST_IDS: Record<"ios" | "android", Omit<Ids, "appId">> = {
  ios: { appOpen: "ca-app-pub-3940256099942544/5575463023", interstitial: "ca-app-pub-3940256099942544/4411468910" },
  android: { appOpen: "ca-app-pub-3940256099942544/9257395921", interstitial: "ca-app-pub-3940256099942544/1033173712" },
};

function unit(kind: AdKind): string | null {
  const p = platform();
  if (p === "web") return null;
  if (import.meta.env.DEV) return ADMOB_TEST_IDS[p][kind];
  return ADMOB_IDS[p][kind];
}
function adAvailable(): boolean {
  return isNative() && Capacitor.isPluginAvailable("AdMob");
}
const mod = () => import("@capacitor-community/admob");
const online = () => typeof navigator === "undefined" || navigator.onLine;
const reason = (error: unknown) => String((error as { message?: string } | undefined)?.message ?? error ?? "unknown").slice(0, 180);

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_timeout`)), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}

const STORAGE_KEY = "mrbchess.ads.v2";
type StoredAds = { lastFullScreenAt: number; lastAttemptMatchId: string | null; pendingMatchId: string | null; appOpenNoFillRetryAt: number };
const EMPTY_ADS: StoredAds = { lastFullScreenAt: 0, lastAttemptMatchId: null, pendingMatchId: null, appOpenNoFillRetryAt: 0 };
function storedAds(): StoredAds {
  if (typeof localStorage === "undefined") return EMPTY_ADS;
  try { return { ...EMPTY_ADS, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<StoredAds>) }; }
  catch { return EMPTY_ADS; }
}
function patchAds(patch: Partial<StoredAds>) {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...storedAds(), ...patch })); } catch { /* Storage failure must not affect play. */ }
}
function noteFullScreenShown() { patchAds({ lastFullScreenAt: Date.now() }); }

const launchAt = Date.now();
let foreground = true;
let currentPath = "/";
let gameplayActive = false;
let privacyGeneration = 0;
let initPromise: Promise<boolean> | null = null;
let listenersPromise: Promise<void> | null = null;
let appOpenTimer: ReturnType<typeof setTimeout> | null = null;
let appOpenAttempt = 0;
let appOpenShown = false;
let appOpenShowing = false;
let appOpenLoadedAt = 0;
let appOpenPreload: Promise<boolean> | null = null;
let interstitialReady = false;
let interstitialPreparedAt = 0;
let interstitialPreload: Promise<boolean> | null = null;
let interstitialShowing = false;
let interstitialDismiss: (() => void) | null = null;
let privacyChoicesOpen = false;
let searchBannerAttempt = 0;
const runFullScreenAd = createAdMutex();

function invalidateAdState() {
  privacyGeneration++;
  appOpenAttempt++;
  cancelScheduledAppOpen();
  appOpenLoadedAt = 0;
  interstitialReady = false;
  interstitialPreparedAt = 0;
  appOpenPreload = null;
  interstitialPreload = null;
  initPromise = null;
}

/** Route and app-state context invalidates pending App Open attempts immediately. */
export function setAdLocation(path: string) {
  if (currentPath !== path) appOpenAttempt++;
  currentPath = path;
}
export function setGameplayActive(active: boolean) {
  if (active && !gameplayActive) appOpenAttempt++;
  gameplayActive = active;
}
export function setAdForeground(active: boolean) {
  if (foreground !== active) appOpenAttempt++;
  foreground = active;
}

async function ensureListeners(module: AdModule): Promise<void> {
  listenersPromise ??= (async () => {
    const { AdMob, AppOpenAdPluginEvents, InterstitialAdPluginEvents } = module;
    await Promise.all([
      AdMob.addListener(AppOpenAdPluginEvents.Opened, () => { noteFullScreenShown(); report("ad", "app_open_shown"); }),
      AdMob.addListener(AppOpenAdPluginEvents.Closed, () => { appOpenShowing = false; report("ad", "app_open_dismissed"); }),
      AdMob.addListener(AppOpenAdPluginEvents.FailedToShow, (error) => { appOpenShowing = false; report("ad", "app_open_failed_to_show", reason(error)); }),
      AdMob.addListener(InterstitialAdPluginEvents.Showed, () => { noteFullScreenShown(); report("ad", "interstitial_shown"); }),
      AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => {
        interstitialShowing = false;
        report("ad", "interstitial_dismissed");
        const done = interstitialDismiss;
        interstitialDismiss = null;
        done?.();
      }),
      AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, (error) => {
        interstitialShowing = false;
        report("ad", "interstitial_failed_to_show", reason(error));
        const done = interstitialDismiss;
        interstitialDismiss = null;
        done?.();
      }),
    ]);
  })().catch((error) => { listenersPromise = null; throw error; });
  return listenersPromise;
}

/** Initializes once for simultaneous callers. Failed attempts may be retried later. */
export function initAds(): Promise<boolean> {
  if (!adAvailable()) return Promise.resolve(false);
  if (initPromise) return initPromise;
  const generation = privacyGeneration;
  const current = () => generation === privacyGeneration;
  const attempt = (async () => {
    try {
      const module = await mod();
      const { AdMob } = module;
      await ensureListeners(module);
      if (!current()) return false;
      let consent = await withTimeout(AdMob.requestConsentInfo(), 15_000, "consent_info");
      if (!current()) return false;
      if (consent.isConsentFormAvailable && consent.status === "REQUIRED") {
        consent = await withTimeout(AdMob.showConsentForm(), 120_000, "consent_form");
        if (!current()) return false;
      }
      if (!consent.canRequestAds) { report("ad", "consent_not_ready"); return false; }
      let attStatus: string | null = null;
      if (platform() === "ios") {
        const status = await withTimeout(AdMob.trackingAuthorizationStatus(), 10_000, "att_status");
        if (!current()) return false;
        attStatus = status.status;
        if (status.status === "notDetermined") {
          await withTimeout(AdMob.requestTrackingAuthorization(), 120_000, "att_request");
          if (!current()) return false;
          const requested = await withTimeout(AdMob.trackingAuthorizationStatus(), 10_000, "att_status");
          if (!current()) return false;
          attStatus = requested.status;
        }
      }
      await withTimeout(AdMob.initialize({ initializeForTesting: import.meta.env.DEV }), 15_000, "admob_init");
      if (!current()) return false;
      // Status-only evidence makes live UMP/ATT checks auditable without storing consent strings or identifiers.
      report("ad", "consent_status", JSON.stringify({ status: consent.status, canRequestAds: consent.canRequestAds, privacyOptions: consent.privacyOptionsRequirementStatus }));
      if (attStatus) report("ad", "att_status", attStatus);
      report("ad", "init_ok");
      return true;
    } catch (error) { report("ad", "init_failed", reason(error)); return false; }
  })();
  initPromise = attempt;
  void attempt.then((ok) => { if (!ok && initPromise === attempt) initPromise = null; });
  return attempt;
}

/** Reads UMP's requirement without initializing AdMob or triggering an ATT prompt. Null keeps settings accessible on failure. */
export async function isAdPrivacyOptionsRequired(): Promise<boolean | null> {
  if (!adAvailable()) return false;
  try {
    const { AdMob } = await mod();
    const consent = await withTimeout(AdMob.requestConsentInfo(), 15_000, "consent_info");
    return consent.privacyOptionsRequirementStatus === "REQUIRED";
  } catch (error) {
    report("ad", "privacy_requirement_failed", reason(error));
    return null;
  }
}

/** Privacy choices remain accessible even when consent does not currently permit ads. */
export type AdChoicesResult = "opened" | "unavailable" | "failed";

export async function openAdChoices(): Promise<AdChoicesResult> {
  if (!adAvailable()) return "unavailable";
  privacyChoicesOpen = true;
  invalidateAdState();
  try {
    // Block every presentation path before opening the form, including banners and late loads.
    await hideSearchBanner();
    // Match Yatzy: one tap opens Google's existing choices directly, without a consent/ATT prompt first.
    const { AdMob } = await mod();
    try {
      await withTimeout(AdMob.showPrivacyOptionsForm(), 120_000, "privacy_form");
    } catch (formError) {
      // A stale or not-yet-loaded UMP state can reject the direct form. Refresh once, then use the available Google form.
      report("ad", "privacy_form_retry", reason(formError));
      const consent = await withTimeout(AdMob.requestConsentInfo(), 15_000, "consent_info").catch((refreshError) => {
        // Google's consent state cannot be read at all: no message is configured for this app, or the device is offline.
        report("ad", "privacy_choices_unavailable", reason(refreshError));
        return null;
      });
      if (!consent) return "unavailable";
      if (consent.privacyOptionsRequirementStatus === "REQUIRED") {
        await withTimeout(AdMob.showPrivacyOptionsForm(), 120_000, "privacy_form_retry");
      } else if (consent.isConsentFormAvailable && consent.status === "REQUIRED") {
        await withTimeout(AdMob.showConsentForm(), 120_000, "consent_form_choices");
      } else {
        throw formError;
      }
    }
    invalidateAdState();
    return "opened";
  } catch (error) { report("ad", "privacy_form_failed", reason(error)); return "failed"; }
  finally {
    privacyChoicesOpen = false;
    initPromise = null;
    const generation = privacyGeneration;
    void initAds().then((ok) => {
      if (ok && generation === privacyGeneration && !privacyChoicesOpen) void preloadInterstitial();
    });
  }
}

async function preloadAppOpen(): Promise<boolean> {
  const id = unit("appOpen");
  if (!id || !adAvailable() || !online() || privacyChoicesOpen || !foreground || currentPath !== "/" || gameplayActive) return false;
  if (appOpenLoadedAt > 0) return true;
  if (appOpenPreload) return appOpenPreload;
  const generation = privacyGeneration;
  const attempt = appOpenAttempt;
  const current = () => generation === privacyGeneration && attempt === appOpenAttempt && foreground && currentPath === "/" && !gameplayActive;
  const promise = (async () => {
    try {
      if (!(await initAds()) || !current()) return false;
      const { AdMob } = await mod();
      await withTimeout(AdMob.loadAppOpen({ adId: id }), APP_OPEN_LOAD_TIMEOUT_MS, "app_open_load");
      // A backgrounded, navigated or superseded load must never become a later presentation opportunity.
      if (!current()) return false;
      appOpenLoadedAt = Date.now();
      report("ad", "app_open_loaded");
      return true;
    } catch (error) {
      if (current()) {
        const retryAt = noFillRetryAt(error, Date.now());
        if (retryAt) patchAds({ appOpenNoFillRetryAt: retryAt });
        report("ad", "app_open_load_failed", reason(error));
      }
      return false;
    }
  })();
  appOpenPreload = promise;
  try { return await promise; } finally { if (appOpenPreload === promise) appOpenPreload = null; }
}

export function scheduleAppOpen(getPath: () => string) {
  if (appOpenTimer) clearTimeout(appOpenTimer);
  // Next-task scheduling keeps cancellation possible without a forced launch delay.
  appOpenTimer = setTimeout(() => { appOpenTimer = null; void maybeShowAppOpen(getPath()); }, 0);
}
export function cancelScheduledAppOpen() { if (appOpenTimer) clearTimeout(appOpenTimer); appOpenTimer = null; }

/** Loads ahead when possible, then repeats every eligibility check immediately before showing. */
export function maybeShowAppOpen(path: string): Promise<boolean> {
  return runFullScreenAd(() => maybeShowAppOpenExclusive(path));
}

async function maybeShowAppOpenExclusive(path: string): Promise<boolean> {
  if (privacyChoicesOpen) return false;
  setAdLocation(path);
  const attempt = ++appOpenAttempt;
  const gate = () => ({
    native: adAvailable(), foreground, online: online(), now: Date.now(), lastFullScreenAt: storedAds().lastFullScreenAt,
    otherAdShowing: appOpenShowing || interstitialShowing, path: currentPath, finished: getMeta().finished,
    shownThisLaunch: appOpenShown, launchAt, playing: gameplayActive, noFillRetryAt: storedAds().appOpenNoFillRetryAt,
  });
  if (!canShowAppOpen(gate())) return false;
  report("ad", "app_open_opportunity");
  if (!(await preloadAppOpen())) return false;
  const loadedAt = appOpenLoadedAt;
  if (!canPresentAppOpen({ ...gate(), loadedAt, attemptValid: attempt === appOpenAttempt })) return false;
  const id = unit("appOpen");
  if (!id) return false;
  try {
    const { AdMob } = await mod();
    // This final synchronous gate is the cancellation point for late loads, privacy changes and game starts.
    if (privacyChoicesOpen || !canPresentAppOpen({ ...gate(), loadedAt, attemptValid: attempt === appOpenAttempt })) return false;
    appOpenShown = true;
    appOpenShowing = true;
    await AdMob.showAppOpen({ adId: id }); // Both native plugins resolve after the ad closes.
    return true;
  } catch (error) { report("ad", "app_open_failed", reason(error)); return false; }
  finally {
    appOpenShowing = false;
    appOpenLoadedAt = 0;
    void preloadAppOpen();
  }
}

/** Preloads without presenting. Safe to call at startup and immediately after every result. */
export async function preloadInterstitial(): Promise<boolean> {
  const id = unit("interstitial");
  if (!id || !adAvailable() || !online() || interstitialShowing || privacyChoicesOpen) return false;
  if (interstitialReady && Date.now() - interstitialPreparedAt < 55 * 60_000) return true;
  interstitialReady = false;
  if (interstitialPreload) return interstitialPreload;
  const generation = privacyGeneration;
  const promise = (async () => {
    try {
      if (!(await initAds()) || generation !== privacyGeneration) return false;
      const { AdMob } = await mod();
      await withTimeout(AdMob.prepareInterstitial({ adId: id }), 12_000, "interstitial_load");
      if (generation !== privacyGeneration || interstitialShowing) return false;
      interstitialPreparedAt = Date.now();
      interstitialReady = true;
      report("ad", "interstitial_loaded");
      return true;
    } catch (error) { report("ad", "interstitial_load_failed", reason(error)); return false; }
  })();
  interstitialPreload = promise;
  try { return await promise; } finally { if (interstitialPreload === promise) interstitialPreload = null; }
}

/** Marks a result immediately and starts loading; no ad is shown by this function. */
export function noteGameFinished(matchId: string) {
  setGameplayActive(false);
  patchAds({ pendingMatchId: matchId });
  void preloadInterstitial();
}

/** Called only by an explicit replay or exit action. Any failure resolves so play can continue. */
export function showPostMatchAd(matchId: string, action: "replay" | "home" | "back" = "replay"): Promise<boolean> {
  return runFullScreenAd(() => showPostMatchAdExclusive(matchId, action));
}

async function showPostMatchAdExclusive(matchId: string, action: "replay" | "home" | "back"): Promise<boolean> {
  if (privacyChoicesOpen) return false;
  const generation = privacyGeneration;
  report("ad", "interstitial_opportunity", JSON.stringify({ matchId, action }));
  const state = storedAds();
  const gate = () => ({
    native: adAvailable(), foreground, online: online(), now: Date.now(), lastFullScreenAt: storedAds().lastFullScreenAt,
    otherAdShowing: appOpenShowing || interstitialShowing, matchId, pendingMatchId: storedAds().pendingMatchId,
    lastAttemptMatchId: storedAds().lastAttemptMatchId, matchActive: gameplayActive, ready: interstitialReady,
  });
  if (!canShowPostMatchInterstitial(gate())) {
    const g = gate();
    report("ad", "interstitial_skipped", JSON.stringify({ matchId, action, online: g.online, ready: g.ready, foreground: g.foreground, otherAdShowing: g.otherAdShowing, matchActive: g.matchActive, sinceLastMs: g.lastFullScreenAt ? g.now - g.lastFullScreenAt : null }));
    return false;
  }
  const id = unit("interstitial");
  if (!id) return false;
  // Reserve synchronously before the first await; the shared mutex covers both ad formats.
  patchAds({ lastAttemptMatchId: matchId });
  interstitialShowing = true;
  try {
    if (!(await initAds()) || generation !== privacyGeneration || privacyChoicesOpen) return false;
    const { AdMob } = await mod();
    if (generation !== privacyGeneration || privacyChoicesOpen || !canShowPostMatchInterstitial({
      ...gate(), lastAttemptMatchId: state.lastAttemptMatchId, otherAdShowing: appOpenShowing,
    })) return false;
    interstitialReady = false;
    const dismissed = new Promise<void>((resolve) => {
      interstitialDismiss = resolve;
      setTimeout(() => { if (interstitialDismiss === resolve) { interstitialDismiss = null; resolve(); } }, 90_000);
    });
    await AdMob.showInterstitial({ adId: id });
    await dismissed;
    return true;
  } catch (error) { report("ad", "interstitial_failed", reason(error)); return false; }
  finally {
    interstitialShowing = false;
    interstitialDismiss = null;
    void preloadInterstitial();
  }
}

/** Native back/swipe uses the same pending match and one-attempt guard as visible buttons. */
export async function showPendingPostMatchAd(currentMatchId: string): Promise<boolean> {
  const pending = storedAds().pendingMatchId;
  if (!pending || pending !== currentMatchId) return false;
  return showPostMatchAd(pending, "back");
}

// Kept for diagnostics: no-fill policy is shared only by App Open, not gameplay navigation.
export { APP_OPEN_NO_FILL_RETRY_MS };

/* Search-screen banner (300×250) – same placement as Mr B Yatzy. */
/** Release banner IDs for the search screen; null = no banner until the units are created. */
export const SEARCH_BANNER_IDS: Record<"ios" | "android", string | null> = {
  ios: "ca-app-pub-7448540924654868/2758086238",
  android: "ca-app-pub-7448540924654868/4921215148",
};
const TEST_BANNER: Record<"ios" | "android", string> = {
  ios: "ca-app-pub-3940256099942544/2934735716",
  android: "ca-app-pub-3940256099942544/6300978111",
};
let searchBannerWanted = false;
let searchBannerShown = false;
let searchBannerMargin = -1;

function searchSlotMargin(): number | null {
  const slot = document.querySelector("[data-search-ad-slot]")?.getBoundingClientRect();
  if (!slot || slot.width < 300 || slot.top < 0) return null;
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;height:env(safe-area-inset-bottom,0px)";
  document.body.appendChild(probe);
  const safe = probe.getBoundingClientRect().height;
  probe.remove();
  if (slot.bottom > window.innerHeight - safe + 1) return null;
  return Math.max(0, Math.round(window.innerHeight - safe - slot.bottom));
}

export async function showSearchBanner(): Promise<void> {
  searchBannerWanted = true;
  const generation = privacyGeneration;
  const attempt = ++searchBannerAttempt;
  const current = () => searchBannerWanted && !privacyChoicesOpen && generation === privacyGeneration && attempt === searchBannerAttempt;
  const p = platform();
  if (p === "web" || !adAvailable() || !online() || privacyChoicesOpen) return;
  const adId = import.meta.env.DEV ? TEST_BANNER[p] : SEARCH_BANNER_IDS[p];
  if (!adId) return;
  const margin = searchSlotMargin();
  if (margin === null) return;
  if (searchBannerShown && margin === searchBannerMargin) return;
  try {
    if (!(await initAds()) || !current()) return;
    const m = await mod();
    if (searchBannerShown) await m.AdMob.removeBanner();
    if (!current()) return;
    await m.AdMob.showBanner({ adId, adSize: m.BannerAdSize.MEDIUM_RECTANGLE, position: m.BannerAdPosition.BOTTOM_CENTER, margin, isTesting: import.meta.env.DEV });
    if (!current()) { await m.AdMob.removeBanner(); return; }
    searchBannerShown = true;
    searchBannerMargin = margin;
    report("ad", "search_banner_shown");
  } catch (error) {
    report("ad", "search_banner_failed", reason(error));
  }
}

export async function hideSearchBanner(): Promise<void> {
  searchBannerWanted = false;
  searchBannerAttempt++;
  searchBannerShown = false;
  searchBannerMargin = -1;
  if (!adAvailable()) return;
  // Remove even after a stale local flag: native presentation may have raced the old state.
  try { await (await mod()).AdMob.removeBanner(); } catch { /* banner already gone */ }
}
