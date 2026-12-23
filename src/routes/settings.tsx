import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { formatRating } from "@/lib/rating";
import { useEffect, useRef, useState } from "react";
import { Camera, User, Globe, ChevronRight, Vibrate, Bell, BellRing, Gamepad2, ShieldCheck, Trash2, Check, BookOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/PageHeader";
import { PlayerAvatar, forgetPhoto } from "@/components/PlayerAvatar";
import { LanguageSheet } from "@/components/LanguageSheet";
import { Modal } from "@/components/Modal";
import { LANGUAGES, useI18n } from "@/lib/i18n";
import { getSettings, getStats, resetStats, saveSettings, type Settings } from "@/lib/storage";
import { useMe } from "@/hooks/use-me";
import { getCred } from "@/lib/identity";
import { setPush, updateProfile, saveProfilePhoto, resetMyRating } from "@/lib/players.functions";
import { isAdPrivacyOptionsRequired, openAdChoices } from "@/lib/ads";
import { deleteAllMyData } from "@/lib/delete-data";
import { askPushOnFirstOnline } from "@/lib/push";
import { isNative } from "@/lib/native";
import { PRIVACY_POLICY_URL } from "@/lib/legal-links";
import { COUNTRIES, NAME_MAX, displayName, flagOf } from "@/lib/profile";
import { photoToJpeg } from "@/lib/photo";
import { report, reportError, reportPlay } from "@/lib/report";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [
    { title: "Inställningar – Mr B Chess" }, { name: "description", content: "Ändra namn, profilbild, land, språk, notiser och annonsval i Mr B Chess." },
    { property: "og:title", content: "Inställningar – Mr B Chess" }, { property: "og:description", content: "Din profil och dina spelinställningar i Mr B Chess." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }), component: SettingsPage,
});

function SettingsPage() {
  const { t, choice, lang } = useI18n();
  const navigate = useNavigate();
  const { me, reload } = useMe();
  const input = useRef<HTMLInputElement>(null);
  const [s, setS] = useState<Settings | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [resetPick, setResetPick] = useState({ results: true, month: true });
  const [resetting, setResetting] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("♞");
  const [country, setCountry] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adBusy, setAdBusy] = useState(false);
  // Keep the entry point available when Google's status request fails; hiding it would strand users without privacy choices.
  const [adRequired, setAdRequired] = useState(true);
  const [adOpen, setAdOpen] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState<keyof typeof prefs | null>(null);
  const [stats, setStats] = useState<ReturnType<typeof getStats> | null>(null);
  const [prefs, setPrefs] = useState({ notify: true, notify_turn: true, notify_reminders: true, notify_play: true });
  useEffect(() => { setS(getSettings()); setStats(getStats()); report("play", "settings_opened"); }, []);
  useEffect(() => {
    if (!isNative()) return;
    let alive = true;
    void isAdPrivacyOptionsRequired().then((required) => { if (alive && required !== null) setAdRequired(required); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { if (me) { setName(me.name ?? ""); setAvatar(me.avatar); setCountry(me.country); setPrefs({ notify: me.notify, notify_turn: me.notify_turn, notify_reminders: me.notify_reminders, notify_play: me.notify_play }); } }, [me]);
  const region = (cc: string) => { try { return new Intl.DisplayNames([lang], { type: "region" }).of(cc) ?? cc; } catch { return cc; } };
  const langName = choice === "auto" ? t("automatic") : LANGUAGES.find((l) => l.code === choice)?.name;
  const update = (patch: Partial<Settings>) => { const n = { ...getSettings(), ...patch }; saveSettings(n); setS(n); reportPlay("setting_changed", { settings: Object.keys(patch) }); };
  async function saveProfile(nextCountry = country) {
    if (!me || busy) return;
    setBusy(true);
    try {
      const r = await updateProfile({ data: { ...getCred(), name, country: nextCountry } });
      if (r.error === "failed") reportError("profile_save_failed", r.error);
      // Which parts changed and how it went; the name itself is never logged.
      reportPlay("profile_saved", { result: r.error ?? "ok", name: name !== (me.name ?? ""), country: nextCountry !== me.country });
      if (r.error) toast.error(t(r.error === "inappropriate" ? "nameInappropriate" : r.error === "taken" ? "nameTaken" : r.error === "too_long" ? "nameTooLong" : "error"));
      else { setEditing(false); setCountry(nextCountry); reload(true); toast.success(t("saved")); }
    } catch (error) { reportError("profile_save_failed", error); toast.error(t("error")); } finally { setBusy(false); }
  }
  const [photoVersion, setPhotoVersion] = useState(0);
  async function photo(file: File | null) {
    if (!me || busy) return;
    setBusy(true);
    try {
      const jpeg = file ? await photoToJpeg(file) : null;
      const r = await saveProfilePhoto({ data: { ...getCred(), jpeg } });
      reportPlay("profile_photo_saved", { removed: !file });
      forgetPhoto(me.id); setPhotoVersion((v) => v + 1);
      setAvatar(r.avatar); reload(true); toast.success(t("saved"));
    } catch (error) { reportError("profile_photo_failed", error); toast.error(t("error")); } finally { setBusy(false); }
  }
  async function toggleNotify(key: keyof typeof prefs, value: boolean) {
    if (notifyBusy) return;
    const before = prefs;
    setNotifyBusy(key);
    setPrefs({ ...prefs, [key]: value });
    try { if (value) await askPushOnFirstOnline(); await setPush({ data: { ...getCred(), [key]: value } }); reportPlay("notification_setting_changed", { setting: key, on: value }); }
    catch (error) { reportError("notification_settings_failed", error); setPrefs(before); toast.error(t("error")); }
    finally { setNotifyBusy(null); }
  }
  async function adChoices() {
    if (adBusy || !isNative()) return;
    setAdBusy(true);
    try {
      const result = await openAdChoices();
      reportPlay("ad_choices_opened", { result });
      // A missing Google message is not the player's fault: say what could not open instead of a generic failure.
      if (result === "unavailable") toast.message(t("adChoicesUnavailable"));
      else if (result === "failed") toast.error(t("error"));
    }
    catch (error) { reportError("ad_choices_failed", error); toast.error(t("error")); }
    finally { setAdBusy(false); }
  }
  async function eraseAll() {
    if (busy) return;
    setBusy(true);
    try {
      await deleteAllMyData();
      reportPlay("data_deleted");
      setWipe(false);
      toast.success(t("dataDeleted"));
      await navigate({ to: "/" });
    } catch (error) { reportError("data_deletion_failed", error); toast.error(t("error")); }
    finally { setBusy(false); }
  }
  const notificationRows = [["notify", Bell, "notifications"], ["notify_turn", Bell, "yourTurn"], ["notify_reminders", BellRing, "moveReminders"], ["notify_play", Gamepad2, "playReminders"]] as const;
  // Clear local results only after the chosen month reset succeeds. Rating always remains intact.
  const resetChosen = async () => {
    setResetting(true);
    try {
      if (resetPick.month) await resetMyRating({ data: { ...getCred(), month: true } });
    } catch (e) { reportError("reset_rating_failed", e); toast.error(t("error")); setResetting(false); return; }
    if (resetPick.results) { resetStats(); setStats(getStats()); }
    reportPlay("statistics_reset", { results: resetPick.results, month: resetPick.month });
    setResetting(false); setConfirm(false); reload(); toast.success(t("resetStats"));
  };
  return <main className="page-screen settings-page space-y-3">
    <PageHeader title={t("settings")} />
    <Section title={t("profile")}>
      <div className="flex items-center gap-4 px-1 py-2">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/30 bg-secondary text-3xl">
          <PlayerAvatar key={photoVersion} avatar={avatar} />
        </div>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void photo(f); }} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-base font-normal leading-snug [overflow-wrap:anywhere]">{me ? displayName(me) : "…"}</p>
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground"><span>{t("rating")}</span><span className="text-sm tabular-nums text-primary">{me ? formatRating(me.rating, me.rated_games) : "…"}</span></p>
        </div>
      </div>
      <div className="settings-rows">
        <div className="flex min-w-0 items-center">
          <Button variant="ghost" className="settings-row min-w-0 flex-1" disabled={!me || busy} onClick={() => input.current?.click()}><Camera /><span className="flex-1">{t("changePhoto")}</span><ChevronRight className="size-4 text-muted-foreground" /></Button>
          {avatar.startsWith("photo:") && <Button variant="ghost" size="icon" className="mr-1 shrink-0 text-destructive" disabled={busy} aria-label={t("removePhoto")} title={t("removePhoto")} onClick={() => photo(null)}><Trash2 /></Button>}
        </div>
        {editing ? <form className="settings-row" onSubmit={(e) => { e.preventDefault(); void saveProfile(); }}><User /><input className="text-field min-w-0 flex-1" aria-label={t("name")} maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} autoFocus /><Button type="submit" size="icon" disabled={busy} aria-label={t("save")}><Check /></Button></form>
          : <Button variant="ghost" className="settings-row" disabled={!me} onClick={() => setEditing(true)}><User /><span>{t("name")}</span><span className="row-value">{me ? displayName(me) : "…"}</span><ChevronRight className="size-4 text-muted-foreground" /></Button>}
        <label className="settings-row"><Globe className="size-4" /><span>{t("country")}</span><select aria-label={t("country")} className="ml-auto min-h-11 min-w-0 max-w-[60%] bg-transparent text-right text-sm text-muted-foreground" disabled={!me || busy} value={country ?? ""} onChange={(e) => void saveProfile(e.target.value || null)}><option value="" className="bg-background">{t("noCountry")}</option>{[...COUNTRIES].sort((a,b) => region(a).localeCompare(region(b), lang)).map((c) => <option key={c} value={c} className="bg-background">{flagOf(c)} {region(c)}</option>)}</select></label>
      </div>
    </Section>
    <Section title={t("gameSettings")}><div className="settings-rows">
      <Button asChild variant="ghost" className="settings-row"><Link to="/rules"><BookOpen /><span className="flex-1">{t("rules")}</span><ChevronRight /></Link></Button>
      <Button variant="ghost" className="settings-row" onClick={() => setLangOpen(true)}><Globe /><span>{t("language")}</span><span className="row-value">{langName}</span><ChevronRight /></Button>
      <label className="settings-row"><Vibrate className="size-4" /><span className="flex-1">{t("haptics")}</span><Switch aria-label={t("haptics")} checked={s?.haptics ?? true} onCheckedChange={(v) => update({ haptics: v })} /></label>
    </div></Section>
    <Section title={t("notifications")}><div className="settings-rows">{notificationRows.map(([key, Icon, label]) => <label key={key} className="settings-row"><Icon className="size-4" /><span className="flex-1">{t(label)}</span><Switch aria-label={t(label)} disabled={!me || notifyBusy !== null || (key !== "notify" && !prefs.notify)} checked={prefs[key]} onCheckedChange={(v) => void toggleNotify(key, v)} /></label>)}</div></Section>
    <Section title={t("stats")}><div className="settings-rows">
      <Button variant="ghost" className="settings-row text-destructive" onClick={() => setConfirm(true)}><Trash2 />{t("resetStats")}</Button>
    </div></Section>
    {(adRequired || !isNative()) && <Section title={t("adChoices")}><div className="settings-rows">
      <Button variant="ghost" className="settings-row" aria-expanded={adOpen} aria-controls="saved-ad-choices" onClick={() => setAdOpen((open) => !open)}><ShieldCheck /><span className="flex-1">{t("adChoices")}</span><ChevronRight className={`transition-transform ${adOpen ? "rotate-90" : ""}`} /></Button>
      {adOpen && <div id="saved-ad-choices" className="border-t border-border/40">
        {!isNative() ? <p className="px-3 py-3 text-sm text-muted-foreground">{t("adChoicesApp")}</p> : <Button variant="ghost" className="settings-row" disabled={adBusy} onClick={() => void adChoices()}><ShieldCheck /><span className="flex-1">{t("adChoices")}</span><ChevronRight /></Button>}
      </div>}
    </div></Section>}
    <div className="settings-rows"><Button variant="ghost" className="settings-row text-destructive" disabled={!me || busy} onClick={() => setWipe(true)}><Trash2 />{t("deleteMyData")}</Button></div>
    <div className="settings-rows"><Button asChild variant="ghost" className="settings-row"><a href={PRIVACY_POLICY_URL} target="_blank" rel="noreferrer"><ShieldCheck /><span className="flex-1">{t("privacy")}</span><ChevronRight /></a></Button></div>
    <Button asChild variant="link" className="h-auto min-h-11 w-full whitespace-normal text-xs text-muted-foreground"><Link to="/legal">{t("legal")}</Link></Button>
    <LanguageSheet open={langOpen} onClose={() => setLangOpen(false)} />
    <Modal open={confirm} title={t("resetStats")} onClose={() => { if (!resetting) setConfirm(false); }}>
      <p className="mb-2 text-center font-semibold">{t("resetStats")}</p>
      <div className="settings-rows mb-4">
        {([
          ["results", t("onlineStats"), `${[t("played"), t("wins"), t("losses"), t("draws"), t("streak")].join(", ")} → 0`],
          ["month", t("monthActive"), `${t("played")} → 0`],
        ] as const).map(([key, label, effect]) => (
          <label key={key} className="settings-row">
            <span className="flex min-w-0 flex-1 flex-col"><span>{label}</span><span className="text-xs text-muted-foreground">{effect}</span></span>
            <Switch aria-label={label} disabled={resetting} checked={resetPick[key]} onCheckedChange={(v) => setResetPick((p) => ({ ...p, [key]: v }))} />
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" className="action-btn action-ghost" disabled={resetting} onClick={() => setConfirm(false)}>{t("cancel")}</Button>
        <Button className="action-btn action-gold" disabled={resetting || !(resetPick.results || resetPick.month)} onClick={() => void resetChosen()}>{resetting ? "…" : t("resetStats")}</Button>
      </div>
    </Modal>
    <Modal open={wipe} title={t("deleteMyData")} onClose={() => { if (!busy) setWipe(false); }}><p className="mb-4 text-center font-semibold">{t("confirmDeleteData")}</p><div className="flex gap-2"><Button variant="ghost" className="action-btn action-ghost" disabled={busy} onClick={() => setWipe(false)}>{t("cancel")}</Button><Button className="action-btn action-gold" disabled={busy} onClick={() => void eraseAll()}>{busy ? "…" : t("delete")}</Button></div></Modal>
  </main>;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) { return <section className="settings-section"><h2 className="settings-heading">{title}</h2>{children}</section>; }
