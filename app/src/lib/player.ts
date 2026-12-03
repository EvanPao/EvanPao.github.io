// Lecteur YouTube officiel (IFrame Player API) + file d'attente.
// Le lecteur est toujours visible, à sa taille standard, avec ses propres commandes.
import { getState, isBlocked, remember, setState, setTime, toast, trackById, type Playlist, type Track } from './store';
import { playlistIdFromLink } from './clean';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { YT: any; onYouTubeIframeAPIReady: () => void } }

let apiPromise: Promise<any> | null = null;
export function loadApi(): Promise<any> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((res) => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
  });
  return apiPromise;
}

let player: any = null;
let pendingId: string | null = null;
let timer: number | undefined;

export async function mountPlayer(el: HTMLElement) {
  const YT = await loadApi();
  const target = document.createElement('div'); el.appendChild(target);
  const s = getState(); const first = s.queue[s.index];
  const opts: any = { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin } };
  if (first) opts.videoId = first;
  player = new YT.Player(target, { ...opts,
    events: {
      onReady: () => {
        setState({ ready: true });
        if (pendingId) { const id = pendingId; pendingId = null; player.loadVideoById(id); }
      },
      onStateChange: (e: any) => {
        const st = e.data;
        if (st === 1) setState({ playing: true });
        if (st === 2 || st === 0 || st === -1 || st === 5) setState({ playing: false });
        if (st === 0) onEnded();
      },
      onError: (e: any) => onError(e.data),
    },
  });
  clearInterval(timer);
  timer = window.setInterval(() => {
    if (player?.getCurrentTime) setTime(player.getCurrentTime() || 0, player.getDuration() || 0);
  }, 250);
}

function onError(code: number) {
  const id = getState().queue[getState().index];
  if (code === 101 || code === 150 || code === 100 || code === 2 || code === 5) {
    if (id) setState((s) => ({ blocked: { ...s.blocked, [id]: Date.now() } }));
    const t = id ? trackById(id) : undefined;
    toast(`« ${t?.title ?? 'Ce morceau'} » ne peut être lu que sur YouTube. Morceau suivant.`);
    setTimeout(() => next(true), 600);
  }
}

function onEnded() {
  const s = getState();
  if (s.repeat === 'one') { player?.seekTo(0, true); player?.playVideo(); return; }
  next(true);
}

function loadIndex(i: number) {
  const s = getState(); const id = s.queue[i];
  if (!id) return;
  setState((st) => ({ index: i, history: [id, ...st.history.filter((h) => h !== id)].slice(0, 40) }));
  setTime(0, 0);
  if (player?.loadVideoById && getState().ready) player.loadVideoById(id); else pendingId = id;
}

// Saute les morceaux connus comme non lisibles
function step(from: number, dir: 1 | -1, auto: boolean): number | null {
  const s = getState(); const n = s.queue.length; if (!n) return null;
  let i = from;
  for (let k = 0; k < n; k++) {
    i += dir;
    if (i >= n) { if (s.repeat === 'off' && auto) return null; i = 0; }
    if (i < 0) i = n - 1;
    if (!isBlocked(s.queue[i], s)) return i;
  }
  return null;
}

export function next(auto = false) {
  const i = step(getState().index, 1, auto);
  if (i === null) { player?.stopVideo?.(); setState({ playing: false }); return; }
  loadIndex(i);
}
export function prev() {
  if ((player?.getCurrentTime?.() || 0) > 4) { player.seekTo(0, true); return; }
  const i = step(getState().index, -1, false); if (i !== null) loadIndex(i);
}
export function toggle() {
  if (!player?.getPlayerState) return;
  const st = player.getPlayerState();
  if (st === 1 || st === 3) player.pauseVideo();
  else if (st === 5 || st === -1 || st === 0) { const id = getState().queue[getState().index]; if (id) player.loadVideoById(id); }
  else player.playVideo();
}
export function seek(sec: number) { player?.seekTo?.(sec, true); setTime(sec, player?.getDuration?.() || 0); }
export function setVolume(v: number) { player?.setVolume?.(v); }

function shuffled<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

export function playList(ids: string[], startId: string | undefined, source: NonNullable<ReturnType<typeof getState>['source']>, forceShuffle?: boolean) {
  const usable = ids.filter((id, i, a) => a.indexOf(id) === i);
  if (!usable.length) return;
  remember(usable);
  const shuffle = forceShuffle ?? getState().shuffle;
  let queue = usable;
  if (shuffle) { const first = startId ?? usable[Math.floor(Math.random() * usable.length)]; queue = [first, ...shuffled(usable.filter((x) => x !== first))]; }
  const start = Math.max(0, queue.indexOf(startId ?? queue[0]));
  setState((s) => ({ queue, base: usable, source, shuffle, ...(source.kind === 'playlist' && source.id ? { plays: { ...s.plays, [source.id]: Date.now() } } : {}) }));
  // morceau choisi à la main : on essaie toujours ; sinon on évite ceux déjà refusés
  const i = !startId && isBlocked(queue[start]) ? step(start, 1, false) ?? start : start;
  loadIndex(i);
}

export function toggleShuffle() {
  const s = getState(); const cur = s.queue[s.index];
  if (!s.shuffle) {
    const rest = shuffled(s.queue.filter((_, i) => i !== s.index));
    setState({ shuffle: true, queue: cur ? [cur, ...rest] : rest, index: 0 });
  } else {
    const base = s.base.length ? s.base : s.queue;
    setState({ shuffle: false, queue: base, index: Math.max(0, base.indexOf(cur)) });
  }
}
export function cycleRepeat() {
  const r = getState().repeat; setState({ repeat: r === 'all' ? 'one' : r === 'one' ? 'off' : 'all' });
}
export function playNext(id: string) {
  remember([id]);
  const s = getState(); const q = [...s.queue];
  const at = q.indexOf(id); if (at >= 0 && at !== s.index) q.splice(at, 1);
  const idx = q.indexOf(s.queue[s.index]);
  if (!q.length) { playList([id], id, { kind: 'track', title: 'Morceau' }); return; }
  q.splice(idx + 1, 0, id); setState({ queue: q, index: idx }); toast('Sera joué juste après.');
}
export function addToQueue(id: string) {
  remember([id]);
  const s = getState(); if (!s.queue.length) { playList([id], id, { kind: 'track', title: 'Morceau' }); return; }
  setState({ queue: [...s.queue, id] }); toast('Ajouté à la file d’attente.');
}
export function removeFromQueue(i: number) {
  const s = getState(); if (i === s.index) return;
  const q = s.queue.filter((_, k) => k !== i); setState({ queue: q, index: i < s.index ? s.index - 1 : s.index });
}
export function moveInQueue(from: number, to: number) {
  const s = getState(); const q = [...s.queue]; const cur = q[s.index];
  const [x] = q.splice(from, 1); q.splice(to, 0, x); setState({ queue: q, index: q.indexOf(cur) });
}
export function jumpTo(i: number) { loadIndex(i); }
export function toggleFavorite(id: string) {
  const f = getState().favorites; remember([id]);
  setState({ favorites: f.includes(id) ? f.filter((x) => x !== id) : [id, ...f] });
}

// ---------- Lecture des playlists (lecteur officiel + oEmbed, sans clé) ----------
async function oembed(id: string): Promise<Track> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`);
    if (!r.ok) return { id, title: 'Vidéo indisponible', author: '', unavailable: true };
    const j = await r.json(); return { id, title: j.title, author: j.author_name };
  } catch { return { id, title: 'Vidéo', author: '' }; }
}
async function playlistTitle(listId: string): Promise<{ title?: string; author?: string }> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/playlist?list=' + listId)}`);
    if (!r.ok) return {};
    const j = await r.json(); return { title: j.title, author: j.author_name };
  } catch { return {}; }
}
async function feedSeeds(listId: string): Promise<string[]> {
  try { const r = await fetch(`/api/feed?list=${encodeURIComponent(listId)}`); if (!r.ok) return []; const j = await r.json(); return (j.videos || []).map((v: { id: string }) => v.id); } catch { return []; }
}

// Ouvre la playlist dans un lecteur officiel visible (fenêtre « Mise à jour »), lit la liste des vidéos.
async function listVideos(host: HTMLElement, listId: string, seeds: (string | null)[]): Promise<{ ids: string[]; seed: string | null }> {
  const YT = await loadApi();
  for (const seed of [null, ...seeds]) {
    const res = await new Promise<string[]>((resolve) => {
      host.innerHTML = ''; const el = document.createElement('div'); host.appendChild(el);
      let failed = false, n = 0;
      const opts: any = { width: '100%', height: '100%', playerVars: { listType: 'playlist', list: listId, origin: location.origin, rel: 0 },
        events: {
          onReady: (e: any) => { const t = setInterval(() => {
            const pl = e.target.getPlaylist();
            if (pl?.length) { clearInterval(t); resolve(pl); try { e.target.destroy(); } catch { /* */ } }
            else if (failed || ++n > 30) { clearInterval(t); resolve([]); try { e.target.destroy(); } catch { /* */ } }
          }, 300); },
          onError: () => { failed = true; },
        } };
      if (seed) opts.videoId = seed;
      new YT.Player(el, opts);
    });
    if (res.length) return { ids: res, seed };
  }
  return { ids: [], seed: null };
}

export async function scanPlaylists(host: HTMLElement, onlyId?: string) {
  const s = getState();
  const ids = onlyId ? [onlyId] : s.links;
  for (const listId of ids) {
    const old = getState().playlists.find((p) => p.id === listId);
    setState({ scanning: { id: listId, title: old?.title || 'Nouvelle playlist' } });
    const seeds = [old?.seed ?? null, ...(await feedSeeds(listId))].filter(Boolean) as string[];
    const { ids: vids, seed } = await listVideos(host, listId, seeds);
    const meta = await playlistTitle(listId);
    let pl: Playlist;
    if (!vids.length) {
      pl = old ? { ...old, error: 'refresh' } : { id: listId, title: meta.title || listId, tracks: [], error: meta.title ? 'empty' : 'private' };
    } else {
      const known = new Map((old?.tracks || []).map((t) => [t.id, t]));
      const missing = vids.filter((v) => !known.has(v) && !trackById(v));
      const fetched: Track[] = [];
      for (let i = 0; i < missing.length; i += 6) fetched.push(...(await Promise.all(missing.slice(i, i + 6).map(oembed))));
      const all = new Map([...known, ...fetched.map((t) => [t.id, t] as const)]);
      pl = { id: listId, title: meta.title || old?.title || listId, author: meta.author, seed, scannedAt: new Date().toISOString(),
        tracks: vids.map((v) => all.get(v) || trackById(v) || { id: v, title: 'Vidéo', author: '' }) };
    }
    setState((st) => {
      const list = st.playlists.filter((p) => p.id !== listId);
      const order = st.links;
      return { playlists: [...list, pl].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) };
    });
  }
  host.innerHTML = '';
  setState({ scanning: null });
}

export function addLink(link: string): string | null {
  const id = playlistIdFromLink(link);
  if (!id) return null;
  const s = getState();
  if (!s.links.includes(id)) setState({ links: [...s.links, id] });
  return id;
}
// ---------- Playlists créées dans Écho ----------
export function createMine(title: string, firstId?: string): string {
  const id = 'my-' + Date.now().toString(36);
  if (firstId) remember([firstId]);
  const t = firstId ? trackById(firstId) : undefined;
  setState((s) => ({ mine: [...s.mine, { id, title: title.trim() || 'Ma playlist', tracks: t ? [t] : [] }] }));
  return id;
}
export function addToMine(pid: string, id: string) {
  remember([id]);
  const t = trackById(id); if (!t) return;
  const p = getState().mine.find((x) => x.id === pid); if (!p) return;
  if (p.tracks.some((x) => x.id === id)) { toast(`Déjà dans « ${p.title} ».`); return; }
  setState((s) => ({ mine: s.mine.map((x) => (x.id === pid ? { ...x, tracks: [...x.tracks, t] } : x)) }));
  toast(`Ajouté à « ${p.title} ».`);
}
export function removeFromMine(pid: string, id: string) {
  setState((s) => ({ mine: s.mine.map((x) => (x.id === pid ? { ...x, tracks: x.tracks.filter((t) => t.id !== id) } : x)) }));
}
export function renameMine(pid: string, title: string) {
  setState((s) => ({ mine: s.mine.map((x) => (x.id === pid ? { ...x, title: title.trim() || x.title } : x)) }));
}
export function deleteMine(pid: string) { setState((s) => ({ mine: s.mine.filter((x) => x.id !== pid) })); }

export function removeLink(id: string) {
  setState((s) => ({ links: s.links.filter((x) => x !== id), playlists: s.playlists.filter((p) => p.id !== id) }));
}

// Diagnostic (utilisé par les tests automatiques)
(window as any).echoDebug = () => ({ state: player?.getPlayerState?.(), video: player?.getVideoData?.(), time: player?.getCurrentTime?.() });
