import { PlayerAvatar } from "@/components/PlayerAvatar";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { PageHeader } from "@/components/PageHeader";
import { useMe } from "@/hooks/use-me";
import { usePageCache } from "@/hooks/use-page-cache";
import { useI18n } from "@/lib/i18n";
import { getLeaderboard } from "@/lib/online.functions";
import { getStats, STATS_CHANGED, type Stats } from "@/lib/storage";
import { toast } from "sonner";
import { displayName, flagOf } from "@/lib/profile";
import { reportError } from "@/lib/report";
import { formatRating } from "@/lib/rating";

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

type Row = Awaited<ReturnType<typeof getLeaderboard>>[number];
type Lists = { world: Row[]; country: Row[]; month: Row[] };

function Leaderboard() {
  const { t } = useI18n();
  const { me } = useMe();
  const [lists, setLists] = usePageCache<Lists>("leaderboard.lists");
  const [stats, setStats] = usePageCache<Stats>("home.stats");
  useEffect(() => {
    const refresh = () => setStats(getStats());
    refresh();
    window.addEventListener(STATS_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener(STATS_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [me?.id, setStats]);
  useEffect(() => {
    if (!me) return;
    let disposed = false;
    let pending = false;
    const country = me?.country ?? null;
    const get = (kind: "year" | "month", c: string | null) => getLeaderboard({ data: { kind, country: c } });
    const refresh = async () => {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const [world, c, month] = await Promise.all([
          get("year", null),
          country ? get("year", country) : Promise.resolve([] as Row[]), get("month", null),
        ]);
        if (disposed) return;
        const v = { world, country: c, month };
        setLists(v);
      } catch (error) {
        // A failed read must never replace real statistics with a false empty list.
        if (!disposed) { reportError("statistics_read_failed", error); toast.error(t("error")); }
      } finally { pending = false; }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener(STATS_CHANGED, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
      window.removeEventListener(STATS_CHANGED, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [me?.id, me?.country, t]);

  const winRate = stats?.played ? Math.round(stats.wins / stats.played * 100) : 0;
  const statRows: [string, string | number][] = [[t("played"), stats?.played ?? "…"], [t("wins"), stats?.wins ?? "…"], [t("draws"), stats?.draws ?? "…"], [t("winRate"), stats ? `${winRate}%` : "…"], [t("streak"), stats?.streak ?? "…"]];
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-3 px-5 pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))]">
      <PageHeader title={t("stats")} />
      <section className="flex flex-col gap-1">
        <p className="lb-section-title">{t("onlineStats")} · {t("allTime")}</p>
        <div className="stat-grid">
          {statRows.map(([l, n]) => (
            <div key={l} className="stat-cell"><div className="stat-num">{n}</div><div className="stat-label">{l}</div></div>
          ))}
        </div>
      </section>
      <Board title={t("world")} sub={t("winsThisYear")} rows={lists?.world} me={me?.id} empty={t("noRanking")} />
      <Board title={me?.country ? `${flagOf(me.country)} ${t("country")}` : t("country")} sub={t("winsThisYear")} rows={me?.country ? lists?.country : []} me={me?.id} empty={me?.country ? t("noRanking") : t("pickCountry")} />
      <Board title={t("monthActive")} sub={t("gamesThisMonth")} rows={lists?.month} me={me?.id} empty={t("noRanking")} />
    </main>
  );
}

function Board({ title, sub, rows, me, empty }: { title: string; sub: string; rows: Row[] | undefined; me: string | undefined; empty: string }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-1">
      <p className="lb-section-title">{title}</p>
      <p className="lb-sub">{sub}</p>
      <div className="lb-card">
        {rows === undefined && Array.from({ length: 3 }, (_, i) => <div key={i} className="lb-row" aria-hidden="true"><span className="loading-line w-full" /></div>)}
        {rows?.length === 0 && <div className="lb-row"><span className="text-xs text-muted-foreground">{empty}</span></div>}
        {rows?.map((r, i) => (
          <div key={r.player} className="lb-row" data-me={r.player === me}>
            <span className="lb-rank" data-top={i < 3}>{i + 1}</span>
            <span className="lb-avatar friend-avatar"><PlayerAvatar avatar={r.avatar} /></span>
            <div className="lb-name py-1">
              <div className="truncate">{r.country && `${flagOf(r.country)} `}{displayName({ name: r.name, player_number: Number(r.player_number) })}</div>
              <div className="truncate text-[10px] text-muted-foreground">{t("rating")} · {r.rating == null ? "—" : formatRating(r.rating, null)}</div>
            </div>
            <span className="lb-value">{Number(r.score)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
