import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LANGUAGES, translate } from "@/lib/i18n";
import { LeaderboardName } from "./LeaderboardName";

const locale = vi.hoisted(() => ({ lang: "sv" }));
vi.mock("@/lib/i18n", async (original) => ({
  ...await original<typeof import("@/lib/i18n")>(),
  useI18n: () => ({ lang: locale.lang, t: (key: "you") => translate(locale.lang, key) }),
}));
afterEach(() => { cleanup(); locale.lang = "sv"; });

it("marks only the viewer's player ID, even when another player has the same name", () => {
  const { container, rerender } = render(<LeaderboardName player="mine" me="mine" name="Simon" country="SE" playerNumber={1} />);
  expect(container.textContent).toBe("🇸🇪 Simon (du)");
  rerender(<LeaderboardName player="other" me="mine" name="Simon" country="SE" playerNumber={2} />);
  expect(container.textContent).toBe("🇸🇪 Simon");
  rerender(<LeaderboardName player="mine" me={undefined} name="Simon" country="SE" playerNumber={1} />);
  expect(container.textContent).toBe("🇸🇪 Simon");
});

it.each(LANGUAGES.map(({ code }) => code))("uses the existing %s translation for the self marker", (lang) => {
  locale.lang = lang;
  const { container } = render(<LeaderboardName player="mine" me="mine" name="Simon" country={null} playerNumber={1} />);
  const word = translate(lang, "you");
  expect(word.trim()).not.toBe("");
  expect(word).not.toBe("you");
  expect(container.textContent).toBe(`Simon (${word.toLocaleLowerCase(lang)})`);
});