// Paroles : LRCLIB (base libre et gratuite, sans compte). Sinon, champ de collage.
import { splitTitle } from './clean';

export type Lyrics = { synced: { t: number; line: string }[] | null; plain: string | null; source: string } | null;
const cache = new Map<string, Lyrics>();

function parseLrc(lrc: string) {
  const out: { t: number; line: string }[] = [];
  for (const row of lrc.split('\n')) {
    const m = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
    if (m) out.push({ t: +m[1] * 60 + +m[2], line: m[3].trim() });
  }
  return out.length ? out : null;
}

export async function fetchLyrics(id: string, title: string, author: string, duration: number): Promise<Lyrics> {
  if (cache.has(id)) return cache.get(id)!;
  const { artist, song } = splitTitle(title, author);
  const tries: string[] = [];
  const p = new URLSearchParams({ artist_name: artist, track_name: song });
  if (duration > 0) p.set('duration', String(Math.round(duration)));
  tries.push(`https://lrclib.net/api/get?${p}`);
  tries.push(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: song, artist_name: artist })}`);
  tries.push(`https://lrclib.net/api/search?${new URLSearchParams({ q: `${artist} ${song}` })}`);
  let res: Lyrics = null;
  for (const url of tries) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      let j = await r.json();
      if (Array.isArray(j)) {
        j = j.find((x) => x.syncedLyrics && (!duration || Math.abs(x.duration - duration) < 8)) || j.find((x) => x.syncedLyrics) || j.find((x) => x.plainLyrics);
      }
      if (j && (j.syncedLyrics || j.plainLyrics)) {
        res = { synced: j.syncedLyrics ? parseLrc(j.syncedLyrics) : null, plain: j.plainLyrics || null, source: 'LRCLIB' };
        break;
      }
      if (j?.instrumental) { res = { synced: null, plain: '♪ Morceau instrumental', source: 'LRCLIB' }; break; }
    } catch { /* hors ligne */ }
  }
  cache.set(id, res);
  return res;
}
