// Whole-word matching avoids accidental substring matches in ordinary names.
// Identity words, including gay, are deliberately not on the list.
const BLOCKED = new Set([
  "fuck", "fucker", "motherfucker", "shit", "bitch", "cunt", "asshole",
  "nigger", "nigga", "faggot", "heilhitler", "siegheil",
  "hora", "horunge", "fitta", "knulla", "kuk", "bögjävel", "negerjävel",
  "porn", "porno", "pornhub",
]);

export function isInappropriateName(name: string): boolean {
  const normalized = name.normalize("NFKC").toLowerCase()
    .replace(/[\p{Cf}\p{M}]/gu, "")
    .replace(/[@4]/g, "a").replace(/[03]/g, (c) => c === "0" ? "o" : "e")
    .replace(/[1!]/g, "i").replace(/[$5]/g, "s").replace(/7/g, "t");
  const words = normalized.match(/[\p{L}]+/gu) ?? [];
  return words.some((word) => BLOCKED.has(word)) || BLOCKED.has(words.join(""));
}