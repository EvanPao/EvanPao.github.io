// « Ton mix du jour » : tes sons les plus écoutés + des découvertes proches, refait chaque jour.
import { getState, moodOf, setState, trackById, type Track } from './store';
import { canSearchYouTube, mixFor } from './yt';
import { tasteFrom } from './moods';

type Cache = { day: string; ids: string[]; tracks: Record<string, Track> };
const KEY = 'echo:v1:mix';
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

function rng(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
function shuffle<T>(a: T[], r: () => number) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

export function cachedMix(): Cache | null {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null') as Cache | null; if (c && c.day === today()) { restore(c); return c; } } catch { /* */ }
  return null;
}
function restore(c: Cache) {
  const s = getState(); const add: Record<string, Track> = {};
  for (const [id, t] of Object.entries(c.tracks)) if (!trackById(id) && !s.web[id]) add[id] = t;
  if (Object.keys(add).length) setState((st) => ({ web: { ...st.web, ...add } }));
}

let building: Promise<Cache | null> | null = null;
export function buildMix(): Promise<Cache | null> {
  const c = cachedMix(); if (c) return Promise.resolve(c);
  if (building) return building;
  building = (async () => {
    const s = getState(); const r = rng(today());
    const since = Date.now() - 30 * 864e5;
    const secs = new Map<string, number>();
    for (const l of s.log) if (l.t >= since && l.s >= 30) secs.set(l.i, (secs.get(l.i) || 0) + l.s);
    for (const f of s.favorites) secs.set(f, (secs.get(f) || 0) + 120);
    const top = [...secs].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => trackById(id) && !s.disliked[id]);
    if (top.length < 5) return null;
    const known = shuffle(top.slice(0, 40), r).slice(0, 22);
    const heard = new Set(s.log.map((l) => l.i));
    const fresh: Track[] = [];
    if (canSearchYouTube()) {
      const seeds = shuffle(top.slice(0, 12), r).slice(0, 3);
      for (const seed of seeds) {
        try { for (const t of await mixFor(seed)) if (!heard.has(t.id) && !s.disliked[t.id] && !fresh.some((x) => x.id === t.id) && fresh.filter((x) => x.author === t.author).length < 2) { fresh.push(t); if (fresh.length >= 6 * (seeds.indexOf(seed) + 1)) break; } } catch { /* */ }
      }
    } else { // sans recherche : des sons de ton style que tu n'as pas écoutés depuis longtemps
      const taste = tasteFrom(s.log, moodOf)?.mood;
      const pool = [...s.mine, ...s.playlists].flatMap((p) => p.tracks).filter((t) => !secs.has(t.id) && !s.disliked[t.id] && (!taste || moodOf(t.id) === taste));
      fresh.push(...shuffle(pool, r).slice(0, 12));
    }
    const ids: string[] = []; let k = 0, f = 0;
    while (k < known.length || f < fresh.length) { // 2 connus, 1 découverte
      if (k < known.length) ids.push(known[k++]); if (k < known.length) ids.push(known[k++]);
      if (f < fresh.length) ids.push(fresh[f++].id);
    }
    const out: Cache = { day: today(), ids: [...new Set(ids)].slice(0, 40), tracks: Object.fromEntries(fresh.map((t) => [t.id, t])) };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* */ }
    restore(out);
    return out;
  })().finally(() => { building = null; });
  return building;
}
