import { LeaderboardName } from "@/components/LeaderboardName";
import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { useMe, usePreparedIdentity } from "@/hooks/use-me";
import { usePageCache } from "@/hooks/use-page-cache";
import { useI18n } from "@/lib/i18n";
import { readLeaderboardLists, type LeaderboardLists, type LeaderboardRow } from "@/lib/leaderboard-lists";
import { getStats, statsForMode, STATS_CHANGED, type Stats } from "@/lib/storage";
import { toast } from "sonner";
import { flagOf } from "@/lib/profile";
import { reportError } from "@/lib/report";
import { formatRating } from "@/lib/rating";
import { visibleLeaderboardRows } from "@/lib/leaderboard-display";

export const Route = createFileRoute("/leaderboard")({
  head: () => ({
    meta: [
      { title: "Statistik – Mr B Chess" },
      { name: "description", content: "Världens och ditt lands bästa schackspelare, din statistik och månadens flitigaste." },
      { property: "og:title", content: "Statistik – Mr B Chess" },
      { property: "og:description", content: "Världens och ditt lands bästa schackspelare, din statistik och månadens flitigaste." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Leaderboard,
});

type Row = LeaderboardRow;
type Lists = LeaderboardLists;

function Leaderboard() {
  const { t } = useI18n();
  const { me } = useMe();
  const identityId = usePreparedIdentity();
  const [lists, setLists] = usePageCache<Lists>("leaderboard.lists", "device");
  const country = me ? me.country : lists?.countryCode ?? null;
  const [stats, setStats] = usePageCache<Stats>("home.stats");
  const [mode, setMode] = useState<"all" | "ai" | "online">("all");
  useEffect(() => {
    const refresh = () => setStats(getStats());
    refresh();
    queueMicrotask(refresh);
    window.addEventListener("mrbchess:identity-ready", refresh);
    window.addEventListener(STATS_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("mrbchess:identity-ready", refresh);
      window.removeEventListener(STATS_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [me?.id, setStats]);
  useEffect(() => {
    if (!identityId) return;
    let disposed = false;
    let pending = false;
    const refresh = async () => {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const v = await readLeaderboardLists(country);
        if (disposed) return;
        setLists(v);
      } catch (error) {
        // A failed read must never replace real statistics with a false empty list.
        if (!disposed) { reportError("statistics_read_failed", error); toast.error(t("error")); }
      } finally { pending = false; }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener(STATS_CHANGED, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener(STATS_CHANGED, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [identityId, country, t, setLists]);

  const selected = stats ? statsForMode(stats, mode) : null;
  const winRate = selected?.played ? Math.round(selected.wins / selected.played * 100) : 0;
  const statRows: [string, string | number][] = [[t("played"), selected?.played ?? "…"], [t("wins"), selected?.wins ?? "…"], [t("losses"), selected?.losses ?? "…"], [t("draws"), selected?.draws ?? "…"], [t("winRate"), selected ? `${winRate}%` : "…"]];
  if (mode === "all") statRows.push([t("streak"), stats?.streak ?? "…"]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-3 px-5 pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))]">
      <PageHeader title={t("stats")} />
      <section className="flex flex-col gap-1">
        <p className="lb-section-title">{t("onlineStats")} · {t("allTime")}</p>
        <div className="flex gap-2" role="group" aria-label={t("onlineStats")}>
          {([["all", "allGames"], ["ai", "againstComputer"], ["online", "online"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} className="min-h-11 flex-1 rounded-md border border-border px-2 text-xs aria-pressed:border-primary aria-pressed:text-primary">{t(label)}</button>
          ))}
        </div>
        <div className="stat-grid" data-complete={mode === "all" || undefined}>
          {statRows.map(([l, n]) => (
            <div key={l} className="stat-cell"><div className="stat-num">{n}</div><div className="stat-label">{l}</div></div>
          ))}
        </div>
      </section>
      <Board title={t("monthActive")} sub={t("gamesThisMonth")} rows={lists?.month} me={identityId ?? undefined} empty={t("noRanking")} />
      <Board title={country ? `${flagOf(country)} ${t("country")}` : t("country")} sub={`${t("rating")} · ${t("allTime")}`} ranking rows={country ? (lists?.countryCode === country ? lists.country : undefined) : me ? [] : undefined} me={identityId ?? undefined} empty={country ? t("noRanking") : t("pickCountry")} />
      <Board title={t("world")} sub={`${t("rating")} · ${t("allTime")}`} ranking rows={lists?.world} me={identityId ?? undefined} empty={t("noRanking")} />
    </main>
  );
}

function Board({ title, sub, rows, me, empty, ranking = false }: { title: string; sub: string; rows: Row[] | undefined; me: string | undefined; empty: string; ranking?: boolean }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const visible = rows ? visibleLeaderboardRows(rows, me, expanded) : [];
  return (
    <section className="flex flex-col gap-1" aria-label={title}>
      <h2 className="lb-section-title">{title}</h2>
      <p className="lb-sub">{sub}</p>
      <div className="lb-card" role="table" aria-label={title}>
        <div className="lb-columns lb-column-head" role="row">
          <span role="columnheader" aria-label="#">#</span>
          <span role="columnheader" aria-label={t("country")} />
          <span role="columnheader">{t("name")}</span>
          <span role="columnheader" className="text-right">{t("played")}</span>
          <span role="columnheader" className="text-right">{t("rating")}</span>
        </div>
        {rows === undefined && Array.from({ length: 3 }, (_, i) => <div key={i} className="lb-row lb-row-loading" aria-hidden="true"><span className="loading-line w-full" /></div>)}
        {rows?.length === 0 && <div className="lb-row"><span className="text-xs text-muted-foreground">{empty}</span></div>}
        {visible.map(({ row: r, rank }, i) => (
          <Fragment key={r.player}>
          {!expanded && rank > 5 && i === 5 && <div className="border-t border-dashed border-border" aria-hidden="true" />}
          <div className="lb-row lb-columns" data-me={r.player === me} role="row">
            <span className="lb-rank" data-top={rank <= 3} role="cell">{rank}</span>
            <span className="lb-flag" role="cell" aria-label={r.country ?? t("noCountry")}>{r.country ? flagOf(r.country) : "🌐"}</span>
            <div className="lb-name py-1" role="cell">
              <LeaderboardName player={r.player} me={me} name={r.name} country={r.country} playerNumber={Number(r.player_number)} showCountry={false} />
            </div>
            <span className="lb-value text-right" role="cell">{Number(ranking ? r.played : r.score)}</span>
            <span className="lb-value text-right" role="cell">{ranking ? Number(r.score) : r.rating == null ? "—" : formatRating(r.rating, null)}</span>
          </div>
          </Fragment>
        ))}
      </div>
      {rows && rows.length > 5 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="min-h-11 rounded-md border border-border px-3 text-xs text-primary">
        {expanded ? t("showLess") : t("showAllPlayers", { n: rows.length })}
      </button>}
    </section>
  );
}
