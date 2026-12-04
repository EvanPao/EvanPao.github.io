import { haptic } from '../lib/feel';
import { createPortal } from 'react-dom';
import { shareTrack } from '../lib/share';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from './Icons';
import { getState, go, isBlocked, moodOf, saving, setState, toast, trackById, useStore, useTime, type Track } from '../lib/store';
import { MOODS, MOOD_KEYS, MOOD_SOUL, type Mood } from '../lib/moods';
import { colorsFor } from '../lib/themes';
import { fmtTime, pretty, thumb } from '../lib/clean';
import { PC, clearSel, dragEnd, dragStart, rangeSel, toggleSel, useSelected } from '../lib/select';
import { addToMine, addToQueue, createMine, cycleRepeat, radioFrom, next, playNext, prev, prewarm, seek, toggleDislike, toggle, toggleFavorite, toggleShuffle } from '../lib/player';

export const moodVars = (m: Mood) => { const c = colorsFor(m); return { '--a': c.a, '--b': c.b } as CSSProperties; };

export function Wordmark({ size = 30 }: { size?: number }) {
  return <button className="wordmark" style={{ fontSize: size }} onClick={() => go({ name: 'home' })} aria-label="Accueil Écho">écho<span className="dot" /></button>;
}

export function Vinyl({ size, spin = true, style }: { size: number; spin?: boolean; style?: CSSProperties }) {
  const playing = useStore((s) => s.playing);
  return <div className={'vinyl' + (spin ? ' spin' : '') + (spin && !playing ? ' paused' : '')} style={{ ...(size ? { width: size, height: size } : {}), ...style }} aria-hidden="true" />;
}

// Pochette nette : grande image (1280×720, recadrée en carré) pour les grandes pochettes, sinon 480×360 ;
// repli automatique si YouTube n'a pas la grande version (il renvoie alors une vignette grise de 120 px).
type Q = 'maxresdefault' | 'sddefault' | 'hqdefault' | 'mqdefault';
export function Thumb({ id, w, radius }: { id: string; w?: number | string; q?: string; radius?: number }) {
  const save = useStore((s) => saving(s));
  const big = !save && (typeof w !== 'number' || w >= 100);
  const chain: Q[] = big ? ['maxresdefault', 'sddefault', 'hqdefault'] : ['hqdefault', 'mqdefault'];
  const [k, setK] = useState(0);
  const [ok, setOk] = useState(false);
  useEffect(() => { setK(0); setOk(false); }, [id, big]);
  const q = chain[Math.min(k, chain.length - 1)];
  const nextQ = () => { if (k < chain.length - 1) { setK(k + 1); setOk(false); } else setOk(true); };
  return <div className={'thumb' + (q === 'sddefault' || q === 'hqdefault' ? ' hq' : '')} style={{ width: w, borderRadius: radius }}>
    <img key={q} src={thumb(id, q)} alt="" loading="lazy" decoding="async" className={ok ? 'ok' : ''}
      onLoad={(e) => { if (e.currentTarget.naturalWidth <= 120 && k < chain.length - 1) nextQ(); else setOk(true); }} onError={nextQ} />
  </div>;
}

export function MoodChip({ mood, auto, onClick, soul }: { mood: Mood; auto?: boolean; onClick?: () => void; soul?: boolean }) {
  return <button className="chip" style={moodVars(mood)} onClick={onClick}>{soul ? MOOD_SOUL[mood].title : <>{auto ? 'Ambiance auto · ' : ''}{MOODS[mood].name}</>}</button>;
}

export function ThemeToggle() {
  const t = useStore((s) => s.theme);
  const opts: { k: 'day' | 'auto' | 'night'; n: 'sun' | 'auto' | 'moon'; l: string }[] = [
    { k: 'day', n: 'sun', l: 'Mode jour' }, { k: 'auto', n: 'auto', l: 'Automatique (comme l’appareil)' }, { k: 'night', n: 'moon', l: 'Mode nuit' }];
  return <div className="toggle" role="group" aria-label="Thème">
    {opts.map((o) => <button key={o.k} className={t === o.k ? 'on' : ''} title={o.l} aria-label={o.l} aria-pressed={t === o.k} onClick={() => setState({ theme: o.k })}><Icon n={o.n} size={18} /></button>)}
  </div>;
}

export function Progress({ compact }: { compact?: boolean }) {
  const { t, d } = useTime();
  const [drag, setDrag] = useState<number | null>(null);
  const pct = d ? ((drag ?? t) / d) * 100 : 0;
  return <div className={'progress' + (compact ? ' compact' : '')}>
    <input type="range" min={0} max={d || 1} step={0.5} value={drag ?? t} aria-label="Position dans le morceau"
      onChange={(e) => setDrag(+e.target.value)} onPointerUp={() => { if (drag !== null) seek(drag); setDrag(null); }}
      onKeyUp={() => { if (drag !== null) seek(drag); setDrag(null); }} style={{ '--p': pct + '%' } as CSSProperties} />
    {!compact && <div className="times"><span>{fmtTime(drag ?? t)}</span><span>{fmtTime(d)}</span></div>}
  </div>;
}

export function Controls({ size = 'l' }: { size?: 'l' | 's' }) {
  const playing = useStore((s) => s.playing), shuffle = useStore((s) => s.shuffle), repeat = useStore((s) => s.repeat);
  return <div className={'controls ' + size}>
    <button className={'iconbtn' + (shuffle ? ' on' : '')} onClick={toggleShuffle} aria-pressed={shuffle} title="Aléatoire" aria-label="Aléatoire"><Icon n="shuffle" /></button>
    <button className="iconbtn" onClick={() => { haptic(); prev(); }} title="Précédent" aria-label="Précédent"><Icon n="prev" /></button>
    <button className="play" onClick={() => { haptic('medium'); toggle(); }} title={playing ? 'Pause' : 'Lecture'} aria-label={playing ? 'Pause' : 'Lecture'}><Icon n={playing ? 'pause' : 'play'} size={size === 'l' ? 28 : 22} /></button>
    <button className="iconbtn" onClick={() => { haptic(); next(); }} title="Suivant" aria-label="Suivant"><Icon n="next" /></button>
    <button className={'iconbtn rep' + (repeat !== 'off' ? ' on' : '')} onClick={cycleRepeat} title={repeat === 'one' ? 'Répéter ce morceau' : repeat === 'all' ? 'Répéter la liste' : 'Pas de répétition'} aria-label="Répétition">
      <Icon n="repeat" />{repeat === 'one' && <span className="one">1</span>}</button>
  </div>;
}

// « Je n'aime pas » : ce son n'est plus proposé et il est sauté quand la musique s'enchaîne
export function DislikeButton({ id, className = '' }: { id: string; className?: string }) {
  const on = useStore((s) => !!s.disliked[id]);
  return <button className={'iconbtn dislike ' + className + (on ? ' on' : '')} onClick={() => toggleDislike(id)} aria-pressed={on}
    aria-label={on ? 'Retirer « je n’aime pas »' : 'Je n’aime pas ce son'} title={on ? 'Retirer « je n’aime pas »' : 'Je n’aime pas (ne plus le proposer)'}><Icon n="thumbDown" size={19} /></button>;
}

export function FavButton({ id }: { id: string }) {
  const fav = useStore((s) => s.favorites.includes(id));
  const [pop, setPop] = useState(false);
  const click = () => {
    toggleFavorite(id);
    if (!fav) { haptic('success'); setPop(false); requestAnimationFrame(() => setPop(true)); setTimeout(() => setPop(false), 700); }
    else { haptic(); toast('Retiré des favoris.'); }
  };
  return <button className={'iconbtn fav' + (fav ? ' on' : '') + (pop ? ' pop' : '')} onClick={click} aria-pressed={fav} aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'} title="Favori"><Icon n={fav ? 'heart' : 'heartO'} /></button>;
}

export function Viz({ bars = 28, height = 34 }: { bars?: number; height?: number }) {
  const playing = useStore((s) => s.playing);
  return <div className={'viz' + (playing ? ' on' : '')} style={{ height }} aria-hidden="true">
    {Array.from({ length: bars }, (_, i) => <i key={i} style={{ animationDelay: `${-((i * 0.37) % 1.3).toFixed(2)}s`, animationDuration: `${0.9 + ((i * 7) % 5) / 10}s` }} />)}
  </div>;
}

export function MoodPicker({ id, onDone }: { id: string; onDone: () => void }) {
  const cur = useStore((s) => s.moodOverride[id]);
  return <div className="moodpick">
    {MOOD_KEYS.map((m) => <button key={m} className={'chip' + (cur === m ? ' sel' : '')} style={moodVars(m)} onClick={() => { setState((s) => ({ moodOverride: { ...s.moodOverride, [id]: m } })); onDone(); }}>{MOODS[m].name}</button>)}
    {cur && <button className="chip plain" onClick={() => { setState((s) => { const o = { ...s.moodOverride }; delete o[id]; return { moodOverride: o }; }); onDone(); }}>Automatique</button>}
  </div>;
}

function Menu({ t, onClose, at }: { t: Track; onClose: () => void; at?: { x: number; y: number } }) {
  const [moods, setMoods] = useState(false);
  const [lists, setLists] = useState(false);
  const [newName, setNewName] = useState('');
  const mine = useStore((s) => s.mine);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    setTimeout(() => document.addEventListener('pointerdown', h)); addEventListener('keydown', esc); addEventListener('scroll', onClose, { passive: true });
    return () => { document.removeEventListener('pointerdown', h); removeEventListener('keydown', esc); removeEventListener('scroll', onClose); };
  }, [onClose]);
  // clic droit : le menu s'ouvre sous la souris, sans sortir de la fenêtre
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !at) return;
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(at.x, innerWidth - r.width - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) + 'px';
  });
  return <div className={'menu glass' + (at ? ' at' : '')} ref={ref} role="menu" style={at ? { left: at.x, top: at.y } : undefined}>
    {moods ? <MoodPicker id={t.id} onDone={onClose} /> : lists ? <>
      {mine.map((p) => <button key={p.id} role="menuitem" onClick={() => { addToMine(p.id, t.id); onClose(); }}><Icon n="disc" size={18} />{p.title}</button>)}
      <form className="menu-new" onSubmit={(e) => { e.preventDefault(); const name = newName.trim() || 'Ma playlist'; createMine(name, t.id); toast(`Playlist « ${name} » créée.`); onClose(); }}>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nouvelle playlist…" aria-label="Nom de la nouvelle playlist" autoFocus={!mine.length} />
        <button className="iconbtn sm" type="submit" aria-label="Créer"><Icon n="plus" size={18} /></button>
      </form>
    </> : <>
      <button role="menuitem" onClick={() => { playNext(t.id); onClose(); }}><Icon n="play" size={18} />Lire ensuite</button>
      <button role="menuitem" onClick={() => { addToQueue(t.id); onClose(); }}><Icon n="queue" size={18} />Ajouter à la file</button>
      <button role="menuitem" onClick={() => { toggleFavorite(t.id); onClose(); }}><Icon n="heartO" size={18} />{getState().favorites.includes(t.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>
      <button role="menuitem" onClick={() => { toggleDislike(t.id); onClose(); }}><Icon n="thumbDown" size={18} />{getState().disliked[t.id] ? 'Retirer « je n’aime pas »' : 'Je n’aime pas ce son'}</button>
      <button role="menuitem" onClick={() => { radioFrom(t.id); onClose(); }}><Icon n="spark" size={18} />Radio à partir de ce son</button>
      <button role="menuitem" onClick={() => { shareTrack(t.id); onClose(); }}><Icon n="share" size={18} />Partager</button>
      {pretty(t).artist && <button role="menuitem" onClick={() => { go({ name: 'artist', artist: pretty(t).artist.split(/,|&/)[0].trim() }); onClose(); }}><Icon n="mic" size={18} />Voir l’artiste</button>}
      <button role="menuitem" onClick={() => setLists(true)}><Icon n="plus" size={18} />Ajouter à une playlist…</button>
      <button role="menuitem" onClick={() => setMoods(true)}><span className="mdot" style={moodVars(moodOf(t.id))} />Changer l’ambiance</button>
      <a role="menuitem" href={`https://www.youtube.com/watch?v=${t.id}`} target="_blank" rel="noreferrer"><Icon n="ext" size={18} />Ouvrir sur YouTube</a>
    </>}
  </div>;
}

export function TrackRow({ id, num, onPlay, current, extra }: { id: string; num?: string | number; onPlay: () => void; current?: boolean; extra?: React.ReactNode }) {
  const t = trackById(id) || { id, title: 'Vidéo', author: '' };
  const blocked = useStore((s) => isBlocked(id, s));
  const disliked = useStore((s) => !!s.disliked[id]);
  const playing = useStore((s) => s.playing);
  const [menu, setMenu] = useState(false);
  const [at, setAt] = useState<{ x: number; y: number } | undefined>();
  const m = moodOf(id);
  const picked = useSelected(id);
  // ordinateur : Ctrl+clic / Maj+clic sélectionnent, un clic simple joue
  const click = (e: React.MouseEvent) => {
    if (PC && (e.ctrlKey || e.metaKey)) { toggleSel(id); return; }
    if (PC && e.shiftKey) { rangeSel(id, e.currentTarget as HTMLElement); return; }
    clearSel(); onPlay();
  };
  return <div className={'track' + (current ? ' cur' : '') + (blocked ? ' blocked' : '') + (disliked ? ' disliked' : '') + (picked ? ' sel' : '')} style={moodVars(m)} data-tid={id}
    draggable={PC || undefined} onDragStart={PC ? (e) => dragStart(e, id, pretty(t).song) : undefined} onDragEnd={PC ? dragEnd : undefined}
    onPointerEnter={(e) => { if (e.pointerType === 'mouse') prewarm(t.id); }} onPointerLeave={() => prewarm(null)}
    onContextMenu={(e) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }); setMenu(true); }}>
    <button className="track-main" onClick={click} title={blocked ? 'Refusé hors YouTube la dernière fois : clique pour réessayer' : 'Lire'}>
      {num !== undefined && <span className="num">{current && playing ? <span className="eq"><i /><i /><i /></span> : <span className="n">{num}</span>}<span className="pi"><Icon n={current && playing ? 'pause' : 'play'} size={16} /></span></span>}
      <span className="thumb-wrap"><Thumb id={id} w={52} />{current && playing && num === undefined && <span className="thumb-eq"><span className="eq"><i /><i /><i /></span></span>}</span>
      <span className="tt"><b>{pretty(t).song}</b><small>{pretty(t).artist}{blocked ? ' · lisible seulement sur YouTube' : ''}{disliked ? ' · tu n’aimes pas (sauté)' : ''}</small></span>
      <span className="col-artist">{pretty(t).artist}</span>
    </button>
    <span className="row-fav"><FavButton id={id} /></span>
    {extra}
    <div className="menu-wrap">
      <button className="iconbtn sm" onClick={() => { setAt(undefined); setMenu(!menu); }} aria-label="Plus d’options" aria-expanded={menu}><Icon n="more" size={20} /></button>
      {menu && (at ? createPortal(<Menu t={t} at={at} onClose={() => { setMenu(false); setAt(undefined); }} />, document.querySelector('.app') || document.body)
        : <Menu t={t} onClose={() => setMenu(false)} />)}
    </div>
  </div>;
}

export function Empty({ title, children, action, art = true }: { title: string; children?: React.ReactNode; action?: { label: string; onClick: () => void }; art?: boolean }) {
  return <div className="empty">
    {art && <div className="empty-art" aria-hidden="true"><Vinyl size={0} spin={false} /></div>}
    <div className="serif empty-title">{title}</div><div className="soft">{children}</div>
    {action && <button className="btn" style={{ marginTop: 18 }} onClick={action.onClick}>{action.label}</button>}
  </div>;
}

export function NowInfo({ big }: { big?: boolean }) {
  const id = useStore((s) => s.queue[s.index]);
  const t = id ? trackById(id) : undefined;
  if (!t) return <div className="nowinfo"><div className={'np-title serif' + (big ? ' big' : '')}>Rien en lecture</div><div className="soft">Choisis une playlist pour commencer.</div></div>;
  return <div className="nowinfo">
    <div className={'np-title serif' + (big ? ' big' : '') + (pretty(t).song.length > 42 ? ' long' : '')}>{pretty(t).song}</div>
    <div className="np-sub"><button className="soft artist-link" onClick={() => pretty(t).artist && go({ name: 'artist', artist: pretty(t).artist.split(/,|&/)[0].trim() })}>{pretty(t).artist}</button><span className="np-acts"><DislikeButton id={t.id} /><FavButton id={t.id} /></span></div>
  </div>;
}
