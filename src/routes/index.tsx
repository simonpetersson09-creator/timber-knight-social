import { PushOffer } from "@/components/PushPrompt";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Globe, Settings, Users, UserPlus, Cpu, Infinity as InfinityIcon, Trophy, ChevronDown, Gamepad2, Percent, Handshake, Flame, Play, Send, Clock, Loader2, Crown, Hourglass } from "lucide-react";
import { formatRating } from "@/lib/rating";
import { toast } from "sonner";
import { getCred } from "@/lib/identity";
import { useMe, usePreparedIdentity } from "@/hooks/use-me";
import { usePageCache } from "@/hooks/use-page-cache";
import { startPageRefresh } from "@/lib/page-refresh";
import { MoveDeadline } from "@/components/MoveDeadline";
import { cancelGame, joinGame, myOnline, quickMatch } from "@/lib/online.functions";
import { Button } from "@/components/ui/button";
import { BrandIcon } from "@/components/BrandIcon";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { readLeaderboardLists, type LeaderboardLists } from "@/lib/leaderboard-lists";

import { displayName } from "@/lib/profile";
import { report, reportError, reportPlay } from "@/lib/report";

import { LanguageSheet } from "@/components/LanguageSheet";
import { type Level } from "@/lib/engine";
import { useI18n } from "@/lib/i18n";
import {
  CLOCKS, MAX_SAVED, SAVED_GAME_TTL_MS, STATS_CHANGED, clockLabel, createGame, deleteGame, getStats, listGames, turnOf,
  type SavedGame, type Stats,
} from "@/lib/storage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mr B Chess – Ladda ner och spela schack" },
      { name: "description", content: "Ladda ner Mr B Chess och spela schack på ett handgjort träbräde mot datorn eller vänner." },
      { property: "og:title", content: "Mr B Chess – Ladda ner och spela schack" },
      { property: "og:description", content: "Ladda ner Mr B Chess och spela schack på ett handgjort träbräde mot datorn eller vänner." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const QUICK_LEVELS = ["beginner", "medium", "hard", "master"] as const satisfies readonly Level[];

const item = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

function Home() {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const [games, setGames] = useState<SavedGame[]>([]);
  const [stats, setStats] = usePageCache<Stats>("home.stats");
  const [open, setOpen] = useState<"ai" | null>(null);
  const { me } = useMe();
  const identityId = usePreparedIdentity();
  const [cachedOnline, setOnline] = usePageCache<OnlineRow[]>("home.online", "device");
  // Share the last successful statistics readback with the statistics page across app starts.
  const [cachedLists, setLists] = usePageCache<LeaderboardLists>("leaderboard.lists", "device");
  const listsWarm = cachedLists !== null;
  useEffect(() => {
    if (!me || listsWarm) return;
    let alive = true;
    void readLeaderboardLists(me.country ?? null).then((v) => { if (alive) setLists(v); }).catch(() => { /* the statistics page reads and reports itself */ });
    return () => { alive = false; };
  }, [me?.id, me?.country, listsWarm, setLists]);
  const online = cachedOnline ?? [];
  const [closingOnline, setClosingOnline] = useState<string | null>(null);
  const closingRef = useRef(false);
  const [level, setLevel] = useState<(typeof QUICK_LEVELS)[number]>("beginner");
  const [clock, setClock] = useState(0);
  const [langOpen, setLangOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [quickTop, setQuickTop] = useState<number | null>(null);
  const [startingQuick, setStartingQuick] = useState(false);
  const homeStack = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const refresh = () => { setGames(listGames()); setStats(getStats()); };
    refresh();
    window.addEventListener(STATS_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 15_000);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(STATS_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [me?.id]);

  useEffect(() => {
    if (!identityId) return;
    let alive = true;
    const stop = startPageRefresh(async () => {
      try {
        const rows = await myOnline({ data: getCred() });
        if (alive) setOnline(rows);
      } catch (error) {
        // A first-time identity may still be registering; profile completion restarts this read.
        if (alive && me) reportError("ongoing_games_read_failed", error);
      }
    }, 15_000);
    return () => { alive = false; stop(); };
  }, [identityId, me?.id, setOnline]);
  async function acceptInvite(id: string) {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosingOnline(id);
    try {
      reportPlay("online_invite_accepted", { game: id });
      await navigate({ to: "/match", search: { id: `accept:${id}` } });
    } catch (error) {
      reportError("online_invite_accept_failed", error);
      toast.error(t("error"));
    } finally {
      closingRef.current = false;
      setClosingOnline(null);
    }
  }
  async function closeOnline(id: string) {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosingOnline(id);
    try {
      const result = await cancelGame({ data: { ...getCred(), gameId: id } });
      if (!result.ok) { reportError("online_game_close_failed", "server rejected close"); toast.error(t("error")); return; }
      setOnline((rows) => (rows ?? []).filter((row) => row.id !== id));
      report("play", "online_game_closed", id);
    } catch (error) {
      reportError("online_game_close_failed", error);
      toast.error(t("error"));
    } finally { closingRef.current = false; setClosingOnline(null); }
  }

  const full = games.length >= MAX_SAVED;
  function toggleQuick() {
    if (quickTop === null && homeStack.current) {
      const stack = homeStack.current;
      const main = stack.parentElement;
      const mainBox = main?.getBoundingClientRect();
      const paddingTop = main ? Number.parseFloat(getComputedStyle(main).paddingTop) : 0;
      setQuickTop(Math.max(0, stack.getBoundingClientRect().top - (mainBox?.top ?? 0) - paddingTop));
    }
    setOpen(open === "ai" ? null : "ai");
  }
  async function start() {
    if (startingQuick || full) return;
    setStartingQuick(true);
    try {
      reportPlay("quick_match_requested", { level, clock, savedGames: games.length });
      await navigate({ to: "/match", search: { id: "new", level, clock } });
    } catch (error) {
      reportError("quick_start_navigation_failed", error);
      toast.error(t("error"));
    } finally {
      setStartingQuick(false);
    }
  }
  function remove(id: string) {
    const game = games.find((row) => row.id === id);
    deleteGame(id);
    setGames(listGames());
    if (game) report("play", "local_game_abandoned", JSON.stringify({ game: id, level: game.level, mode: game.mode }));
  }

  const winRate = stats && stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;

  return (
    <main className="relative flex min-h-dvh flex-col items-center overflow-x-hidden px-6 pt-[calc(28px+env(safe-area-inset-top))] pb-[calc(28px+env(safe-area-inset-bottom))]">
      <motion.div ref={homeStack} className="home-stack" style={{ marginTop: quickTop ?? 24 }} initial={false} animate="show">
        <motion.div variants={item} transition={{ duration: 0.45, ease: "easeOut" }} className="mb-8 space-y-1 text-center sm:mb-10">
          <motion.div className="mx-auto mb-2 size-28 drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)] sm:size-32"
            animate={reducedMotion ? false : { rotate: [0, 0, 4, -3, 0], scale: [1, 1, 1.05, 1.02, 1] }}
            transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 3, ease: "easeInOut" }}>
            <BrandIcon className="size-full" />
          </motion.div>
          <h1 className="brand-wordmark text-4xl sm:text-5xl">Mr B Chess</h1>
          <p className="brand-tagline">{t("tagline")}</p>
        </motion.div>

        {online.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="field-label text-center">{t("playOnline")}</p>
            {online.map((g) => <OnlineCard key={g.id} g={g} busy={closingOnline !== null} closing={closingOnline === g.id} onAccept={() => acceptInvite(g.id)} onDecline={() => void closeOnline(g.id)} />)}
          </div>
        )}
        {games.length > 0 && (
          <div className="flex flex-col gap-2">
            {games.map((g) => <GameCard key={g.id} g={g} onDelete={() => remove(g.id)} />)}
          </div>
        )}

        <motion.div variants={item} transition={{ duration: 0.45, ease: "easeOut" }} className="flex flex-col gap-[7px]">
          <Button className="action-btn action-blue" data-play-action="quick_toggle" onClick={toggleQuick} aria-expanded={open === "ai"} aria-controls="quick-play-setup">
            <Gamepad2 /> {t("playComputer")} <ChevronDown className="quick-chevron" data-open={open === "ai"} />
          </Button>
          <AnimatePresence initial={false}>
            {open === "ai" && (
              <Expand>
                <p className="field-label">{t("level")}</p>
                <div className="level-grid">
                  {QUICK_LEVELS.map((l) => (
                    <Button variant="ghost" key={l} className="level-btn" data-play-action={`level_${l}`} data-level={l} data-active={level === l} aria-pressed={level === l} onClick={() => setLevel(l)}>{t(l)}</Button>
                  ))}
                </div>
                <ClockPicker value={clock} onChange={setClock} />
                <StartButton full={full} busy={startingQuick} onClick={() => void start()} />
              </Expand>
            )}
          </AnimatePresence>

          <Button asChild variant="ghost" className="action-btn action-blue" data-play-action="play_friend"><Link to="/online" preload="viewport">
            <Users /> {t("playOnline")}
          </Link></Button>
          <Button asChild className="action-btn action-blue" data-play-action="statistics"><Link to="/leaderboard" preload="viewport">
            <Trophy /> {t("stats")}
          </Link></Button>
        </motion.div>

        <motion.div variants={item} transition={{ duration: 0.45, ease: "easeOut" }} className="grid w-full grid-cols-3 place-items-center gap-1 pt-2">
          <Round label={t("language")} action="language" onClick={() => setLangOpen(true)}><Globe className="size-4" /></Round>
          <Round label={t("settings")} to="/settings"><Settings className="size-4" /></Round>
          <Round label={t("friends")} to="/friends"><UserPlus className="size-4" /></Round>
        </motion.div>

        {(
          <motion.div variants={item} transition={{ duration: 0.45, ease: "easeOut" }} className="mt-2 flex flex-col gap-1.5">
            <Button variant="ghost" className="h-7 flex items-center justify-center gap-1.5" data-play-action="own_stats_toggle" onClick={() => { if (!more) report("play", "stats_opened"); setMore(!more); }} aria-expanded={more}>
              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{t("stats")} · {t("allTime")}</span>
              <ChevronDown className={`size-3 text-muted-foreground transition-transform ${more ? "rotate-180" : ""}`} />
            </Button>
            <div className="grid grid-cols-4 gap-1.5">
              <Tile icon={Crown} n={me ? formatRating(me.rating, me.rated_games) : "—"} l={t("rating")} />
              <Tile icon={Gamepad2} n={stats?.played ?? "…"} l={t("played")} />
              <Tile icon={Trophy} n={stats?.wins ?? "…"} l={t("wins")} />
              <Tile icon={Percent} n={stats?.played ? `${winRate}%` : "—"} l={t("winRate")} />
            </div>
            {more && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-4 gap-1.5">
                  <Tile icon={Handshake} n={stats?.draws ?? "…"} l={t("draws")} />
                  <Tile icon={Flame} n={stats?.streak ?? "…"} l={t("streak")} />
                  {(["ai", "online"] as const).map((mode) => {
                    const row = stats?.byMode?.[mode];
                    return <Tile key={mode} icon={mode === "ai" ? Gamepad2 : Users} n={`${row?.wins ?? 0}/${row?.played ?? 0}`} l={mode === "ai" ? t("computer") : t("online")} />;
                  })}
                </div>
                <div className="panel px-3 py-2">
                  <div className="mb-1 grid grid-cols-[1fr_repeat(3,3rem)] gap-1 text-[9px] uppercase text-muted-foreground"><span>{t("level")}</span><span className="text-right">{t("played")}</span><span className="text-right">{t("wins")}</span><span className="text-right" title={t("winRate")} aria-label={t("winRate")}>%</span></div>
                  <div className="space-y-1">{QUICK_LEVELS.map((level) => {
                    const row = stats?.byLevel?.[level];
                    return <div key={level} className="grid grid-cols-[1fr_repeat(3,3rem)] items-center gap-1 text-xs"><span>{t(level)}</span><span className="text-right tabular-nums" title={t("played")}>{row?.played ?? 0}</span><span className="text-right tabular-nums" title={t("wins")}>{row?.wins ?? 0}</span><span className="text-right tabular-nums" title={t("winRate")}>{row?.played ? `${Math.round(row.wins / row.played * 100)}%` : "—"}</span></div>;
                  })}</div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </motion.div>
      <LanguageSheet open={langOpen} onClose={() => setLangOpen(false)} />
    <PushOffer />
    </main>
  );
}

type OnlineRow = Awaited<ReturnType<typeof myOnline>>[number];

function OnlineCard({ g, busy, closing, onAccept, onDecline }: { g: OnlineRow; busy: boolean; closing: boolean; onAccept: () => void; onDecline: () => void }) {
  const { t } = useI18n();
  const name = g.opponent ? displayName(g.opponent) : "…";
  if (g.role === "invited") return (
    <div className="game-card card-invite">
      <span className="card-chip"><PlayerAvatar avatar={g.opponent?.avatar} /></span>
      <span className="card-body"><span className="card-name">{t("invitedBy", { name })}</span>
        <MoveDeadline expiresAt={g.expires_at} /></span>
      <Button variant="ghost" className="card-pill card-pill-action" data-play-action="invite_accept" disabled={busy} onClick={onAccept}>{t("accept")}</Button>
      <Button variant="ghost" className="card-pill" data-play-action="invite_decline" disabled={busy} onClick={onDecline}>{closing ? <Loader2 className="animate-spin" /> : t("decline")}</Button>
    </div>
  );
  if (g.role === "host") return (
    <div className="game-card card-invite">
      <Link to="/match" search={{ id: g.id }} className="card-link" data-play-action="resume_online">
        <span className="card-chip">{g.kind === "lobby" ? <Users /> : <Send />}</span>
        <span className="card-body"><span className="card-name">{g.kind === "lobby" ? t("lobbyOpen", { code: g.code ?? "" }) : name}</span>
          <span className="card-sub"><span className="card-dot" />{g.kind === "lobby" ? `${t("waitingShort")}…` : t("waitingFor", { name })}</span>
          <MoveDeadline expiresAt={g.expires_at} /></span>
      </Link>
      <Button variant="ghost" className="card-pill" data-play-action="waiting_close" disabled={busy} onClick={onDecline}>{closing ? <Loader2 className="animate-spin" /> : g.kind === "lobby" ? t("close") : t("cancel")}</Button>
    </div>
  );
  return (
    <div className={`game-card card-active-game ${g.myTurn ? "card-you" : "card-opp"}`}>
      <Link to="/match" search={{ id: g.id }} className="card-link" data-play-action="resume_online">
        <span className={`card-chip${g.myTurn ? " card-chip-light" : ""}`}><Play /></span>
        <span className="card-body"><span className="card-name">{name}</span>
          <span className="card-sub">♟ {g.moveNo}</span>
          <MoveDeadline expiresAt={g.expires_at} />
        </span>
        <span className={g.myTurn ? "card-pill card-pill-action animate-pulse" : "card-pill"}>{g.myTurn ? t("yourTurn") : t("opponentTurn")}</span>
      </Link>
      <Button variant="ghost" className="card-pill" data-play-action="online_close" disabled={busy} onClick={onDecline}>{closing ? <Loader2 className="animate-spin" /> : t("close")}</Button>
    </div>
  );
}

function Expand({ children }: { children: React.ReactNode }) {
  return (
    <motion.div id="quick-play-setup" className="setup-expand"
      initial={{ height: 0, opacity: 0, y: -8 }}
      animate={{ height: "auto", opacity: 1, y: 0 }}
      exit={{ height: 0, opacity: 0, y: -8 }}
      transition={{ height: { duration: 0.24, ease: "easeOut" }, opacity: { duration: 0.16 }, y: { duration: 0.22, ease: "easeOut" } }}>
      <div className="panel setup-panel">{children}</div>
    </motion.div>
  );
}

function ClockPicker({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  const { t } = useI18n();
  return (
    <>
      <p className="field-label">{t("clock")}</p>
      <div className="seg">
        {CLOCKS.map((c, i) => (
          <Button variant="ghost" key={i} data-play-action="clock_option" data-active={value === i} onClick={() => onChange(i)} className="!px-1 text-xs">
            {c ? clockLabel(c) : <InfinityIcon className="mx-auto size-4" />}
          </Button>
        ))}
      </div>
      <p className="quick-clock-description">{t(`clockDesc${value}` as "clockDesc0")}</p>
    </>
  );
}

function StartButton({ full, busy, onClick }: { full: boolean; busy: boolean; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <>
      {full && <p className="text-center text-xs text-destructive">{t("maxSaved")}</p>}
      <Button variant="ghost" className="action-btn action-gold quick-start" data-play-action="start_quick" disabled={full || busy} onClick={onClick}>{busy ? <Loader2 className="mx-auto size-5 animate-spin" /> : t("start")}</Button>
    </>
  );
}

function Tile({ icon: Icon, n, l }: { icon: typeof Trophy; n: number | string; l: string }) {
  return <div className="home-tile"><Icon className="size-3 text-primary/70" /><span className="home-tile-num">{n}</span><span className="home-tile-label">{l}</span></div>;
}

function GameCard({ g, onDelete }: { g: SavedGame; onDelete: () => void }) {
  const { t } = useI18n();
  const yours = turnOf(g.pgn) === g.human;
  return (
    <div className={`game-card ${yours ? "card-you" : "card-opp"}`}>
      <Link to="/play" search={{ id: g.id }} className="card-link" data-play-action="resume_local">
        <span className={`card-chip${yours ? " card-chip-light" : ""}`}><Cpu /></span>
        <span className="card-body"><span className="card-name">{t("computer")} · {t(g.level)}</span>
          <MoveDeadline expiresAt={new Date(g.updatedAt + SAVED_GAME_TTL_MS).toISOString()} hint={t("savedGameExpires")} icon={Hourglass} /></span>
        <span className={yours ? "card-pill card-pill-action animate-pulse" : "card-pill"}>{yours ? t("yourTurn") : t("computerTurn")}</span>
      </Link>
      <Button variant="ghost" className="card-pill" data-play-action="local_close" onClick={onDelete}>{t("close")}</Button>
    </div>
  );
}

function Round({ label, to, action, onClick, children }: { label: string; to?: "/settings" | "/profile" | "/friends" | "/leaderboard"; action?: string; onClick?: () => void; children: React.ReactNode }) {
  const inner = <><span className="round-btn">{children}</span><span className="round-label">{label}</span></>;
  const cls = "flex h-auto w-[96px] max-w-full min-w-0 flex-col items-center gap-1.5 bg-transparent p-0 hover:bg-transparent hover:text-foreground active:scale-[0.92] transition-transform";
  return to ? <Link to={to} preload="viewport" className={cls} aria-label={label}>{inner}</Link> : <Button variant="ghost" className={cls} aria-label={label} data-play-action={action} onClick={onClick}>{inner}</Button>;
}
