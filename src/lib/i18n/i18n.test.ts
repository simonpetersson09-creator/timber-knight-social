import { describe, expect, it } from "vitest";
import { KEYS, LANGUAGES } from "./keys";
import { EUROPE } from "./locales-europe";
import { ASIA } from "./locales-asia";
import { resolveDeviceLang } from "./index";
import { translate } from "./translate";

const ALL = { ...EUROPE, ...ASIA };
describe("translations", () => {
  it("has exactly 40 languages", () => expect(LANGUAGES.length).toBe(40));
  it.each(LANGUAGES.map((l) => l.code))("%s has every text", (code) => {
    const texts = ALL[code];
    expect(texts?.length).toBe(KEYS.length);
    if (!texts) throw new Error(`Missing locale: ${code}`);
    for (const [index, key] of KEYS.entries()) {
      const text = texts[index];
      expect(text?.trim().length, `${code}.${key}`).toBeGreaterThan(0);
      const placeholders = (value: string) => [...value.matchAll(/\{([A-Za-z][A-Za-z0-9]*)\}/g)].map((match) => match[1]).sort();
      expect(placeholders(text ?? ""), `${code}.${key}`).toEqual(placeholders(ALL["en"]?.[index] ?? ""));
    }
  });
  it("maps device languages", () => {
    expect(resolveDeviceLang(["nb-NO"])).toBe("no");
    expect(resolveDeviceLang(["pt-PT"])).toBe("pt-PT");
    expect(resolveDeviceLang(["sv-SE"])).toBe("sv");
    expect(resolveDeviceLang(["xx"])).toBe("en");
  });
  it("uses oavgjort throughout the Swedish interface", () => {
    expect(translate("sv", "draw")).toBe("Oavgjort");
    expect(translate("sv", "offerDraw")).toBe("Föreslå oavgjort");
    expect(EUROPE["sv"]?.join(" ")).not.toMatch(/remi/i);
  });
});

describe("quick chat phrases", () => {
  it("has a translated phrase for every chat slot in every language", async () => {
    const { CHAT_PHRASES } = await import("@/lib/online-rules");
    expect(CHAT_PHRASES).toBe(17);
    for (const lang of Object.keys({ ...EUROPE, ...ASIA })) {
      for (let i = 0; i < CHAT_PHRASES; i++) expect(translate(lang, `chat${i}` as never), `${lang} chat${i}`).not.toBe("");
    }
    expect(translate("sv", "chat15" as never)).toBe("Revansch?");
    expect(translate("sv", "chat16" as never)).toBe("Strax tillbaka!");
  });
});
