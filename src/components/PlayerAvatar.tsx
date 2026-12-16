import { useEffect, useState } from "react";
import { getProfilePhoto } from "@/lib/players.functions";
import { getCred } from "@/lib/identity";

// Signed photo links last an hour; reuse them so a photo that was already shown never pops in again.
const TTL_MS = 50 * 60_000;
const ready = new Map<string, { url: string | null; at: number }>();
const loading = new Map<string, Promise<string | null>>();
const cachedPhoto = (player: string | null) => {
  const hit = player ? ready.get(player) : undefined;
  return hit && Date.now() - hit.at < TTL_MS ? hit : undefined;
};

/** Call after a player replaces or removes their own photo, so the old picture is not reused. */
export function forgetPhoto(player: string) { ready.delete(player); loading.delete(player); }

function loadPhoto(player: string): Promise<string | null> {
  let request = loading.get(player);
  if (!request) {
    request = (async () => {
      const { url } = await getProfilePhoto({ data: { ...getCred(), player } });
      // Download and decode before showing, so the picture appears complete instead of painting in steps.
      if (url) await new Promise<void>((done) => { const img = new Image(); img.onload = img.onerror = () => done(); img.src = url; });
      ready.set(player, { url, at: Date.now() });
      return url;
    })().finally(() => loading.delete(player));
    loading.set(player, request);
  }
  return request;
}

export function PlayerAvatar({ avatar }: { avatar?: string | null | undefined }) {
  const player = avatar?.startsWith("photo:") ? avatar.slice(6) : null;
  const [shown, setShown] = useState<{ player: string; url: string | null; fresh: boolean } | null>(null);
  const hit = cachedPhoto(player);
  useEffect(() => {
    if (!player || cachedPhoto(player)) return;
    let alive = true;
    void loadPhoto(player).then((url) => { if (alive) setShown({ player, url, fresh: true }); }).catch(() => { if (alive) setShown({ player, url: null, fresh: false }); });
    return () => { alive = false; };
  }, [player]);
  if (!player) return <>{avatar ?? "♞"}</>;
  const current = hit ? { url: hit.url, fresh: false } : shown?.player === player ? shown : undefined;
  // While a photo loads its place stays empty: showing the knight first made the picture jump.
  if (!current) return null;
  return current.url ? <img src={current.url} alt="" className={`size-full rounded-full object-cover${current.fresh ? " avatar-fade" : ""}`} /> : <>♞</>;
}
