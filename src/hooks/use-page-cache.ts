import { useCallback, useSyncExternalStore, type SetStateAction } from "react";
import { preparedIdentityId } from "@/lib/identity";

const snapshots = new Map<string, unknown>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("mrbchess:identity-ready", listener);
  return () => { listeners.delete(listener); window.removeEventListener("mrbchess:identity-ready", listener); };
};
const serverSnapshot = () => null;

/** Non-sensitive page data stays visible on return while a fresh read runs. */
export function usePageCache<T>(key: string, persistence: "session" | "device" = "session") {
  const getSnapshot = useCallback((): T | null => {
    const id = preparedIdentityId();
    if (!id) return null;
    const storageKey = `mrbchess.page-cache.${id}.${key}${persistence === "device" ? ".device" : ""}`;
    if (!snapshots.has(storageKey)) {
      let value: T | null = null;
      try {
        const raw = (persistence === "device" ? localStorage : sessionStorage).getItem(storageKey);
        if (raw) {
          if (persistence === "device") {
            const entry = JSON.parse(raw) as { savedAt?: number; value?: T };
            if (typeof entry.savedAt === "number" && Date.now() - entry.savedAt < 48 * 60 * 60_000) value = entry.value ?? null;
          } else value = JSON.parse(raw) as T;
        }
      } catch { /* unavailable cache */ }
      snapshots.set(storageKey, value);
    }
    return (snapshots.get(storageKey) as T | null) ?? null;
  }, [key, persistence]);
  const value = useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
  const setValue = useCallback((next: SetStateAction<T | null>) => {
    const id = preparedIdentityId();
    if (!id) return;
    const storageKey = `mrbchess.page-cache.${id}.${key}${persistence === "device" ? ".device" : ""}`;
    const resolved = typeof next === "function" ? (next as (before: T | null) => T | null)(getSnapshot()) : next;
    snapshots.set(storageKey, resolved);
    try {
      if (persistence === "device") localStorage.setItem(storageKey, JSON.stringify({ savedAt: Date.now(), value: resolved }));
      else sessionStorage.setItem(storageKey, JSON.stringify(resolved));
    } catch { /* memory cache still works */ }
    listeners.forEach((listener) => listener());
  }, [getSnapshot, key, persistence]);
  return [value, setValue] as const;
}