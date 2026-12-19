import { createServerFn } from "@tanstack/react-start";
import { clearSession, updateSession, useSession } from "@tanstack/react-start/server";
import { z } from "zod";
import { canReceiveTestPush } from "./push-delivery";
import { buildAdminStats, isAdminVisibleEvent, type AdminAppDay, type AdminEvent, type AdminMatch, type AdminPlayer } from "./admin-stats";
import { buildRetention } from "./admin-retention";
import { ADMIN_SESSION_SECONDS, isAdminSession, type AdminSession } from "./admin-session";
import { verifyHubToken } from "./admin-hub";
import { db, enforceAbuseLimit, requestSubject } from "./server/core";
import { sanitizeDiagnosticDetail } from "./diagnostics";

function sessionConfig() {
  const password = process.env["ADMIN_SESSION_SECRET"];
  if (!password) throw new Error("admin_unavailable");
  return {
    password,
    name: "mrbchess_admin",
    maxAge: ADMIN_SESSION_SECONDS,
    cookie: {
      httpOnly: true,
      // The preview runs inside a cross-site frame, where lax cookies are dropped.
      secure: true,
      sameSite: "none" as const,
      partitioned: true,
      path: "/",
    },
  };
}

async function checkPassword(pw: string) {
  const subject = requestSubject("admin");
  await enforceAbuseLimit("admin_requests", subject);
  await enforceAbuseLimit("admin_failures", subject, false);
  const want = process.env["ADMIN_PASSWORD"];
  if (!want || pw !== want) {
    await enforceAbuseLimit("admin_failures", subject);
    throw new Error("wrong_password");
  }
}

async function adminClient(hubToken: string | undefined, hubSecret: string | undefined) {
  const subject = requestSubject("admin");
  await enforceAbuseLimit("admin_requests", subject);
  await enforceAbuseLimit("admin_failures", subject, false);
  if (hubToken) {
    if (!(await verifyHubToken(hubToken, hubSecret))) throw new Error("wrong_password");
    return db();
  }
  const session = await useSession<AdminSession>(sessionConfig());
  if (!isAdminSession(session.data)) throw new Error("wrong_password");
  return db();
}

export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    await checkPassword(data.password);
    await updateSession<AdminSession>(sessionConfig(), { admin: true });
    return { ok: true as const };
  });

export const adminLogout = createServerFn({ method: "POST" })
  .handler(async () => {
    await clearSession(sessionConfig());
    return { ok: true as const };
  });

/** Admin statistics count from this Stockholm day; earlier activity was pre-release testing. */
export const ADMIN_STATS_START_DAY = "2026-11-24";
const ADMIN_STATS_START_AT = "2026-11-23T23:00:00Z";
const Period = z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30);
const HubToken = z.string().max(256).optional();

/** Native statistics: a fixed 30-day table plus a selectable 7/30/90-day analysis. */
export const adminStats = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ days: Period, hubToken: HubToken }).parse(d))
  .handler(async ({ data }) => {
    const a = await adminClient(data.hubToken, process.env["HUB_SHARED_SECRET"]);
    const historyDays = data.days + 30;
    // Retention needs the full activity history; event and match reads stay period-bounded below.
    const since = ADMIN_STATS_START_DAY;
    const eventSince = new Date(Math.max(Date.now() - historyDays * 86_400_000, Date.parse(ADMIN_STATS_START_AT))).toISOString();
    const { data: tests, error: testError } = await a.from("players").select("id, player_number, deleted_at").eq("is_test", true);
    if (testError) throw new Error("stats_read_failed");
    const testIds = new Set((tests ?? []).map((t) => t.id));
    const players: AdminPlayer[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: rows, error } = await a.from("players").select("id, created_at, platform, deleted_at").in("platform", ["ios", "android"]).order("id").range(from, from + 999);
      if (error) throw new Error("stats_read_failed");
      players.push(...(rows ?? []).filter((p) => p.created_at >= ADMIN_STATS_START_AT));
      if (!rows || rows.length < 1000) break;
    }
    const appDays: AdminAppDay[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: rows, error } = await a.from("app_days").select("player, day, platform").gte("day", since).in("platform", ["ios", "android"]).order("day").order("player").range(from, from + 999);
      if (error) throw new Error("stats_read_failed");
      appDays.push(...(rows ?? []));
      if (!rows || rows.length < 1000) break;
    }
    const collected: AdminEvent[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: rows, error } = await a.from("client_events").select("player, kind, name, platform, detail, created_at").in("platform", ["ios", "android"]).gte("created_at", eventSince).order("created_at", { ascending: false }).order("id").range(from, from + 999);
      if (error) throw new Error("event_stats_failed");
      collected.push(...(rows ?? []).map((event) => ({ ...event, detail: event.detail === null ? null : sanitizeDiagnosticDetail(event.detail) })));
      if (!rows || rows.length < 1000) break;
    }
    const events = collected.filter(isAdminVisibleEvent);
    const matches: AdminMatch[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: rows, error } = await a.from("matches").select("white, black, finished_at, game_id, counts").gte("finished_at", eventSince).not("game_id", "is", null).order("finished_at", { ascending: false }).order("id").range(from, from + 999);
      if (error) throw new Error("stats_read_failed");
      matches.push(...(rows ?? []));
      if (!rows || rows.length < 1000) break;
    }
    const { data: gameRows, error: gameError } = await a.from("games").select("id, status, kind, host, white, black, invitee").in("status", ["active", "waiting"]).limit(5000);
    if (gameError) throw new Error("stats_read_failed");
    const eligibleIds = new Set(players.filter((player) => !testIds.has(player.id) && !player.deleted_at).map((player) => player.id));
    const liveRows = (gameRows ?? []).filter((game) => eligibleIds.has(game.host) && [game.white, game.black, game.invitee].every((id) => !id || eligibleIds.has(id)));
    const liveGames = {
      active: liveRows.filter((game) => game.status === "active").length,
      waiting: liveRows.filter((game) => game.status === "waiting").length,
      byKind: Object.entries(liveRows.reduce<Record<string, number>>((all, game) => ({ ...all, [`${game.status}:${game.kind}`]: (all[`${game.status}:${game.kind}`] ?? 0) + 1 }), {})),
    };
    const eligibleEvents = events.filter((e) => !e.player || eligibleIds.has(e.player));
    const stats = buildAdminStats({ players, appDays, events, matches, testIds });
    const periodStats = buildAdminStats({ players, appDays, events, matches, testIds, periodDays: data.days });
    const periodStart = Date.now() - data.days * 86_400_000;
    const periodEvents = eligibleEvents.filter((event) => Date.parse(event.created_at) >= periodStart);
    const group = (kind: string) => Object.entries(periodEvents.filter((e) => e.kind === kind).reduce<Record<string, number>>((m, e) => ({ ...m, [e.name]: (m[e.name] ?? 0) + 1 }), {})).sort((x, y) => y[1] - x[1]);
    return {
      ...stats,
      days: stats.days.filter((d) => d.day >= ADMIN_STATS_START_DAY),
      periodStats: { ...periodStats, days: periodStats.days.filter((d) => d.day >= ADMIN_STATS_START_DAY) },
      period: data.days,
      retention: buildRetention(players.filter((p) => p.created_at >= ADMIN_STATS_START_AT), appDays, testIds),
      liveGames,
      ads: group("ad"), errors: group("error"), play: group("play"),
      recentErrors: periodEvents.filter((e) => e.kind === "error").slice(0, 20),
      diagnostics: periodEvents.filter((e) => e.kind === "ad" && e.name.startsWith("app_open")).slice(0, 100),
      testPlayers: (tests ?? []).filter((t) => !t.deleted_at).map((t) => t.player_number),
    };
  });

export const adminSetTest = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ playerNumber: z.number().int(), isTest: z.boolean(), hubToken: HubToken }).parse(d))
  .handler(async ({ data }) => {
    const a = await adminClient(data.hubToken, process.env["HUB_SHARED_SECRET"]);
    const { data: upd, error } = await a.from("players").update({ is_test: data.isTest }).eq("player_number", data.playerNumber).is("deleted_at", null).select("id");
    if (error) throw new Error("test_player_update_failed");
    return { ok: !!upd?.length };
  });

export const adminPushTest = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ playerNumber: z.number().int(), hubToken: HubToken }).parse(d))
  .handler(async ({ data }) => {
    const a = await adminClient(data.hubToken, process.env["HUB_SHARED_SECRET"]);
    const { data: player, error } = await a.from("players").select("id, is_test").eq("player_number", data.playerNumber).is("deleted_at", null).maybeSingle();
    if (error) throw new Error("test_player_read_failed");
    if (!player) return { result: "not_found" as const };
    // Test notifications reach only devices explicitly marked as test devices, never ordinary players.
    if (!canReceiveTestPush(player)) return { result: "not_test_device" as const };
    const { notifyTest } = await import("./server/core");
    return { result: await notifyTest(a, player.id) };
  });
