// Lecteur YouTube officiel (IFrame Player API) + file d'attente.
// Le lecteur est toujours visible, à sa taille standard, avec ses propres commandes.
import { getState, isBlocked, isDisliked, moodOf, saving, remember, setState, setTime, toast, trackById, type Playlist, type Track } from './store';
import { playlistIdFromLink, pretty } from './clean';
import { canSearchYouTube, mixFor } from './yt';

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
  // Reprise : le dernier son repart là où tu l'avais laissé
  const pos = savedPos();
  if (first && pos && pos.i === first && pos.t > 5) { opts.playerVars.start = Math.floor(pos.t); setTime(pos.t, pos.d || 0); }
  const make = (tg: HTMLElement, o: any) => { const p: any = new YT.Player(tg, { ...o,
    events: {
      onReady: () => {
        p.__ready = true;
        if (p !== player) { try { p.getIframe().style.cssText += ';position:absolute;left:0;top:0'; } catch { /* */ } return; }
        setState({ ready: true }); applyVolume();
        if (pendingId) { const id = pendingId; pendingId = null; player.loadVideoById(id); armWatch(id); }
        else if (preOn() && first) { try { priming = true; primedAt = Date.now(); player.mute(); player.loadVideoById({ videoId: first, startSeconds: opts.playerVars.start || 0 }); setTimeout(() => { priming = false; }, 15000); } catch { priming = false; } }
        // PC : un second lecteur, muet, prépare le son suivant pour qu'il démarre tout de suite
        if (preOn() && !spare) setTimeout(() => { if (spare) return; const t2 = document.createElement('div'); el.appendChild(t2); spare = make(t2, { width: '100%', height: '100%', playerVars: { ...opts.playerVars, start: undefined } }); }, 1500);
      },
      onStateChange: (e: any) => {
        const st = e.data;
        if (p !== player) { if (st === 1) { try { p.pauseVideo(); } catch { /* */ } } return; } // le lecteur de réserve charge puis attend
        if (priming) { if (st === 1) { priming = false; try { p.pauseVideo(); } catch { /* */ } } return; } // premier son préparé en silence à l'ouverture
        if (st === 1) { setState({ playing: true, loading: false }); logStart(); retried = ''; applyVolume(); }
        if ((st === 2 || st === 0) && getState().loading) setState({ loading: false });
        if (st === 2 && wantPlay && Date.now() - wantPlay > 1500) { wantPlay = 0; clearTimeout(watch); } // vraie pause
        if (st === 2 || st === 0 || st === -1 || st === 5) setState({ playing: false });
        if (st === 0) onEnded();
      },
      onError: (e: any) => { if (p !== player) { spareId = ''; return; } if (priming) { priming = false; return; } setState({ loading: false }); onError(e.data); },
    },
  }); return p; };
  player = make(target, opts);
  clearInterval(timer); let ticks = 0;
  timer = window.setInterval(() => {
    if (PRE && ++ticks % 6 === 0) preload();
    if (player?.getCurrentTime) setTime(player.getCurrentTime() || 0, player.getDuration() || 0);
    if (getState().playing) { pendingSec += 0.25; if (Date.now() - lastFlush > 20000) flushLog(); if (Date.now() - lastPos > 4000) savePos(); }
  }, 250);
  addEventListener('pagehide', savePos);
  document.addEventListener('visibilitychange', flushLog);
}

// ---------- Position de lecture (reprise à l'ouverture) ----------
let lastPos = 0;
function savePos() {
  lastPos = Date.now();
  const id = getState().queue[getState().index];
  const t = player?.getCurrentTime?.() || 0, d = player?.getDuration?.() || 0;
  if (!id || t < 5) return;
  try { localStorage.setItem('echo:v1:pos', JSON.stringify({ i: id, t: d && t > d - 8 ? 0 : t, d })); } catch { /* */ }
}
export function savedPos(): { i: string; t: number; d?: number } | null {
  try { return JSON.parse(localStorage.getItem('echo:v1:pos') || 'null'); } catch { return null; }
}

// Erreurs du lecteur : 100/101/150 = vidéo refusée hors YouTube ou supprimée (on la saute et on s'en souvient) ;
// 2/5 = erreur passagère (souvent quand on change de son très vite) : on réessaie une fois, sans jamais la marquer illisible.
let retried = '';
function onError(code: number) {
  const id = getState().queue[getState().index];
  if (!id) return;
  if (code === 2 || code === 5) {
    if (retried !== id) { retried = id; setTimeout(() => { if (getState().queue[getState().index] === id) player?.loadVideoById?.(id); }, 700); return; }
    setTimeout(() => { if (getState().queue[getState().index] === id) next(true); }, 400);
    return;
  }
  if (code === 101 || code === 150 || code === 100) {
    setState((s) => ({ blocked: { ...s.blocked, [id]: Date.now() } }));
    const t = trackById(id);
    toast(`« ${t?.title ?? 'Ce morceau'} » ne peut être lu que sur YouTube. Morceau suivant.`);
    setTimeout(() => { if (getState().queue[getState().index] === id) next(true); }, 600);
  }
}

// Chargement : quand on enchaîne vite (suivant, suivant…), seul le dernier son demandé est chargé.
let loadTimer: number | undefined; let lastLoad = 0; let wantPlay = 0; let watch: number | undefined;
function loadNow(id: string) {
  clearTimeout(loadTimer);
  const go = () => {
    if (getState().queue[getState().index] !== id) return;
    lastLoad = Date.now();
    hoverId = ''; priming = false;
    const sw = takeSpare(id); if (sw) { armWatch(id); return; }
    if (player?.loadVideoById && getState().ready) { player.loadVideoById(id); armWatch(id); } else pendingId = id;
  };
  // un clic isolé charge tout de suite (indispensable sur iPhone) ; une rafale n'envoie que le dernier
  if (Date.now() - lastLoad > 450) go(); else { lastLoad = Date.now(); loadTimer = window.setTimeout(go, 220); }
}

// ---------- PC : le son suivant (ou celui que la souris survole) est chargé à l'avance dans un second lecteur muet ----------
const PRE = !!(window as unknown as { echo?: { pc?: boolean } }).echo?.pc;
// préchargement : jamais en mode léger ni en économie de données
const preOn = () => PRE && !getState().light && !saving();
let priming = false; let primedAt = 0; let spareAt = 0;
// un son préparé à l'avance trop longtemps peut avoir expiré chez YouTube (démarrage lent) : on le recharge
const STALE = 10 * 60e3;
let spare: any = null; let spareId = ''; let hoverId = ''; let hoverTimer: number | undefined;
function preload() {
  if (!preOn() || !spare?.__ready || !player?.getPlayerState) return;
  const s = getState(); const cur = s.queue[s.index];
  let id = hoverId;
  if (!id) { if (player.getPlayerState() !== 1 || s.repeat === 'one') return; const i = step(s.index, 1, true); id = i === null ? '' : s.queue[i]; }
  if (!id || id === cur || (id === spareId && Date.now() - spareAt < STALE)) return;
  spareId = id; spareAt = Date.now();
  try { spare.mute(); spare.loadVideoById(id); } catch { spareId = ''; }
}
// le son demandé est déjà prêt dans le lecteur de réserve : on échange les deux lecteurs, il part tout de suite
function takeSpare(id: string): boolean {
  if (!PRE || !spare?.__ready || spareId !== id || !getState().ready) return false;
  if (Date.now() - spareAt > STALE) { spareId = ''; return false; }
  let st = -1; try { st = spare.getPlayerState(); } catch { return false; }
  if (st !== 1 && st !== 2 && st !== 3) return false;
  const old = player; player = spare; spare = old; spareId = '';
  try { old.stopVideo(); } catch { /* */ }
  applyVolume(); try { player.playVideo(); } catch { /* */ }
  return true;
}
// survol d'un morceau (PC) : on le prépare, un clic le lance alors sans attente
export function prewarm(id: string | null) {
  if (!preOn()) return;
  clearTimeout(hoverTimer);
  if (!id) { hoverId = ''; return; }
  hoverTimer = window.setTimeout(() => { hoverId = id; preload(); }, 160);
}

// Filet de sécurité : si le son ne démarre pas, on relance (lecture, puis rechargement à l'endroit où il en était)
function armWatch(id: string) {
  wantPlay = Date.now(); clearTimeout(watch);
  // YouTube en train de charger (3) = on patiente, sans jamais relancer (sinon le son coupe et repart plus tard).
  // On n'agit que si le lecteur est resté arrêté sans charger : non démarré (-1), prêt (5) ou en pause (2).
  const check = (n: number) => {
    watch = window.setTimeout(() => {
      if (!wantPlay || getState().queue[getState().index] !== id || !player?.getPlayerState) return;
      const st = player.getPlayerState();
      if (st === 1 || st === 0) return; // ça joue (ou c'est fini)
      if (st === 3) { if (n < 12) check(n); return; } // ça charge : on revient voir plus tard
      if (n === 0) { player.playVideo(); check(1); }
      else if (n === 1) { const t = player.getCurrentTime?.() || 0; player.loadVideoById({ videoId: id, startSeconds: t }); check(2); }
    }, n === 0 ? 2500 : 5000);
  };
  check(0);
}
function onEnded() {
  const s = getState();
  if (s.repeat === 'one') { player?.seekTo(0, true); player?.playVideo(); return; }
  next(true);
}

// ---------- Journal d'écoute (pour « Mes stats ») ----------
let loads = 0, logged = -1, pendingSec = 0, lastFlush = Date.now();
function logStart() {
  if (logged === loads) return;
  const id = getState().queue[getState().index]; if (!id) return;
  flushLog(); logged = loads;
  setState((s) => ({ log: [...s.log, { i: id, t: Date.now(), s: 0 }].slice(-6000) }));
}
function flushLog() {
  lastFlush = Date.now();
  if (pendingSec < 1) return;
  const add = Math.round(pendingSec); pendingSec = 0;
  setState((s) => { if (!s.log.length) return {}; const log = [...s.log]; const last = log[log.length - 1]; log[log.length - 1] = { ...last, s: last.s + add }; return { log }; });
}

function loadIndex(i: number) {
  const s = getState(); const id = s.queue[i];
  if (!id) return;
  flushLog(); loads++;
  setState((st) => ({ index: i, history: [id, ...st.history.filter((h) => h !== id)].slice(0, 40) }));
  setTime(0, 0);
  retried = ''; setState({ loading: true });
  loadNow(id);
  // dernier morceau de la file : on prépare la suite à l'avance (pas de blanc, même téléphone verrouillé)
  if (getState().radio && getState().repeat !== 'one' && nearEnd()) setTimeout(() => { if (nearEnd()) extendWithRadio(); }, 4000);
}

// Saute les morceaux connus comme non lisibles
function step(from: number, dir: 1 | -1, auto: boolean): number | null {
  const s = getState(); const n = s.queue.length; if (!n) return null;
  let i = from;
  for (let k = 0; k < n; k++) {
    i += dir;
    if (i >= n) { if (s.repeat === 'off' && auto) return null; i = 0; }
    if (i < 0) i = n - 1;
    if (!isBlocked(s.queue[i], s) && !isDisliked(s.queue[i], s)) return i;
  }
  return null;
}

// fin de la file : radio (sons similaires) si elle est activée
function atEnd(): boolean {
  const s = getState();
  for (let k = s.index + 1; k < s.queue.length; k++) if (!isBlocked(s.queue[k], s) && !isDisliked(s.queue[k], s)) return false;
  return true;
}
// plus que quelques sons avant la fin : on prépare la suite à l'avance
function nearEnd(left = 2): boolean {
  const s = getState(); let n = 0;
  for (let k = s.index + 1; k < s.queue.length; k++) if (!isBlocked(s.queue[k], s) && !isDisliked(s.queue[k], s) && ++n > left) return false;
  return true;
}
let radioBusy = false;
async function similarTo(id: string): Promise<Track[]> {
  if (canSearchYouTube()) { try { const t = await mixFor(id); if (t.length) return t; } catch { /* repli ci-dessous */ } }
  // sans l'app : la sélection « Mix » lue par le lecteur officiel
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', left: '0', top: '0', width: '320px', height: '180px', opacity: '0', pointerEvents: 'none', zIndex: '-2' });
  document.body.appendChild(host);
  try {
    const { ids } = await listVideos(host, 'RD' + id, [id]);
    const out: Track[] = [];
    for (let i = 0; i < ids.length; i += 6) out.push(...(await Promise.all(ids.slice(i, i + 6).map((v) => (trackById(v) ? Promise.resolve(trackById(v)!) : oembed(v))))));
    return out.filter((t) => !t.unavailable);
  } finally { host.remove(); }
}
// ---------- Radio de fin de playlist : des sons proches, choisis avec soin ----------
const foldTxt = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// même chanson (clip, paroles, version « officielle »…) = même clé
const songKey = (t: Track) => foldTxt(pretty(t).song).replace(/\(.*?\)|\[.*?\]/g, '').replace(/\b(feat|ft)\b.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const artistKey = (t: Track) => foldTxt(pretty(t).artist || t.author).split(/,|&| x | et | feat\.? | ft\.? /)[0].replace(/vevo|officiel(le)?|official|- topic/g, '').trim();
// versions qu'on évite (sauf si le son de départ en est une)
const ODD = /\b(live|en direct|concert|full album|album complet|interview|reaction|réaction|1 hour|1 heure|10 hours|slowed|reverb|sped up|8d|nightcore|karaoke|instrumental|cover|tutorial|tuto|lyrics? video|letra)\b/i;
async function extendWithRadio(only?: string): Promise<boolean> {
  if (radioBusy) return false;
  const s = getState(); const cur = s.queue[s.index]; if (!cur) return false;
  radioBusy = true;
  try {
    // points de départ : le son en cours + 2 sons récents (écoutés en entier, d'artistes différents, pas « je n'aime pas »)
    const recent = [...s.log].reverse().filter((l) => l.s >= 60).map((l) => l.i);
    const seeds: string[] = []; const seedArtists = new Set<string>();
    for (const id of [cur, ...s.queue.slice(Math.max(0, s.index - 6), s.index).reverse(), ...recent]) {
      const t = trackById(id); if (!t || isDisliked(id) || seeds.includes(id)) continue;
      const a = artistKey(t); if (seeds.length && seedArtists.has(a)) continue;
      seeds.push(id); seedArtists.add(a); if (seeds.length >= (canSearchYouTube() ? 3 : 1)) break;
    }
    if (only) seeds.splice(0, seeds.length, only);
    if (!seeds.length) seeds.push(cur);
    const lists = await Promise.all(seeds.map((id) => similarTo(id).catch(() => [] as Track[])));
    // ce que tu aimes : artistes de tes favoris et de tes écoutes ; ce que tu n'aimes pas
    const liked = new Map<string, number>();
    for (const id of s.favorites) { const t = trackById(id); if (t) liked.set(artistKey(t), (liked.get(artistKey(t)) || 0) + 2); }
    for (const l of s.log.slice(-800)) { const t = trackById(l.i); if (t && l.s >= 60) liked.set(artistKey(t), (liked.get(artistKey(t)) || 0) + 1); }
    const bad = new Map<string, number>(); for (const id of Object.keys(s.disliked)) { const t = trackById(id); if (t) bad.set(artistKey(t), (bad.get(artistKey(t)) || 0) + 1); }
    const recentIds = new Set(s.log.filter((l) => Date.now() - l.t < 2 * 864e5).map((l) => l.i));
    const inQueue = new Set(s.queue); const keys = new Set(s.queue.map((id) => trackById(id)).filter(Boolean).map((t) => songKey(t!)));
    const seedOdd = seeds.some((id) => ODD.test(trackById(id)?.title || ''));
    const curMood = moodOf(cur);
    const score = new Map<string, { t: Track; v: number }>();
    lists.forEach((list, li) => list.forEach((t, pos) => {
      if (inQueue.has(t.id) || isBlocked(t.id) || isDisliked(t.id) || recentIds.has(t.id) || t.unavailable || !t.title) return;
      if (!seedOdd && ODD.test(t.title)) return;
      const a = artistKey(t); if ((bad.get(a) || 0) >= 2) return;
      const prev = score.get(t.id);
      let v = 1 - pos / Math.max(list.length, 1) + (li === 0 ? 0.25 : 0);   // place dans la sélection (le son en cours compte plus)
      if (prev) { prev.v += 0.6 + v * 0.5; return; }                       // proposé par plusieurs sons : bon signe
      v += Math.min(0.6, (liked.get(a) || 0) * 0.08);                      // artiste que tu écoutes
      if ((bad.get(a) || 0) === 1) v -= 0.5;
      score.set(t.id, { t, v });
    }));
    // mood proche : petit bonus (calculé après coup, les titres sont maintenant connus)
    const all = [...score.values()];
    setState((st) => ({ web: { ...st.web, ...Object.fromEntries(all.filter((x) => !st.web[x.t.id]).map((x) => [x.t.id, x.t])) } }));
    const ranked = all.map((x) => ({ ...x, v: x.v + (moodOf(x.t.id) === curMood ? 0.2 : 0) })).sort((a, b) => b.v - a.v);
    // pas deux fois la même chanson, 2 sons max par artiste, jamais le même artiste deux fois de suite
    const picked: Track[] = []; const per = new Map<string, number>(); const pool = [...ranked];
    while (picked.length < 15 && pool.length) {
      const last = picked.length ? artistKey(picked[picked.length - 1]) : artistKey(trackById(cur) || { id: '', title: '', author: '' });
      const i = pool.findIndex((x) => artistKey(x.t) !== last && (per.get(artistKey(x.t)) || 0) < 2 && !keys.has(songKey(x.t)));
      if (i < 0) break;
      const [x] = pool.splice(i, 1); picked.push(x.t); keys.add(songKey(x.t)); per.set(artistKey(x.t), (per.get(artistKey(x.t)) || 0) + 1);
    }
    if (!picked.length) return false;
    remember(picked.map((t) => t.id));
    const seedT = trackById(cur);
    setState((st) => ({ queue: [...st.queue, ...picked.map((t) => t.id)], base: [...st.base, ...picked.map((t) => t.id)], source: st.source?.kind === 'radio' ? st.source : { kind: 'radio', title: `Radio · ${seedT ? pretty(seedT).artist || seedT.title : 'Écho'}` } }));
    return true;
  } catch { return false; } finally { radioBusy = false; }
}
// « Je n'aime pas » : le son n'est plus proposé et il est sauté quand la musique s'enchaîne (un clic direct le joue quand même)
export function toggleDislike(id: string) {
  const was = isDisliked(id);
  remember([id]);
  setState((s) => { const d = { ...s.disliked }; if (was) delete d[id]; else d[id] = Date.now(); return { disliked: d, favorites: was ? s.favorites : s.favorites.filter((f) => f !== id) }; });
  if (was) { toast('Ce son pourra de nouveau t’être proposé.'); return; }
  toast('Compris : ce son ne te sera plus proposé.');
  if (getState().queue[getState().index] === id) next(true);
}
// « Radio à partir de ce son » (menu d'un morceau)
export async function radioFrom(id: string) {
  const t = trackById(id);
  playList([id], id, { kind: 'radio', title: `Radio · ${t ? pretty(t).artist || t.title : 'Écho'}` });
  toast('Radio lancée : des sons similaires vont suivre.');
  await extendWithRadio(id);
}

export function next(auto = false) {
  const s0 = getState();
  if (s0.radio && s0.repeat !== 'one' && s0.queue.length && atEnd()) {
    const at = s0.index;
    extendWithRadio().then((ok) => { if (ok && getState().index === at) loadIndex(at + 1); else if (!ok) next2(auto); });
    return;
  }
  next2(auto);
}
function next2(auto: boolean) {
  const i = step(getState().index, 1, auto);
  if (i === null) { player?.stopVideo?.(); setState({ playing: false, loading: false }); return; }
  loadIndex(i);
}
export function prev() {
  if ((player?.getCurrentTime?.() || 0) > 4) { player.seekTo(0, true); return; }
  const i = step(getState().index, -1, false); if (i !== null) loadIndex(i);
}
export function toggle() {
  const id = getState().queue[getState().index];
  if (!player?.getPlayerState) { if (id) pendingId = id; return; }
  const st = player.getPlayerState(); priming = false;
  if (st === 1 || (st === 3 && (getState().playing || getState().loading))) { wantPlay = 0; clearTimeout(watch); player.pauseVideo(); setState({ playing: false, loading: false }); return; }
  if (!id) return;
  // premier son préparé à l'ouverture il y a longtemps : on le recharge au lieu de reprendre un flux expiré
  const stalePrime = primedAt && Date.now() - primedAt > STALE && st === 2; primedAt = 0;
  if (st === 5 || st === -1 || st === 0 || stalePrime) { const t = st === 0 ? 0 : player.getCurrentTime?.() || 0; player.loadVideoById({ videoId: id, startSeconds: t }); }
  else player.playVideo();
  armWatch(id);
}
export function seek(sec: number) { player?.seekTo?.(sec, true); setTime(sec, player?.getDuration?.() || 0); }
function applyVolume() {
  const s = getState(); if (!player?.setVolume) return;
  player.setVolume(s.volume); if (s.muted || s.volume === 0) player.mute?.(); else player.unMute?.();
}
export function setVolume(v: number) { setState({ volume: Math.max(0, Math.min(100, Math.round(v))), muted: false }); applyVolume(); }
export function toggleMute() { setState((s) => ({ muted: !s.muted })); applyVolume(); }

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
export async function oembed(id: string): Promise<Track> {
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
export function moveInMine(pid: string, from: number, to: number) {
  setState((s) => ({ mine: s.mine.map((x) => { if (x.id !== pid || to < 0 || to >= x.tracks.length) return x; const t = [...x.tracks]; const [m] = t.splice(from, 1); t.splice(to, 0, m); return { ...x, tracks: t }; }) }));
}
export function addManyToMine(pid: string | null, ids: string[], newTitle?: string): string {
  remember(ids);
  const tracks = ids.map((id) => trackById(id)).filter(Boolean) as Track[];
  if (!pid) {
    const id = 'my-' + Date.now().toString(36);
    setState((s) => ({ mine: [...s.mine, { id, title: (newTitle || '').trim() || 'Ma playlist', tracks }] }));
    toast(`Playlist « ${(newTitle || '').trim() || 'Ma playlist'} » créée avec ${tracks.length} titres.`);
    return id;
  }
  const p = getState().mine.find((x) => x.id === pid); if (!p) return pid;
  const have = new Set(p.tracks.map((t) => t.id)); const add = tracks.filter((t) => !have.has(t.id));
  setState((s) => ({ mine: s.mine.map((x) => (x.id === pid ? { ...x, tracks: [...x.tracks, ...add] } : x)) }));
  toast(`${add.length} titre${add.length > 1 ? 's' : ''} ajouté${add.length > 1 ? 's' : ''} à « ${p.title} ».`);
  return pid;
}
export function addSearch(q: string) {
  const v = q.trim(); if (v.length < 2) return;
  setState((s) => ({ searches: [v, ...s.searches.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 10) }));
}
export function deleteMine(pid: string) { setState((s) => ({ mine: s.mine.filter((x) => x.id !== pid) })); }

export function removeLink(id: string) {
  setState((s) => ({ links: s.links.filter((x) => x !== id), playlists: s.playlists.filter((p) => p.id !== id) }));
}

// Diagnostic (utilisé par les tests automatiques)
(window as any).echoDebug = () => ({ state: player?.getPlayerState?.(), video: player?.getVideoData?.(), time: player?.getCurrentTime?.() });
