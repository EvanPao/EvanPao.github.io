// Sauvegarde, restauration et synchronisation entre appareils (sans compte ni serveur).
import { getState, setState, trackById, type Playlist, type State, type Track } from './store';
import { oembed } from './player';

type Backup = {
  app: 'echo'; v: 1; at: string;
  favorites: string[]; mine: Playlist[]; links: string[]; history: string[]; searches: string[];
  plays: Record<string, number>; log: State['log']; moodOverride: State['moodOverride']; pasted: State['pasted'];
  tracks: Record<string, Track>;
};

export function makeBackup(): Backup {
  const s = getState();
  const ids = new Set([...s.favorites, ...s.history, ...s.log.map((l) => l.i)]);
  const tracks: Record<string, Track> = {};
  for (const id of ids) { const t = trackById(id); if (t) tracks[id] = { id: t.id, title: t.title, author: t.author }; }
  return { app: 'echo', v: 1, at: new Date().toISOString(), favorites: s.favorites, mine: s.mine, links: s.links, history: s.history,
    searches: s.searches, plays: s.plays, log: s.log, moodOverride: s.moodOverride, pasted: s.pasted, tracks };
}

const uniq = <T,>(a: T[]) => a.filter((x, i) => a.indexOf(x) === i);

// Fusion : on ajoute ce qui manque, on ne supprime jamais rien.
export function mergeBackup(b: Partial<Backup>): { favs: number; lists: number } {
  const s = getState();
  const favs = (b.favorites || []).filter((id) => !s.favorites.includes(id));
  const mine = [...s.mine];
  let lists = 0;
  for (const p of b.mine || []) {
    const at = mine.findIndex((x) => x.id === p.id);
    if (at < 0) { mine.push(p); lists++; continue; }
    const have = new Set(mine[at].tracks.map((t) => t.id));
    const add = p.tracks.filter((t) => !have.has(t.id));
    if (add.length) { mine[at] = { ...mine[at], tracks: [...mine[at].tracks, ...add] }; lists++; }
  }
  const plays = { ...s.plays };
  for (const [k, v] of Object.entries(b.plays || {})) plays[k] = Math.max(plays[k] || 0, v);
  const seenLog = new Set(s.log.map((l) => l.i + l.t));
  const log = [...s.log, ...(b.log || []).filter((l) => !seenLog.has(l.i + l.t))].sort((x, y) => x.t - y.t).slice(-6000);
  setState({
    favorites: [...s.favorites, ...favs], mine, plays, log,
    links: uniq([...s.links, ...(b.links || [])]),
    history: uniq([...s.history, ...(b.history || [])]).slice(0, 40),
    searches: uniq([...s.searches, ...(b.searches || [])]).slice(0, 10),
    moodOverride: { ...(b.moodOverride || {}), ...s.moodOverride },
    pasted: { ...(b.pasted || {}), ...s.pasted },
    extra: { ...(b.tracks || {}), ...s.extra },
  });
  return { favs: favs.length, lists };
}

export async function importFile(file: File) {
  const b = JSON.parse(await file.text());
  if (b?.app !== 'echo') throw new Error('pas une sauvegarde Écho');
  return mergeBackup(b);
}

// Enregistrer un fichier : partage iPhone (Fichiers, AirDrop, Mail…) via l'app, sinon téléchargement.
export function saveFile(name: string, text: string) {
  const echo = (window as unknown as { echo?: { saveFile?: (n: string, t: string) => void } }).echo;
  if (echo?.saveFile) { echo.saveFile(name, text); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function backupNow() {
  const d = new Date();
  const name = `Echo-sauvegarde-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  saveFile(name, JSON.stringify(makeBackup()));
  setState({ backupAt: Date.now() });
}

// ---------- Synchronisation par QR code ----------
// Le QR contient « echo://sync#… » : l'appareil photo de l'iPhone l'ouvre directement dans l'app Écho.
// Contenu compact : favoris + playlists créées (identifiants des vidéos seulement, les titres sont retrouvés à l'arrivée).
// Format : idsFavoris~idPlaylist.titre.ids~… (chaque identifiant fait 11 caractères ; seulement des caractères sûrs dans un lien).
type Pack = { f: string[]; p: { i: string; t: string; s: string[] }[] };

export function syncChunks(maxLen = 1500): string[] {
  const s = getState();
  const packs: Pack[] = [];
  let cur: Pack = { f: [], p: [] }, size = 0;
  const flush = () => { if (cur.f.length || cur.p.length) packs.push(cur); cur = { f: [], p: [] }; size = 0; };
  for (const id of s.favorites) { if (size + 11 > maxLen) flush(); cur.f.push(id); size += 11; }
  for (const p of s.mine) {
    const head = 3 + p.id.length + escT(p.title).length;
    if (size + head + 11 > maxLen) flush();
    let part = { i: p.id, t: p.title, s: [] as string[] }; cur.p.push(part); size += head;
    for (const t of p.tracks) {
      if (size + 11 > maxLen) { flush(); part = { i: p.id, t: p.title, s: [] }; cur.p.push(part); size += head; }
      part.s.push(t.id); size += 11;
    }
  }
  flush();
  const enc = (x: Pack) => [x.f.join(''), ...x.p.map((p) => `${p.i}.${escT(p.t)}.${p.s.join('')}`)].join('~');
  return packs.map((x, k) => 'echo://sync#' + (packs.length > 1 ? `${k + 1}.${packs.length}.` : '') + enc(x));
}

const escT = (t: string) => encodeURIComponent(t).replace(/[.~!*'()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const split11 = (s: string) => s.match(/[\w-]{11}/g) || [];

export async function applySync(hash: string): Promise<string> {
  const m = hash.match(/^(?:(\d+)\.(\d+)\.)?([\s\S]*)$/)!;
  const [fav, ...lists] = m[3].split('~');
  const pack: Pack = { f: split11(fav || ''), p: lists.map((x) => { const [i, t, ids] = x.split('.'); return { i, t: decodeURIComponent(t || ''), s: split11(ids || '') }; }).filter((p) => p.i) };
  const ids = [...pack.f, ...pack.p.flatMap((p) => p.s)];
  const missing = uniq(ids.filter((id) => !trackById(id)));
  const found: Track[] = [];
  for (let i = 0; i < missing.length; i += 6) found.push(...(await Promise.all(missing.slice(i, i + 6).map(oembed))));
  setState((s) => ({ extra: { ...s.extra, ...Object.fromEntries(found.filter((t) => t.title && !t.unavailable).map((t) => [t.id, t])) } }));
  const r = mergeBackup({
    favorites: pack.f,
    mine: pack.p.map((p) => ({ id: p.i, title: p.t, tracks: p.s.map((id) => trackById(id) || { id, title: 'Vidéo', author: '' }) })),
  });
  const part = m[1] ? ` (code ${m[1]} sur ${m[2]})` : '';
  return `Synchronisé${part} : ${r.favs} favori${r.favs > 1 ? 's' : ''} et ${r.lists} playlist${r.lists > 1 ? 's' : ''} ajoutés.`;
}

// Diagnostic (tests automatiques)
(window as unknown as { echoSyncCodes?: typeof syncChunks }).echoSyncCodes = syncChunks;
