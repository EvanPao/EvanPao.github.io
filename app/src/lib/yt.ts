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

export async function searchYouTube(q: string, token?: string | null): Promise<WebResults> {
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
