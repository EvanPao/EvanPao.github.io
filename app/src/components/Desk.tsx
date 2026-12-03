// Version ordinateur : menu latéral, barre de lecture en bas, recherche rapide (Ctrl+K).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Icon, type IconName } from './Icons';
import { FavButton, ThemeToggle, Thumb, Wordmark, moodVars } from './ui';
import { closePlayer, getState, go, playlistMood, setState, trackById, useStore, useTime, type Playlist } from '../lib/store';
import { fmtTime, pretty } from '../lib/clean';
import { cycleRepeat, next, playList, prev, seek, setVolume, toggle, toggleMute, toggleShuffle } from '../lib/player';
import { coverOf, playPlaylist } from '../views';
import { canSearchYouTube } from '../lib/yt';

type W = { echo?: { pc?: boolean; mini?: () => void } };
const pcApp = () => !!(window as unknown as W).echo?.pc;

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

export function Sidebar() {
  const view = useStore((s) => s.view);
  const srcId = useStore((s) => s.source?.id); const playing = useStore((s) => s.playing);
  const lib = useLibrary();
  const on = (v: string) => view.name === v || (v === 'stats' && view.name === 'recap');
  return <aside className="sidebar">
    <div className="sb-logo"><Wordmark size={30} /></div>
    <nav className="sb-nav">
      {MAIN.map((n) => <button key={n.v} className={on(n.v) ? 'on' : ''} onClick={() => goTo(n.v)} title={n.l}><Icon n={n.i} size={20} /><span>{n.l}</span></button>)}
    </nav>
    <div className="sb-head">
      <button className={view.name === 'playlists' ? 'on' : ''} onClick={() => go({ name: 'playlists' })} title="Toutes mes playlists"><Icon n="disc" size={20} /><span>Mes playlists</span></button>
    </div>
    <div className="sb-list">
      {lib.map((p) => {
        const cur = view.name === 'playlist' && view.id === p.id, live = srcId === p.id;
        const cover = coverOf(p);
        return <button key={p.id} className={'sb-pl' + (cur ? ' on' : '') + (live ? ' live' : '')} style={moodVars(playlistMood(p))}
          onClick={() => go({ name: 'playlist', id: p.id })} onDoubleClick={() => playPlaylist(p)} title={p.title}>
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
  </aside>;
}

// Barre du haut de la zone principale : recherche (Ctrl+K)
export function DeskTop({ onPalette }: { onPalette: () => void }) {
  const view = useStore((s) => s.view);
  const q = view.name === 'search' ? view.q : '';
  return <header className="desktop-bar">
    <div className="search glass">
      <Icon n="search" size={19} />
      <input value={q} onFocus={() => view.name !== 'search' && setState({ view: { name: 'search', q: '' } })} onChange={(e) => setState({ view: { name: 'search', q: e.target.value } })}
        placeholder={canSearchYouTube() ? 'Chercher un titre, un artiste…' : 'Chercher dans mes playlists'} aria-label="Rechercher" />
      <button className="kbd-hint" onClick={onPalette} title="Recherche rapide">Ctrl K</button>
    </div>
  </header>;
}

function Times() {
  const { t, d } = useTime();
  const [drag, setDrag] = useState<number | null>(null);
  const pct = d ? ((drag ?? t) / d) * 100 : 0;
  return <div className="pb-progress">
    <span>{fmtTime(drag ?? t)}</span>
    <div className="progress pb-range"><input type="range" min={0} max={d || 1} step={0.5} value={drag ?? t} aria-label="Position dans le morceau"
      onChange={(e) => setDrag(+e.target.value)} onPointerUp={() => { if (drag !== null) seek(drag); setDrag(null); }}
      onKeyUp={() => { if (drag !== null) seek(drag); setDrag(null); }} style={{ '--p': pct + '%' } as CSSProperties} /></div>
    <span>{fmtTime(d)}</span>
  </div>;
}

function Volume() {
  const v = useStore((s) => s.volume), muted = useStore((s) => s.muted);
  const shown = muted ? 0 : v;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { // molette de la souris sur le volume
    const el = ref.current; if (!el) return;
    const f = (e: WheelEvent) => { e.preventDefault(); const s = getState(); setVolume((s.muted ? 0 : s.volume) + (e.deltaY < 0 ? 5 : -5)); };
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f);
  }, []);
  return <div className="pb-vol" ref={ref}>
    <button className="iconbtn sm" onClick={toggleMute} title={muted ? 'Remettre le son' : 'Couper le son'} aria-label={muted ? 'Remettre le son' : 'Couper le son'}>
      <Icon n={shown === 0 ? 'volOff' : shown < 50 ? 'volLow' : 'vol'} size={20} /></button>
    <div className="progress pb-range"><input type="range" min={0} max={100} step={1} value={shown} aria-label="Volume" title={`Volume ${shown} %`}
      onChange={(e) => setVolume(+e.target.value)} style={{ '--p': shown + '%' } as CSSProperties} /></div>
  </div>;
}

export function PlayBar() {
  const id = useStore((s) => s.queue[s.index]); const playing = useStore((s) => s.playing);
  const shuffle = useStore((s) => s.shuffle), repeat = useStore((s) => s.repeat);
  const view = useStore((s) => s.view);
  const t = id ? trackById(id) : undefined;
  const tab = view.name === 'player' ? view.tab ?? 'lyrics' : null;
  const panel = (k: 'lyrics' | 'queue') => { if (tab === k) closePlayer(); else go({ name: 'player', tab: k }); };
  return <div className="bottom playbar">
    <div className="pb-left">
      <button className="pb-cover" onClick={() => (view.name === 'player' ? closePlayer() : go({ name: 'player' }))} title={view.name === 'player' ? 'Réduire le lecteur' : 'Ouvrir le lecteur'} aria-label="Ouvrir le lecteur">
        {id ? <Thumb id={id} w={58} radius={10} /> : <span className="thumb ph" style={{ width: 58 }} />}
        <span className="pb-open"><Icon n={view.name === 'player' ? 'down' : 'expand'} size={18} /></span>
      </button>
      <div className="tt">
        <b title={t ? pretty(t).song : ''}>{t ? pretty(t).song : 'Rien en lecture'}</b>
        {t ? <button className="soft artist-link" onClick={() => pretty(t).artist && go({ name: 'artist', artist: pretty(t).artist.split(/,|&/)[0].trim() })}>{pretty(t).artist}</button>
          : <small className="soft">Choisis une playlist</small>}
      </div>
      {id && <FavButton id={id} />}
    </div>
    <div className="pb-center">
      <div className="controls s">
        <button className={'iconbtn' + (shuffle ? ' on' : '')} onClick={toggleShuffle} aria-pressed={shuffle} title="Aléatoire" aria-label="Aléatoire"><Icon n="shuffle" size={19} /></button>
        <button className="iconbtn" onClick={prev} title="Précédent (Ctrl+←)" aria-label="Précédent"><Icon n="prev" size={20} /></button>
        <button className="play" onClick={toggle} title={playing ? 'Pause (Espace)' : 'Lecture (Espace)'} aria-label={playing ? 'Pause' : 'Lecture'}><Icon n={playing ? 'pause' : 'play'} size={22} /></button>
        <button className="iconbtn" onClick={() => next()} title="Suivant (Ctrl+→)" aria-label="Suivant"><Icon n="next" size={20} /></button>
        <button className={'iconbtn rep' + (repeat !== 'off' ? ' on' : '')} onClick={cycleRepeat} title={repeat === 'one' ? 'Répéter ce morceau' : repeat === 'all' ? 'Répéter la liste' : 'Pas de répétition'} aria-label="Répétition">
          <Icon n="repeat" size={19} />{repeat === 'one' && <span className="one">1</span>}</button>
      </div>
      <Times />
    </div>
    <div className="pb-right">
      <button className={'iconbtn sm' + (tab === 'lyrics' ? ' on' : '')} onClick={() => panel('lyrics')} title="Paroles" aria-label="Paroles"><Icon n="mic" size={19} /></button>
      <button className={'iconbtn sm' + (tab === 'queue' ? ' on' : '')} onClick={() => panel('queue')} title="File d’attente" aria-label="File d’attente"><Icon n="queue" size={19} /></button>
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
