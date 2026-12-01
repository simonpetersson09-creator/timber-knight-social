import { expect, it } from "vitest";
import { shouldFallbackQuick } from "./online-rules";

it("starts the computer fallback when the server has expired the search", () => {
  expect(shouldFallbackQuick("quick", "expired", 10_000)).toBe(true);
});
it("waits 20 seconds for a waiting search", () => {
  expect(shouldFallbackQuick("quick", "waiting", 19_999)).toBe(false);
  expect(shouldFallbackQuick("quick", "waiting", 20_000)).toBe(true);
});
it("never treats an active game or friend lobby as a failed quick search", () => {
  expect(shouldFallbackQuick("quick", "active", 25_000)).toBe(false);
  expect(shouldFallbackQuick("lobby", "expired", 25_000)).toBe(false);
});