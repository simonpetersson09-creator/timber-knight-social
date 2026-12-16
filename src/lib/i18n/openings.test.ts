import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { findOpening, OPENING_MAX_PLY, OPENING_NAMES, openingName, OPENINGS } from "./openings";

const moves = (line: string) => line.split(" ");

describe("opening names", () => {
  it("names the Italian Game in Swedish", () => {
    const id = findOpening(moves("e4 e5 Nf3 Nc6 Bc4"));
    expect(id).toBe("italian");
    expect(openingName("sv", id ?? "")).toBe("Italienskt parti");
  });
  it("prefers the most specific opening", () => {
    expect(findOpening(moves("d4 d5 c4"))).toBe("queensGambit");
    expect(findOpening(moves("d4 d5 c4 e6 Nc3"))).toBe("queensGambitDeclined");
  });
  it("ignores check marks and keeps the name for later opening moves", () => {
    expect(findOpening(moves("e4 c5 Nf3 d6 Bb5+ Bd7"))).toBe("sicilian");
  });
  it("shows nothing before a known opening, for unknown starts or after the opening", () => {
    expect(findOpening([])).toBeNull();
    expect(findOpening(moves("e4"))).toBeNull();
    expect(findOpening(moves("a3 a6"))).toBeNull();
    expect(findOpening([...moves("e4 c5"), ...Array.from({ length: OPENING_MAX_PLY - 1 }, () => "Kh1")])).toBeNull();
  });
  it("lists only legal move orders", () => {
    for (const [id, line] of OPENINGS) {
      const game = new Chess();
      for (const san of moves(line)) expect(() => game.move(san), `${id}: ${san}`).not.toThrow();
    }
  });
  it("has every name in each translated language and English elsewhere", () => {
    for (const [lang, names] of Object.entries(OPENING_NAMES)) {
      expect(names.length, lang).toBe(OPENINGS.length);
      for (const name of names) expect(name.trim().length, lang).toBeGreaterThan(0);
    }
    expect(openingName("ja", "sicilian")).toBe("Sicilian Defence");
  });
});
