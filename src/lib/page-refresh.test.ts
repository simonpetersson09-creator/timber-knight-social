import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_RESUMED, startPageRefresh } from "./page-refresh";

describe("page refresh lifecycle", () => {
  let visible: boolean;
  let stop: (() => void) | undefined;
  beforeEach(() => {
    visible = true;
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visible ? "visible" : "hidden");
  });
  afterEach(() => { stop?.(); stop = undefined; vi.useRealTimers(); vi.restoreAllMocks(); });

  it("reads on start and immediately on native resume, without waiting for the poll", async () => {
    const read = vi.fn().mockResolvedValue(undefined);
    stop = startPageRefresh(read, 15_000);
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event(APP_RESUMED));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("pauses reads while hidden and resumes once for a burst of wake signals", async () => {
    const read = vi.fn().mockResolvedValue(undefined);
    stop = startPageRefresh(read, 15_000);
    await vi.advanceTimersByTimeAsync(1000);
    visible = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read).toHaveBeenCalledTimes(1);
    visible = true;
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event(APP_RESUMED));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("queues one fresh read after an in-flight read when returning", async () => {
    let finish: (() => void) | undefined;
    const read = vi.fn().mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; })).mockResolvedValue(undefined);
    stop = startPageRefresh(read, 15_000);
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event(APP_RESUMED));
    window.dispatchEvent(new Event("focus"));
    expect(read).toHaveBeenCalledTimes(1);
    finish?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("still refreshes changed results within a wake burst", async () => {
    const read = vi.fn().mockResolvedValue(undefined);
    stop = startPageRefresh(read, null, ["results-changed"]);
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(1);
    window.dispatchEvent(new Event("results-changed"));
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("retries after a failed read", async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    stop = startPageRefresh(read, 15_000);
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("online"));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("removes timers, events and queued work when leaving the page", async () => {
    let finish: (() => void) | undefined;
    const read = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    stop = startPageRefresh(read, 15_000);
    window.dispatchEvent(new Event(APP_RESUMED));
    stop();
    finish?.();
    await vi.advanceTimersByTimeAsync(60_000);
    window.dispatchEvent(new Event("focus"));
    expect(read).toHaveBeenCalledTimes(1);
  });
});