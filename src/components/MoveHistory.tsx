import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Chess } from "chess.js";
import { useI18n } from "@/lib/i18n";
import { MAX_REVIEW_PLIES, stepReviewPly } from "@/lib/game-presentation";
import { findOpening, openingName } from "@/lib/i18n/openings";
import { Button } from "@/components/ui/button";

export function MoveHistory({ game, reviewPly, onReview }: {
  game: Chess;
  reviewPly: number | null;
  onReview: (ply: number | null) => void;
}) {
  const { t, lang } = useI18n();
  const history = game.history({ verbose: true });
  const historyLength = history.length;
  const currentPly = reviewPly ?? historyLength;
  const move = history[currentPly - 1];
  const earliestPly = Math.max(0, historyLength - MAX_REVIEW_PLIES);
  const canGoBack = historyLength > 0 && currentPly > earliestPly;
  const canGoForward = reviewPly !== null;
  const openingId = findOpening(history.slice(0, currentPly).map((played) => played.san));
  const opening = openingId ? openingName(lang, openingId) : "";

  return (
    <div className="move-history" role="group" aria-label={t("moveHistory")}>
      <Button variant="ghost"
        type="button"
        className="move-history-arrow"
        aria-label={t("back")}
        title={t("back")}
        data-review-direction="back"
        disabled={!canGoBack}
        onClick={() => onReview(stepReviewPly(historyLength, reviewPly, "back"))}
      >
        <ChevronLeft className="size-5" />
      </Button>
      <div className="move-history-position" aria-live="polite" aria-atomic="true" data-reviewing={reviewPly !== null}>
        <span className="move-history-san">{move ? `${Math.ceil(currentPly / 2)}${move.color === "w" ? "." : "…"} ${move.san}` : "—"}</span>
        {opening
          ? <span className="move-history-opening" data-opening={openingId} title={opening}>{opening}</span>
          : <span className="move-history-squares">{move ? `${move.from} → ${move.to}` : `0 / ${historyLength}`}</span>}
      </div>
      <Button variant="ghost"
        type="button"
        className="move-history-arrow"
        aria-label={t("finalPosition")}
        title={t("finalPosition")}
        data-review-direction="forward"
        disabled={!canGoForward}
        onClick={() => onReview(stepReviewPly(historyLength, reviewPly, "forward"))}
      >
        <ChevronRight className="size-5" />
      </Button>
    </div>
  );
}
