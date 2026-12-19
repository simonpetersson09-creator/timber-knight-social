import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMe, usePreparedIdentity } from "./use-me";

const device = vi.hoisted(() => ({ id: null as string | null, resolve: null as ((value: { id: string }) => void) | null }));
vi.mock("@/lib/identity", () => ({
  preparedIdentityId: () => device.id,
  loadMe: () => new Promise<{ id: string }>((resolve) => { device.resolve = resolve; }),
}));
afterEach(cleanup);

it("makes restored identity available without waiting for the profile request", () => {
  device.id = null;
  const { result } = renderHook(() => ({ identity: usePreparedIdentity(), profile: useMe().me }));
  act(() => {
    device.id = "early-restored-device";
    window.dispatchEvent(new Event("mrbchess:identity-ready"));
  });
  expect(result.current.identity).toBe("early-restored-device");
  expect(result.current.profile).toBeNull();
});

it("accepts the profile after native identity restoration rather than creating an early identity", async () => {
  const { result } = renderHook(() => useMe());
  expect(result.current.me).toBeNull();
  await act(async () => {
    device.id = "restored-native-device";
    device.resolve?.({ id: "restored-native-device" });
  });
  await waitFor(() => expect(result.current.me?.id).toBe("restored-native-device"));
});