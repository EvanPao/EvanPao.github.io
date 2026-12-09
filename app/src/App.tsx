import { Component, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { haptic, morph } from './lib/feel';
import { History, RecapView, playDailyMix } from './views3';
import { Icon, type IconName } from './components/Icons';
import { FloatPlayer, PlayerHost } from './components/PlayerHost';
import { DeskTop, Palette, PlayBar, SelBar, SidePanel, Sidebar, sideStore, slimStore } from './components/Desk';
import { navBack, navForward } from './lib/store';
import { Progress, ThemeToggle, Thumb, Wordmark } from './components/ui';
import { Discover, Favorites, Home, PhoneView, PlayerView, PlaylistView, Playlists, Search } from './views';
import { ScanCard, requestScan } from './scan';
import { getState, go, moodOf, setState, trackById, useStore, type Playlist } from './lib/store';
import { MOODS, tasteFrom } from './lib/moods';
import { thumbColor } from './lib/color';
import { pretty } from './lib/clean';
import { next, prev, seek, setVolume, toggle, toggleFavorite, toggleMute } from './lib/player';
import { getTime } from './lib/store';
import { useWakeLock } from './lib/wake';
import { ArtistView, CarView, Settings, Stats } from './views2';
import { applySync } from './lib/data';
import { closePlayer, toast } from './lib/store';
import { canSearchYouTube } from './lib/yt';
import { THEMES, type ThemeKey } from './lib/themes';

function useMQ(q: string) {
  const [w, setW] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return w;
}
// app PC : la mise en page ordinateur reste jusqu'à une demi-fenêtre (~700 px) ; site : à partir de 1000 px
const PCAPP = !!(window as unknown as { echo?: { pc?: boolean } }).echo?.pc;
const TITLEBAR = !!(window as unknown as { echo?: { titlebar?: boolean } }).echo?.titlebar;
function useWide() { return useMQ(PCAPP ? '(min-width: 700px)' : '(min-width: 1000px)'); }
function useNight() {
  const pref = useStore((s) => s.theme);
  const [sys, setSys] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'); const f = () => setSys(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return pref === 'night' || (pref === 'auto' && sys);
}

// Démarrage : playlists fournies avec l'app (public/playlists.json) + mise à jour si besoin
async function boot() {
  // le volume pouvait tomber à zéro sans le vouloir (molette de la souris au-dessus du réglage) : on le remet à fond une fois
  try { if (!localStorage.getItem('echo:v1:volReset')) { setState({ volume: 100, muted: false }); localStorage.setItem('echo:v1:volReset', '1'); } } catch { /* */ }
  // les erreurs passagères (son changé très vite) ne marquent plus un morceau illisible : on efface l'ancienne liste une fois
  try { if (!localStorage.getItem('echo:v1:blockedReset')) { setState({ blocked: {} }); localStorage.setItem('echo:v1:blockedReset', '1'); } } catch { /* */ }
  try {
    const r = await fetch('/playlists.json', { cache: 'no-cache' });
    const bundled: Playlist[] = r.ok ? await r.json() : [];
    const s = getState();
    const links = s.links.length ? s.links : bundled.map((p) => p.id);
    const merged = links.map((id) => {
      const a = s.playlists.find((p) => p.id === id), b = bundled.find((p) => p.id === id);
      if (a && b) return (a.scannedAt || '') >= (b.scannedAt || '') ? a : b;
      return a || b;
    }).filter(Boolean) as Playlist[];
    setState({ links, playlists: merged });
    const stale = links.filter((id) => { const p = merged.find((x) => x.id === id); return !p || !p.scannedAt || Date.now() - Date.parse(p.scannedAt) > 20 * 3600e3; });
    if (stale.length) setTimeout(() => stale.forEach((id) => requestScan(id)), 2500);
  } catch { /* hors ligne */ }
  loadDiscover();
}

// Zone Découvrir : classements YouTube relus chaque jour par GitHub (public/discover.json)
async function loadDiscover() {
  try {
    const r = await fetch('/discover.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const discover: Playlist[] = (await r.json() as Playlist[]).map((p) => ({ ...p, tracks: p.tracks.filter((t) => t.title && !t.unavailable) }));
    const s = getState();
    // garde les infos des morceaux déjà écoutés ou aimés, même s'ils sortent du classement
    const keep = new Set([...s.favorites, ...s.history, ...s.queue]);
    const extra = { ...s.extra };
    for (const p of s.discover) for (const t of p.tracks) if (keep.has(t.id) && t.title) extra[t.id] = t;
    setState({ discover, extra });
  } catch { /* hors ligne */ }
}

type NavKey = 'home' | 'discover' | 'playlists' | 'favorites' | 'search' | 'phone';
const NAV: { v: NavKey; l: string; i: IconName }[] = [
  { v: 'home', l: 'Accueil', i: 'home' }, { v: 'discover', l: 'Découvrir', i: 'spark' }, { v: 'search', l: 'Recherche', i: 'search' },
  { v: 'playlists', l: 'Playlists', i: 'disc' }, { v: 'favorites', l: 'Favoris', i: 'heart' }, { v: 'phone', l: 'Téléphone', i: 'phone' }];
// sur téléphone : pas d'onglet « Téléphone » (on y est déjà)
const NAV_PHONE = NAV.filter((n) => n.v !== 'phone');

function TopNav({ wide }: { wide: boolean }) {
  const view = useStore((s) => s.view);
  const q = view.name === 'search' ? view.q : '';
  return <header className="topnav">
    <Wordmark size={wide ? 30 : 27} />
    {wide && <nav className="links">{NAV.filter((n) => n.v !== 'search').map((n) =>
      <button key={n.v} className={view.name === n.v || (n.v === 'playlists' && view.name === 'playlist') ? 'on' : ''} onClick={() => go({ name: n.v } as never)}>{n.v === 'phone' ? 'Sur mon téléphone' : n.l}</button>)}</nav>}
    {wide ? <div className="search glass">
      <Icon n="search" size={20} />
      <input value={q} onFocus={() => view.name !== 'search' && setState({ view: { name: 'search', q: '' } })} onChange={(e) => setState({ view: { name: 'search', q: e.target.value } })} placeholder={canSearchYouTube() ? 'Chercher un titre, un artiste…' : 'Chercher dans mes playlists'} aria-label="Rechercher" />
    </div> : <span style={{ flex: 1 }} />}
    <button className={'iconbtn ghost' + (view.name === 'settings' ? ' on' : '')} onClick={() => go({ name: 'settings' })} aria-label="Réglages"><Icon n="gear" size={20} /></button>
    {wide && <ThemeToggle />}
  </header>;
}

function Dock() {
  const id = useStore((s) => s.queue[s.index]); const playing = useStore((s) => s.playing);
  const t = id ? trackById(id) : undefined;
  // glisser le mini-lecteur à gauche / à droite : morceau suivant / précédent
  const row = useRef<HTMLDivElement>(null); const swiped = useRef(false);
  useEffect(() => {
    const el = row.current?.querySelector('.dock-info') as HTMLElement | null; if (!el) return;
    let x0 = 0, y0 = 0, dx = 0, on = false, lock = '';
    const start = (e: TouchEvent) => { on = true; lock = ''; dx = 0; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; el.style.transition = 'none'; swiped.current = false; };
    const move = (e: TouchEvent) => {
      if (!on) return;
      const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!lock && Math.hypot(mx, my) > 10) lock = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (lock !== 'x') return;
      e.preventDefault(); dx = mx; swiped.current = true;
      el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(1 - Math.min(0.6, Math.abs(dx) / 260));
    };
    const end = () => {
      if (!on) return; on = false;
      el.style.transition = 'transform .32s cubic-bezier(.2,.8,.2,1), opacity .32s';
      if (Math.abs(dx) > 70) {
        const dir = dx < 0 ? 1 : -1;
        el.style.transform = `translateX(${-dir * 120}%)`; el.style.opacity = '0';
        haptic('select');
        setTimeout(() => {
          if (dir > 0) next(); else prev();
          el.style.transition = 'none'; el.style.transform = `translateX(${dir * 60}%)`;
          requestAnimationFrame(() => { el.style.transition = 'transform .38s cubic-bezier(.2,.8,.2,1), opacity .38s'; el.style.transform = ''; el.style.opacity = ''; });
        }, 180);
      } else { el.style.transform = ''; el.style.opacity = ''; }
      setTimeout(() => { swiped.current = false; }, 50);
    };
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, []);
  return <div className="dock glass">
    <div className="dock-row" ref={row}>
      <button className="dock-info" onClick={() => { if (swiped.current) return; morph(() => go({ name: 'player' })); }} aria-label="Ouvrir le lecteur">
        {id ? <Thumb id={id} w={52} radius={8} /> : <div className="thumb ph" style={{ width: 52 }} />}
        <span className="tt"><b>{t ? pretty(t).song : 'Rien en lecture'}</b><small>{t ? pretty(t).artist : 'Choisis une playlist'}</small></span>
      </button>
      <button className="iconbtn" onClick={() => { haptic(); toggle(); }} aria-label={playing ? 'Pause' : 'Lecture'}><Icon n={playing ? 'pause' : 'play'} /></button>
      <button className="iconbtn" onClick={() => { haptic(); next(); }} aria-label="Suivant"><Icon n="next" /></button>
    </div>
    <Progress compact />
  </div>;
}

function BottomNav() {
  const view = useStore((s) => s.view);
  const at = NAV_PHONE.findIndex((n) => view.name === n.v || (n.v === 'playlists' && view.name === 'playlist'));
  return <nav className="bottomnav" style={{ '--n': NAV_PHONE.length, '--at': at } as CSSProperties}>
    {at >= 0 && <span className="bn-pill" aria-hidden="true" />}
    {NAV_PHONE.map((n, i) => <button key={n.v} className={i === at ? 'on' : ''} aria-current={i === at ? 'page' : undefined}
      onClick={() => { if (i !== at) haptic('select'); go(n.v === 'search' ? { name: 'search', q: '' } : ({ name: n.v } as never)); }}><Icon n={n.i} size={23} /><span>{n.l}</span></button>)}
  </nav>;
}

// CarPlay branché mais mode voiture fermé : on propose d'y revenir, au-dessus du mini-lecteur
function CarPill() {
  const inCar = useStore((s) => s.inCar);
  if (!inCar) return null;
  return <button className="car-pill" onClick={() => { haptic(); go({ name: 'car' }); }}><Icon n="car" size={18} />Mode voiture</button>;
}

// Si un écran plante : on affiche l'erreur (au lieu d'un écran vide) et un bouton pour revenir à l'accueil
class Guard extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) {
    try { localStorage.setItem('echo:v1:lastError', `${new Date().toISOString()} ${getState().view.name} ${err?.stack || err}`.slice(0, 4000)); } catch { /* */ }
  }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="view"><div className="empty">
      <div className="serif empty-title">Oups, cet écran a planté.</div>
      <p className="soft small" style={{ userSelect: 'text', maxWidth: 640, margin: '10px auto', wordBreak: 'break-word' }}>{String(this.state.err?.message || this.state.err)}</p>
      <button className="btn" style={{ marginTop: 14 }} onClick={() => go({ name: 'home' })}>Retour à l’accueil</button>
    </div></div>;
  }
}

function Toast() {
  const t = useStore((s) => s.toast);
  return <div className={'toast' + (t ? ' show' : '')} role="status">{t?.text}</div>;
}

export default function App() {
  const wide = useWide(); const night = useNight();
  const narrowWin = useMQ('(max-width: 1099px)'); const slimPref = slimStore.use(); const side = sideStore.use();
  const slim = wide && (narrowWin || slimPref); // demi-écran (ou choix) : menu réduit aux icônes
  const [pal0, setPalette] = useState(false);
  const view = useStore((s) => s.view);
  const id = useStore((s) => s.queue[s.index]);
  useStore((s) => s.moodOverride); // re-rendu quand une ambiance change
  const [tc, setTc] = useState<string | null>(null);
  const log = useStore((s) => s.log);
  const taste = useMemo(() => tasteFrom(log, moodOf), [log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // sans musique en cours : ton style d'écoute préféré
  const m = id ? moodOf(id) : view.name === 'playlist' ? undefined : taste?.mood || 'pop';
  useEffect(() => { boot(); }, []);
  useWakeLock();
  useEffect(() => {
    const el = document.querySelector('.bottom') as HTMLElement | null;
    if (!el) return;
    const ro = new ResizeObserver(() => document.querySelector<HTMLElement>('.app')?.style.setProperty('--dock-h', el.offsetHeight + 'px'));
    ro.observe(el); return () => ro.disconnect();
  }, [wide, view.name]);
  useEffect(() => { if (id) thumbColor(id).then(setTc); }, [id]);
  const playing = useStore((s) => s.playing);
  const light = useStore((s) => s.light);
  // fenêtre réduite, cachée ou onglet masqué : les animations s'arrêtent, seul le son continue
  const [bg, setBg] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const e = (window as unknown as { echo?: { onBg?: (f: (on: boolean) => void) => void; setProgress?: (t: number, d: number) => void } }).echo;
    e?.onBg?.(setBg);
    const vis = () => setBg(document.hidden); document.addEventListener('visibilitychange', vis);
    const net = () => setOffline(!navigator.onLine); addEventListener('online', net); addEventListener('offline', net);
    const pr = e?.setProgress ? window.setInterval(() => { const t = getTime(); e.setProgress!(t.t, t.d); }, 4000) : 0;
    return () => { document.removeEventListener('visibilitychange', vis); removeEventListener('online', net); removeEventListener('offline', net); clearInterval(pr); };
  }, []);
  const notify = useStore((s) => s.notify);
  // app PC : le mini-lecteur prend les couleurs de la musique en cours
  useEffect(() => {
    const e = (window as unknown as { echo?: { setTheme?: (a: string, b: string) => void } }).echo; if (!e?.setTheme) return;
    const t = setTimeout(() => { const el = document.querySelector('.app'); if (!el) return; const cs = getComputedStyle(el); e.setTheme!(cs.getPropertyValue('--a').trim(), cs.getPropertyValue('--b').trim()); }, 900);
    return () => clearTimeout(t);
  });
  // app PC : le mini-lecteur affiche et règle le volume
  const volume = useStore((s) => s.volume), muted = useStore((s) => s.muted);
  useEffect(() => { (window as unknown as { echo?: { setVol?: (v: number, m: boolean) => void } }).echo?.setVol?.(volume, muted); }, [volume, muted]);
  useEffect(() => { (window as unknown as { echo?: { onVolume?: (f: (v: number | string) => void) => void } }).echo?.onVolume?.((v) => (v === 'mute' ? toggleMute() : setVolume(+v))); }, []);
  useEffect(() => { (window as unknown as { echo?: { setPref?: (k: string, v: unknown) => void } }).echo?.setPref?.('notify', notify); }, [notify]);
  useEffect(() => { // app PC : mise à jour téléchargée
    const f = (e: Event) => toast(`Mise à jour ${(e as CustomEvent).detail} prête : elle s’installera quand tu quitteras Écho.`);
    addEventListener('echo-update', f); return () => removeEventListener('echo-update', f);
  }, []);
  useEffect(() => { // app PC : icône près de l'horloge + pas de mise en veille pendant la musique
    const t = id ? trackById(id) : undefined;
    (window as unknown as { echo?: { setState?: (p: boolean, t: string, a?: string, id?: string) => void } }).echo?.setState?.(playing, t ? pretty(t).song : '', t ? pretty(t).artist : '', id || '');
  }, [playing, id]);
  useEffect(() => {
    const t = id ? trackById(id) : undefined;
    document.title = t ? `${pretty(t).song} · Écho` : 'Écho';
    if ('mediaSession' in navigator && t && !(window as unknown as { echo?: { ios?: boolean } }).echo?.ios) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: pretty(t).song, artist: pretty(t).artist, artwork: [{ src: `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' }] });
      navigator.mediaSession.setActionHandler('nexttrack', () => next()); navigator.mediaSession.setActionHandler('previoustrack', prev);
      navigator.mediaSession.setActionHandler('play', toggle); navigator.mediaSession.setActionHandler('pause', toggle);
    }
  }, [id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setPalette((x) => !x); return; }
      const tag = (e.target as HTMLElement).tagName;
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); navBack(); return; }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); navForward(); return; }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowRight' && (e.ctrlKey || e.metaKey)) next();
      else if (e.key === 'ArrowLeft' && (e.ctrlKey || e.metaKey)) prev();
      else if (e.key === 'ArrowRight') seek(getTime().t + 5);
      else if (e.key === 'ArrowLeft') seek(Math.max(0, getTime().t - 5));
      else if (e.key === '/') { e.preventDefault(); go({ name: 'search', q: '' }); }
      else if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey) { const cur = getState().queue[getState().index]; if (cur) { const was = getState().favorites.includes(cur); toggleFavorite(cur); toast(was ? 'Retiré des favoris.' : 'Ajouté aux favoris.'); } }
      else if ((e.key === 'm' || e.key === 'M') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); (window as unknown as { echo?: { mini?: () => void } }).echo?.mini?.(); }
    };
    addEventListener('keydown', k);
    // boutons latéraux de la souris : page précédente / suivante
    const mb = (e: MouseEvent) => { if (e.button === 3) { e.preventDefault(); navBack(); } else if (e.button === 4) { e.preventDefault(); navForward(); } };
    addEventListener('mouseup', mb);
    const media = (window as unknown as { echo?: { onMedia: (f: (a: string) => void) => void } }).echo;
    media?.onMedia((a) => (a === 'toggle' ? toggle() : a === 'next' ? next() : prev()));
    return () => { removeEventListener('keydown', k); removeEventListener('mouseup', mb); };
  }, []);
  const mood = MOODS[m || 'pop'];
  const pal = useStore((s) => s.palette) as ThemeKey; const th = THEMES[pal] || THEMES.ambiance;
  // couleurs : thème fixe, couleurs de la pochette, ou ambiance du morceau
  const [ca, cb] = th.a ? [th.a, th.b!] : pal === 'pochette' && tc ? [tc, `color-mix(in oklch, ${tc} 55%, ${mood.b})`] : [mood.a, mood.b];
  const style = { '--a': ca, '--b': cb, '--tc': th.a ? th.b : tc || mood.b, ...(th.paper ? { '--paper': th.paper, '--night': th.night } : {}) } as CSSProperties;
  useEffect(() => {
    const bg = night ? th.night || '#0b0a0e' : th.paper || '#f8f6f3';
    document.documentElement.style.background = bg;
    (window as unknown as { echo?: { setTitlebar?: (c: string, s: string) => void } }).echo?.setTitlebar?.(/^#[0-9a-f]{6}$/i.test(bg) ? bg : night ? '#0b0a0e' : '#f8f6f3', night ? '#f3efe9' : '#1a171f');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
  }, [night, th]);
  const isPlayer = view.name === 'player' || view.name === 'car';
  useEffect(() => { // mode voiture automatique (CarPlay, app iPhone) + codes de synchronisation reçus par l'app
    const w = window as unknown as { __echoCarState?: boolean; __echoImport?: (h: string) => void; __echoPendingImport?: string };
    const car = (on: boolean) => {
      if (getState().inCar !== on) setState({ inCar: on });
      if (!getState().carAuto) return;
      if (on && getState().view.name !== 'car') go({ name: 'car' });
      if (!on && getState().view.name === 'car') closePlayer();
    };
    const onCar = (e: Event) => car(!!(e as CustomEvent).detail);
    // iPhone : connexion mobile (économie de données) et raccourcis de l'icône (appui long)
    const wn = window as unknown as { __echoCellular?: boolean; __echoAction?: (a: string) => void; __echoPendingAction?: string };
    const onNet = (e: Event) => setState({ cellular: !!(e as CustomEvent).detail });
    addEventListener('echo-net', onNet);
    if (wn.__echoCellular !== undefined) setState({ cellular: !!wn.__echoCellular });
    wn.__echoAction = (a: string) => {
      if (a === 'resume') { if (!getState().playing) toggle(); go({ name: 'player' }); }
      else if (a === 'favorites') go({ name: 'favorites' });
      else if (a === 'search') go({ name: 'search', q: '' });
      else if (a === 'mix') playDailyMix();
    };
    if (wn.__echoPendingAction) { const a = wn.__echoPendingAction; wn.__echoPendingAction = undefined; setTimeout(() => wn.__echoAction?.(a), 800); }
    addEventListener('echo-car', onCar);
    if (w.__echoCarState) car(true);
    w.__echoImport = (h: string) => { applySync(h).then(toast).catch(() => toast('Code de synchronisation illisible.')); };
    if (w.__echoPendingImport) { const h = w.__echoPendingImport; w.__echoPendingImport = undefined; w.__echoImport(h); }
    return () => { removeEventListener('echo-car', onCar); removeEventListener('echo-net', onNet); };
  }, []);
  let main;
  switch (view.name) {
    case 'home': main = <Home />; break;
    case 'playlists': main = <Playlists />; break;
    case 'playlist': main = <PlaylistView id={view.id} />; break;
    case 'favorites': main = <Favorites />; break;
    case 'search': main = <Search q={view.q} />; break;
    case 'phone': main = <PhoneView />; break;
    case 'discover': main = <Discover />; break;
    case 'settings': main = <Settings />; break;
    case 'stats': main = <Stats />; break;
    case 'artist': main = <ArtistView key={view.artist} artist={view.artist} />; break;
    case 'car': main = <CarView />; break;
    case 'history': main = <History />; break;
    case 'recap': main = <RecapView key={view.month} month={view.month} />; break;
    case 'player': main = <PlayerView tab={wide ? undefined : view.tab} wide={wide} />; break;
  }
  const desk = wide && view.name !== 'car';
  return <div className={`app ${night ? 'night' : 'day'} ${wide ? 'wide' : 'narrow'}${desk ? ' desk' : ''}${slim ? ' slim' : ''}${desk && side ? ' has-side' : ''}${TITLEBAR ? ' has-tb' : ''} ${isPlayer ? 'is-player' : ''} t-${pal}${!th.a ? ` m-${m || 'pop'}` : ''}${playing ? ' playing' : ''}${light ? ' lite' : ''}${bg ? ' bg' : ''}`} style={style}>
    <div className="mesh" /><div className="grain" />
    {TITLEBAR && <div className="titlebar" aria-hidden="true"><span>Écho</span></div>}
    <div className="layer">
      {desk ? <>
        <Sidebar slim={slim} />
        <main className="desk-main">{view.name !== 'player' && <DeskTop onPalette={() => setPalette(true)} />}<Guard key={view.name}>{main}</Guard></main>
        {side && <SidePanel side={side} />}
        <PlayBar />
        <SelBar />
        {view.name !== 'player' && id && <FloatPlayer onOpen={() => go({ name: 'player' })} />}
      </> : <>
        {!isPlayer && <TopNav wide={false} />}
        <main className="solo"><Guard key={view.name}>{main}</Guard></main>
        {!isPlayer && <div className="bottom"><CarPill />{id && <Dock />}<BottomNav /></div>}
        {!isPlayer && id && <FloatPlayer onOpen={() => go({ name: 'player' })} />}
      </>}
    </div>
    {pal0 && <Palette onClose={() => setPalette(false)} />}
    <PlayerHost />
    <ScanCard />
    {offline && <div className="offline" role="status"><Icon n="ext" size={16} />Pas de connexion : la musique reprendra dès qu’elle revient.</div>}
    <Toast />
  </div>;
}
