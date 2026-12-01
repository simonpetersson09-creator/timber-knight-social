import { describe, it, expect, vi, beforeEach } from "vitest";
import { feedback } from "./feedback";

const mocks = vi.hoisted(() => ({ native: false, enabled: true, impact: vi.fn(), notification: vi.fn() }));
vi.mock("./native", () => ({ isNative: () => mocks.native }));
vi.mock("./storage", () => ({ getSettings: () => ({ sound: false, haptics: mocks.enabled }) }));
vi.mock("@capacitor/haptics", () => ({ Haptics: { impact: mocks.impact, notification: mocks.notification }, ImpactStyle: { Light: "LIGHT" }, NotificationType: { Success: "SUCCESS", Error: "ERROR", Warning: "WARNING" } }));

describe("subtle piece placement confirmation", () => {
  beforeEach(() => { mocks.native = false; mocks.enabled = true; vi.clearAllMocks(); });
  it.each(["move", "capture", "check"] as const)("uses one light native impact for %s", async (kind) => {
    mocks.native = true;
    feedback(kind);
    await vi.waitFor(() => expect(mocks.impact).toHaveBeenCalledExactlyOnceWith({ style: "LIGHT" }));
    expect(mocks.notification).not.toHaveBeenCalled();
  });
  it.each(["move", "capture", "check"] as const)("uses one 12 ms vibration for %s on supported web devices", (kind) => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    try { feedback(kind); expect(vibrate).toHaveBeenCalledExactlyOnceWith(12); }
    finally { vi.unstubAllGlobals(); }
  });
  it("respects disabled vibration", async () => {
    mocks.native = true; mocks.enabled = false;
    feedback("move");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.impact).not.toHaveBeenCalled();
  });
});