import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePageCache } from "./use-page-cache";

const identity = vi.hoisted((): { id: string | null } => ({ id: "cache-device-a" }));
vi.mock("@/lib/identity", () => ({ preparedIdentityId: () => identity.id }));
afterEach(() => { cleanup(); sessionStorage.clear(); identity.id = "cache-device-a"; });

describe("page readback cache", () => {
  it("waits for secure identity restoration before reading or writing caches", () => {
    identity.id = null;
    const { result } = renderHook(() => usePageCache<string[]>("secure-ready"));
    act(() => result.current[1](["unready"]));
    expect(result.current[0]).toBeNull();
    identity.id = "cache-device-a";
    act(() => window.dispatchEvent(new Event("mrbchess:identity-ready")));
    act(() => result.current[1](["ready"]));
    expect(result.current[0]).toEqual(["ready"]);
  });

  it("retains the last successful read across page remounts", () => {
    const first = renderHook(() => usePageCache<number[]>("remount"));
    act(() => first.result.current[1]([12, 27]));
    first.unmount();
    const second = renderHook(() => usePageCache<number[]>("remount"));
    expect(second.result.current[0]).toEqual([12, 27]);
    act(() => second.result.current[1]([13, 28]));
    expect(second.result.current[0]).toEqual([13, 28]);
  });

  it("reads persisted page data without overwriting it with an empty state", () => {
    sessionStorage.setItem("mrbchess.page-cache.cache-device-a.persisted", JSON.stringify({ played: 7 }));
    const { result } = renderHook(() => usePageCache<{ played: number }>("persisted"));
    expect(result.current[0]).toEqual({ played: 7 });
  });

  it("does not show another device identity's cached data", () => {
    const first = renderHook(() => usePageCache<string[]>("identity"));
    act(() => first.result.current[1](["Karin"]));
    first.unmount();
    identity.id = "cache-device-b";
    const second = renderHook(() => usePageCache<string[]>("identity"));
    expect(second.result.current[0]).toBeNull();
  });
});