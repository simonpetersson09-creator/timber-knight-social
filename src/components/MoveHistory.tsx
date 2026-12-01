import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Chess } from "chess.js";
import { useI18n } from "@/lib/i18n";
import { MAX_REVIEW_PLIES, reviewMoveWindow, stepReviewPly } from "@/lib/game-presentation";
import { Piece } from "./Piece";

export function MoveHistory({ game, reviewPly, onReview, finished = false }: {
  game: Chess;
  reviewPly: number | null;
  onReview: (ply: number | null) => void;
  finished?: boolean;
}) {
  const { t } = useI18n();
  const history = game.history({ verbose: true });
  const historyLength = history.length;
  const currentPly = reviewPly ?? historyLength;
  const earliestPly = Math.max(0, historyLength - MAX_REVIEW_PLIES);
  const canGoBack = historyLength > 0 && currentPly > earliestPly;
  const canGoForward = reviewPly !== null;
  const window = reviewMoveWindow(historyLength, reviewPly);
  const visibleMoves = finished ? history.slice(window.start, window.end) : [];

  return (
    <div className="move-review">
      {visibleMoves.length > 0 && (
        <ol className="move-strip" aria-label={t("moveHistory")}>
          {visibleMoves.map((move, offset) => {
            const ply = window.start + offset + 1;
            const moveNumber = Math.floor((ply - 1) / 2) + 1;
            const prefix = move.color === "w" ? `${moveNumber}.` : `${moveNumber}…`;
            const selected = currentPly === ply;
            const givesCheck = move.san.includes("+") || move.san.includes("#");
            return (
              <li key={ply}>
                <button
                  type="button"
                  className="move-chip"
                  data-selected={selected || undefined}
                  aria-label={`${prefix} ${move.san}`}
                  aria-current={selected ? "step" : undefined}
                  title={`${prefix} ${move.san}`}
                  onClick={() => onReview(ply === historyLength ? null : ply)}
                >
                  <span className="move-chip-number">{prefix}</span>
                  <span className="move-chip-main">
                    <span>{move.san}</span>
                    {move.captured && <Piece color={move.color === "w" ? "b" : "w"} type={move.captured} className="move-chip-piece" />}
                    {givesCheck && <span className="move-chip-check" aria-hidden="true" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="move-history" role="group" aria-label={t("moveHistory")}>
        <button
          type="button"
          className="move-history-arrow"
          aria-label={t("back")}
          data-review-direction="back"
          disabled={!canGoBack}
          onClick={() => onReview(stepReviewPly(historyLength, reviewPly, "back"))}
        >
          <ChevronLeft className="size-5" />
        </button>
        <button
          type="button"
          className="move-history-arrow"
          aria-label={t("finalPosition")}
          data-review-direction="forward"
          disabled={!canGoForward}
          onClick={() => onReview(stepReviewPly(historyLength, reviewPly, "forward"))}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
    </div>
  );
}
