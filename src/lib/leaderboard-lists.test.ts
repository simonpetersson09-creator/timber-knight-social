import { describe, expect, it, vi } from "vitest";
import { readLeaderboardLists } from "./leaderboard-lists";

const get = vi.hoisted(() => vi.fn());
vi.mock("./online.functions", () => ({ getLeaderboard: get }));

describe("statistics readback", () => {
  it("keeps the selected country with its list", async () => {
    get.mockResolvedValue([]);
    const lists = await readLeaderboardLists("SE");
    expect(lists.countryCode).toBe("SE");
    expect(get).toHaveBeenCalledWith({ data: { kind: "year", country: "SE" } });
  });

  it("clears the country list when no country is selected", async () => {
    get.mockClear().mockResolvedValue([]);
    const lists = await readLeaderboardLists(null);
    expect(lists.countryCode).toBeNull();
    expect(lists.country).toEqual([]);
    expect(get).toHaveBeenCalledTimes(2);
  });
});