import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cleanName, friendCode, mayViewPhoto } from "./profile";
import { COMPUTER_RATINGS, serverResetPatch } from "./rating";
import { sanitizeDiagnosticDetail, sanitizeDiagnosticText } from "./diagnostics";
import { Cred, PLAYER_COLS as COLS, allMatches, auth, db, deliverPushBatch, enforceAbuseLimit, requestSubject, sha256 as hash, stockholmDay } from "./server/core";

export const registerPlayer = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({
    platform: z.enum(["ios", "android", "web"]).default("web"), tz: z.string().max(60).nullable().default(null), lang: z.string().max(8).default("en"), country: z.string().length(2).nullable().default(null),
  }).parse(d))
  .handler(async ({ data }) => {
    const a = await db();
    const { data: existing } = await a.from("players").select("id").eq("id", data.id).maybeSingle();
    if (!existing) {
      // Only brand-new identities consume the registration quota; returning devices re-check in on every app open.
      await enforceAbuseLimit("register", requestSubject());
      const { error } = await a.from("players").insert({ id: data.id, secret_hash: await hash(data.secret), friend_code: friendCode() });
      if (error) throw new Error(error.message);
    }
    const { a: a2, me } = await auth(data);
    await a2.from("players").update({ platform: data.platform, tz: data.tz, lang: data.lang }).eq("id", me);
    if (data.country) await a2.from("players").update({ country: data.country }).eq("id", me).is("country", null);
    if (data.platform !== "web") await a2.from("app_days").upsert({ player: me, day: stockholmDay(), platform: data.platform }, { onConflict: "player,day" });
    const { data: p } = await a2.from("players").select(`${COLS}, notify, notify_turn, notify_reminders, notify_play`).eq("id", me).single();
    if (!p) throw new Error("profile_read_failed");
    return p;
  });

export const updateProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ name: z.string().max(60), avatar: z.string().max(100).optional(), country: z.string().length(2).nullable() }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    let name: string | null;
    try { name = cleanName(data.name); } catch (e) {
      const reason = e instanceof Error ? e.message : "too_long";
      return { error: reason === "inappropriate" ? "inappropriate" as const : reason === "taken" ? "taken" as const : "too_long" as const };
    }
    const { error } = await a.from("players").update({ name, ...(data.avatar && !data.avatar.startsWith("photo:") ? { avatar: data.avatar } : {}), country: data.country }).eq("id", me);
    if (error) return { error: error.code === "23505" ? ("taken" as const) : ("failed" as const) };
    return { error: null };
  });

export const setPush = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ token: z.string().max(4096).nullable().optional(), notify: z.boolean().optional(), notify_turn: z.boolean().optional(), notify_reminders: z.boolean().optional(), notify_play: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const patch: { push_token?: string | null; notify?: boolean; notify_turn?: boolean; notify_reminders?: boolean; notify_play?: boolean } = {};
    if (data.token !== undefined) patch.push_token = data.token;
    if (data.notify !== undefined) patch.notify = data.notify;
    for (const key of ["notify_turn", "notify_reminders", "notify_play"] as const) if (data[key] !== undefined) patch[key] = data[key];
    const { error } = await a.from("players").update(patch).eq("id", me);
    if (error) throw new Error("notification_save_failed");
    return { ok: true };
  });

/** Removes personal data atomically where possible while preserving opponents' anonymized match history. */
export const deleteMyData = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const { data: photos, error: listError } = await a.storage.from("profile-photos").list(me);
    if (listError) throw new Error("photo_list_failed");
    if (photos?.length) {
      const { error } = await a.storage.from("profile-photos").remove(photos.map((p) => `${me}/${p.name}`));
      if (error) throw new Error("photo_delete_failed");
    }
    const { data: anonymized, error } = await a.rpc("anonymize_chess_player", { p_player: me });
    if (error || anonymized !== true) throw new Error("data_delete_failed");
    return { ok: true as const };
  });

export const reportEvent = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ eventId: z.string().uuid(), kind: z.enum(["error", "ad", "play"]), name: z.string().max(80), detail: z.string().max(2000).nullable() }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const { data: ok, error } = await a.rpc("ingest_chess_event", { p_player: me, p_event: data.eventId, p_kind: data.kind, p_name: sanitizeDiagnosticText(data.name).slice(0, 80), p_detail: sanitizeDiagnosticDetail(data.detail ?? "").slice(0, 2000) });
    if (error) throw new Error("event_delivery_failed");
    return { ok: !!ok };
  });

export const getFriends = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const { data: rows, error: friendsError } = await a.from("friendships").select("id, requester, addressee, status, created_at").or(`requester.eq.${me},addressee.eq.${me}`);
    if (friendsError) throw new Error("friends_read_failed");
    const list = rows ?? [];
    const otherIds = list.map((r) => (r.requester === me ? r.addressee : r.requester));
    const { data: players, error: playersError } = otherIds.length ? await a.from("players").select(COLS).in("id", otherIds) : { data: [], error: null };
    if (playersError) throw new Error("friends_read_failed");
    const games = otherIds.length ? await allMatches(a, me) : [];
    return list.map((r) => {
      const otherId = r.requester === me ? r.addressee : r.requester;
      const vs = games.filter((g) => g.white === otherId || g.black === otherId);
      const mine = (g: { white: string; result: string }) => (g.result === "d" ? "d" : (g.result === "w") === (g.white === me) ? "w" : "l");
      return {
        id: r.id,
        kind: r.status === "accepted" ? ("friend" as const) : r.requester === me ? ("outgoing" as const) : ("incoming" as const),
        player: (players ?? []).find((p) => p.id === otherId),
        stats: { w: vs.filter((g) => mine(g) === "w").length, l: vs.filter((g) => mine(g) === "l").length, d: vs.filter((g) => mine(g) === "d").length },
        recent: vs.slice(0, 5).map((g) => ({ r: mine(g), at: g.finished_at })),
      };
    }).filter((x): x is typeof x & { player: NonNullable<typeof x.player> } => !!x.player);
  });

export const sendFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    await enforceAbuseLimit("friend_requests", requestSubject(me));
    const { data: other } = await a.from("players").select("id").eq("friend_code", data.code).maybeSingle();
    if (!other) return { result: "not_found" as const };
    if (other.id === me) return { result: "self" as const };
    const { data: ex } = await a.from("friendships").select("id, requester, status").or(`and(requester.eq.${me},addressee.eq.${other.id}),and(requester.eq.${other.id},addressee.eq.${me})`).maybeSingle();
    if (ex) {
      if (ex.status === "pending" && ex.requester === other.id) { await a.from("friendships").update({ status: "accepted" }).eq("id", ex.id); return { result: "accepted" as const }; }
      return { result: ex.status === "accepted" ? ("already" as const) : ("sent" as const) };
    }
    const { error } = await a.from("friendships").insert({ requester: me, addressee: other.id });
    if (error) {
      if (error.code === "23505") return { result: "sent" as const };
      throw new Error("friend_request_failed");
    }
    // The insert trigger queued the notification; a delivery problem must not fail the request.
    await deliverPushBatch(a).catch(() => {});
    return { result: "sent" as const };
  });

export const respondFriend = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ fid: z.string().uuid(), action: z.enum(["accept", "remove"]) }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const { data: f } = await a.from("friendships").select("id, requester, addressee").eq("id", data.fid).maybeSingle();
    if (!f || (f.requester !== me && f.addressee !== me)) throw new Error("not_found");
    if (data.action === "accept") {
      if (f.addressee !== me) throw new Error("forbidden");
      const { error } = await a.from("friendships").update({ status: "accepted" }).eq("id", f.id);
      if (error) throw new Error("friend_response_failed");
    } else {
      const { error } = await a.from("friendships").delete().eq("id", f.id);
      if (error) throw new Error("friend_remove_failed");
    }
    return { ok: true };
  });

/** The private bucket never accepts direct client writes. */
export const saveProfilePhoto = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ jpeg: z.string().max(680000).nullable() }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    await enforceAbuseLimit("photo_uploads", requestSubject(me));
    const path = `${me}/avatar.jpg`;
    if (data.jpeg === null) {
      const { error: removeError } = await a.storage.from("profile-photos").remove([path]);
      if (removeError) throw new Error("photo_delete_failed");
      const { error: updateError } = await a.from("players").update({ avatar: "♞" }).eq("id", me);
      if (updateError) throw new Error("photo_save_failed");
      return { avatar: "♞" };
    }
    const bytes = Uint8Array.from(atob(data.jpeg), (c) => c.charCodeAt(0));
    if (bytes.length > 500000 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error("invalid_photo");
    const { error } = await a.storage.from("profile-photos").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error("photo_upload_failed");
    const avatar = `photo:${me}`;
    const { error: updateError } = await a.from("players").update({ avatar }).eq("id", me);
    if (updateError) throw new Error("photo_save_failed");
    return { avatar };
  });

export const getProfilePhoto = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ player: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const other = data.player;
    let friendship = false, sharedGame = false;
    if (other !== me) {
      const pair = `and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`;
      const seats = `and(white.eq.${me},black.eq.${other}),and(white.eq.${other},black.eq.${me})`;
      const [f, g, m] = await Promise.all([
        a.from("friendships").select("id").or(pair).limit(1),
        a.from("games").select("id").or(`and(host.eq.${me},invitee.eq.${other}),and(host.eq.${other},invitee.eq.${me}),${seats}`).limit(1),
        a.from("matches").select("id").or(seats).limit(1),
      ]);
      if (f.error || g.error || m.error) return { url: null };
      friendship = !!f.data?.length;
      sharedGame = !!g.data?.length || !!m.data?.length;
    }
    if (!mayViewPhoto(me, other, { friendship, sharedGame })) return { url: null };
    const { data: signed, error } = await a.storage.from("profile-photos").createSignedUrl(`${data.player}/avatar.jpg`, 3600);
    if (error || !signed) return { url: null };
    const url = new URL(signed.signedUrl);
    return { url: `${import.meta.env['VITE_SUPABASE_URL']}${url.pathname}${url.search}` };
  });

/** Rates a finished computer game once per local game id against the level's fixed rating. */
export const rateComputerGame = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ gameId: z.string().uuid(), level: z.enum(["beginner", "medium", "hard", "master"]), score: z.union([z.literal(0), z.literal(0.5), z.literal(1)]), counts: z.boolean().default(true) }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    await enforceAbuseLimit("computer_ratings", requestSubject(me));
    const { data: row, error } = await a.rpc("rate_chess_computer_finished", { p_player: me, p_event: data.gameId, p_bot: COMPUTER_RATINGS[data.level], p_score: data.score, p_counts: data.counts ?? true }).maybeSingle();
    if (error) throw new Error("computer_rating_failed");
    if (!row) return null;
    return { rating: row.rating, delta: row.delta, games: row.games };
  });

// Keep the endpoint and legacy rating flag for installed apps, but rating can no longer be reset.
export const resetMyRating = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Cred.extend({ rating: z.boolean().default(false), month: z.boolean().default(false) }).parse(d))
  .handler(async ({ data }) => {
    const { a, me } = await auth(data);
    const patch = serverResetPatch({ month: data.month }, new Date());
    if (!Object.keys(patch).length) return { ok: true };
    const { error } = await a.from("players").update(patch).eq("id", me);
    if (error) throw new Error("reset_rating_failed");
    return { ok: true };
  });
