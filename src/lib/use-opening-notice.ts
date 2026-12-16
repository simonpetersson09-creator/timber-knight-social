import { useEffect, useRef } from "react";
import type { Chess } from "chess.js";
import { useI18n } from "@/lib/i18n";
import { findOpening, openingName } from "@/lib/i18n/openings";

/** Announces an opening on the board once, when a newly played move reaches it; resumed games and check stay quiet. */
export function useOpeningNotice(game: Chess, show: (text: string, kind: "opening") => void) {
  const { lang } = useI18n();
  const ply = game.history().length;
  const previous = useRef<{ ply: number; id: string | null } | null>(null);
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => {
    const id = findOpening(game.history());
    const before = previous.current;
    previous.current = { ply, id };
    if (!before || !id || id === before.id || ply !== before.ply + 1) return;
    if (game.inCheck() || game.isGameOver()) return;
    showRef.current(openingName(lang, id), "opening");
  }, [game, ply, lang]);
}
