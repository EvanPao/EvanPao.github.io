import { useSyncExternalStore } from 'react';
import { guessMood, dominantMood, type Mood } from './moods';
import { channelName } from './clean';
import { flushSync } from 'react-dom';

export type Track = { id: string; title: string; author: string; unavailable?: boolean };
export type Playlist = { id: string; title: string; author?: string; seed?: string | null; tracks: Track[]; scannedAt?: string; error?: string };
export type Repeat = 'off' | 'all' | 'one';
export type ThemePref = 'auto' | 'day' | 'night';
export type View =
  | { name: 'home' } | { name: 'playlists' } | { name: 'playlist'; id: string } | { name: 'favorites' }
  | { name: 'search'; q: string } | { name: 'player'; tab?: 'queue' | 'lyrics' } | { name: 'phone' } | { name: 'discover' }
  | { name: 'settings' } | { name: 'stats' } | { name: 'artist'; artist: string } | { name: 'car' } | { name: 'history' } | { name: 'recap'; month?: string };
export type LogEntry = { i: string; t: number; s: number }; // morceau, début d'écoute, secondes écoutées

export type State = {
  playlists: Playlist[];
  discover: Playlist[];            // classements YouTube (zone Découvrir)
  keepAwake: boolean;
  mine: Playlist[];
  plays: Record<string, number>;   // playlist -> date de la dernière écoute
  searches: string[];              // recherches récentes
  log: LogEntry[];                 // journal d'écoute (stats)
  radio: boolean;                  // fin de file : continuer avec des sons similaires
  carAuto: boolean;                // mode voiture automatique en CarPlay
  backupAt: number;                // date de la dernière sauvegarde
  light: boolean;                  // mode léger (PC) : pas de préchargement, de flous ni d'animations
  loading: boolean;                // un son est demandé mais pas encore audible
  dataSaver: boolean;              // économie de données en 4G/5G
  volume: number;                  // 0–100 (PC / ordinateur)
  muted: boolean;
  notify: boolean;                 // PC : notification à chaque nouveau son
  cellular: boolean;               // iPhone : connexion mobile en cours (non gardé)
  inCar: boolean;                  // iPhone : CarPlay branché en ce moment (non gardé)
  palette: string;                 // thème de couleurs (voir themes.ts)                // playlists créées dans Écho
  web: Record<string, Track>;      // résultats de la recherche YouTube (non gardés)
  extra: Record<string, Track>;    // morceaux écoutés/aimés venant de Découvrir (gardés s'ils sortent du classement)              // garder l'écran allumé pendant la lecture
  links: string[];                 // identifiants de playlists suivies
  queue: string[]; index: number; base: string[];  // base = ordre d'origine (pour annuler l'aléatoire)
  source: { kind: 'playlist' | 'favorites' | 'search' | 'track' | 'radio' | 'artist'; id?: string; title: string } | null;
  shuffle: boolean; repeat: Repeat; playing: boolean; ready: boolean;
  favorites: string[];
  moodOverride: Record<string, Mood>;
  disliked: Record<string, number>; // sons « je n'aime pas » -> date (jamais proposés, sautés à l'enchaînement)
  blocked: Record<string, number>; // vidéos refusées hors YouTube -> date du refus (oublié après 3 jours)
  history: string[];
  pasted: Record<string, string>;  // paroles collées à la main
  theme: ThemePref;
  view: View;
  toast: { text: string; at: number } | null;
  scanning: { id: string; title: string } | null;
  thumbColor: string | null;
};

const LS = 'echo:v1:';
const persisted: (keyof State)[] = ['links', 'favorites', 'moodOverride', 'disliked', 'blocked', 'history', 'pasted', 'theme', 'keepAwake', 'extra', 'mine', 'plays', 'searches', 'log', 'radio', 'carAuto', 'backupAt', 'palette', 'dataSaver', 'light', 'volume', 'muted', 'notify', 'shuffle', 'repeat', 'queue', 'index', 'base', 'source'];

function load<T>(k: string, d: T): T {
  try { const v = localStorage.getItem(LS + k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
}

const PC = !!(window as unknown as { echo?: { pc?: boolean } }).echo?.pc;
// app PC : on rouvre sur la dernière page affichée
function lastView(): View {
  if (!PC) return { name: 'home' };
  try { const v = JSON.parse(localStorage.getItem(LS + 'lastView') || 'null') as View | null; if (v && typeof v.name === 'string' && !['player', 'car', 'recap', 'search'].includes(v.name)) return v; } catch { /* */ }
  return { name: 'home' };
}
let state: State = {
  playlists: load('playlists', []),
  discover: load('discover', []), keepAwake: load('keepAwake', false), extra: load('extra', {}), mine: load('mine', []), searches: load('searches', []), log: load('log', []), radio: load('radio', true), carAuto: load('carAuto', true), backupAt: load('backupAt', 0), palette: load('palette', 'ambiance'), dataSaver: load('dataSaver', false), volume: load('volume', 100), muted: load('muted', false), notify: load('notify', true), cellular: false, inCar: false, plays: load('plays', (() => { const src = load<State['source']>('source', null); return src?.kind === 'playlist' && src.id ? { [src.id]: 1 } : {}; })()), web: {},
  links: load('links', []),
  queue: load('queue', []), index: load('index', 0), base: load('base', []),
  source: load('source', null),
  shuffle: load('shuffle', false), repeat: load('repeat', 'all' as Repeat), playing: false, ready: false,
  disliked: load('disliked', {}),
  favorites: load('favorites', []), moodOverride: load('moodOverride', {}), blocked: (() => { const b = load<Record<string, number> | string[]>('blocked', {}); return Array.isArray(b) ? {} : b; })(),
  history: load('history', []), pasted: load('pasted', {}), theme: load('theme', 'auto' as ThemePref),
  light: load('light', false), loading: false,
  view: lastView(), toast: null, scanning: null, thumbColor: null,
};

const subs = new Set<() => void>();
export const getState = () => state;
export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  for (const k of Object.keys(p) as (keyof State)[]) {
    if (persisted.includes(k)) try { localStorage.setItem(LS + k, JSON.stringify(state[k])); } catch { /* stockage indisponible */ }
    if (k === 'playlists' || k === 'discover') try { localStorage.setItem(LS + k, JSON.stringify(state[k])); } catch { /* trop gros */ }
  }
  subs.forEach((f) => f());
}
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => sel(state));
}

// Temps de lecture : magasin séparé (mis à jour 4 fois par seconde)
let time = { t: 0, d: 0 };
const tsubs = new Set<() => void>();
export function setTime(t: number, d: number) { time = { t, d }; tsubs.forEach((f) => f()); }
export function useTime() { return useSyncExternalStore((f) => { tsubs.add(f); return () => tsubs.delete(f); }, () => time); }
export const getTime = () => time;

// ---------- Sélecteurs ----------
const trackIndex = new Map<string, Track>();
let indexedFor: [Playlist[], Playlist[], Playlist[]] | null = null;
export function trackById(id: string): Track | undefined {
  if (!indexedFor || indexedFor[0] !== state.playlists || indexedFor[1] !== state.discover || indexedFor[2] !== state.mine) {
    trackIndex.clear();
    for (const p of [...state.mine, ...state.playlists, ...state.discover]) for (const t of p.tracks) if (!trackIndex.has(t.id)) trackIndex.set(t.id, t);
    indexedFor = [state.playlists, state.discover, state.mine];
  }
  return trackIndex.get(id) || state.extra[id] || state.web[id];
}
// morceaux venus de la recherche YouTube : gardés dès qu'on les écoute, les aime ou les range
export function remember(ids: string[]) {
  const add: Record<string, Track> = {};
  for (const id of ids) { const t = state.web[id]; if (t && !state.extra[id] && !trackIndex.has(id)) add[id] = t; }
  if (Object.keys(add).length) setState({ extra: { ...state.extra, ...add } });
}
export function moodOf(id: string | undefined): Mood {
  if (!id) return 'pop';
  if (state.moodOverride[id]) return state.moodOverride[id];
  const t = trackById(id);
  return t ? guessMood(t.title, t.author) : 'pop';
}
export function playlistMood(p: Playlist): Mood {
  return state.moodOverride['pl:' + p.id] || dominantMood(p.tracks.slice(0, 60).map((t) => moodOf(t.id)));
}
export const isBlocked = (id: string, s: State = state) => { const t = s.blocked[id]; return !!t && Date.now() - t < 3 * 86400e3; };
export const isDisliked = (id: string, s: State = state) => !!s.disliked[id];
// artistes dont tu n'aimes pas plusieurs sons : moins proposés par la radio
export function dislikedArtists(s: State = state): Map<string, number> {
  const m = new Map<string, number>();
  for (const id of Object.keys(s.disliked)) { const t = trackById(id); const a = t ? channelName(t.author).toLowerCase() : ''; if (a) m.set(a, (m.get(a) || 0) + 1); }
  return m;
}
export const currentId = (s: State = state) => s.queue[s.index];
export const artistOf = (t: Track) => channelName(t.author);

export function toast(text: string) {
  setState({ toast: { text, at: Date.now() } });
  setTimeout(() => { if (state.toast && Date.now() - state.toast.at >= 3900) setState({ toast: null }); }, 4000);
}
let back: View = { name: 'home' };  // page où revenir en réduisant le lecteur
// historique de navigation (boutons précédent / suivant sur ordinateur)
const past: View[] = [], future: View[] = []; let navving = false;
const fullView = (v: View) => v.name === 'player' || v.name === 'car';
export function go(view: View) {
  if (fullView(view) && !fullView(state.view)) back = state.view;
  if (!navving && !fullView(view) && !fullView(state.view) && JSON.stringify(view) !== JSON.stringify(state.view)) { past.push(state.view); if (past.length > 60) past.shift(); future.length = 0; }
  if (PC) try { localStorage.setItem(LS + 'lastView', JSON.stringify(view)); } catch { /* */ }
  // PC : la pochette « s'envole » entre la barre du bas et le grand lecteur
  const vt = (document as unknown as { startViewTransition?: (f: () => void) => unknown }).startViewTransition;
  if (PC && vt && !state.light && view.name !== 'car' && state.view.name !== 'car' && fullView(view) !== fullView(state.view) && !document.hidden && innerWidth > 900) {
    try { vt.call(document, () => { flushSync(() => setState({ view })); window.scrollTo({ top: 0 }); }); return; } catch { /* repli ci-dessous */ }
  }
  setState({ view }); window.scrollTo({ top: 0 });
}
export function navBack() {
  if (fullView(state.view)) { closePlayer(); return; }
  const v = past.pop(); if (!v) return;
  future.push(state.view); navving = true; go(v); navving = false;
}
export function navForward() {
  if (fullView(state.view)) return;
  const v = future.pop(); if (!v) return;
  past.push(state.view); navving = true; go(v); navving = false;
}
export const navState = () => ({ back: past.length > 0 || fullView(state.view), fwd: future.length > 0 && !fullView(state.view) });
export function closePlayer() { go(back.name === 'player' || back.name === 'car' ? { name: 'home' } : back); }
(window as unknown as { __echoDebug?: unknown }).__echoDebug = { setState, getState };

// Économie de données active : option choisie, et (sur iPhone) seulement en 4G/5G
export const saving = (s: State = state) => s.dataSaver && (!(window as unknown as { echo?: { ios?: boolean } }).echo?.ios || s.cellular);
