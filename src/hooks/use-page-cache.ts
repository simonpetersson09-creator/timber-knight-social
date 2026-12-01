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
export function usePageCache<T>(key: string) {
  const getSnapshot = useCallback((): T | null => {
    const id = preparedIdentityId();
    if (!id) return null;
    const storageKey = `mrbchess.page-cache.${id}.${key}`;
    if (!snapshots.has(storageKey)) {
      let value: T | null = null;
      try { const raw = sessionStorage.getItem(storageKey); if (raw) value = JSON.parse(raw) as T; } catch { /* unavailable cache */ }
      snapshots.set(storageKey, value);
    }
    return (snapshots.get(storageKey) as T | null) ?? null;
  }, [key]);
  const value = useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
  const setValue = useCallback((next: SetStateAction<T | null>) => {
    const id = preparedIdentityId();
    if (!id) return;
    const storageKey = `mrbchess.page-cache.${id}.${key}`;
    const resolved = typeof next === "function" ? (next as (before: T | null) => T | null)(getSnapshot()) : next;
    snapshots.set(storageKey, resolved);
    try { sessionStorage.setItem(storageKey, JSON.stringify(resolved)); } catch { /* memory cache still works */ }
    listeners.forEach((listener) => listener());
  }, [getSnapshot, key]);
  return [value, setValue] as const;
}