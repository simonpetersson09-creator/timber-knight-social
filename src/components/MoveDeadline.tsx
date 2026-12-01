import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { moveTimeLeft } from "@/lib/move-time";

export function MoveDeadline({ expiresAt, hint, icon: Icon = Clock }: { expiresAt: string; hint?: string; icon?: typeof Clock }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 15_000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, []);
  const time = now === null ? null : moveTimeLeft(expiresAt, now);
  const format = (value: number, unit: "hour" | "minute") => new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "short" }).format(value);
  const label = time ? (time.expired ? t("expired") : [time.hours ? format(time.hours, "hour") : "", format(time.minutes, "minute")].filter(Boolean).join(" ")) : "…";
  const deadline = Date.parse(expiresAt);
  const title = Number.isFinite(deadline) ? `${hint ?? t("ruleClocksText")}\n${new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" }).format(deadline)}` : undefined;
  return <span className="card-deadline" data-urgent={time !== null && time.hours === 0} title={title}><Icon aria-hidden="true" /><span>{label}</span></span>;
}