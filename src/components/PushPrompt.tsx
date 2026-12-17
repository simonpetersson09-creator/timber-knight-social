import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { getMeta, setMeta } from "@/lib/meta";
import { shouldOfferPush, type PushState } from "@/lib/notification-preferences";
import { enablePush, pushState } from "@/lib/push";
import { reportPlay } from "@/lib/report";

/** Our own question on the home screen, so the phone's one-time question is only spent on a yes. */
export function PushOffer() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void pushState().then((state) => {
      const meta = getMeta();
      if (active && shouldOfferPush(state, meta.finished, meta.pushLater, Date.now())) { reportPlay("push_offer_shown", { finished: meta.finished }); setOpen(true); }
    });
    return () => { active = false; };
  }, []);
  const later = () => { if (busy) return; reportPlay("push_offer_later"); setMeta({ pushLater: Date.now() }); setOpen(false); };
  async function accept() {
    if (busy) return;
    setBusy(true);
    // A dismissed phone dialog leaves the state at "prompt"; pause so the home screen does not nag.
    try { const state = await enablePush(); reportPlay("push_offer_accepted", { state }); if (state !== "granted") setMeta({ pushLater: Date.now() }); } finally { setBusy(false); setOpen(false); }
  }
  return <Modal open={open} onClose={later} title={t("notifications")}>
    <div className="push-offer">
      <Bell aria-hidden />
      <h2>{t("notifications")}</h2>
      <p>{t("pushAskText")}</p>
      <div className="push-offer-actions">
        <Button variant="ghost" className="action-btn action-ghost" disabled={busy} onClick={later}>{t("notNow")}</Button>
        <Button className="action-btn action-gold" disabled={busy} onClick={() => void accept()}>{t("pushAskYes")}</Button>
      </div>
    </div>
  </Modal>;
}

/** Quiet reminder where invitations are sent: shown only while notifications are not allowed. */
export function PushHint() {
  const { t } = useI18n();
  const [state, setState] = useState<PushState>("unsupported");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const read = () => { void pushState().then((next) => { if (active) setState(next); }); };
    read();
    // Returning from the phone's settings should clear the reminder without a reload.
    const visible = () => { if (document.visibilityState === "visible") read(); };
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; document.removeEventListener("visibilitychange", visible); };
  }, []);
  if (state !== "prompt" && state !== "denied") return null;
  async function enable() {
    if (busy) return;
    setBusy(true);
    try { const next = await enablePush(); reportPlay("push_hint_enabled", { state: next }); setState(next); } finally { setBusy(false); }
  }
  return <section className="push-hint">
    <Bell aria-hidden />
    <p>{state === "denied" ? t("pushDeniedHint") : t("pushAskText")}</p>
    {state === "prompt" && <button type="button" disabled={busy} onClick={() => void enable()}>{t("pushAskYes")}</button>}
  </section>;
}
