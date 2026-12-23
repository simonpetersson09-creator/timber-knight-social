import { describe, expect, it } from "vitest";
import { cleanName } from "./profile";

describe("name moderation", () => {
  it.each(["fuck", "FUCK", "f.u.c.k", "f u c k", "ｆｕｃｋ", "fu\u200bck", "fitta", "horunge", "nigger", "faggot", "heil hitler", "pornhub", "sh1t", "b1tch", "fitta99"])("rejects %s", (name) => {
    expect(() => cleanName(name)).toThrow("inappropriate");
  });
  it.each(["gay", "Gay Chess", "Simon P", "Scunthorpe", "Dick", "Kumar", "Fittipaldi"])("allows %s", (name) => {
    expect(cleanName(name)).toBe(name);
  });
});