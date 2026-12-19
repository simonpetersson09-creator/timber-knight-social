import { supabase } from "@/integrations/supabase/client";
import { GamePlayerCard } from "@/components/GamePlayerCard";
import { formatDelta, formatRating } from "@/lib/rating";
import { GameClock } from "@/components/GameClock";
import { CapturedPieces } from "@/components/CapturedPieces";
import { MoveHistory } from "@/components/MoveHistory";
import { MoveDeadline } from "@/components/MoveDeadline";
import { gameAtPly, lastMoveOf } from "@/lib/game-presentation";
import { shouldShowMoveHints } from "@/lib/board-interaction";
import { Button } from "@/components/ui/button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import QRCode from "qrcode";
import { ArrowLeft, Eye, Flag, Handshake, Loader2, MessageCircle, RotateCcw, Share2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { ChessBoard } from "@/components/ChessBoard";
import { useOpeningNotice } from "@/lib/use-opening-notice";
import { BoardNotice, type BoardNoticeData } from "@/components/BoardNotice";
import { Piece } from "@/components/Piece";
import { Modal } from "@/components/Modal";
import { PromotionPicker } from "@/components/PromotionPicker";
import { useI18n, type Key } from "@/lib/i18n";
import { getCred, loadMe } from "@/lib/identity";
import { abandonQuickMatch, cancelGame, createLobby, inviteFriend, joinGame, gameAction, getOnlineGame, makeMove, quickMatch, rematchGame, sendChat } from "@/lib/online.functions";
import { displayName, flagOf, isOnline } from "@/lib/profile";
import { CHAT_PHRASES, createOnlineReadGuard, onlineGameCountsForStats, QUICK_WAIT_MS, shouldFallbackQuick, startSequentialPolling } from "@/lib/online-rules";
import { APP_RESUMED, startPageRefresh } from "@/lib/page-refresh";
import { quickChatRemaining } from "@/lib/quick-chat";
import { useBackHandler } from "@/lib/back-handler";
import { CHECKMATE_RESULT_DELAY_MS, MATCH_NOTICE_MS, MAX_DRAW_OFFERS, PLAY_FALLBACK_NOTICE } from "@/lib/play-motion";
import { celebrate, feedback } from "@/lib/feedback";
import { hideSearchBanner, noteGameFinished, setGameplayActive, showPostMatchAd, showSearchBanner } from "@/lib/ads";
import { onGameFinished } from "@/lib/rate";
import { CLOCKS, createGame, recordResult } from "@/lib/storage";
import { report, reportOnce, reportError, reportPlay, reportPlayOnce } from "@/lib/report";
import { usePlayNetwork } from "@/lib/use-play-network";
import { shareLink } from "@/lib/share";
import { appLink } from "@/lib/app-server";
import { createOnceTask } from "@/lib/once-task";

export const Route = createFileRoute("/match")({
  validateSearch: z.object({ id: z.string(), level: z.enum(["beginner", "medium", "hard", "master"]).optional(), clock: z.coerce.number().int().min(0).max(4).optional() }),
  head: () => ({
    meta: [
      { title: "Onlineparti – Mr B Chess" },
      { name: "description", content: "Spela schack online mot en vän eller en motståndare." },
      { property: "og:title", content: "Onlineparti – Mr B Chess" },
      { property: "og:description", content: "Spela schack online mot en vän eller en motståndare." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Match,
});

export const CHAT: Key[] = Array.from({ length: CHAT_PHRASES }, (_, i) => `chat${i}` as Key);
type Data = Awaited<ReturnType<typeof getOnlineGame>>;

function Match() {
  const { id, level, clock } = Route.useSearch();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [quickId, setQuickId] = useState<string | null>(null);
  const [quickReady, setQuickReady] = useState(false);
  const [onlineId, setOnlineId] = useState<string | null>(null);
  const [onlineReady, setOnlineReady] = useState(false);
  const quickCancelled = useRef(false);
  const quickLeaving = useRef(false);
  const quickSearchAt = useRef(Date.now());
  const quickCreated = useCallback((gameId: string) => {
    setQuickId(gameId);
    setQuickReady(false);
    void navigate({ to: "/match", search: { id: gameId, level, clock }, replace: true });
  }, [navigate, level, clock]);
  const quickReadyToShow = useCallback(() => setQuickReady(true), []);
  const onlineCreated = useCallback((gameId: string) => {
    setOnlineId(gameId);
    setOnlineReady(false);
    void navigate({ to: "/match", search: { id: gameId }, replace: true });
  }, [navigate]);
  const onlineReadyToShow = useCallback(() => setOnlineReady(true), []);
  const cancelQuick = useCallback(async () => {
    if (quickLeaving.current) return;
    quickCancelled.current = true;
    if (!quickId) { reportPlay("quick_search_cancelled", { game: null, waitMs: Date.now() - quickSearchAt.current }); await navigate({ to: "/", replace: true }); return; }
    quickLeaving.current = true;
    try {
      const result = await abandonQuickMatch({ data: { ...getCred(), gameId: quickId } });
      if (result.status === "active") setQuickReady(true);
      else if (result.status === "expired") { reportPlay("quick_search_cancelled", { game: quickId, waitMs: Date.now() - quickSearchAt.current }); await navigate({ to: "/", replace: true }); }
      else { reportError("quick_cancel_failed", "unexpected cancellation status"); quickCancelled.current = false; toast.error(t("error")); }
    } catch (error) { reportError("quick_cancel_failed", error); quickCancelled.current = false; toast.error(t("error")); }
    finally { quickLeaving.current = false; }
  }, [quickId, navigate, t]);

  if (id === "new" || quickId === id) {
    return <>
      {id === "new" ? <QuickStarter cancelled={quickCancelled} onCreated={quickCreated} /> : <MatchSession key={id} managed="quick" onReady={quickReadyToShow} />}
      {!quickReady && <QuickSearchScreen onCancel={() => void cancelQuick()} />}
    </>;
  }
  if (/^(invite|join|accept|lobby)(:|$)/.test(id) || onlineId === id) {
    return <>
      {/^(invite|join|accept|lobby)(:|$)/.test(id) ? <OnlineStarter key={id} spec={id} onCreated={onlineCreated} /> : <MatchSession key={id} managed="online" onReady={onlineReadyToShow} />}
      {!onlineReady && <OnlineStartingScreen />}
    </>;
  }
  return <MatchSession key={id} />;
}

/** Opens the match page instantly while an invite, code join, invitation accept or new lobby is confirmed by the server. */
function OnlineStarter({ spec, onCreated }: { spec: string; onCreated: (gameId: string) => void }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const startOnce = useRef(createOnceTask<string>());
  useEffect(() => {
    let alive = true;
    const [kind, arg = ""] = spec.split(/:(.*)/s) as [string, string?];
    const leave = (key: Key) => { if (!alive) return; toast.error(t(key)); if (window.history.length > 1) window.history.back(); else void navigate({ to: "/", replace: true }); };
    const pending = startOnce.current(async () => {
        await loadMe();
        let gameId: string;
        if (kind === "invite") { gameId = (await inviteFriend({ data: { ...getCred(), friend: arg } })).id; report("play", "online_room_created", gameId); }
        else if (kind === "lobby") { gameId = (await createLobby({ data: getCred() })).id; report("play", "online_room_created", gameId); }
        else {
          const r = await joinGame({ data: kind === "accept" ? { ...getCred(), gameId: arg } : { ...getCred(), code: arg } });
          if (r.result !== "ok") throw new Error(kind === "accept" || r.result === "expired" ? "expired" : "notFound");
          gameId = r.id; report("play", "online_room_joined", gameId);
        }
        return gameId;
    });
    void pending.then((gameId) => { if (alive) onCreated(gameId); }).catch((error: unknown) => {
      if (alive && !(error instanceof Error && (error.message === "expired" || error.message === "notFound"))) reportError("online_start_failed", error);
      else if (alive && error instanceof Error) reportPlay("online_join_rejected", { kind, reason: error.message });
      leave(error instanceof Error && (error.message === "expired" || error.message === "notFound") ? error.message : "error");
    });
    return () => { alive = false; };
  }, [spec]);
  return null;
}

function OnlineStartingScreen() {
  return <main className="page-screen grid place-items-center"><div className="searching"><Piece color="w" type="n" className="size-14" /></div></main>;
}

/** Creates the quick game behind the persistent search screen. */
function QuickStarter({ cancelled, onCreated }: { cancelled: { current: boolean }; onCreated: (gameId: string) => void }) {
  const { level = "medium", clock = 0 } = Route.useSearch();
  const navigate = useNavigate();
  const { t } = useI18n();
  const startOnce = useRef(createOnceTask<Awaited<ReturnType<typeof quickMatch>>>());
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const result = await startOnce.current(async () => { await loadMe(); return quickMatch({ data: getCred() }); });
        if (cancelled.current) {
          void abandonQuickMatch({ data: { ...getCred(), gameId: result.id } }).catch((error: unknown) => reportError("quick_cleanup_failed", error));
          return;
        }
        if (!alive) return;
        report("play", "quick_match_search_started", JSON.stringify({ game: result.id, level, clock }));
        onCreated(result.id);
      } catch (error) {
        if (cancelled.current || !alive) return;
        if (navigator.onLine) reportError("quick_search_failed", error);
        // No server means quick play cannot search online; keep the chosen computer game available offline.
        const local = createGame({ mode: "ai", level, human: "w", clock: CLOCKS[clock] ?? null });
        if (local) {
          report("play", "local_game_started", JSON.stringify({ game: local.id, level: local.level, mode: local.mode, fallback: true, reason: navigator.onLine ? "server_unreachable" : "offline", clock }));
          await navigate({ to: "/play", search: { id: local.id, notice: PLAY_FALLBACK_NOTICE }, replace: true });
        } else {
          reportPlay("play_start_blocked", { reason: "saved_game_limit" });
          toast.error(t("maxSaved"));
          await navigate({ to: "/", replace: true });
        }
      }
    })();
    return () => { alive = false; };
  }, []);
  return null;
}

const ONLINE_ACTION_EVENT = { resign: "online_resigned", offerDraw: "online_draw_offered", acceptDraw: "online_draw_accepted", declineDraw: "online_draw_declined" } as const;

function MatchSession({ managed, onReady }: { managed?: "quick" | "online"; onReady?: () => void }) {
  const { id, level: fallbackLevel = "medium", clock: fallbackClock = 0 } = Route.useSearch();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [d, setD] = useState<Data | null>(null);
  const [bubble, setBubble] = useState<{ mine: boolean; text: string; sentAt: string | number } | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [ask, setAsk] = useState<"resign" | "offerDraw" | "chat" | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [leavingHome, setLeavingHome] = useState(false);
  const [rematching, setRematching] = useState(false);
  const [sharingLink, setSharingLink] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [notice, setNotice] = useState<BoardNoticeData | null>(null);
  const [qr, setQr] = useState("");
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const lastChat = useRef(0);
  const prevPgn = useRef<string | null>(null);
  const prevDrawOffer = useRef<"w" | "b" | null>(null);
  const endHandled = useRef(false);
  const fallbackStarted = useRef(false);
  const quickCancelStarted = useRef(false);
  const leavingRef = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const game = useRef(new Chess()).current;
  const readGuard = useMemo(() => createOnlineReadGuard(), []);
  const timed = usePlayNetwork(id, d?.game.status === "finished");
  const sawWaiting = useRef(false);
  const openReview = useCallback((ply: number | null) => {
    if (ply !== null) reportPlayOnce("move_review_opened", { game: id, mode: "online" }, `review:${id}`);
    setReviewPly(ply);
  }, [id]);
  useEffect(() => {
    readGuard.activate();
    return () => readGuard.dispose();
  }, [readGuard]);

  const showNotice = useCallback((text: string, kind: BoardNoticeData["kind"] = "draw") => {
    setNotice({ text, kind });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), MATCH_NOTICE_MS);
  }, []);

  const notifyCheck = useCallback(() => {
    if (!game.inCheck()) return;
    const kind = game.isCheckmate() ? "checkmate" : "check";
    showNotice(t(kind), kind);
  }, [game, showNotice, t]);

  const load = useCallback(async () => {
    const ticket = readGuard.begin();
    if (ticket === null) return;
    try {
      await loadMe(); // a notification can open this page before the saved identity is restored
      const r = await timed("read", () => getOnlineGame({ data: { ...getCred(), gameId: id, after: lastChat.current } }));
      if (!readGuard.accepts(ticket)) return;
      if (r.game.kind === "quick" && r.game.status === "waiting" && r.game.host === r.me) {
        const matched = await quickMatch({ data: { ...getCred(), gameId: id } });
        if (!readGuard.accepts(ticket)) return;
        if (matched.status === "active" && matched.id !== id) {
          await navigate({ to: "/match", search: { id: matched.id, level: fallbackLevel, clock: fallbackClock }, replace: true });
          return;
        }
      }
      const color = r.game.black === r.me ? "b" : "w";
      const samePosition = r.game.pgn === prevPgn.current;
      if (samePosition && prevDrawOffer.current === color && !r.game.draw_offer && r.game.status === "active") {
        showNotice(t("drawDeclined"));
      }
      if (r.game.draw_offer && r.game.draw_offer !== color && prevDrawOffer.current !== r.game.draw_offer) {
        const opponentId = color === "w" ? r.game.black : r.game.white;
        const opponent = r.players.find((player) => player.id === opponentId);
        showNotice(t("drawOffer", { side: opponent ? displayName(opponent) : "" }));
      }
      prevDrawOffer.current = r.game.draw_offer === "w" || r.game.draw_offer === "b" ? r.game.draw_offer : null;
      if (r.chat.length) {
        const last = r.chat[r.chat.length - 1];
        if (!last) return;
        lastChat.current = last.id;
        if (last.player !== r.me && quickChatRemaining(last.created_at) > 0) {
          setBubble({ mine: false, text: t(CHAT[last.phrase] ?? "chat0"), sentAt: last.created_at });
          feedback("move");
        }
      }
      if (r.game.pgn !== prevPgn.current) {
        setReviewPly(null);
        game.reset();
        if (r.game.pgn) game.loadPgn(r.game.pgn);
        if (prevPgn.current !== null) { feedback(game.inCheck() ? "check" : "move"); notifyCheck(); }
        prevPgn.current = r.game.pgn;
      }
      setD(r);
    } catch (error) {
      if (!readGuard.accepts(ticket)) return;
      reportError("online_game_read_failed", error);
      toast.error(t("error"));
      void navigate({ to: "/" });
    }
  }, [id, game, t, navigate, notifyCheck, showNotice, fallbackLevel, fallbackClock, readGuard, timed]);

  useOpeningNotice(game, showNotice);
  useEffect(() => {
    // Realtime doorbell: empty "changed" signal, data still read via the verified server function.
    const stop = startPageRefresh(load, 10_000);
    const channel = supabase
      .channel(`chess-game-${id}`)
      .on("broadcast", { event: "changed" }, () => { void load(); })
      .subscribe();
    return () => { stop(); readGuard.invalidate(); void supabase.removeChannel(channel); };
  }, [load, readGuard, id]);
  useEffect(() => setReviewPly(null), [id]);
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    if (resultTimer.current) clearTimeout(resultTimer.current);
  }, []);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (!bubble) return;
    const expire = () => { if (quickChatRemaining(bubble.sentAt) === 0) setBubble(null); };
    const x = setTimeout(() => setBubble(null), quickChatRemaining(bubble.sentAt));
    window.addEventListener(APP_RESUMED, expire);
    window.addEventListener("focus", expire);
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(x);
      window.removeEventListener(APP_RESUMED, expire);
      window.removeEventListener("focus", expire);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [bubble]);

  const g = d?.game;
  const me = d?.me;
  const myColor: "w" | "b" = g?.black === me ? "b" : "w";
  const link = g?.code ? appLink(`/join?code=${g.code}`) : "";
  useEffect(() => { if (link) void QRCode.toDataURL(link, { margin: 1, width: 320, color: { dark: "#0b2a2e", light: "#f5ecd7" } }).then(setQr); }, [link]);

  // Give a late opponent precedence, then cancel once and fall back with the chosen local settings.
  useEffect(() => {
    if (!g || !shouldFallbackQuick(g.kind, g.status, now - started) || fallbackStarted.current) return;
    fallbackStarted.current = true;
    void (async () => {
      try {
        const current = await quickMatch({ data: { ...getCred(), gameId: g.id } });
        if (!readGuard.active || leavingRef.current) return;
        if (current.status === "active") {
          if (current.id !== g.id) await navigate({ to: "/match", search: { id: current.id, level: fallbackLevel, clock: fallbackClock }, replace: true });
          return;
        }
        const abandoned = await abandonQuickMatch({ data: { ...getCred(), gameId: g.id } });
        if (!readGuard.active || leavingRef.current) return;
        if (abandoned.status === "active") return;
        if (abandoned.status !== "expired") { fallbackStarted.current = false; return; }
        const local = createGame({ mode: "ai", level: fallbackLevel, human: "w", clock: CLOCKS[fallbackClock] ?? null });
        if (local) {
          report("play", "local_game_started", JSON.stringify({ game: local.id, level: local.level, mode: local.mode, fallback: true, reason: "no_opponent", waitMs: Date.now() - started, clock: fallbackClock }));
          await navigate({ to: "/play", search: { id: local.id, notice: PLAY_FALLBACK_NOTICE }, replace: true });
        } else {
          reportPlay("play_start_blocked", { reason: "saved_game_limit" });
          toast.error(t("maxSaved"));
          await navigate({ to: "/" });
        }
      } catch (error) {
        if (!readGuard.active || leavingRef.current) return;
        reportError("quick_fallback_failed", error);
        fallbackStarted.current = false;
        toast.error(t("error"));
      }
    })();
  }, [g?.kind, g?.status, g?.id, now, started, navigate, t, fallbackLevel, fallbackClock, readGuard]);

  useEffect(() => {
    if (g?.status === "waiting") sawWaiting.current = true;
    if (g?.status !== "active") return;
    // The search time is only known on the phone that watched the search.
    reportOnce("play", "online_game_started", JSON.stringify({ game: g.id, kind: g.kind, color: myColor, ...(sawWaiting.current ? { waitMs: Date.now() - started } : {}) }), `online-started:${g.id}`);
  }, [g?.id, g?.kind, g?.status]);

  // Results and statistics complete immediately; the next-match ad only preloads here.
  useEffect(() => {
    if (g?.status !== "finished" || endHandled.current) return;
    endHandled.current = true;
    setPromo(null);
    const won = g.result !== "d" && g.result === myColor;
    recordResult(g.id, g.result === "d" ? "draw" : won ? "win" : "loss", null, onlineGameCountsForStats(g), "online");
    void loadMe(true).catch(() => {}); // refresh the cached rating shown on home
    reportOnce("play", "online_game_finished", JSON.stringify({ game: g.id, kind: g.kind, result: g.result, reason: g.end_reason, color: myColor, outcome: g.result === "d" ? "draw" : won ? "win" : "loss", moves: game.history().length, counts: onlineGameCountsForStats(g) }), `online-finished:${g.id}`);
    noteGameFinished(g.id);
    setShowResult(false);
    setReviewPly(null);
    resultTimer.current = setTimeout(() => setShowResult(true), g.end_reason === "checkmate" ? CHECKMATE_RESULT_DELAY_MS : 0);
    feedback(won ? "win" : g.result === "d" ? "draw" : "lose");
    if (won) void celebrate();
    void onGameFinished();
  }, [g?.status, g?.result, myColor]);

  useEffect(() => {
    setGameplayActive(g?.status === "active");
    return () => setGameplayActive(false);
  }, [g?.status, id]);
  useEffect(() => {
    if (managed && g && (managed === "online" || g.kind !== "quick" || g.status !== "waiting")) onReady?.();
  }, [managed, g?.kind, g?.status, onReady]);

  const players = useMemo(() => Object.fromEntries((d?.players ?? []).map((p) => [p.id, p])), [d?.players]);
  if (!g || !me) return managed ? null : <OnlineStartingScreen />;

  async function rematch() {
    if (!g || rematching || leavingRef.current) return;
    setRematching(true);
    try {
      const next = await rematchGame({ data: { ...getCred(), gameId: g.id } });
      if (next.result !== "ok") { toast.error(t("expired")); return; }
      report("play", "online_rematch", JSON.stringify({ from: g.id, game: next.id, started: next.started }));
      reportPlay("post_match_exit", { game: g.id, mode: "online", action: "rematch" });
      await showPostMatchAd(g.id, "home");
      await navigate({ to: "/match", search: { id: next.id }, replace: true });
    } catch (error) { reportError("online_rematch_failed", error); toast.error(t("error")); }
    finally { setRematching(false); }
  }

  async function goHome() {
    if (!g || leavingRef.current) return;
    leavingRef.current = true;
    setLeavingHome(true);
    try {
      if (g.status === "finished") { reportPlay("post_match_exit", { game: g.id, mode: "online", action: "home" }); await showPostMatchAd(g.id, "home"); }
      await navigate({ to: "/" });
    } finally {
      leavingRef.current = false;
      setLeavingHome(false);
    }
  }

  async function shareLobby() {
    if (!link || sharingLink) return;
    setSharingLink(true);
    try {
      const result = await shareLink("Mr B Chess", t("joinMe"), link);
      reportPlay("lobby_shared", { game: g?.id ?? null, result });
      if (result === "copied") toast.success(t("shareCopied"));
    } catch (error) { reportError("lobby_share_failed", error); toast.error(t("shareError")); }
    finally { setSharingLink(false); }
  }

  async function cancelWaiting() {
    if (!g || leavingRef.current) return;
    leavingRef.current = true;
    setLeavingHome(true);
    try {
      const result = await cancelGame({ data: { ...getCred(), gameId: g.id } });
      if (!result.ok) { reportError("online_cancel_failed", "server rejected cancel"); toast.error(t("error")); return; }
      reportPlay("online_waiting_cancelled", { game: g.id, kind: g.kind, waitMs: Date.now() - started });
      await navigate({ to: "/" });
    } catch (error) { reportError("online_cancel_failed", error); toast.error(t("error")); }
    finally {
      leavingRef.current = false;
      setLeavingHome(false);
    }
  }

  if (g.kind === "quick" && g.status === "waiting") {
    if (managed === "quick") return null;
    return <QuickSearchScreen key={g.id} onCancel={async () => {
      if (quickCancelStarted.current) return;
      quickCancelStarted.current = true;
      leavingRef.current = true;
      try {
        const result = await abandonQuickMatch({ data: { ...getCred(), gameId: g.id } });
        if (result.status === "expired") {
          reportPlay("quick_search_cancelled", { game: g.id, waitMs: Date.now() - started });
          await navigate({ to: "/" });
          return;
        }
        if (result.status === "active") await load();
        else { reportError("quick_cancel_failed", "unexpected cancellation status"); toast.error(t("error")); }
      } catch (error) { reportError("quick_cancel_failed", error); toast.error(t("error")); }
      finally {
        leavingRef.current = false;
        quickCancelStarted.current = false;
      }
    }} />;
  }

  if (g.status === "waiting" || g.status === "expired") {
    const remainS = Math.max(0, Math.ceil((QUICK_WAIT_MS - (now - started)) / 1000));
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center gap-5 px-5 pt-[calc(20px+env(safe-area-inset-top))] pb-8 text-center">
        <header className="flex w-full items-center gap-3">
          <Link to="/" className="action-ghost flex size-11 items-center justify-center rounded-full" aria-label={t("back")}><ArrowLeft className="size-5" /></Link>
          <h1 className="brand-wordmark text-3xl">{g.kind === "lobby" ? t("lobby") : g.kind === "quick" ? t("quickMatch") : t("inviteFriend")}</h1>
        </header>
        {g.status === "expired" ? <p className="panel w-full p-5">{t(g.kind === "quick" ? "noOpponent" : "expired")}</p> : (
          <div className="panel flex w-full flex-col items-center gap-3 p-5">
            <div className="searching"><Piece color="w" type="n" className="size-14" /></div>
            {g.kind === "quick" && <p className="font-semibold">{t("searching")} {remainS}s</p>}
            {g.kind === "invite" && <p className="font-semibold">{t("waitingFor", { name: displayName(players[g.invitee ?? ""] ?? { name: null, player_number: 0 }) })}</p>}
            {g.kind === "lobby" && (
              <>
                <p className="field-label">{t("lobbyCode")}</p>
                <div className="friend-code">{g.code}</div>
                <div className="size-40">{qr && <img src={qr} alt={t("lobbyCode")} className="size-40 rounded-xl" />}</div>
                <button className="action-btn action-gold" data-play-action="share_lobby" disabled={sharingLink} onClick={() => void shareLobby()}><Share2 className="size-5" /> {t("shareLink")}</button>
                <MoveDeadline expiresAt={g.expires_at} />
              </>
            )}
            {g.kind === "invite" && <MoveDeadline expiresAt={g.expires_at} />}
            <div className="grid w-full grid-cols-2 gap-2">
              {g.host === me && <Button variant="ghost" className="action-btn action-ghost !h-auto min-h-11 !whitespace-normal" data-play-action="waiting_cancel" disabled={leavingHome} onClick={() => void cancelWaiting()}>{t("cancel")}</Button>}
              <Button asChild variant="ghost" className="action-btn action-ghost !h-auto min-h-11 !whitespace-normal"><Link to="/">{t("goHome")}</Link></Button>
            </div>
          </div>
        )}
      </main>
    );
  }

  const turn = game.turn();
  const myTurn = g.status === "active" && turn === myColor && new Date(g.expires_at).getTime() > now;
  const oppId = myColor === "w" ? g.black : g.white;
  const opp = oppId ? players[oppId] : null;
  const meP = players[me];
  const deadlineH = Math.min(48, Math.max(0, Math.ceil((new Date(g.expires_at).getTime() - now) / 3_600_000)));

  async function move(from: Square, to: Square, promotion?: "q" | "r" | "b" | "n") {
    if (!readGuard.active || readGuard.blocked) return;
    if (g?.status !== "active" || new Date(g.expires_at).getTime() <= Date.now()) { void load(); return; }
    const backup = game.pgn();
    readGuard.block();
    try {
      try { game.move({ from, to, ...(promotion ? { promotion } : {}) }); } catch { return; }
      prevPgn.current = game.pgn();
      setD((x) => (x ? { ...x } : x));
      feedback(game.inCheck() ? "check" : "move");
      notifyCheck();
      const r = await timed("move", () => makeMove({ data: { ...getCred(), gameId: id, from, to, ...(promotion ? { promotion } : {}) } })).catch((error: unknown) => { if (readGuard.active) reportError("online_move_failed", error); return { ok: false }; });
      if (!readGuard.active) return;
      if (!r.ok) {
        // The server did not accept the move shown on this phone: position mismatch or lost call.
        reportPlay("online_move_rejected", { game: id, ply: game.history().length, online: navigator.onLine });
        game.reset();
        if (backup) game.loadPgn(backup);
        prevPgn.current = backup;
        setD((x) => (x ? { ...x } : x));
      }
    } finally {
      readGuard.unblock();
      if (readGuard.active) void load();
    }
  }
  function onBoardMove(from: Square, to: Square) {
    if (game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion)) setPromo({ from, to });
    else void move(from, to);
  }
  async function act(action: "resign" | "offerDraw" | "acceptDraw" | "declineDraw") {
    if (actionPending) return;
    setActionPending(true);
    setAsk(null);
    try {
      const result = await timed("action", () => gameAction({ data: { ...getCred(), gameId: id, action } }));
      if (!readGuard.active) return;
      if (!result.ok) { reportPlay("online_action_rejected", { game: id, action }); toast.error(t("error")); return; }
      reportPlay(ONLINE_ACTION_EVENT[action], { game: id, ply: game.history().length });
      if (action === "offerDraw") showNotice(t("drawOffered"));
      else if (action === "declineDraw") showNotice(t("drawDeclined"));
      void load();
    } catch (error) {
      if (readGuard.active) { reportError("online_action_failed", error); toast.error(t("error")); }
    } finally { setActionPending(false); }
  }
  async function say(i: number) {
    if (actionPending) return;
    setActionPending(true);
    setAsk(null);
    try {
      const result = await timed("chat", () => sendChat({ data: { ...getCred(), gameId: id, phrase: i } }));
      if (!readGuard.active) return;
      if (!result.ok) { reportPlay("online_chat_rejected", { game: id, phrase: i }); toast.error(t("error")); return; }
      reportPlay("online_chat_sent", { game: id, phrase: i });
      setBubble({ mine: true, text: t(CHAT[i] ?? "chat0"), sentAt: Date.now() });
    } catch (error) {
      if (readGuard.active) { reportError("online_chat_failed", error); toast.error(t("error")); }
    } finally { setActionPending(false); }
  }

  const card = (pid: string | null | undefined, c: "w" | "b") => {
    const p = pid ? players[pid] : null;
    return (
      <GamePlayerCard name={p ? `${p.country ? `${flagOf(p.country)} ` : ""}${displayName(p)}` : "…"} avatar={p?.avatar} color={c} rating={p ? formatRating(p.rating, p.rated_games) : undefined}
        active={g.status === "active" && turn === c ? (c === myColor ? "you" : "opp") : undefined}
        {...(p ? (() => { const on = pid === me || isOnline(p.last_seen, now); return { online: on, onlineLabel: t(on ? "online" : "offline") }; })() : {})} />
    );
  };
  const clock = (c: "w" | "b") => (
    <GameClock time={g.status === "active" && turn === c ? `${deadlineH}h` : "48h"} color={c}
      active={g.status === "active" && turn === c ? (c === myColor ? "you" : "opp") : undefined} />
  );
  const title = g.end_reason === "resign"
    ? t("resigned", { side: g.result === myColor ? t("opponent") : t("you") })
    : g.result === "d" ? t("draw") : g.result === myColor ? t("youWon") : t("youLost");
  const turnLabel = (c: "w" | "b") => {
    const resultTray = g.status === "finished" && !showResult ? (g.result === "w" || g.result === "b" ? g.result : myColor) : null;
    if (resultTray === c) return <button type="button" className="tray-turn tray-result" data-owner={c} data-mine={c === myColor} onClick={() => setShowResult(true)}><span>{title}</span></button>;
    if (g.status !== "active" || turn !== c) return null;
    const pid = c === myColor ? me : oppId;
    const p = pid ? players[pid] : null;
    return <div role="status" aria-live="polite" className="tray-turn" data-owner={c} data-mine={c === myColor}><span>{t("nameTurn", { name: p ? displayName(p) : "…" })}</span></div>;
  };
  const myDrawOffers = myColor === "w" ? g.draw_offers_w : g.draw_offers_b;
  const reasonText = g.end_reason === "resign" ? "" : g.end_reason === "timeout" && g.result !== "d" ? t("inactiveLoss") : g.end_reason === "checkmate" ? t("checkmate") : t("draw");
  const boardGame = gameAtPly(game, reviewPly);
  const reviewing = reviewPly !== null;
  void meP;

  return (
    <main className="play-layout online-play-layout">
      <header className="flex w-full max-w-[560px] items-center justify-between">
        <button className="play-back" data-play-action="back" aria-label={t("home")} disabled={leavingHome} onClick={() => void goHome()}><ArrowLeft className="size-5" /></button>
        <span className="brand-wordmark text-2xl">Mr B Chess</span>
        <button className="action-ghost flex size-11 items-center justify-center rounded-full" data-play-action="chat_open" aria-label={t("quickChat")} disabled={g.status !== "active" || actionPending} onClick={() => setAsk("chat")}><MessageCircle className="size-5" /></button>
      </header>
      <div className="play-col">
        <div className="player-top">
          <div className="player-profile-line">{card(oppId, myColor === "w" ? "b" : "w")}{clock(myColor === "w" ? "b" : "w")}</div><div className="relative"><CapturedPieces game={boardGame} mine={myColor === "w" ? "b" : "w"} />{turnLabel(myColor === "w" ? "b" : "w")}</div>
        </div>
        <ChessBoard key={reviewing ? `review-${reviewPly}` : "live"} game={boardGame} orientation={myColor} showHints={shouldShowMoveHints("online", null)} disabled={reviewing || !myTurn || !!promo} lastMove={lastMoveOf(boardGame)} emphasizeLastMove={reviewing || g.status === "finished"} flashLastMove={!reviewing && myTurn} onMove={onBoardMove} />
        <div className="player-bottom"><div className="relative"><CapturedPieces game={boardGame} mine={myColor} />{turnLabel(myColor)}</div><div className="player-profile-line">{clock(myColor)}{card(me, myColor)}</div></div>
        <BoardNotice notice={notice} />
        {bubble && <div className="chat-bubble" data-mine={bubble.mine}>{bubble.text}</div>}
      </div>
      <div className="play-side">
        <MoveHistory game={game} reviewPly={reviewPly} onReview={openReview} />
        {g.draw_offer && g.draw_offer !== myColor && g.status === "active" && (
          <div className="panel draw-offer-panel flex flex-col gap-2 p-3 text-center">
            <p className="font-semibold">{t("drawOffer", { side: opp ? displayName(opp) : "" })}</p>
            <div className="flex gap-2">
              <button className="action-btn action-ghost !h-11" data-play-action="draw_decline" disabled={actionPending} onClick={() => void act("declineDraw")}>{t("decline")}</button>
              <button className="action-btn action-gold !h-11" data-play-action="draw_accept" disabled={actionPending} onClick={() => void act("acceptDraw")}>{t("accept")}</button>
            </div>
          </div>
        )}
        {g.status === "finished" ? (
          <div className="game-actions" style={{ gridTemplateColumns: "1fr" }}>
            <Button variant="ghost" data-play-action="home" disabled={leavingHome} onClick={() => void goHome()} className="game-action-button">{t("home")}</Button>
          </div>
        ) : <div className="game-actions">
          <Button variant="ghost" data-play-action="draw_open" onClick={() => setAsk("offerDraw")} disabled={g.status !== "active" || actionPending || game.history().length < 2 || !!g.draw_offer || myDrawOffers >= MAX_DRAW_OFFERS} className="game-action-button game-action-draw"><Handshake className="size-4" /> {t("offerDraw")}</Button>
          <Button variant="ghost" data-play-action="resign_open" onClick={() => setAsk("resign")} disabled={g.status !== "active" || actionPending} className="game-action-button game-action-resign"><Flag className="size-4" /> {t("resign")}</Button>
        </div>}
      </div>

      <PromotionPicker
        open={!!promo}
        color={myColor}
        title={t("promote")}
        onCancel={() => setPromo(null)}
        onSelect={(piece) => {
          if (promo) void move(promo.from, promo.to, piece);
          setPromo(null);
        }}
      />
      <Modal open={ask === "offerDraw"} title={t("offerDraw")} onClose={() => setAsk(null)}>
        <p className="mb-4 text-center font-semibold">{t("offerDraw")}</p>
        <div className="flex gap-2">
          <button className="action-btn action-ghost" onClick={() => setAsk(null)}>{t("cancel")}</button>
          <button className="action-btn action-gold" data-play-action="draw_offer" disabled={actionPending} onClick={() => void act("offerDraw")}>{t("offerDraw")}</button>
        </div>
      </Modal>
      <Modal open={ask === "resign"} title={t("resign")} onClose={() => setAsk(null)}>
        <p className="mb-4 text-center font-semibold">{t("confirmResign")}</p>
        <div className="flex gap-2">
          <button className="action-btn action-ghost" onClick={() => setAsk(null)}>{t("cancel")}</button>
          <button className="action-btn action-gold" data-play-action="resign_confirm" disabled={actionPending} onClick={() => void act("resign")}>{t("resign")}</button>
        </div>
      </Modal>
      <Modal open={ask === "chat"} title={t("quickChat")} onClose={() => setAsk(null)}>
        <p className="mb-3 text-center font-semibold">{t("quickChat")}</p>
        <div className="chat-phrase-list grid grid-cols-2 gap-2">
          {CHAT.map((k, i) => <button key={k} className="action-btn action-ghost chat-phrase text-sm" data-play-action="chat_phrase" disabled={actionPending} onClick={() => void say(i)}>{t(k)}</button>)}
        </div>
      </Modal>
      <Modal open={showResult} title={title} onClose={() => setShowResult(false)}>
        <div className="space-y-4 text-center">
          <Piece color={g.result === "d" ? "w" : (g.result as "w" | "b")} type="k" className="mx-auto size-20" />
          <h2 className="brand-wordmark text-3xl">{title}</h2>
          {reasonText && <p className="text-muted-foreground">{reasonText}</p>}
          {typeof d?.ratingDelta === "number" && meP && <p className="font-semibold tabular-nums">{t("rating")}: {Math.round(meP.rating) - d.ratingDelta} <span className={d.ratingDelta >= 0 ? "text-primary" : "text-destructive"}>{formatDelta(d.ratingDelta)}</span> → {formatRating(meP.rating, meP.rated_games)}</p>}
          {d?.rematchOffer && <p className="rematch-offer">{t("rematchWants", { name: opp ? displayName(opp) : t("opponent") })}</p>}
          {oppId && <button className="action-btn action-gold" data-play-action="rematch" disabled={rematching || leavingHome} onClick={() => void rematch()}>{rematching ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}{t("rematch")}</button>}
          <button className="action-btn action-ghost" data-play-action="view_board" onClick={() => setShowResult(false)}><Eye className="size-4" />{t("viewBoard")}</button>
          <button className="action-btn action-ghost" data-play-action="home" disabled={leavingHome || rematching} onClick={() => void goHome()}>{t("home")}</button>
        </div>
      </Modal>
    </main>
  );
}

/** Yatzy-style quick search: centred status, progress bar, cancel and a 300×250 ad slot below. */
function QuickSearchScreen({ onCancel }: { onCancel: () => void }) {
  const { t } = useI18n();
  useBackHandler(true, onCancel);
  useEffect(() => {
    const show = () => { void showSearchBanner(); };
    const first = window.setTimeout(show, 350);
    window.addEventListener("resize", show);
    return () => { window.clearTimeout(first); window.removeEventListener("resize", show); void hideSearchBanner(); };
  }, []);
  return (
    <main className="quick-search-screen">
      <div className="quick-search-layout">
        <div className="quick-search-status">
          <div className="quick-search-icon"><Piece color="w" type="n" className="size-9" /></div>
          <h2 className="font-display text-xl font-bold text-foreground">{t("searching")}</h2>
          <p className="text-sm text-muted-foreground">{t("searchHint")}</p>
          <div className="quick-search-progress"><div style={{ animationDuration: `${QUICK_WAIT_MS}ms` }} /></div>
          <Button variant="secondary" data-play-action="search_cancel" className="h-11 w-full font-semibold" onClick={onCancel}>{t("cancel")}</Button>
        </div>
        <div className="quick-search-ad-area"><div data-search-ad-slot className="quick-search-ad-slot" aria-hidden="true" /></div>
      </div>
    </main>
  );
}
