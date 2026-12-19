import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { preparedIdentityId, loadMe, type Me } from "@/lib/identity";
import { reportError } from "@/lib/report";
let snapshot: Me | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("mrbchess:identity-ready", listener);
  return () => { listeners.delete(listener); window.removeEventListener("mrbchess:identity-ready", listener); };
};
const getSnapshot = () => snapshot?.id === preparedIdentityId() ? snapshot : null;
const getServerSnapshot = () => null;
/** Restored credentials are ready before the profile's server check-in completes. */
export function usePreparedIdentity() {
  return useSyncExternalStore(subscribe, preparedIdentityId, getServerSnapshot);
}
export function useMe() {
  const me = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [failed, setFailed] = useState(false);
  const reload = useCallback((fresh = false) => {
    loadMe(fresh).then((next) => {
      if (next.id !== preparedIdentityId()) return;
      snapshot = next;
      setFailed(false);
      listeners.forEach((listener) => listener());
    }).catch((error: unknown) => { reportError("profile_read_failed", error); setFailed(true); });
  }, []);
  useEffect(() => reload(), [reload]);
  return { me, failed, reload };
}
