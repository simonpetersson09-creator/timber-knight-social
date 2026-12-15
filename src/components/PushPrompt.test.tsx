import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n";
import type { PushState } from "@/lib/notification-preferences";

const m = vi.hoisted(() => ({ state: "prompt" as PushState, after: "granted" as PushState, enable: vi.fn(), meta: { finished: 1, rateAsked: 0, pushAsked: false, pushLater: 0 }, setMeta: vi.fn() }));
vi.mock("@/lib/push", () => ({ pushState: async () => m.state, enablePush: async () => { m.enable(); return m.after; } }));
vi.mock("@/lib/meta", () => ({ getMeta: () => m.meta, setMeta: m.setMeta }));
vi.mock("@/lib/back-handler", () => ({ useBackHandler: () => {} }));

import { PushHint, PushOffer } from "./PushPrompt";

const YES = /Turn on notifications|Slå på notiser/;
const LATER = /Not now|Inte nu/;
beforeEach(() => { vi.clearAllMocks(); m.state = "prompt"; m.after = "granted"; m.meta = { finished: 1, rateAsked: 0, pushAsked: false, pushLater: 0 }; });

it("offers notifications after the first finished game and asks the phone only on yes", async () => {
  render(<I18nProvider><PushOffer /></I18nProvider>);
  fireEvent.click(await screen.findByRole("button", { name: YES }));
  await waitFor(() => expect(m.enable).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByRole("button", { name: YES })).toBeNull());
  expect(m.setMeta).not.toHaveBeenCalled();
});

it("Not now postpones without asking the phone", async () => {
  render(<I18nProvider><PushOffer /></I18nProvider>);
  fireEvent.click(await screen.findByRole("button", { name: LATER }));
  expect(m.enable).not.toHaveBeenCalled();
  expect(m.setMeta).toHaveBeenCalledWith({ pushLater: expect.any(Number) });
});

it("stays silent before any finished game", async () => {
  m.meta.finished = 0;
  render(<I18nProvider><PushOffer /><PushHint /></I18nProvider>);
  await screen.findByRole("button", { name: YES }); // the hint's button only
  expect(screen.queryByRole("button", { name: LATER })).toBeNull();
});

it("points a player who said no to the phone's settings, without a button", async () => {
  m.state = "denied";
  render(<I18nProvider><PushHint /></I18nProvider>);
  await screen.findByText(/phone's settings|telefonens inställningar/);
  expect(screen.queryByRole("button")).toBeNull();
});

it("shows nothing once notifications are allowed", async () => {
  m.state = "granted";
  const { container } = render(<I18nProvider><PushHint /><PushOffer /></I18nProvider>);
  await act(async () => { await Promise.resolve(); });
  expect(container.textContent).toBe("");
});
