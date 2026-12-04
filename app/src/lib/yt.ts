// Recherche dans tout YouTube, via la recherche interne de YouTube (sans clé ni compte).
// La requête part de l'app (iPhone ou PC) : un navigateur classique la refuse, la version Safari ne l'a donc pas.
import type { Track } from './store';

type Bridge = { ytFetch?: (path: string, body: string) => Promise<string> };
const bridge = () => (window as unknown as { echo?: Bridge }).echo;
export const canSearchYouTube = () => typeof bridge()?.ytFetch === 'function';

const CLIENT = { clientName: 'WEB', clientVersion: '2.20241120.01.00', hl: 'fr', gl: 'FR' };

export type WebResults = { tracks: Track[]; next: string | null };

const text = (o: any): string => o?.simpleText ?? (o?.runs || []).map((r: any) => r.text).join('') ?? '';
const seconds = (s: string) => s.split(':').reduce((a, x) => a * 60 + (+x || 0), 0);

function collect(o: any, out: any[], tokens: string[]) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) collect(x, out, tokens); return; }
  if (o.videoRenderer) { out.push(o.videoRenderer); return; }
  if (o.reelShelfRenderer || o.gridShelfViewModel) return; // Shorts : ignorés
  const tok = o.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
  if (tok) { tokens.push(tok); return; }
  if (o.searchHeaderRenderer) return; // filtres en haut de page
  for (const k in o) collect(o[k], out, tokens);
}

// résultats gardés 10 minutes : revenir sur une recherche ou la retaper est instantané
const cache = new Map<string, { at: number; p: Promise<WebResults> }>();
export function searchYouTube(q: string, token?: string | null): Promise<WebResults> {
  if (token) return searchRaw(q, token);
  const k = q.trim().toLowerCase(); const c = cache.get(k);
  if (c && Date.now() - c.at < 10 * 60e3) return c.p;
  const p = searchRaw(q); cache.set(k, { at: Date.now(), p });
  p.catch(() => cache.delete(k));
  if (cache.size > 60) cache.delete(cache.keys().next().value!);
  return p;
}
async function searchRaw(q: string, token?: string | null): Promise<WebResults> {
  const b = bridge();
  if (!b?.ytFetch) throw new Error('indisponible');
  const body = token ? { context: { client: CLIENT }, continuation: token } : { context: { client: CLIENT }, query: q };
  const raw = await b.ytFetch('/youtubei/v1/search?prettyPrint=false', JSON.stringify(body));
  const data = JSON.parse(raw);
  const vids: any[] = []; const tokens: string[] = [];
  collect(data, vids, tokens);
  const tracks: Track[] = [];
  for (const v of vids) {
    const len = text(v.lengthText);
    if (!v.videoId || !len) continue;                 // direct ou sans durée
    const d = seconds(len);
    if (d < 60 || d > 20 * 60) continue;              // Shorts, mixes et vidéos très longues
    tracks.push({ id: v.videoId, title: text(v.title), author: text(v.ownerText || v.longBylineText) });
  }
  return { tracks, next: tokens[tokens.length - 1] || null };
}

// Radio : la sélection automatique de YouTube (« Mix ») à partir d'un morceau.
export async function mixFor(id: string): Promise<Track[]> {
  const b = bridge();
  if (!b?.ytFetch) throw new Error('indisponible');
  const raw = await b.ytFetch('/youtubei/v1/next?prettyPrint=false', JSON.stringify({ context: { client: CLIENT }, videoId: id, playlistId: 'RD' + id }));
  const out: Track[] = []; const seen = new Set<string>();
  const walk = (o: any) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    const v = o.playlistPanelVideoRenderer;
    if (v?.videoId && !seen.has(v.videoId)) {
      seen.add(v.videoId);
      const d = seconds(text(v.lengthText));
      if (d >= 60 && d <= 20 * 60) out.push({ id: v.videoId, title: text(v.title), author: text(v.longBylineText || v.shortBylineText) });
      return;
    }
    for (const k in o) walk(o[k]);
  };
  walk(JSON.parse(raw));
  return out;
}

// Nouveautés : vidéos récentes d'un artiste (moins de ~2 mois), publiées par sa chaîne.
export type Fresh = Track & { ago: string; days: number };
export async function latestFrom(artist: string): Promise<Fresh[]> {
  const b = bridge();
  if (!b?.ytFetch) throw new Error('indisponible');
  const raw = await b.ytFetch('/youtubei/v1/search?prettyPrint=false', JSON.stringify({ context: { client: CLIENT }, query: artist, params: 'CAI=' }));
  const vids: any[] = []; collect(JSON.parse(raw), vids, []);
  const key = slim(artist);
  const out: Fresh[] = [];
  for (const v of vids) {
    const ago = text(v.publishedTimeText); const days = agoDays(ago);
    const author = text(v.ownerText || v.longBylineText);
    const d = seconds(text(v.lengthText));
    if (!v.videoId || days > 62 || d < 60 || d > 15 * 60) continue;
    const who = slim(author);
    if (!who || !(who.includes(key) || key.includes(who))) continue;
    out.push({ id: v.videoId, title: text(v.title), author, ago, days });
  }
  return out;
}
const slim = (s: string) => fold(s).replace(/vevo|officiel(le)?|official|topic/g, '').replace(/[^a-z0-9]/g, '');
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function agoDays(s: string): number {
  const m = fold(s).match(/(\d+)\s*(seconde|minute|heure|jour|semaine|mois|an)/);
  if (!m) return 999;
  const n = +m[1]; const u = m[2];
  return u === 'seconde' || u === 'minute' || u === 'heure' ? 0 : u === 'jour' ? n : u === 'semaine' ? n * 7 : u === 'mois' ? n * 30 : n * 365;
}
