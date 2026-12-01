import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ send: vi.fn(), loadMe: vi.fn(async () => ({})), allowed: true }));
vi.mock("./players.functions", () => ({ reportEvent: mocks.send }));
vi.mock("./identity", () => ({ loadMe: mocks.loadMe, getCred: () => ({ id: "device", secret: "device-secret" }) }));
vi.mock("./native", () => ({ allowsGameplayRuntime: () => mocks.allowed }));
import { report, reportError, reportOnce, flushReports, setReportAppInfo } from "./report";
beforeEach(() => { localStorage.clear(); mocks.send.mockReset(); mocks.loadMe.mockClear(); mocks.allowed = true; });
it("keeps failed reports and retries the same ID without duplicating delivery", async () => {
  mocks.send.mockRejectedValueOnce(new Error("offline"));
  report("ad", "interstitial_dismissed");
  await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  const first = mocks.send.mock.calls[0]?.[0].data;
  expect(first.secret).toBe("device-secret");
  expect(JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]")).toHaveLength(1);
  mocks.send.mockResolvedValue({ ok: true });
  await flushReports();
  expect(mocks.send.mock.calls[1]?.[0].data.eventId).toBe(first.eventId);
  expect(JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]")).toHaveLength(0);
});

it("queues an online game milestone only once across repeated screen loads", async () => {
  mocks.send.mockRejectedValue(new Error("offline"));
  const detail = JSON.stringify({ game: "game-1", kind: "lobby" });
  reportOnce("play", "online_game_started", detail, "online-started:game-1");
  reportOnce("play", "online_game_started", detail, "online-started:game-1");
  await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  const events = JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]") as { name: string }[];
  expect(events.filter((event) => event.name === "online_game_started")).toHaveLength(1);
});

it("does not register a player or queue gameplay reports on the public website", async () => {
  mocks.allowed = false;
  report("play", "app_opened");
  reportOnce("play", "online_game_started", "game-1", "online-started:game-1");
  await flushReports();
  expect(mocks.loadMe).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
  expect(localStorage.getItem("mrbchess.reports.v1")).toBeNull();
  expect(localStorage.getItem("mrbchess.report-once.v1")).toBeNull();
});

it("retains important events when routine activity exceeds the queue limit", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    report("error", "app_render_error", "important");
    for (let i = 0; i < 110; i++) report("play", "settings_opened", String(i));
    const events = JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]") as { name: string }[];
    expect(events).toHaveLength(100);
    expect(events.some((event) => event.name === "app_render_error")).toBe(true);
  } finally { online.mockRestore(); }
});

it("delivers errors before older routine events", async () => {
  mocks.send.mockResolvedValue({ ok: true });
  report("play", "settings_opened");
  report("error", "app_render_error");
  await vi.waitFor(() => expect(mocks.send).toHaveBeenCalled());
  expect(mocks.send.mock.calls[0]?.[0].data.name).toBe("app_render_error");
  await vi.waitFor(() => expect(JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]")).toHaveLength(0));
});

it("drops poison queue entries and delivers the next valid event", async () => {
  mocks.send.mockResolvedValue({ ok: true });
  const valid = { eventId: crypto.randomUUID(), kind: "play", name: "settings_opened", detail: "ok" };
  localStorage.setItem("mrbchess.reports.v1", JSON.stringify([
    { ...valid, eventId: "not-a-uuid", name: "blocked_forever" },
    { ...valid, eventId: crypto.randomUUID(), detail: "x".repeat(2001) },
    valid,
  ]));
  await flushReports();
  expect(mocks.send).toHaveBeenCalledTimes(1);
  expect(mocks.send.mock.calls[0]?.[0].data.eventId).toBe(valid.eventId);
  expect(JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]")).toEqual([]);
});

it("recovers from malformed queue and once-marker storage", () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    localStorage.setItem("mrbchess.reports.v1", "{}");
    localStorage.setItem("mrbchess.report-once.v1", "null");
    report("play", "settings_opened");
    reportOnce("play", "online_game_started", "game-1", "online-started:game-1");
    expect(JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]")).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem("mrbchess.report-once.v1") ?? "[]")).toEqual(["online-started:game-1"]);
  } finally { online.mockRestore(); }
});

it("persists original error time and safe context through offline retries", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    setReportAppInfo({ version: "1.0", build: "12" });
    reportError("profile_save_failed", new Error("password=test-password https://example.com/settings?secret=test-secret"));
    const original = JSON.parse(localStorage.getItem("mrbchess.reports.v1") ?? "[]")[0];
    const detail = JSON.parse(original.detail);
    expect(detail.appVersion).toBe("1.0");
    expect(detail.nativeBuild).toBe("12");
    expect(Number.isFinite(Date.parse(detail.occurredAt))).toBe(true);
    expect(typeof detail.route).toBe("string");
    expect(original.detail).not.toContain("test-password");
    expect(original.detail).not.toContain("test-secret");
    mocks.send.mockResolvedValue({ ok: true });
    online.mockReturnValue(true);
    await flushReports();
    expect(mocks.send.mock.calls[0]?.[0].data.detail).toBe(original.detail);
    expect(mocks.send.mock.calls[0]?.[0].data.eventId).toBe(original.eventId);
  } finally { online.mockRestore(); }
});

it("does not turn a normal abort into an error report", () => {
  const error = new Error("cancelled");
  error.name = "AbortError";
  reportError("online_read_failed", error);
  expect(localStorage.getItem("mrbchess.reports.v1")).toBeNull();
});