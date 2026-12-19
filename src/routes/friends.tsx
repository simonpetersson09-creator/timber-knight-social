import { PlayerAvatar } from "@/components/PlayerAvatar";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Share2, X, UserPlus, ScanLine, MoreHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Modal } from "@/components/Modal";
import { QrScanner } from "@/components/QrScanner";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@/components/PageHeader";
import { useMe, usePreparedIdentity } from "@/hooks/use-me";
import { usePageCache } from "@/hooks/use-page-cache";
import { useI18n } from "@/lib/i18n";
import { getCred } from "@/lib/identity";
import { getFriends, respondFriend, sendFriendRequest } from "@/lib/players.functions";
import { inviteFriend } from "@/lib/online.functions";
import { displayName, flagOf, isOnline } from "@/lib/profile";
import { report, reportError, reportPlay } from "@/lib/report";
import { copyText, shareLink } from "@/lib/share";
import { appLink } from "@/lib/app-server";

export const Route = createFileRoute("/friends")({
  validateSearch: z.object({ code: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Vänner – Mr B Chess" },
      { name: "description", content: "Lägg till vänner med vänkod eller QR och se er statistik." },
      { property: "og:title", content: "Vänner – Mr B Chess" },
      { property: "og:description", content: "Lägg till vänner med vänkod eller QR och se er statistik." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FriendsPage,
});

type Row = Awaited<ReturnType<typeof getFriends>>[number];

function FriendsPage() {
  const { t } = useI18n();
  const { code: linkCode } = Route.useSearch();
  const { me } = useMe();
  const identityId = usePreparedIdentity();
  const [cachedRows, setRows] = usePageCache<Row[]>("friends", "device");
  const rows = cachedRows ?? [];
  const [code, setCode] = useState(linkCode ?? "");
  const [qr, setQr] = useState("");
  const [adding, setAdding] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [sending, setSending] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const scanned = useCallback((value: string) => { setCode(value); setScanning(false); }, []);
  const sentLink = useRef(false);
  const navigate = useNavigate();
  async function invite(friend: string) {
    if (actionBusy) return;
    setActionBusy(`invite:${friend}`);
    try { reportPlay("friend_game_invited"); await navigate({ to: "/match", search: { id: `invite:${friend}` } }); }
    catch (error) { reportError("friend_invite_navigation_failed", error); toast.error(t("error")); }
    finally { setActionBusy(null); }
  }

  const readPending = useRef(false);
  const refresh = useCallback(async () => {
    if (!identityId || readPending.current || document.visibilityState === "hidden") return;
    readPending.current = true;
    try {
      const rows = await getFriends({ data: getCred() });
      if (getCred().id === identityId) setRows(rows);
    } catch (error) {
      // New identities may still be registering; profile completion retries the read.
      if (me) reportError("friends_read_failed", error);
    } finally { readPending.current = false; }
  }, [identityId, me?.id, setRows]);
  useEffect(() => {
    if (!identityId) return;
    void refresh();
    const i = setInterval(() => void refresh(), 30_000);
    const foreground = () => { void refresh(); };
    window.addEventListener("focus", foreground);
    window.addEventListener("online", foreground);
    document.addEventListener("visibilitychange", foreground);
    return () => {
      clearInterval(i);
      window.removeEventListener("focus", foreground);
      window.removeEventListener("online", foreground);
      document.removeEventListener("visibilitychange", foreground);
    };
  }, [identityId, refresh]);
  const link = me ? appLink(`/add?code=${me.friend_code}`) : "";
  useEffect(() => { if (link) void QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: "#0b2a2e", light: "#f5ecd7" } }).then(setQr); }, [link]);

  const send = useCallback(async (c: string) => {
    if (sending) return;
    setSending(true);
    try {
      const r = await sendFriendRequest({ data: { ...getCred(), code: c } });
      reportPlay("friend_request_sent", { result: r.result, source: c === linkCode ? "link" : "code" });
      const msg = { sent: t("requestSent"), accepted: t("nowFriends"), already: t("alreadyFriends"), not_found: t("notFound"), self: t("selfCode") }[r.result];
      (r.result === "sent" || r.result === "accepted" ? toast.success : toast.error)(msg);
      if (r.result === "sent" || r.result === "accepted" || r.result === "already") { setCode(""); setAdding(false); }
      refresh();
    } catch (error) { reportError("friend_request_failed", error); toast.error(t("error")); } finally { setSending(false); }
  }, [t, refresh, sending]);
  useEffect(() => { if (me && linkCode && !sentLink.current) { sentLink.current = true; void send(linkCode); } }, [me, linkCode, send]);

  async function act(fid: string, action: "accept" | "remove") {
    if (actionBusy) return;
    setActionBusy(`${action}:${fid}`);
    try { await respondFriend({ data: { ...getCred(), fid, action } }); reportPlay("friend_response", { action }); refresh(); }
    catch (error) { reportError("friend_response_failed", error); toast.error(t("error")); }
    finally { setActionBusy(null); }
  }
  async function share() {
    if (sharing || !me) return;
    setSharing(true);
    try {
      const result = await shareLink("Mr B Chess", `${t("yourCode")}: ${me.friend_code}`, link);
      reportPlay("friend_code_shared", { result });
      if (result === "copied") toast.success(t("shareCopied"));
    } catch (error) { reportError("friend_share_failed", error); toast.error(t("shareError")); }
    finally { setSharing(false); }
  }
  async function copyCode() {
    if (!me) return;
    try { await copyText(me.friend_code); reportPlay("friend_code_copied"); toast.success(me.friend_code); }
    catch (error) { reportError("friend_code_copy_failed", error); toast.error(t("error")); }
  }

  const friends = rows.filter((r) => r.kind === "friend").sort((a, b) => Number(isOnline(b.player.last_seen)) - Number(isOnline(a.player.last_seen)));
  const incoming = rows.filter((r) => r.kind === "incoming");
  const outgoing = rows.filter((r) => r.kind === "outgoing");

  return (
    <main className="page-screen flex flex-col gap-4">
      <PageHeader title={t("friends")} />
      <Button className="action-btn action-gold" disabled={!me} onClick={() => setAdding(true)}><UserPlus />{t("addFriend")}</Button>
      <Section title={t("friends")}>
        {cachedRows === null && Array.from({ length: 3 }, (_, i) => <div key={i} className="friend-row friend-loading" aria-hidden="true"><span className="friend-avatar bg-secondary" /><span className="loading-line flex-1" /></div>)}
        {cachedRows !== null && friends.length === 0 && <p className="py-2 text-center text-sm text-muted-foreground">{t("noFriends")}</p>}
        {friends.map((r) => <PlayerRow key={r.id} r={r} showStats>
          <Button size="sm" className="friend-invite-btn" disabled={actionBusy !== null} onClick={() => void invite(r.player.id)}><span>{t("inviteFriend")}</span></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="friend-menu-btn" disabled={actionBusy !== null} aria-label={`${displayName(r.player)} · ${t("friends")}`}><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem className="text-destructive" onSelect={() => { if (confirm(`${t("remove")} ${displayName(r.player)}?`)) void act(r.id, "remove"); }}><Trash2 />{t("remove")}</DropdownMenuItem></DropdownMenuContent>
          </DropdownMenu>
        </PlayerRow>)}
      </Section>
      <Modal open={adding} title={t("addFriend")} onClose={() => setAdding(false)}>
      <div className="flex flex-col items-center gap-3">
        <p className="field-label">{t("yourCode")}</p>
        <div className="friend-code">{me?.friend_code ?? "······"}</div>
        <div className="size-40">{qr && <img src={qr} alt={t("scanToAdd")} className="size-40 rounded-xl" />}</div>
        <p className="text-xs text-muted-foreground">{t("scanToAdd")}</p>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" className="round-btn" disabled={!me} aria-label={t("yourCode")} onClick={() => void copyCode()}><Copy className="size-5" /></Button>
          <Button variant="ghost" size="icon" className="round-btn" disabled={!me || sharing} aria-label={t("shareLink")} onClick={() => void share()}><Share2 className="size-5" /></Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-4">
        <label className="field-label" htmlFor="code">{t("addFriend")}</label>
        <div className="flex gap-2">
          <input id="code" className="text-field flex-1 uppercase tracking-[0.3em]" maxLength={6} value={code} placeholder={t("enterCode")}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
          <Button variant="ghost" size="icon" className="shrink-0" aria-label={t("scanQr")} onClick={() => setScanning(true)}><ScanLine /></Button>
        </div>
        <Button className="action-btn action-gold" disabled={code.length !== 6 || !me || sending} onClick={() => send(code)}><UserPlus />{t("addFriend")}</Button>
      </div>
      </Modal>
      {scanning && <QrScanner onCode={scanned} onClose={() => setScanning(false)} />}

      {incoming.length > 0 && (
        <Section title={t("requests")}>
          {incoming.map((r) => (
            <PlayerRow key={r.id} r={r}>
              <button className="icon-btn icon-ok" disabled={actionBusy !== null} aria-label={t("accept")} onClick={() => void act(r.id, "accept")}><Check className="size-4" /></button>
              <button className="icon-btn" disabled={actionBusy !== null} aria-label={t("decline")} onClick={() => void act(r.id, "remove")}><X className="size-4" /></button>
            </PlayerRow>
          ))}
        </Section>
      )}

      {outgoing.length > 0 && (
        <Section title={t("sentRequests")}>
          {outgoing.map((r) => (
            <PlayerRow key={r.id} r={r}>
              <button className="text-xs font-semibold text-muted-foreground underline" disabled={actionBusy !== null} onClick={() => void act(r.id, "remove")}>{t("withdraw")}</button>
            </PlayerRow>
          ))}
        </Section>
      )}
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="flex flex-col gap-2"><h2 className="settings-heading">{title}</h2>{children}</section>;
}

function PlayerRow({ r, showStats, children }: { r: Row; showStats?: boolean; children: React.ReactNode }) {
  const { t } = useI18n();
  const on = isOnline(r.player.last_seen);
  if (showStats) return (
    <div className="friend-row" data-card="true">
      <div className="friend-card-profile">
        <span className="friend-avatar"><PlayerAvatar avatar={r.player.avatar} /><span className="status-dot" data-on={on} /></span>
        <div className="min-w-0 flex-1">
          <span className="block truncate text-sm font-normal">{r.player.country && `${flagOf(r.player.country)} `}{displayName(r.player)}</span>
          <span className="friend-card-meta">{t("rating")} <span className="text-primary tabular-nums">{Math.round(r.player.rating)}</span><span aria-hidden="true"> · </span>{on ? t("online") : t("offline")}</span>
        </div>
      </div>
      <div className="flex flex-col">
      <p className="text-center text-[10px] leading-3 text-muted-foreground">{t("yourMeetings")} · {t("allTime")}</p>
      <div className="friend-card-results">
        {[{ label: t("wins"), value: r.stats.w }, { label: t("losses"), value: r.stats.l }, { label: t("draws"), value: r.stats.d }].map(({ label, value }) => (
          <div key={label}><span className="friend-result-value">{value}</span><span className="friend-result-label">{label}</span></div>
        ))}
      </div>
      </div>
      <div className="friend-card-actions">{children}</div>
    </div>
  );
  return (
    <div className="friend-row">
      <span className="friend-avatar"><PlayerAvatar avatar={r.player.avatar} /><span className="status-dot" data-on={on} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{r.player.country && `${flagOf(r.player.country)} `}{displayName(r.player)}</span>
        <span className="block text-[10px] leading-snug text-muted-foreground">
          {on ? t("online") : t("offline")}
        </span>
      </span>
      {children}
    </div>
  );
}
