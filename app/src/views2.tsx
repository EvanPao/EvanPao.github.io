// Réglages, stats, page artiste, mode voiture, nouveautés.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './components/Icons';
import { Empty, Progress, ThemeToggle, Thumb, TrackRow } from './components/ui';
import { closePlayer, getState, go, setState, toast, trackById, useStore, type Track } from './lib/store';
import { channelName, fold, pretty } from './lib/clean';
import { addManyToMine, next, playList, prev, toggle, toggleDislike } from './lib/player';
import { backupNow, importFile, syncChunks } from './lib/data';
import { canSearchYouTube, latestFrom, searchYouTube, type Fresh } from './lib/yt';
import { THEMES, THEME_KEYS, type ThemeKey } from './lib/themes';
import { MOODS } from './lib/moods';
import { ScanQR, PasteCode } from './components/ScanQR';
import { shareText } from './lib/share';

const isIOSApp = () => !!(window as unknown as { echo?: { ios?: boolean } }).echo?.ios;
const day = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

// ---------- Réglages ----------
export function Settings() {
  const backupAt = useStore((s) => s.backupAt); const radio = useStore((s) => s.radio); const carAuto = useStore((s) => s.carAuto);
  const file = useRef<HTMLInputElement>(null);
  const [qr, setQr] = useState<string[] | null>(null);
  const [scan, setScan] = useState(false);
  const dataSaver = useStore((s) => s.dataSaver); const light = useStore((s) => s.light); const notify = useStore((s) => s.notify);
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!qr) return;
    import('qrcode').then((Q) => Promise.all(syncChunks().map((u) => Q.toString(u, { type: 'svg', margin: 1, errorCorrectionLevel: 'L', color: { dark: '#17151a', light: '#ffffff' } }))))
      .then((svgs) => { if (qr.length === 0) setQr(svgs); }).catch(() => toast('QR code impossible à créer.'));
  }, [qr]);
  return <div className="view settings">
    <h1 className="title serif">Réglages</h1>
    <SetToc />

    <ThemePicker />

    <section className="card glass set">
      <h2>Sauvegarde</h2>
      <p className="soft">Favoris, playlists, historique et stats, dans un fichier à garder (Fichiers, iCloud Drive). {backupAt ? `Dernière : ${day(backupAt)}.` : 'Jamais faite.'}</p>
      <div className="row">
        <button className="btn" onClick={backupNow}><Icon n="down" size={18} />Sauvegarder</button>
        <button className="btn ghost" onClick={() => file.current?.click()}><Icon n="refresh" size={18} />Restaurer</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
          try { const r = await importFile(f); toast(`Restauré : ${r.favs} favoris et ${r.lists} playlists ajoutés.`); } catch { toast('Ce fichier n’est pas une sauvegarde Écho.'); }
        }} />
      </div>
    </section>

    <section className="card glass set">
      <h2>Synchroniser</h2>
      <p className="soft">Favoris et playlists créées passent d’un appareil à l’autre avec un code, sans compte.</p>
      {!qr ? <div className="row">
          <button className="btn ghost" onClick={() => { setQr([]); setK(0); }}><Icon n="phone" size={18} />Afficher mon code</button>
          {isPCApp() && <button className="btn ghost" onClick={() => setScan(true)}><Icon n="search" size={18} />Scanner avec la webcam</button>}
          {isIOSApp() && <button className="btn ghost" onClick={() => shareText(syncChunks().join('\n'))}><Icon n="share" size={18} />Envoyer mon code</button>}
        </div>
        : qr.length === 0 ? <p className="soft">Création du code…</p>
        : <div className="qr-box">
          <div className="qrimg sync-qr" dangerouslySetInnerHTML={{ __html: qr[k] }} />
          {qr.length > 1 && <div className="row center"><button className="btn ghost sm" disabled={k === 0} onClick={() => setK(k - 1)}>Précédent</button><b>Code {k + 1} sur {qr.length}</b><button className="btn ghost sm" disabled={k === qr.length - 1} onClick={() => setK(k + 1)}>Suivant</button></div>}
          <p className="soft small">{isIOSApp() ? 'Sur le PC : Réglages → « Scanner avec la webcam », puis montre ce code.' : 'Sur l’iPhone : vise ce code avec l’appareil photo, puis touche « Ouvrir dans Echo ».'}{qr.length > 1 ? ' Un code à la fois.' : ''}</p>
          <button className="btn ghost sm" onClick={() => setQr(null)}>Fermer le code</button>
        </div>}
      <details className="more-sync"><summary className="soft small">Autres façons</summary>
        <p className="soft small">{isIOSApp() ? '« Envoyer mon code » le partage par message ou mail : sur le PC, clique sur le lien reçu (ou colle-le ci-dessous).' : 'Sur l’iPhone, « Envoyer mon code » te l’envoie par message ou mail : clique dessus ici, ou colle-le ci-dessous.'}</p>
        <PasteCode />
      </details>
      {scan && <ScanQR onClose={() => setScan(false)} />}
    </section>

    <section className="card glass set">
      <h2>Lecture</h2>
      <label className="switch-row"><input type="checkbox" checked={radio} onChange={(e) => setState({ radio: e.target.checked })} />
        <span><b>Lecture continue</b><small className="soft">À la fin de la file, des sons proches s’enchaînent : choisis d’après le son en cours, tes derniers sons et tes artistes préférés, sans doublons ni versions live.</small></span></label>
      <DislikedList />
      <label className="switch-row"><input type="checkbox" checked={dataSaver} onChange={(e) => setState({ dataSaver: e.target.checked })} />
        <span><b>Économie de données</b><small className="soft">{isIOSApp() ? 'En 4G/5G : qualité plus légère et pochettes plus petites. En Wi-Fi, rien ne change.' : 'Qualité plus légère et pochettes plus petites.'}</small></span></label>
    </section>

    {isPCApp() && <section className="card glass set">
      <h2>Sur le PC</h2>
      <label className="switch-row"><input type="checkbox" checked={notify} onChange={(e) => setState({ notify: e.target.checked })} />
        <span><b>Notification à chaque son</b><small className="soft">Une petite bulle avec le titre et la pochette, quand Écho n’est pas au premier plan.</small></span></label>
      <label className="switch-row"><input type="checkbox" checked={light} onChange={(e) => setState({ light: e.target.checked })} />
        <span><b>Mode léger</b><small className="soft">Pour un PC lent ou sur batterie : pas de préchargement du son suivant, ni flous, ni animations.</small></span></label>
      <button className="btn ghost" onClick={() => pc()?.mini?.()}><Icon n="mini" size={18} />Ouvrir le mini-lecteur</button>
      <MemLine />
      <p className="soft small" style={{ marginTop: 12 }}>App PC version {pc()?.version || '?'} · elle se met à jour toute seule.</p>
    </section>}

    {!(window as unknown as { echo?: unknown }).echo && <section className="card glass set">
      <h2>Les applis Écho</h2>
      <p className="soft">Recherche dans tout YouTube, mini-lecteur, notifications et lecture en arrière-plan.</p>
      <div className="row">
        <a className="btn ghost" href="https://github.com/EvanPao/EvanPao.github.io/releases/latest/download/Echo-Windows-portable.exe"><Icon n="down" size={18} />App PC (Windows)</a>
        <a className="btn ghost" href="/iphone.html"><Icon n="phone" size={18} />App iPhone</a>
      </div>
    </section>}

    {!isIOSApp() && <section className="card glass set">
      <h2>Raccourcis clavier</h2>
      <div className="kbd-list">
        <kbd>Espace</kbd><span>Lecture / pause</span>
        <kbd>Ctrl + →</kbd><span>Son suivant</span>
        <kbd>Ctrl + ←</kbd><span>Son précédent</span>
        <kbd>→ / ←</kbd><span>Avancer / reculer de 5 secondes</span>
        <kbd>/</kbd><span>Rechercher</span>
        <kbd>L</kbd><span>Ajouter / retirer des favoris</span>
        {isPCApp() && <><kbd>Ctrl + M</kbd><span>Mini-lecteur</span>
        <kbd>Touches multimédia</kbd><span>Lecture, suivant, précédent (même Écho réduit)</span></>}
      </div>
    </section>}

    <section className="card glass set">
      <h2>Mode voiture</h2>
      {isIOSApp() && <label className="switch-row"><input type="checkbox" checked={carAuto} onChange={(e) => setState({ carAuto: e.target.checked })} />
        <span><b>Automatique avec CarPlay</b><small className="soft">Gros boutons dès que l’iPhone est en CarPlay.</small></span></label>}
      <button className="btn ghost" onClick={() => go({ name: 'car' })}><Icon n="car" size={18} />Ouvrir le mode voiture</button>
    </section>

    <section className="card glass set">
      <h2>Mes stats</h2>
      <button className="btn ghost" onClick={() => go({ name: 'stats' })}><Icon n="chart" size={18} />Voir mes stats</button>
    </section>
  </div>;
}

type PC = { pc?: boolean; mini?: () => void; version?: string };
const pc = () => (window as unknown as { echo?: PC }).echo;
const isPCApp = () => !!pc()?.pc;

// ---------- Thèmes ----------
function ThemePicker() {
  const pal = useStore((s) => s.palette) as ThemeKey; const curId = useStore((s) => s.queue[s.index]);
  const tpref = useStore((s) => s.theme);
  const night = tpref === 'night' || (tpref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const moods = Object.values(MOODS);
  return <section className="card glass set">
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><h2 style={{ margin: 0 }}>Thème</h2><ThemeToggle /></div>
    <p className="soft" style={{ marginTop: 0 }}>Le style d’Écho : couleurs du fond, des vinyles et des boutons.</p>
    <div className="themes">{THEME_KEYS.map((k) => {
      const t = THEMES[k];
      const label = t.a ? `conic-gradient(from 210deg, ${t.a}, ${t.b}, ${t.a})` : k === 'ambiance' ? `conic-gradient(${moods.map((m) => m.a).join(', ')}, ${moods[0].a})` : undefined;
      const bg = t.a ? (night ? t.night : t.paper) : undefined;
      return <button key={k} className={'theme-card' + (pal === k ? ' on' : '')} onClick={() => setState({ palette: k })} aria-pressed={pal === k}
        style={{ background: bg ? `radial-gradient(120% 90% at 20% 0%, color-mix(in srgb, ${t.a} 26%, transparent), transparent 60%), ${bg}` : undefined, color: bg ? (night ? '#f5f2ee' : '#17151a') : undefined }}>
        <span className="theme-disc">
          <span className="theme-label" style={{ background: label }}>{k === 'pochette' && curId ? <Thumb id={curId} w={44} radius={22} /> : null}</span>
        </span>
        <b>{t.name}</b><small>{t.line}</small>
      </button>;
    })}</div>
    <AppIconPicker />
  </section>;
}

// Icône de l'app sur l'écran d'accueil de l'iPhone (app 1.7 et plus)
// Ordinateur : sommaire des réglages (clic = va à la rubrique)
function SetToc() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => { setItems([...document.querySelectorAll('.view.settings section h2')].map((h) => h.textContent || '').filter(Boolean)); }, []);
  const jump = (t: string) => { const h = [...document.querySelectorAll('.view.settings section h2')].find((x) => x.textContent === t); h?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  return <nav className="set-toc desk-only" aria-label="Rubriques">{items.map((t) => <button key={t} className="chip plain" onClick={() => jump(t)}>{t}</button>)}</nav>;
}
const ICONS = [{ k: '', f: 'classique', l: 'Violet' }, { k: 'AppIcon-Clair', f: 'clair', l: 'Clair' }, { k: 'AppIcon-Braise', f: 'braise', l: 'Braise' }];
function AppIconPicker() {
  const echo = (window as unknown as { echo?: { icons?: boolean; setIcon?: (n: string) => void } }).echo;
  const [cur, setCur] = useState(() => { try { return localStorage.getItem('echo:v1:icon') || ''; } catch { return ''; } });
  if (!echo?.icons) return null;
  return <>
    <h3 className="set-sub">Icône de l’app</h3>
    <div className="app-icons">{ICONS.map((i) => <button key={i.f} className={'app-icon' + (cur === i.k ? ' on' : '')} aria-pressed={cur === i.k}
      onClick={() => { echo.setIcon?.(i.k); setCur(i.k); try { localStorage.setItem('echo:v1:icon', i.k); } catch { /* */ } }}>
      <img src={`/icons/alt/${i.f}.png`} alt="" /><small>{i.l}</small></button>)}</div>
  </>;
}

// ---------- Stats ----------
type Period = 'week' | 'month' | 'all';
const PERIODS: { k: Period; l: string; ms: number }[] = [{ k: 'week', l: '7 jours', ms: 7 * 864e5 }, { k: 'month', l: '30 jours', ms: 30 * 864e5 }, { k: 'all', l: 'Depuis le début', ms: Infinity }];

export function useStats(period: Period) {
  const log = useStore((s) => s.log);
  return useMemo(() => {
    const from = Date.now() - PERIODS.find((p) => p.k === period)!.ms;
    const rows = log.filter((l) => l.t >= from && l.s >= 20); // écouté au moins 20 s
    const secs = rows.reduce((a, l) => a + l.s, 0);
    const songs = new Map<string, number>(); const artists = new Map<string, { n: number; s: number; id: string }>();
    for (const l of rows) {
      songs.set(l.i, (songs.get(l.i) || 0) + 1);
      const t = trackById(l.i); const a = t ? pretty(t).artist : '';
      if (a) { const x = artists.get(a) || { n: 0, s: 0, id: l.i }; x.n++; x.s += l.s; artists.set(a, x); }
    }
    const topSongs = [...songs].sort((a, b) => b[1] - a[1]).slice(0, 10);
    const topArtists = [...artists].sort((a, b) => b[1].s - a[1].s).slice(0, 5);
    return { minutes: Math.round(secs / 60), plays: rows.length, distinct: songs.size, topSongs, topArtists };
  }, [log, period]);
}

// ordinateur : minutes d'écoute des 14 derniers jours
function DayBars() {
  const log = useStore((s) => s.log);
  const days = useMemo(() => {
    const out: { k: string; l: string; n: number; m: number; today: boolean }[] = []; const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    for (let i = 13; i >= 0; i--) { const d = new Date(d0.getTime() - i * 864e5); out.push({ k: d.toDateString(), l: d.toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 2) + ' ', n: d.getDate(), m: 0, today: i === 0 }); }
    const at = new Map(out.map((o) => [o.k, o])); const from = d0.getTime() - 13 * 864e5;
    for (const l of log) { if (l.t < from) continue; const o = at.get(new Date(l.t).toDateString()); if (o) o.m += l.s / 60; }
    return out;
  }, [log]);
  const max = Math.max(1, ...days.map((d) => d.m));
  if (!days.some((d) => d.m >= 1)) return null;
  return <div className="card glass daybars">
    <div className="db-head"><b>Ces 14 derniers jours</b><span className="soft small">{Math.round(days.reduce((n, d) => n + d.m, 0))} min au total</span></div>
    <div className="db-bars">{days.map((d) => <div key={d.k} className={'db-col' + (d.today ? ' today' : '')} title={`${Math.round(d.m)} min`}>
      <span className="db-val">{d.m >= 1 ? Math.round(d.m) : ''}</span><i style={{ height: Math.max(3, (d.m / max) * 100) + '%' }} /><small><span className="db-wd">{d.l}</span>{d.n}</small></div>)}</div>
  </div>;
}

export function Stats() {
  const [period, setPeriod] = useState<Period>('month');
  const st = useStats(period); const curId = useStore((s) => s.queue[s.index]);
  const ids = st.topSongs.map(([id]) => id);
  return <div className="view stats">
    <div className="kicker">Écho</div>
    <h1 className="title serif">Mes stats</h1>
    <div className="row" style={{ gap: 8, marginBottom: 14 }}><button className="btn ghost" onClick={() => go({ name: 'recap' })}>✦ Bilan du mois</button><button className="btn ghost" onClick={() => go({ name: 'history' })}><Icon n="clock" size={17} />Historique</button></div>
    <div className="seg">{PERIODS.map((p) => <button key={p.k} className={period === p.k ? 'on' : ''} onClick={() => setPeriod(p.k)}>{p.l}</button>)}</div>
    {st.plays === 0 ? <Empty title="Pas encore de stats">Écoute quelques sons : tes stats apparaîtront ici.</Empty> : <>
      <div className="stat-tiles">
        <div className="card glass"><b className="serif">{st.minutes >= 120 ? `${Math.round(st.minutes / 6) / 10} h` : `${st.minutes} min`}</b><small className="soft">d’écoute</small></div>
        <div className="card glass"><b className="serif">{st.plays}</b><small className="soft">écoutes</small></div>
        <div className="card glass"><b className="serif">{st.distinct}</b><small className="soft">sons différents</small></div>
      </div>
      <DayBars />
      <div className="sec-head"><h2>Artistes les plus écoutés</h2></div>
      <div className="artists">{st.topArtists.map(([a, x], i) => <button key={a} className="artist-card" onClick={() => go({ name: 'artist', artist: a })}>
        <span className="rank serif">{i + 1}</span><Thumb id={x.id} w={64} radius={32} /><span className="tt"><b>{a}</b><small className="soft">{Math.max(1, Math.round(x.s / 60))} min · {x.n} écoute{x.n > 1 ? 's' : ''}</small>
          <span className="share desk-only"><i style={{ width: Math.max(4, (x.s / Math.max(1, st.topArtists[0][1].s)) * 100) + '%' }} /></span></span>
      </button>)}</div>
      <div className="sec-head"><h2>Sons les plus écoutés</h2>{ids.length > 0 && <button className="linkbtn" onClick={() => playList(ids, undefined, { kind: 'track', title: 'Mes sons les plus écoutés' }, false)}>Tout lire</button>}</div>
      <div className="list table">{st.topSongs.map(([id, n], i) => <TrackRow key={id} id={id} num={i + 1} current={id === curId} onPlay={() => playList(ids, id, { kind: 'track', title: 'Mes sons les plus écoutés' })}
        extra={<span className="soft small" style={{ whiteSpace: 'nowrap' }}>{n}×</span>} />)}</div>
    </>}
    <p className="soft small" style={{ marginTop: 24 }}>Compté à partir du 3 décembre 2026 (les écoutes d’avant ne sont pas connues). Un son compte s’il est écouté au moins 20 secondes.</p>
  </div>;
}

export function StatsCard() {
  const st = useStats('week');
  if (st.plays < 3) return null;
  const top = st.topArtists[0];
  return <button className="card glass stats-card" onClick={() => go({ name: 'stats' })}>
    <Icon n="chart" size={22} />
    <span><b>Cette semaine : {st.minutes >= 120 ? `${Math.round(st.minutes / 6) / 10} h` : `${st.minutes} min`} de musique</b>
      <small className="soft">{top ? `Ton artiste n°1 : ${top[0]}` : `${st.plays} écoutes`} · voir mes stats</small></span>
  </button>;
}

// ---------- Page artiste ----------
export function ArtistView({ artist }: { artist: string }) {
  const playlists = useStore((s) => s.playlists), mine = useStore((s) => s.mine), extra = useStore((s) => s.extra), discover = useStore((s) => s.discover);
  const curId = useStore((s) => s.queue[s.index]);
  const [web, setWeb] = useState<string[] | null>(null);
  const key = fold(artist);
  const local = useMemo(() => {
    const seen = new Set<string>(); const out: string[] = [];
    const all: Track[] = [...mine.flatMap((p) => p.tracks), ...playlists.flatMap((p) => p.tracks), ...discover.flatMap((p) => p.tracks), ...Object.values(extra)];
    for (const t of all) if (!seen.has(t.id) && !t.unavailable && (fold(channelName(t.author)) === key || fold(pretty(t).artist).split(/,|&| x | et /).some((x) => x.trim() === key))) { seen.add(t.id); out.push(t.id); }
    return out;
  }, [playlists, mine, extra, discover, key]);
  useEffect(() => {
    if (!canSearchYouTube()) { setWeb([]); return; }
    let off = false;
    searchYouTube(artist).then((r) => {
      if (off) return;
      setState((s) => ({ web: { ...s.web, ...Object.fromEntries(r.tracks.map((t) => [t.id, t])) } }));
      // d'abord les vidéos de l'artiste lui-même
      const mineFirst = [...r.tracks].sort((a, b) => +(fold(channelName(b.author)).includes(key)) - +(fold(channelName(a.author)).includes(key)));
      setWeb(mineFirst.map((t) => t.id).filter((id) => !local.includes(id)));
    }).catch(() => { if (!off) setWeb([]); });
    return () => { off = true; };
  }, [artist]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = [...local, ...(web || [])];
  const src = { kind: 'artist' as const, title: artist };
  const cover = all[0];
  return <div className="view">
    <div className="artist-head">
      {cover ? <Thumb id={cover} q="hqdefault" w={150} radius={75} /> : <div className="thumb ph" style={{ width: 150, height: 150, borderRadius: 75 }} />}
      <div>
        <div className="kicker">Artiste</div>
        <h1 className="title serif">{artist}</h1>
        <div className="row">
          <button className="btn" disabled={!all.length} onClick={() => playList(all, undefined, src, false)}><Icon n="play" size={18} />Lire</button>
          <button className="btn ghost" disabled={!all.length} onClick={() => playList(all, undefined, src, true)}><Icon n="shuffle" size={18} />Aléatoire</button>
        </div>
      </div>
    </div>
    {local.length > 0 && <><div className="sec-head"><h2>Dans ta musique</h2></div>
      <div className="list">{local.map((id) => <TrackRow key={id} id={id} current={id === curId} onPlay={() => playList(all, id, src)} />)}</div></>}
    {canSearchYouTube() && <><div className="sec-head"><h2>Sur YouTube</h2>{web === null && <span className="soft small">Recherche…</span>}</div>
      <div className="list">{(web || []).map((id) => <TrackRow key={id} id={id} current={id === curId} onPlay={() => playList(all, id, src)} />)}</div></>}
    {!all.length && web !== null && <Empty title="Rien trouvé">{canSearchYouTube() ? 'Aucun son trouvé pour cet artiste.' : 'La recherche dans tout YouTube est dans l’app iPhone et l’app PC.'}</Empty>}
  </div>;
}

// ---------- Mode voiture ----------
export function CarView() {
  const id = useStore((s) => s.queue[s.index]); const playing = useStore((s) => s.playing); const source = useStore((s) => s.source);
  const t = id ? trackById(id) : undefined;
  useEffect(() => { // écran allumé tant que le mode voiture est ouvert (si possible)
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const get = () => nav.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    get(); const v = () => { if (!document.hidden) get(); };
    document.addEventListener('visibilitychange', v);
    return () => { document.removeEventListener('visibilitychange', v); lock?.release().catch(() => {}); };
  }, []);
  const fav = getState().favorites;
  return <div className="carview">
    <div className="car-top">
      <span className="kicker"><Icon n="car" size={16} /> Mode voiture{source ? ` · ${source.title}` : ''}</span>
      <button className="btn ghost sm" onClick={() => closePlayer()}>Quitter</button>
    </div>
    <div className="car-now">
      {id ? <Thumb id={id} q="hqdefault" radius={24} /> : <div className="thumb ph" />}
      <div className="car-title serif">{t ? pretty(t).song : 'Rien en lecture'}</div>
      <div className="car-artist">{t ? pretty(t).artist : 'Lance tes favoris pour commencer'}</div>
      <Progress />
    </div>
    <div className="car-ctrl">
      <button onClick={prev} aria-label="Précédent"><Icon n="prev" size={54} /></button>
      <button className="main" onClick={() => (id ? toggle() : fav.length && playList(fav, undefined, { kind: 'favorites', title: 'Favoris' }, true))} aria-label={playing ? 'Pause' : 'Lecture'}><Icon n={playing ? 'pause' : 'play'} size={64} /></button>
      <button onClick={() => next()} aria-label="Suivant"><Icon n="next" size={54} /></button>
    </div>
  </div>;
}

// ---------- Nouveautés (zone Découvrir) ----------
const NEW_KEY = 'echo:v1:fresh';
export function NewReleases() {
  const log = useStore((s) => s.log); const history = useStore((s) => s.history);
  const curId = useStore((s) => s.queue[s.index]);
  const [items, setItems] = useState<Fresh[] | null>(null);
  const artists = useMemo(() => {
    const count = new Map<string, number>();
    for (const l of log.slice(-1500)) { const t = trackById(l.i); const a = t ? pretty(t).artist.split(/,|&/)[0].trim() : ''; if (a) count.set(a, (count.get(a) || 0) + l.s + 30); }
    for (const id of history) { const t = trackById(id); const a = t ? pretty(t).artist.split(/,|&/)[0].trim() : ''; if (a) count.set(a, (count.get(a) || 0) + 60); }
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([a]) => a);
  }, [log, history]);
  useEffect(() => {
    if (!canSearchYouTube() || !artists.length) { setItems([]); return; }
    const sig = artists.join('|');
    try { const c = JSON.parse(localStorage.getItem(NEW_KEY) || 'null'); if (c && c.sig === sig && Date.now() - c.at < 6 * 3600e3) { setItems(c.items); return; } } catch { /* */ }
    let off = false;
    (async () => {
      const all: Fresh[] = [];
      for (const a of artists) { try { all.push(...(await latestFrom(a)).slice(0, 3)); } catch { /* */ } if (off) return; }
      const seen = new Set<string>(); const uniq = all.filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((x, y) => x.days - y.days).slice(0, 15);
      setItems(uniq);
      try { localStorage.setItem(NEW_KEY, JSON.stringify({ sig, at: Date.now(), items: uniq })); } catch { /* */ }
    })();
    return () => { off = true; };
  }, [artists]);
  useEffect(() => { if (items?.length) setState((s) => ({ web: { ...s.web, ...Object.fromEntries(items.map((t) => [t.id, { id: t.id, title: t.title, author: t.author }])) } })); }, [items]);
  if (!canSearchYouTube() || !artists.length) return null;
  const ids = (items || []).map((x) => x.id);
  return <>
    <div className="sec-head"><h2>Nouveautés de tes artistes</h2>{items === null ? <span className="soft small">Recherche…</span> : ids.length > 0 && <button className="linkbtn" onClick={() => playList(ids, undefined, { kind: 'track', title: 'Nouveautés de tes artistes' }, false)}>Tout lire</button>}</div>
    {items && !items.length && <p className="soft small">Rien de nouveau ces deux derniers mois chez tes artistes préférés.</p>}
    <div className="list">{(items || []).map((x) => <TrackRow key={x.id} id={x.id} current={x.id === curId} onPlay={() => playList(ids, x.id, { kind: 'track', title: 'Nouveautés de tes artistes' })}
      extra={<span className="soft small" style={{ whiteSpace: 'nowrap' }}>{x.ago.replace(/^il y a /, '')}</span>} />)}</div>
  </>;
}

// sons « je n'aime pas » : liste pour revenir en arrière
function DislikedList() {
  const d = useStore((s) => s.disliked); const [open, setOpen] = useState(false);
  const ids = Object.keys(d).sort((a, b) => d[b] - d[a]);
  return <div className="disliked-set">
    <button className="btn ghost sm" onClick={() => setOpen(!open)} disabled={!ids.length}><Icon n="thumbDown" size={16} />Sons que tu n’aimes pas ({ids.length})</button>
    {!ids.length && <small className="soft" style={{ display: 'block', marginTop: 6 }}>Bouton 👎 à côté du cœur, ou menu ⋯ d’un son : il n’est plus proposé et il est sauté quand la musique s’enchaîne.</small>}
    {open && ids.length > 0 && <div className="list" style={{ marginTop: 8 }}>{ids.map((id) => { const t = trackById(id); return <div key={id} className="track">
      <span className="track-main" style={{ cursor: 'default' }}><Thumb id={id} w={44} /><span className="tt"><b>{t ? pretty(t).song : 'Son'}</b><small>{t ? pretty(t).artist : ''}</small></span></span>
      <button className="btn ghost sm" onClick={() => toggleDislike(id)}>Retirer</button></div>; })}</div>}
  </div>;
}

// mémoire utilisée par l'app PC (relevée toutes les 5 s tant que les réglages sont ouverts)
function MemLine() {
  const [mb, setMb] = useState(0);
  useEffect(() => {
    const m = (window as unknown as { echo?: { mem?: () => Promise<number> } }).echo?.mem; if (!m) return;
    const f = () => m().then(setMb).catch(() => {}); f(); const t = setInterval(f, 5000); return () => clearInterval(t);
  }, []);
  if (!mb) return null;
  return <p className="soft small" style={{ marginTop: 12 }}>Mémoire utilisée par Écho en ce moment : <b>{mb} Mo</b></p>;
}

// ---------- Ajouter plusieurs sons à une playlist ----------
export function AddAllMenu({ ids, label = 'Tout ajouter à une playlist', icon }: { ids: string[]; label?: string; icon?: boolean }) {
  const mine = useStore((s) => s.mine);
  const [open, setOpen] = useState(false); const [name, setName] = useState('');
  if (!ids.length) return null;
  return <div className="menu-wrap" style={{ display: 'inline-block' }}>
    {icon ? <button className="btn ghost del-btn" onClick={() => setOpen(!open)} aria-label={label} title={label}><Icon n="plus" size={18} /></button>
      : <button className="btn ghost sm" onClick={() => setOpen(!open)}><Icon n="plus" size={16} />{label}</button>}
    {open && <div className="menu glass" style={{ left: 0, right: 'auto' }} role="menu">
      {icon && <div className="menu-title">{label}</div>}
      {mine.map((p) => <button key={p.id} role="menuitem" onClick={() => { addManyToMine(p.id, ids); setOpen(false); }}><Icon n="disc" size={18} />{p.title}</button>)}
      <form className="menu-new" onSubmit={(e) => { e.preventDefault(); addManyToMine(null, ids, name); setOpen(false); setName(''); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle playlist…" aria-label="Nom de la nouvelle playlist" />
        <button className="iconbtn sm" type="submit" aria-label="Créer"><Icon n="plus" size={18} /></button>
      </form>
    </div>}
  </div>;
}
