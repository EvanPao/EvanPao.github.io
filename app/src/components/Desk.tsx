// Version ordinateur : menu latéral, barre de lecture en bas, panneau latéral, recherche rapide (Ctrl+K).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Icon, type IconName } from './Icons';
import { DislikeButton, FavButton, ThemeToggle, Thumb, Wordmark, moodVars } from './ui';
import { LyricsPanel, QueuePanel } from './Panels';
import { closePlayer, go, navBack, navForward, navState, playlistMood, toast, trackById, useStore, useTime, type Playlist } from '../lib/store';
import { fmtTime, pretty } from '../lib/clean';
import { addManyToMine, prewarm, toggleFavorite } from '../lib/player';
import { clearSel, dropZone, useSelection } from '../lib/select';
import { AddAllMenu } from '../views2';
import { getState, setState } from '../lib/store';
import { createMine, cycleRepeat, deleteMine, next, playList, prev, removeLink, renameMine, seek, setVolume, toggle, toggleMute, toggleShuffle } from '../lib/player';
import { coverOf, playPlaylist } from '../views';
import { canSearchYouTube } from '../lib/yt';

type W = { echo?: { pc?: boolean; mini?: () => void } };
const pcApp = () => !!(window as unknown as W).echo?.pc;

// petits réglages d'interface gardés en mémoire (menu replié, panneau de droite)
function mini<T>(key: string, init: T) {
  let v: T = init; try { const r = localStorage.getItem('echo:v1:' + key); if (r !== null) v = JSON.parse(r); } catch { /* */ }
  const subs = new Set<() => void>();
  return {
    get: () => v,
    set: (n: T) => { v = n; try { localStorage.setItem('echo:v1:' + key, JSON.stringify(n)); } catch { /* */ } subs.forEach((f) => f()); },
    use: () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => v),
  };
}
export type Side = 'queue' | 'lyrics' | null;
export const sideStore = mini<Side>('side', null);
export const slimStore = mini<boolean>('sbSlim', false);

type Item = { v: string; l: string; i: IconName };
const MAIN: Item[] = [
  { v: 'home', l: 'Accueil', i: 'home' }, { v: 'discover', l: 'Découvrir', i: 'spark' }, { v: 'search', l: 'Recherche', i: 'search' },
  { v: 'favorites', l: 'Favoris', i: 'heart' }, { v: 'history', l: 'Historique', i: 'clock' }, { v: 'stats', l: 'Mes stats', i: 'chart' },
];
const goTo = (v: string) => go(v === 'search' ? { name: 'search', q: '' } : ({ name: v } as never));

function useLibrary() {
  const mine = useStore((s) => s.mine), playlists = useStore((s) => s.playlists), plays = useStore((s) => s.plays);
  return useMemo(() => [...mine, ...playlists].map((p, i) => ({ p, i }))
    .sort((a, b) => (plays[b.p.id] || 0) - (plays[a.p.id] || 0) || a.i - b.i).map((x) => x.p), [mine, playlists, plays]);
}

// Menu du clic droit sur une playlist
function PlMenu({ p, at, onClose, onRename }: { p: Playlist; at: { x: number; y: number }; onClose: () => void; onRename: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [sure, setSure] = useState(false);
  const isMine = p.id.startsWith('my-');
  useEffect(() => {
    const h = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    setTimeout(() => document.addEventListener('pointerdown', h)); addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', h); removeEventListener('keydown', esc); };
  }, [onClose]);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return; const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(at.x, innerWidth - r.width - 8)) + 'px'; el.style.top = Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) + 'px';
  });
  const src = { kind: 'playlist' as const, id: p.id, title: p.title };
  return <div className="menu glass at" ref={ref} role="menu" style={{ left: at.x, top: at.y }}>
    <button role="menuitem" onClick={() => { playPlaylist(p); onClose(); }}><Icon n="play" size={18} />Lire</button>
    <button role="menuitem" onClick={() => { if (p.tracks.length) playList(p.tracks.map((t) => t.id), undefined, src, true); onClose(); }}><Icon n="shuffle" size={18} />Lecture aléatoire</button>
    <button role="menuitem" onClick={() => { go({ name: 'playlist', id: p.id }); onClose(); }}><Icon n="disc" size={18} />Ouvrir</button>
    {isMine && <button role="menuitem" onClick={() => { onRename(); onClose(); }}><Icon n="pencil" size={18} />Renommer</button>}
    <button role="menuitem" className={sure ? 'danger' : ''} onClick={() => {
      if (!sure) { setSure(true); return; }
      if (isMine) deleteMine(p.id); else removeLink(p.id);
      toast(`« ${p.title} » ${isMine ? 'supprimée' : 'retirée d’Écho'}.`); onClose();
    }}><Icon n="trash" size={18} />{sure ? 'Confirmer' : isMine ? 'Supprimer' : 'Retirer d’Écho'}</button>
  </div>;
}

// morceaux lâchés sur une playlist, les favoris ou la file d'attente
function dropMine(p: Playlist, ids: string[]) {
  const fresh = ids.filter((id) => !p.tracks.some((t) => t.id === id));
  if (!fresh.length) { toast(`Déjà dans « ${p.title} ».`); return; }
  addManyToMine(p.id, fresh); clearSel();
}
function dropFavs(ids: string[]) {
  const fresh = ids.filter((id) => !getState().favorites.includes(id));
  fresh.forEach((id) => toggleFavorite(id)); clearSel();
  toast(fresh.length ? `${fresh.length} morceau${fresh.length > 1 ? 'x' : ''} ajouté${fresh.length > 1 ? 's' : ''} aux favoris.` : 'Déjà dans tes favoris.');
}
function dropQueue(ids: string[]) {
  if (!getState().queue.length) { playList(ids, ids[0], { kind: 'track', title: 'Sélection' }); clearSel(); return; }
  const fresh = ids.filter((id) => !getState().queue.includes(id));
  setState((s) => ({ queue: [...s.queue, ...fresh] })); clearSel();
  toast(fresh.length ? `${fresh.length} morceau${fresh.length > 1 ? 'x' : ''} ajouté${fresh.length > 1 ? 's' : ''} à la file d’attente.` : 'Déjà dans la file d’attente.');
}

// Barre qui apparaît quand plusieurs morceaux sont sélectionnés (Ctrl+clic, Maj+clic)
export function SelBar() {
  const sel = useSelection(); const view = useStore((s) => s.view.name);
  useEffect(() => { clearSel(); }, [view]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') clearSel(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  if (!sel.length) return null;
  return <div className="selbar" role="toolbar" aria-label="Morceaux sélectionnés">
    <b>{sel.length} sélectionné{sel.length > 1 ? 's' : ''}</b>
    <button className="btn sm" onClick={() => { const ids = [...sel]; clearSel(); playList(ids, ids[0], { kind: 'track', title: 'Sélection' }); }}><Icon n="play" size={16} />Lire</button>
    <button className="btn ghost sm" onClick={() => dropQueue([...sel])}><Icon n="queue" size={16} />À la file</button>
    <AddAllMenu ids={sel} label="Playlist" />
    <button className="btn ghost sm" onClick={() => dropFavs([...sel])}><Icon n="heart" size={16} />Favoris</button>
    <button className="iconbtn sm" onClick={clearSel} title="Annuler la sélection (Échap)" aria-label="Annuler la sélection">✕</button>
  </div>;
}

export function Sidebar({ slim }: { slim: boolean }) {
  const view = useStore((s) => s.view);
  const srcId = useStore((s) => s.source?.id); const playing = useStore((s) => s.playing);
  const lib = useLibrary();
  const [menu, setMenu] = useState<{ p: Playlist; x: number; y: number } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const on = (v: string) => view.name === v || (v === 'stats' && view.name === 'recap');
  const add = () => { const id = createMine('Nouvelle playlist'); go({ name: 'playlist', id }); if (!slim) setEdit(id); };
  return <aside className="sidebar">
    <div className="sb-logo"><Wordmark size={30} />
      <button className="sb-fold" onClick={() => slimStore.set(!slimStore.get())} title={slim ? 'Déplier le menu' : 'Replier le menu'} aria-label="Replier ou déplier le menu"><Icon n="down" size={18} /></button>
    </div>
    <nav className="sb-nav">
      {MAIN.map((n) => <button key={n.v} className={on(n.v) ? 'on' : ''} onClick={() => goTo(n.v)} title={n.l} {...(n.v === 'favorites' ? dropZone(dropFavs) : {})}><Icon n={n.i} size={20} /><span>{n.l}</span></button>)}
    </nav>
    <div className="sb-head">
      <button className={view.name === 'playlists' ? 'on' : ''} onClick={() => go({ name: 'playlists' })} title="Toutes mes playlists"><Icon n="disc" size={20} /><span>Mes playlists</span></button>
      <button className="sb-add" onClick={add} title="Nouvelle playlist (ou dépose des morceaux ici)" aria-label="Nouvelle playlist" {...dropZone((ids) => { const id = addManyToMine(null, ids, 'Nouvelle playlist'); go({ name: 'playlist', id }); })}><Icon n="plus" size={18} /></button>
    </div>
    <div className="sb-list">
      {lib.map((p) => {
        const cur = view.name === 'playlist' && view.id === p.id, live = srcId === p.id;
        const cover = coverOf(p);
        if (edit === p.id) return <form key={p.id} className="sb-pl sb-edit" onSubmit={(e) => { e.preventDefault(); renameMine(p.id, (e.currentTarget.elements.namedItem('n') as HTMLInputElement).value.trim() || p.title); setEdit(null); }}>
          <span className="thumb ph" style={{ width: 40 }} />
          <input name="n" defaultValue={p.title} autoFocus onFocus={(e) => e.target.select()} onBlur={(e) => { renameMine(p.id, e.target.value.trim() || p.title); setEdit(null); }}
            onKeyDown={(e) => { if (e.key === 'Escape') setEdit(null); e.stopPropagation(); }} aria-label="Nom de la playlist" />
        </form>;
        return <button key={p.id} className={'sb-pl' + (cur ? ' on' : '') + (live ? ' live' : '')} style={moodVars(playlistMood(p))}
          onClick={() => go({ name: 'playlist', id: p.id })} onDoubleClick={() => playPlaylist(p)} title={p.title}
          {...(p.id.startsWith('my-') ? dropZone((ids) => dropMine(p, ids)) : {})}
          onContextMenu={(e) => { e.preventDefault(); setMenu({ p, x: e.clientX, y: e.clientY }); }}>
          {cover ? <Thumb id={cover} w={40} radius={8} /> : <span className="thumb ph" style={{ width: 40 }} />}
          <span className="tt"><b>{p.title}</b><small>{p.tracks.length} titre{p.tracks.length > 1 ? 's' : ''}</small></span>
          {live && playing && <span className="eq"><i /><i /><i /></span>}
        </button>;
      })}
    </div>
    <div className="sb-foot">
      <button className={view.name === 'phone' ? 'on' : ''} onClick={() => go({ name: 'phone' })} title="Sur mon téléphone"><Icon n="phone" size={20} /><span>Téléphone</span></button>
      <button className={view.name === 'settings' ? 'on' : ''} onClick={() => go({ name: 'settings' })} title="Réglages"><Icon n="gear" size={20} /><span>Réglages</span></button>
      <ThemeToggle />
    </div>
    {menu && <PlMenu p={menu.p} at={menu} onClose={() => setMenu(null)} onRename={() => { if (slim) slimStore.set(false); setEdit(menu.p.id); }} />}
  </aside>;
}

// Barre du haut de la zone principale : précédent / suivant + recherche (Ctrl+K)
export function DeskTop({ onPalette }: { onPalette: () => void }) {
  const view = useStore((s) => s.view);
  const q = view.name === 'search' ? view.q : '';
  const nav = navState();
  return <header className="desktop-bar">
    <div className="nav-arrows">
      <button className="iconbtn sm" disabled={!nav.back} onClick={navBack} title="Page précédente (Alt+←)" aria-label="Page précédente"><span className="rot-l"><Icon n="down" size={18} /></span></button>
      <button className="iconbtn sm" disabled={!nav.fwd} onClick={navForward} title="Page suivante (Alt+→)" aria-label="Page suivante"><span className="rot-r"><Icon n="down" size={18} /></span></button>
    </div>
    {view.name !== 'search' && <div className="search glass">
      <Icon n="search" size={19} />
      <input value={q} onFocus={() => go({ name: 'search', q: '' })} onChange={() => {}}
        placeholder={canSearchYouTube() ? 'Chercher un titre, un artiste…' : 'Chercher dans mes playlists'} aria-label="Rechercher" />
      <button className="kbd-hint" onClick={onPalette} title="Recherche rapide">Ctrl K</button>
    </div>}
  </header>;
}

// Panneau de droite : file d'attente ou paroles, sans quitter la page
export function SidePanel({ side }: { side: Exclude<Side, null> }) {
  return <aside className="sidepanel" {...dropZone(dropQueue)}>
    <div className="sp-head">
      <div className="tabs">
        <button className={side === 'queue' ? 'on' : ''} onClick={() => sideStore.set('queue')}>File d’attente</button>
        <button className={side === 'lyrics' ? 'on' : ''} onClick={() => sideStore.set('lyrics')}>Paroles</button>
      </div>
      <button className="iconbtn sm" onClick={() => sideStore.set(null)} title="Fermer le panneau" aria-label="Fermer le panneau"><Icon n="close" size={18} /></button>
    </div>
    <div className="pv-panel">{side === 'queue' ? <QueuePanel /> : <LyricsPanel />}</div>
  </aside>;
}

function Times() {
  const { t, d } = useTime();
  const playing = useStore((s) => s.playing); const id = useStore((s) => s.queue[s.index]);
  const [drag, setDrag] = useState<number | null>(null);
  const [tip, setTip] = useState<{ x: number; t: number } | null>(null);
  const pct = d ? ((drag ?? t) / d) * 100 : 0;
  const loading = useStore((s) => s.loading) || (!!id && !d && playing);
  return <div className={'pb-progress' + (loading ? ' loading' : '')}>
    <span>{d || t ? fmtTime(drag ?? t) : '–:––'}</span>
    <div className="progress pb-range"
      onMouseMove={(e) => { if (!d) return; const r = e.currentTarget.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); setTip({ x: f * r.width, t: f * d }); }}
      onMouseLeave={() => setTip(null)}>
      {tip && <span className="pb-tip" style={{ left: tip.x }}>{fmtTime(tip.t)}</span>}
      <input type="range" min={0} max={d || 1} step={0.5} value={drag ?? t} disabled={!d} aria-label="Position dans le morceau"
        onChange={(e) => setDrag(+e.target.value)} onPointerUp={() => { if (drag !== null) seek(drag); setDrag(null); }}
        onKeyUp={() => { if (drag !== null) seek(drag); setDrag(null); }} style={{ '--p': pct + '%' } as CSSProperties} /></div>
    <span>{d ? fmtTime(d) : '–:––'}</span>
  </div>;
}

// Titre trop long : il défile doucement au survol
function Marquee({ text }: { text: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const over = el.scrollWidth - el.clientWidth; el.style.setProperty('--over', (over > 4 ? -over - 8 : 0) + 'px'); el.classList.toggle('scrolls', over > 4); }, [text]);
  return <b ref={ref} className="marquee" title={text}><span>{text}</span></b>;
}

function Volume() {
  const v = useStore((s) => s.volume), muted = useStore((s) => s.muted);
  const shown = muted ? 0 : v;
  return <div className={'pb-vol' + (shown === 0 ? ' off' : '')}>
    <button className="iconbtn sm" onClick={toggleMute} title={muted ? 'Remettre le son' : 'Couper le son'} aria-label={muted ? 'Remettre le son' : 'Couper le son'}>
      <Icon n={shown === 0 ? 'volOff' : shown < 50 ? 'volLow' : 'vol'} size={20} /></button>
    <div className="progress pb-range"><input type="range" min={0} max={100} step={1} value={shown} aria-label="Volume" title={`Volume ${shown} %`}
      onChange={(e) => setVolume(+e.target.value)} style={{ '--p': shown + '%' } as CSSProperties} /></div>
  </div>;
}

export function PlayBar() {
  const id = useStore((s) => s.queue[s.index]); const playing = useStore((s) => s.playing); const busy = useStore((s) => s.loading);
  const shuffle = useStore((s) => s.shuffle), repeat = useStore((s) => s.repeat);
  const view = useStore((s) => s.view);
  const t = id ? trackById(id) : undefined;
  const tab = sideStore.use();
  const panel = (k: 'lyrics' | 'queue') => sideStore.set(tab === k ? null : k);
  return <div className={'bottom playbar' + (id ? '' : ' idle')}>
    <div className="pb-left">
      <button className="pb-cover" onClick={() => (view.name === 'player' ? closePlayer() : go({ name: 'player' }))} title={view.name === 'player' ? 'Réduire le lecteur' : 'Ouvrir le lecteur'} aria-label="Ouvrir le lecteur">
        {id ? <Thumb id={id} w={58} radius={10} /> : <span className="thumb ph" style={{ width: 58 }} />}
        <span className="pb-open"><Icon n={view.name === 'player' ? 'down' : 'expand'} size={18} /></span>
      </button>
      <div className="tt">
        {t ? <Marquee text={pretty(t).song} /> : <b>Rien en lecture</b>}
        {t ? <button className="soft artist-link" onClick={() => pretty(t).artist && go({ name: 'artist', artist: pretty(t).artist.split(/,|&/)[0].trim() })}>{pretty(t).artist}</button>
          : <small className="soft">Choisis une playlist</small>}
      </div>
      {id && <FavButton id={id} />}{id && <DislikeButton id={id} className="sm" />}
    </div>
    <div className="pb-center">
      <div className="controls s">
        <button className={'iconbtn' + (shuffle ? ' on' : '')} onClick={toggleShuffle} aria-pressed={shuffle} title="Aléatoire" aria-label="Aléatoire"><Icon n="shuffle" size={19} /></button>
        <button className="iconbtn" onClick={prev} title="Précédent (Ctrl+←)" aria-label="Précédent"><Icon n="prev" size={20} /></button>
        <button className={'play' + (busy ? ' busy' : '')} onClick={toggle} title={playing || busy ? 'Pause (Espace)' : 'Lecture (Espace)'} aria-label={playing || busy ? 'Pause' : 'Lecture'}><Icon n={playing || busy ? 'pause' : 'play'} size={22} /></button>
        <button className="iconbtn" onClick={() => next()} title="Suivant (Ctrl+→)" aria-label="Suivant"><Icon n="next" size={20} /></button>
        <button className={'iconbtn rep' + (repeat !== 'off' ? ' on' : '')} onClick={cycleRepeat} title={repeat === 'one' ? 'Répéter ce morceau' : repeat === 'all' ? 'Répéter la liste' : 'Pas de répétition'} aria-label="Répétition">
          <Icon n="repeat" size={19} />{repeat === 'one' && <span className="one">1</span>}</button>
      </div>
      <Times />
    </div>
    <div className="pb-right">
      <button className={'iconbtn sm' + (tab === 'lyrics' ? ' on' : '')} onClick={() => panel('lyrics')} title="Paroles" aria-label="Paroles"><Icon n="mic" size={19} /></button>
      <button className={'iconbtn sm' + (tab === 'queue' ? ' on' : '')} onClick={() => panel('queue')} title="File d’attente" aria-label="File d’attente" {...dropZone(dropQueue)}><Icon n="queue" size={19} /></button>
      <Volume />
      {pcApp() && <button className="iconbtn sm" onClick={() => (window as unknown as W).echo?.mini?.()} title="Mini-lecteur (Ctrl+M)" aria-label="Mini-lecteur"><Icon n="mini" size={19} /></button>}
    </div>
  </div>;
}

// ---------- Recherche rapide (Ctrl+K) ----------
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
type Hit = { k: string; icon?: IconName; thumb?: string; label: string; sub?: string; run: () => void };
const PAGES: Item[] = [...MAIN, { v: 'playlists', l: 'Mes playlists', i: 'disc' }, { v: 'settings', l: 'Réglages', i: 'gear' }, { v: 'phone', l: 'Sur mon téléphone', i: 'phone' }, { v: 'car', l: 'Mode voiture', i: 'car' }];

export function Palette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const lib = useLibrary();
  const discover = useStore((s) => s.discover);
  const hits = useMemo<Hit[]>(() => {
    const f = fold(q.trim());
    const out: Hit[] = [];
    const pls: Playlist[] = [...lib, ...discover];
    const pages = PAGES.filter((p) => !f || fold(p.l).includes(f)).slice(0, f ? 4 : 9)
      .map((p) => ({ k: 'p' + p.v, icon: p.i, label: p.l, sub: 'Page', run: () => goTo(p.v) }));
    const lists = pls.filter((p) => !f || fold(p.title).includes(f)).slice(0, f ? 5 : 4)
      .map((p) => ({ k: 'l' + p.id, thumb: coverOf(p), label: p.title, sub: `Playlist · ${p.tracks.length} titres · Maj+Entrée pour lire`, run: () => go({ name: 'playlist', id: p.id }) }));
    if (!f) return [...lists, ...pages];
    out.push(...pages, ...lists);
    const seen = new Set<string>();
    for (const p of pls) for (const t of p.tracks) {
      if (out.length > 22) break;
      if (seen.has(t.id) || !t.title) continue;
      if (!fold(t.title + ' ' + (t.author || '')).includes(f)) continue;
      seen.add(t.id);
      out.push({ k: 't' + t.id, thumb: t.id, label: pretty(t).song, sub: `${pretty(t).artist} · ${p.title}`,
        run: () => playList(p.tracks.map((x) => x.id), t.id, { kind: 'playlist', id: p.id, title: p.title }) });
    }
    out.push({ k: 'search', icon: 'search', label: `Rechercher « ${q.trim()} »`, sub: canSearchYouTube() ? 'Dans tout YouTube' : 'Dans mes playlists', run: () => go({ name: 'search', q: q.trim() }) });
    return out;
  }, [q, lib, discover]);
  useEffect(() => setSel(0), [q]);
  // le son sélectionné (souris ou flèches) est préparé : Entrée le lance sans attente
  const selHit = hits[sel];
  useEffect(() => { prewarm(selHit?.k[0] === 't' ? selHit.thumb || null : null); }, [selHit?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => prewarm(null), []);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const run = (h: Hit | undefined, shift = false) => {
    if (!h) return;
    if (shift && h.k[0] === 'l') { const p = [...lib, ...discover].find((x) => 'l' + x.id === h.k); if (p) playPlaylist(p); }
    else h.run();
    onClose();
  };
  return <div className="palette-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="palette glass" role="dialog" aria-label="Recherche rapide">
      <div className="pal-in"><Icon n="search" size={20} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Aller à une page, une playlist, un son…" aria-label="Recherche rapide"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => Math.min(hits.length - 1, x + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => Math.max(0, x - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); run(hits[sel], e.shiftKey); }
            else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
          }} />
        <kbd>Échap</kbd>
      </div>
      <div className="pal-list" ref={list}>
        {hits.map((h, i) => <button key={h.k} className={i === sel ? 'on' : ''} onPointerMove={() => i !== sel && setSel(i)} onClick={(e) => run(h, e.shiftKey)}>
          {h.thumb ? <Thumb id={h.thumb} w={38} radius={7} /> : <span className="pal-ic"><Icon n={h.icon || 'search'} size={19} /></span>}
          <span className="tt"><b>{h.label}</b>{h.sub && <small>{h.sub}</small>}</span>
          {i === sel && <span className="pal-enter">↵</span>}
        </button>)}
      </div>
    </div>
  </div>;
}
