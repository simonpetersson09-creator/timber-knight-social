import { Chess, type Square } from "chess.js";

export function capturedPieces(game: Chess) {
  const out = { w: [] as string[], b: [] as string[] };
  for (const move of game.history({ verbose: true })) if (move.captured) out[move.color].push(move.captured);
  return out;
}

const MATERIAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** Positive means white has more material; negative means black leads. */
export function materialBalance(game: Chess): number {
  let balance = 0;
  for (const row of game.board()) for (const piece of row) {
    if (piece) balance += (piece.color === "w" ? 1 : -1) * (MATERIAL[piece.type] ?? 0);
  }
  return balance;
}

/** Builds a separate read-only position for review without changing the live game. */
export function gameAtPly(game: Chess, ply: number | null): Chess {
  if (ply === null) return game;
  const review = new Chess();
  for (const san of game.history().slice(0, Math.max(0, ply))) review.move(san);
  return review;
}

export function lastMoveOf(game: Chess) {
  const move = game.history({ verbose: true }).at(-1);
  return move ? { from: move.from, to: move.to } : null;
}

/** Board-relative arrow geometry; knight moves follow an L rather than a diagonal. */
export function reviewArrow(from: Square, to: Square, orientation: "w" | "b") {
  const point = (square: Square) => {
    const file = "abcdefgh".indexOf(square.charAt(0));
    const rank = Number(square.charAt(1)) - 1;
    return { x: ((orientation === "w" ? file : 7 - file) + 0.5) * 12.5, y: ((orientation === "w" ? 7 - rank : rank) + 0.5) * 12.5 };
  };
  const start = point(from);
  const end = point(to);
  const dx = Math.abs(end.x - start.x), dy = Math.abs(end.y - start.y);
  const knight = (dx === 12.5 && dy === 25) || (dx === 25 && dy === 12.5);
  const bend = knight ? (dy > dx ? { x: start.x, y: end.y } : { x: end.x, y: start.y }) : start;
  const angle = Math.atan2(end.y - bend.y, end.x - bend.x);
  // Stop short of the piece, so the arrow never hides the destination's silhouette.
  const tip = { x: end.x - Math.cos(angle) * 4, y: end.y - Math.sin(angle) * 4 };
  const wing = (side: number) => ({ x: tip.x - Math.cos(angle) * 2.3 + Math.sin(angle) * side * 1.5, y: tip.y - Math.sin(angle) * 2.3 - Math.cos(angle) * side * 1.5 });
  const left = wing(1), right = wing(-1);
  return { start, end, path: `M ${start.x} ${start.y}${knight ? ` L ${bend.x} ${bend.y}` : ""} L ${tip.x} ${tip.y}`, head: `M ${left.x} ${left.y} L ${tip.x} ${tip.y} L ${right.x} ${right.y}` };
}

export const MAX_REVIEW_PLIES = 10;

/** Steps through the latest ten half-moves; null always represents the live position. */
export function stepReviewPly(historyLength: number, currentPly: number | null, direction: "back" | "forward"): number | null {
  const latest = Math.max(0, historyLength);
  if (latest === 0) return null;
  const current = Math.min(latest, Math.max(0, currentPly ?? latest));
  const earliest = Math.max(0, latest - MAX_REVIEW_PLIES);
  if (direction === "back") return Math.max(earliest, current - 1);
  if (currentPly === null || current >= latest) return null;
  const next = Math.min(latest, current + 1);
  return next === latest ? null : next;
}