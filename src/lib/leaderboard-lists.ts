import { getLeaderboard } from "./online.functions";

export type LeaderboardRow = Awaited<ReturnType<typeof getLeaderboard>>[number];
export type LeaderboardLists = { world: LeaderboardRow[]; country: LeaderboardRow[]; month: LeaderboardRow[]; countryCode?: string | null };

/** The three statistics lists in one read; the home page warms the page cache with it so the lists never pop in. */
export async function readLeaderboardLists(country: string | null): Promise<LeaderboardLists> {
  const get = (kind: "year" | "month", c: string | null) => getLeaderboard({ data: { kind, country: c } });
  const [world, c, month] = await Promise.all([get("year", null), country ? get("year", country) : Promise.resolve([] as LeaderboardRow[]), get("month", null)]);
  return { world, country: c, month, countryCode: country };
}
