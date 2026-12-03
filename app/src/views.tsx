import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { thumbColor } from './lib/color';
import { Icon } from './components/Icons';
import { Controls, Empty, MoodChip, NowInfo, Progress, Thumb, TrackRow, Viz, Vinyl, moodVars } from './components/ui';
import { LyricsPanel, QueuePanel, Tabs } from './components/Panels';
import { PlayerSlot } from './components/PlayerHost';
import { closePlayer, getState, go, isBlocked, moodOf, playlistMood, setState, toast, trackById, useStore, type Playlist, type Track } from './lib/store';
import { canSearchYouTube, searchYouTube } from './lib/yt';
import { AddAllMenu, NewReleases, StatsCard } from './views2';
import { backupNow } from './lib/data';
import { MOODS, MOOD_SOUL, dominantMood, tasteFrom, type Mood, type Taste } from './lib/moods';
import { fold, pretty } from './lib/clean';
import { addLink, addSearch, moveInMine, createMine, prewarm, deleteMine, playList, removeFromMine, removeLink, renameMine } from './lib/player';
import { requestScan } from './scan';
import { morph } from './lib/feel';
import { Sortable } from './components/Sortable';
import { sharePlaylist } from './lib/share';
import { DailyMix, RecapCard } from './views3';
import { wakeHint, wakeLockSupported } from './lib/wake';

function greeting() {
  const h = new Date().getHours();
  return (h >= 18 || h < 5 ? 'Bonsoir' : 'Bonjour') + ' Evan';
}
// Petite phrase sous « Bonjour Evan », tirée au hasard à chaque ouverture (*mot* = mis en couleur)
const HELLOS = [
  'On monte le *son* ?', 'La vie est plus belle en *musique*.', 'Prêt pour une bonne *vibe* ?', 'Un son et ça repart.',
  'Les écouteurs sont *chauds*.', 'Le volume, c’est toi qui *décides*.', 'Aujourd’hui, on écoute *fort*.', 'Quel son pour la *route* ?',
  'La playlist est prête, *et toi* ?', 'Une pépite t’attend *quelque part*.', 'Pas de pub, que du *son*.', 'Ça mérite un *repeat*.',
  'Laisse la musique *parler*.', 'Un refrain dans la tête ? *Normal*.', 'Basses à fond, soucis à *zéro*.', 'Encore un son, *promis*.',
  'Ta bande-son du jour *t’attend*.', 'Mets ça et *oublie tout*.', 'Ici, chaque son a sa *place*.', 'Le bon son au bon *moment*.',
  'Ça va être une bonne *journée*.', 'Appuie sur play, *le reste suit*.', 'Le prochain tube, *c’est maintenant*.',
];
const MOOD_HELLO = (m: Mood) => `${moment()}, ça sonne *${MOODS[m].word}*.`;
let helloNow = '';  // une phrase par ouverture de l'app
function pickHello(m: Mood) {
  if (helloNow) return helloNow;
  helloNow = pick(m); return helloNow;
}
function pick(m: Mood) {
  const r = Math.random();
  if (r < 0.12) return MOOD_HELLO(m);
  if (r < 0.5) { const l = MOOD_SOUL[m].lines; return l[Math.floor(Math.random() * l.length)]; }
  let i = Math.floor(Math.random() * HELLOS.length);
  try { const last = +(sessionStorage.getItem('echo:hello') ?? -1); if (i === last) i = (i + 1) % HELLOS.length; sessionStorage.setItem('echo:hello', String(i)); } catch { /* */ }
  return HELLOS[i];
}
// Badge d'ambiance : le style du moment (son en cours, ou ce que tu écoutes le plus).
function MoodBadge({ mood, live, taste }: { mood: Mood; live: boolean; taste: Taste }) {
  const sub = live ? 'suit le son en cours'
    : taste && taste.mood === mood ? `${taste.share} % de tes écoutes${taste.recent ? ' cette semaine' : ''}` : 'ton style du moment';
  return <div className={'mood-badge mb-' + mood}><span className="mb-eq" aria-hidden><i /><i /><i /><i /></span>
    <span className="mb-name">{MOOD_SOUL[mood].title}</span><span className="mb-sub">{sub}</span></div>;
}
const accent = (t: string) => t.split(/\*(.+?)\*/).map((x, i) => (i % 2 ? <i key={i} className="accent">{x}</i> : x));

function moment() { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'Ce soir' : h < 12 ? 'Ce matin' : 'Cet après-midi'; }
const dateLabel = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase()) + ' · ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export const coverOf = (p: Playlist) => (p.tracks.find((t) => !isBlocked(t.id) && !t.unavailable) || p.tracks[0])?.id;
export const playPlaylist = (p: Playlist) => { if (p.tracks.length) playList(p.tracks.map((t) => t.id), undefined, { kind: 'playlist', id: p.id, title: p.title }, false); };
// ordinateur : le son est préparé dès que la souris s'arrête sur un bouton de lecture
const warm = (id?: string) => ({ onPointerEnter: (e: React.PointerEvent) => { if (id && e.pointerType === 'mouse') prewarm(id); }, onPointerLeave: () => prewarm(null) });
// ordinateur : bouton lecture qui apparaît au survol de la pochette
function HoverPlay({ p }: { p: Playlist }) {
  if (!p.tracks.length) return null;
  return <span className="hover-play" role="button" tabIndex={-1} aria-label={`Lire ${p.title}`} title="Lire" {...warm(coverOf(p))}
    onClick={(e) => { e.stopPropagation(); playPlaylist(p); }}><Icon n="play" size={22} /></span>;
}

// Bouton en deux temps (pas de fenêtre de confirmation : plus fiable dans les apps)
function ConfirmButton({ label, confirm, onConfirm, className }: { label: string; confirm: string; onConfirm: () => void; className: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button className={className + (armed ? ' danger' : '')} onClick={() => (armed ? onConfirm() : setArmed(true))}>{armed ? confirm : label}</button>;
}

// Corbeille d'une playlist créée dans Écho : un appui pour armer, un second pour supprimer
function DeleteMine({ p }: { p: Playlist }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button className={'btn ghost del-btn' + (armed ? ' on' : '')} aria-label={armed ? 'Confirmer la suppression' : 'Supprimer la playlist'}
    onClick={() => { if (!armed) { setArmed(true); return; } deleteMine(p.id); go({ name: 'playlists' }); toast(`Playlist « ${p.title} » supprimée.`); }}>
    <Icon n="trash" size={18} />{armed && 'Supprimer ?'}
  </button>;
}

function PlaylistCard({ p, w, sleeve }: { p: Playlist; w?: number; sleeve?: boolean }) {
  const m = playlistMood(p); const cover = coverOf(p);
  const live = useStore((s) => s.source?.id === p.id && s.playing); // le vinyle sort seulement pour la playlist en cours
  // accueil : le disque dépasse de sa pochette, comme un vinyle à moitié sorti ; il sort davantage et tourne pendant la lecture
  if (sleeve) return <button className={'pl sleeve' + (live ? ' live' : '')} style={{ ...moodVars(m), width: w }} onClick={() => go({ name: 'playlist', id: p.id })}>
    <div className="sleeve-zone"><Vinyl size={0} spin={live} />{cover ? <Thumb id={cover} q="hqdefault" /> : <div className="thumb ph" />}<HoverPlay p={p} /></div>
    <b className="serif">{p.title}</b>
    <small>{p.error === 'private' ? 'Privée ou introuvable' : `${p.tracks.length} titre${p.tracks.length > 1 ? 's' : ''}`}{live ? ' · en lecture' : ''}</small>
  </button>;
  return <button className={'pl' + (live ? ' live' : '')} style={{ ...moodVars(m), width: w }} onClick={() => go({ name: 'playlist', id: p.id })}>
    <div className="pl-zone">{live && <Vinyl size={0} spin />}{cover ? <Thumb id={cover} q="hqdefault" /> : <div className="thumb ph" />}<HoverPlay p={p} /></div>
    <b className="serif">{p.title}</b>
    <small>{p.error === 'private' ? 'Privée ou introuvable' : `${p.tracks.length} titre${p.tracks.length > 1 ? 's' : ''}`}{live ? ' · en lecture' : ''}</small>
  </button>;
}

// Rappel de sauvegarde (toutes les 2 semaines, s'il y a quelque chose à garder)
function BackupHint() {
  const at = useStore((s) => s.backupAt); const n = useStore((s) => s.favorites.length + s.mine.length);
  const [hide, setHide] = useState(false);
  if (hide || n < 3 || Date.now() - at < 14 * 864e5) return null;
  return <div className="note backup-hint">
    <span><b>Pense à sauvegarder</b> tes favoris et tes playlists : si Écho doit être réinstallé, tu les retrouves.</span>
    <span className="row"><button className="btn sm" onClick={() => { backupNow(); setHide(true); }}>Sauvegarder</button><button className="linkbtn" onClick={() => { setState({ backupAt: Date.now() - 7 * 864e5 }); setHide(true); }}>Plus tard</button></span>
  </div>;
}

export function Home() {
  const playlists = useStore((s) => s.playlists); const mine = useStore((s) => s.mine);
  const plays = useStore((s) => s.plays);
  const history = useStore((s) => s.history);
  // dernière playlist écoutée en premier (les autres gardent leur ordre)
  const ordered = useMemo(() => [...mine, ...playlists].map((p, i) => ({ p, i })).sort((a, b) => (plays[b.p.id] || 0) - (plays[a.p.id] || 0) || a.i - b.i).map((x) => x.p), [mine, playlists, plays]);
  const curId = useStore((s) => s.queue[s.index]);
  const log = useStore((s) => s.log);
  const taste = useMemo(() => tasteFrom(log, moodOf), [log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const mood = curId ? moodOf(curId) : taste?.mood || dominantMood(history.slice(0, 10).map((h) => moodOf(h)));
  const pal = useStore((s) => s.palette);
  const [hello, setHello] = useState(() => pickHello(mood));
  const [, tick] = useState(0); // « Bonjour » devient « Bonsoir » à 18 h, même app ouverte
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60e3); return () => clearInterval(t); }, []);
  useEffect(() => { // nouvelle phrase quand on revient dans l'app après quelques minutes
    let at = 0;
    const f = () => { if (document.hidden) { at = Date.now(); return; } if (at && Date.now() - at > 2 * 60e3) { helloNow = ''; setHello(pickHello(mood)); } };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, [mood]);
  return <div className="view home">
    <div className="kicker">{dateLabel()}</div>
    <h1 className="hello serif"><span className="hello-1">{greeting()}.</span><span className="hello-2">{accent(hello)}</span></h1>
    {(pal === 'ambiance' || pal === 'pochette') && <MoodBadge mood={mood} live={!!curId} taste={taste} />}
    <Resume />
    <DailyMix />
    <div className="sec-head sec-pl"><h2>Mes playlists</h2><button className="linkbtn" onClick={() => go({ name: 'playlists' })}>Gérer</button></div>
    {playlists.length ? <div className="pl-row">{ordered.map((p) => <PlaylistCard key={p.id} p={p} sleeve />)}</div>
      : <><div className="pl-row skel desk-only" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="pl"><div className="thumb ph" /><i /><i className="s" /></div>)}</div>
        <div className="phone-only"><Empty title="Chargement des playlists…">Première ouverture : Écho lit tes playlists avec le lecteur YouTube.</Empty></div></>}
    <SafariTip />
    <BackupHint />
    <RecapCard />
    <StatsCard />
    <TrendStrip />
    {history.length > 0 && <>
      <div className="sec-head"><h2>Récemment écoutés</h2><button className="linkbtn" onClick={() => go({ name: 'history' })}>Historique</button></div>
      <div className="grid2">{history.slice(0, 8).map((id) => <TrackRow key={id} id={id} onPlay={() => playList(getState().history.slice(0, 40), id, { kind: 'track', title: 'Récemment écoutés' })} />)}</div>
    </>}
  </div>;
}

// Ordinateur : « Reprendre » — les dernières playlists et les derniers sons, à relancer en un clic
function Resume() {
  const playlists = useStore((s) => s.playlists), mine = useStore((s) => s.mine), plays = useStore((s) => s.plays), history = useStore((s) => s.history);
  const curSrc = useStore((s) => s.source?.id); const curId = useStore((s) => s.queue[s.index]); const playing = useStore((s) => s.playing);
  const pls = [...mine, ...playlists].filter((p) => plays[p.id] && p.tracks.length).sort((a, b) => (plays[b.id] || 0) - (plays[a.id] || 0)).slice(0, 3);
  const tracks = history.filter((id) => trackById(id)).slice(0, 6 - pls.length);
  if (pls.length + tracks.length < 2) return null;
  return <div className="resume desk-only">
    {pls.map((p) => { const c = coverOf(p); const live = curSrc === p.id && playing; return <button key={p.id} className={'resume-tile' + (live ? ' live' : '')} onClick={() => go({ name: 'playlist', id: p.id })}>
      {c ? <Thumb id={c} w={64} radius={0} /> : <span className="thumb ph" style={{ width: 64 }} />}
      <span className="tt"><b>{p.title}</b><small>Playlist</small></span>
      <span className="resume-play" role="button" aria-label={`Lire ${p.title}`} {...warm(c)} onClick={(e) => { e.stopPropagation(); playPlaylist(p); }}><Icon n="play" size={18} /></span>
    </button>; })}
    {tracks.map((id) => { const t = trackById(id)!; const live = curId === id && playing; return <button key={id} className={'resume-tile' + (live ? ' live' : '')} {...warm(id)}
      onClick={() => playList(getState().history.slice(0, 40), id, { kind: 'track', title: 'Récemment écoutés' })}>
      <Thumb id={id} w={64} radius={0} />
      <span className="tt"><b>{pretty(t).song}</b><small>{pretty(t).artist}</small></span>
      <span className="resume-play"><Icon n="play" size={18} /></span>
    </button>; })}
  </div>;
}

export function Playlists() {
  const playlists = useStore((s) => s.playlists), links = useStore((s) => s.links), scanning = useStore((s) => s.scanning);
  const mine = useStore((s) => s.mine);
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  return <div className="view">
    <h1 className="title serif">Mes playlists</h1>
    <div className="sec-head"><h2>Créées dans Écho</h2></div>
    {mine.length > 0 && <div className="pl-row wrap">{mine.map((p) => <PlaylistCard key={p.id} p={p} />)}</div>}
    <form className="filter" onSubmit={(e) => { e.preventDefault(); const id = createMine(name); setName(''); go({ name: 'playlist', id }); }}>
      <Icon n="plus" size={18} /><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom d’une nouvelle playlist, puis Entrée" aria-label="Nouvelle playlist" />
    </form>
    <p className="soft small" style={{ margin: '-4px 4px 8px' }}>Pour y ranger un son : bouton ⋯ à côté du morceau → « Ajouter à une playlist ». Pour la renommer ou la supprimer : ouvre-la.</p>
    <div className="sec-head"><h2>Depuis YouTube</h2></div>
    <div className="pl-row wrap">{playlists.map((p) => <PlaylistCard key={p.id} p={p} />)}</div>
    {playlists.some((p) => p.error === 'private') && <div className="note">Une playlist n’a pas pu être lue : elle est sans doute <b>privée</b>. Sur YouTube, ouvre-la, puis « Modifier » (le crayon) → Visibilité → <b>Non répertoriée</b> ou <b>Publique</b>, puis appuie sur « Actualiser ».</div>}
    <div className="card glass manage">
      <h2>Ajouter une playlist YouTube</h2>
      <form onSubmit={(e) => { e.preventDefault(); const id = addLink(link); if (!id) { toast('Lien non reconnu. Colle un lien du type youtube.com/playlist?list=…'); return; } setLink(''); requestScan(id); }}>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtube.com/playlist?list=…" aria-label="Lien de la playlist" />
        <button className="btn" type="submit"><Icon n="plus" size={18} />Ajouter</button>
      </form>
      <div className="manage-list">
        {links.map((id) => { const p = playlists.find((x) => x.id === id); return <div key={id} className="manage-row">
          <span><b>{p?.title || id}</b><small className="soft">{p ? (p.scannedAt ? `Mise à jour le ${new Date(p.scannedAt).toLocaleDateString('fr-FR')}` : '') : 'en attente'}</small></span>
          <ConfirmButton className="linkbtn" label="Retirer" confirm="Retirer pour de bon ?" onConfirm={() => removeLink(id)} />
        </div>; })}
      </div>
      <button className="btn ghost" disabled={!!scanning} onClick={() => requestScan()}><Icon n="refresh" size={18} />{scanning ? `Mise à jour de « ${scanning.title} »…` : 'Actualiser toutes les playlists'}</button>
    </div>
  </div>;
}

export function PlaylistView({ id }: { id: string }) {
  const p = useStore((s) => s.mine.find((x) => x.id === id) || s.playlists.find((x) => x.id === id) || s.discover.find((x) => x.id === id));
  const isMine = id.startsWith('my-');
  const [edit, setEdit] = useState(false);
  const isChart = useStore((s) => s.discover.some((x) => x.id === id));
  const curId = useStore((s) => s.queue[s.index]);
  const srcId = useStore((s) => s.source?.id);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ k: 'title' | 'artist'; d: 1 | -1 } | null>(null);
  const [tint, setTint] = useState<string | null>(null);
  const cover0 = p ? coverOf(p) : undefined;
  useEffect(() => { setTint(null); if (cover0) thumbColor(cover0).then(setTint); }, [cover0]);
  if (!p) return <div className="view"><Empty title="Playlist introuvable" /></div>;
  if (isMine && !p.tracks.length) return <div className="view">
    <div className="kicker">Créée dans Écho</div>
    <h1 className="title serif">{p.title}</h1>
    <Empty title="Playlist vide">Cherche un son (onglet Recherche), puis bouton ⋯ → « Ajouter à une playlist ».</Empty>
    <div className="row center"><DeleteMine p={p} /></div>
  </div>;
  const m = playlistMood(p); const cover = coverOf(p);
  const found = q ? p.tracks.filter((t) => fold(t.title + ' ' + t.author).includes(fold(q))) : p.tracks;
  const key = (t: Track) => fold(sort?.k === 'artist' ? pretty(t).artist + ' ' + pretty(t).song : pretty(t).song);
  const shown = sort ? [...found].sort((a, b) => key(a).localeCompare(key(b)) * sort.d) : found;
  // liste triée : la lecture suit l'ordre affiché
  const ids = (sort ? shown : p.tracks).map((t) => t.id);
  const cycle = (k: 'title' | 'artist') => setSort((s) => (!s || s.k !== k ? { k, d: 1 } : s.d === 1 ? { k, d: -1 } : null));
  const arrow = (k: 'title' | 'artist') => (sort?.k === k ? (sort.d === 1 ? ' ▲' : ' ▼') : '');
  const src = { kind: 'playlist' as const, id: p.id, title: p.title };
  return <div className="view pl-view" style={{ ...moodVars(m), ...(tint ? { '--tint': tint } : {}) } as CSSProperties}>
    {cover && <div className="pl-hero-bg" aria-hidden="true"><Thumb id={cover} /></div>}
    <div className="pl-head">
      <div className={'pl-zone big' + (srcId === p.id ? ' live' : '')}>{srcId === p.id && <Vinyl size={0} spin />}{cover && <Thumb id={cover} q="hqdefault" />}</div>
      <div>
        <div className="kicker">{isChart ? 'Classement YouTube' : isMine ? 'Créée dans Écho' : 'Playlist'} · {p.tracks.length} titre{p.tracks.length > 1 ? 's' : ''}{m ? <> · <span className="pl-soul">{MOOD_SOUL[m].title}</span></> : null}</div>
        {edit ? <form onSubmit={(e) => { e.preventDefault(); renameMine(p.id, (e.currentTarget.elements.namedItem('n') as HTMLInputElement).value); setEdit(false); }}>
          <input name="n" className="title serif rename" defaultValue={p.title} autoFocus onBlur={(e) => { renameMine(p.id, e.target.value); setEdit(false); }} aria-label="Nom de la playlist" />
        </form> : <h1 className="title serif">{p.title}</h1>}
        <div className="actions">
          <button className="btn play-main" {...warm(cover)} onClick={() => playList(ids, undefined, src, false)}><Icon n="play" size={18} />Lire</button>
          <button className="btn ghost del-btn" onClick={() => playList(ids, undefined, src, true)} aria-label="Lecture aléatoire" title="Aléatoire"><Icon n="shuffle" size={18} /></button>
          {isMine ? <>
            <button className="btn ghost del-btn" onClick={() => setEdit(true)} aria-label="Renommer la playlist" title="Renommer"><Icon n="pencil" size={18} /></button>
            <button className="btn ghost del-btn" onClick={() => sharePlaylist(p, false)} aria-label="Partager" title="Partager"><Icon n="share" size={18} /></button>
            <DeleteMine p={p} />
          </> : <>
            <AddAllMenu ids={ids} icon label="Copier dans mes playlists" />
            <button className="btn ghost del-btn" onClick={() => sharePlaylist(p, !isChart)} aria-label="Partager" title="Partager"><Icon n="share" size={18} /></button>
            <a className="btn ghost del-btn" href={`https://www.youtube.com/playlist?list=${p.id}`} target="_blank" rel="noreferrer" aria-label="Ouvrir sur YouTube" title="Ouvrir sur YouTube"><Icon n="ext" size={18} /></a>
          </>}
        </div>
      </div>
    </div>
    <div className="filter"><Icon n="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Filtrer dans « ${p.title} »`} aria-label="Filtrer" /></div>
    <div className="list-head desk-only"><span className="h-main"><button className="h-num" onClick={() => setSort(null)} title="Ordre de la playlist">#</button>
      <button className={'h-title' + (sort?.k === 'title' ? ' on' : '')} onClick={() => cycle('title')} title="Trier par titre">Titre{arrow('title')}</button>
      <button className={'h-artist' + (sort?.k === 'artist' ? ' on' : '')} onClick={() => cycle('artist')} title="Trier par artiste">Artiste{arrow('artist')}</button></span><span className="h-end" /></div>
    {isMine && !q.trim() && !sort ? <div className="list table"><Sortable count={p.tracks.length} onMove={(a, b) => moveInMine(p.id, a, b)} row={(i, handle) => {
      const t = p.tracks[i];
      return <TrackRow key={t.id} id={t.id} num={i + 1} current={t.id === curId && srcId === p.id} onPlay={() => playList(ids, t.id, src)}
        extra={<><button className="iconbtn sm" onClick={() => removeFromMine(p.id, t.id)} aria-label="Retirer de la playlist" title="Retirer de la playlist">✕</button>{handle}</>} />;
    }} /></div>
    : <div className="list table">{shown.map((t) => <TrackRow key={t.id} id={t.id} num={p.tracks.indexOf(t) + 1} current={t.id === curId && srcId === p.id} onPlay={() => playList(ids, t.id, src)}
      extra={isMine ? <button className="iconbtn sm" onClick={() => removeFromMine(p.id, t.id)} aria-label="Retirer de la playlist" title="Retirer de la playlist">✕</button> : undefined} />)}</div>}
    {shown.length === 0 && <Empty title="Aucun résultat">Essaie un autre mot.</Empty>}
  </div>;
}

export function Favorites() {
  const favs = useStore((s) => s.favorites); const curId = useStore((s) => s.queue[s.index]);
  const src = { kind: 'favorites' as const, title: 'Favoris' };
  return <div className="view">
    <h1 className="title serif">Favoris</h1>
    {favs.length ? <>
      <div className="row" style={{ margin: '6px 0 18px' }}>
        <button className="btn" onClick={() => playList(favs, undefined, src, false)}><Icon n="play" size={18} />Lire</button>
        <button className="btn ghost" onClick={() => playList(favs, undefined, src, true)}><Icon n="shuffle" size={18} />Aléatoire</button>
      </div>
      <div className="list">{favs.map((id, i) => <TrackRow key={id} id={id} num={i + 1} current={id === curId} onPlay={() => playList(favs, id, src)} />)}</div>
    </> : <Empty title="Pas encore de favoris" action={{ label: 'Découvrir des sons', onClick: () => go({ name: 'discover' }) }}>Touche le cœur ♡ sur un morceau pour le retrouver ici.</Empty>}
  </div>;
}

export function Search({ q }: { q: string }) {
  const playlists = useStore((s) => s.playlists); const curId = useStore((s) => s.queue[s.index]);
  const mine = useStore((s) => s.mine);
  const web = canSearchYouTube();
  const [all, setAll] = useState(false);
  const res = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) return { tracks: [] as string[], pls: [] as Playlist[] };
    const seen = new Set<string>(); const tracks: string[] = [];
    for (const p of [...mine, ...playlists]) for (const t of p.tracks) {
      const h = fold(t.title + ' ' + t.author + ' ' + p.title + ' ' + MOODS[moodOf(t.id)].name);
      if (!seen.has(t.id) && words.every((w) => h.includes(w))) { seen.add(t.id); tracks.push(t.id); }
    }
    return { tracks, pls: [...mine, ...playlists].filter((p) => words.every((w) => fold(p.title).includes(w))) };
  }, [q, playlists, mine]);
  return <div className="view">
    <div className="search big">
      <Icon n="search" />
      <input autoFocus value={q} onChange={(e) => setState({ view: { name: 'search', q: e.target.value } })} placeholder={web ? 'Un titre, un artiste, un album…' : 'Titre, artiste, ambiance (ex. « rap », « jazz »)…'} aria-label="Rechercher" enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Enter') { addSearch(q); (e.target as HTMLInputElement).blur(); } }} />
    </div>
    {!web && <p className="soft small" style={{ margin: '8px 4px 18px' }}>La recherche porte sur tes playlists. La recherche dans tout YouTube est dans l’app iPhone et l’app PC.</p>}
    {res.pls.length > 0 && <div className="pl-row" style={{ marginTop: 14 }}>{res.pls.map((p) => <PlaylistCard key={p.id} p={p} />)}</div>}
    {q && res.tracks.length > 0 && <div className="sec-head"><h2>Dans mes playlists</h2>{web && res.tracks.length > 4 && <button className="linkbtn" onClick={() => setAll(!all)}>{all ? 'Réduire' : `Tout voir (${res.tracks.length})`}</button>}</div>}
    <div className="list">{res.tracks.slice(0, web && !all ? 4 : 200).map((id) => <TrackRow key={id} id={id} current={id === curId} onPlay={() => { addSearch(q); playList(res.tracks, id, { kind: 'search', title: `Recherche « ${q} »` }); }} />)}</div>
    {!q.trim() && <RecentSearches />}
    {!q.trim() && <MoodTiles />}
    {web ? <WebSearch q={q} /> : q && !res.tracks.length && <Empty title="Rien trouvé">Aucun morceau de tes playlists ne correspond.</Empty>}
  </div>;
}

// Recherche vide : une tuile par ambiance, qui lance une sélection de tes sons de ce style
function MoodTiles() {
  const playlists = useStore((s) => s.playlists); const mine = useStore((s) => s.mine); const discover = useStore((s) => s.discover);
  const byMood = useMemo(() => {
    const out = new Map<Mood, string[]>(); const seen = new Set<string>();
    for (const p of [...mine, ...playlists, ...discover]) for (const t of p.tracks) {
      if (seen.has(t.id) || t.unavailable || isBlocked(t.id)) continue; seen.add(t.id);
      const m = moodOf(t.id); out.set(m, [...(out.get(m) || []), t.id]);
    }
    return out;
  }, [playlists, mine, discover]);
  const web = canSearchYouTube();
  const play = async (m: Mood) => {
    const ids = byMood.get(m) || [];
    if (ids.length >= 5 || !web) { if (ids.length) playList(ids, undefined, { kind: 'search', title: MOOD_SOUL[m].title }, true); return; }
    try {
      const r = await searchYouTube(`${MOODS[m].name} hits`);
      setState((s) => ({ web: { ...s.web, ...Object.fromEntries(r.tracks.map((t) => [t.id, t])) } }));
      playList([...ids, ...r.tracks.map((t) => t.id)], undefined, { kind: 'search', title: MOOD_SOUL[m].title }, true);
    } catch { toast('Recherche indisponible pour le moment.'); }
  };
  return <>
    <div className="sec-head"><h2>Ambiances</h2></div>
    <div className="mood-tiles">{(Object.keys(MOODS) as Mood[]).map((m) => {
      const n = byMood.get(m)?.length || 0;
      return <button key={m} className={'mood-tile mtile-' + m} style={moodVars(m)} onClick={() => play(m)} disabled={!n && !web}>
        <span className="mt-name">{MOODS[m].name}</span><span className="mt-soul">{MOOD_SOUL[m].title}</span>
        <span className="mt-n">{n ? `${n} son${n > 1 ? 's' : ''}` : 'Sur YouTube'}</span>
        {n > 0 && <span className="mt-cover"><Thumb id={byMood.get(m)![0]} w={120} /></span>}
      </button>;
    })}</div>
  </>;
}

function RecentSearches() {
  const list = useStore((s) => s.searches);
  if (!list.length) return null;
  return <>
    <div className="sec-head"><h2>Recherches récentes</h2><button className="linkbtn" onClick={() => setState({ searches: [] })}>Effacer</button></div>
    <div className="chips">{list.map((x) => <button key={x} className="chip plain recent" onClick={() => setState({ view: { name: 'search', q: x } })}><Icon n="search" size={14} />{x}</button>)}</div>
  </>;
}

// Recherche dans tout YouTube (apps iPhone et PC)
function WebSearch({ q }: { q: string }) {
  const curId = useStore((s) => s.queue[s.index]);
  const [res, setRes] = useState<{ q: string; ids: string[]; next: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const keep = (tracks: Track[]) => setState((s) => ({ web: { ...s.web, ...Object.fromEntries(tracks.map((t) => [t.id, t])) } }));
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setRes(null); setErr(false); return; }
    let off = false;
    const timer = setTimeout(async () => {
      setBusy(true); setErr(false);
      try {
        const r = await searchYouTube(query);
        if (off) return;
        keep(r.tracks); setRes({ q: query, ids: r.tracks.map((t) => t.id), next: r.next });
      } catch { if (!off) setErr(true); }
      finally { if (!off) setBusy(false); }
    }, 550);
    return () => { off = true; clearTimeout(timer); };
  }, [q]);
  const more = async () => {
    if (!res?.next || busy) return;
    setBusy(true);
    try {
      const r = await searchYouTube(res.q, res.next);
      keep(r.tracks);
      setRes({ ...res, ids: [...res.ids, ...r.tracks.map((t) => t.id).filter((id) => !res.ids.includes(id))], next: r.next });
    } catch { toast('La recherche YouTube ne répond pas. Réessaie dans un instant.'); }
    finally { setBusy(false); }
  };
  if (!q.trim()) return null;
  const src = { kind: 'search' as const, title: `Recherche « ${res?.q || q} »` };
  return <>
    <div className="sec-head"><h2>Sur YouTube</h2>{busy && <span className="soft small">Recherche…</span>}</div>
    {err && <Empty title="Pas de réponse">La recherche YouTube ne répond pas. Vérifie ta connexion, puis réessaie.</Empty>}
    {res && res.ids.length > 0 && <div className="row" style={{ margin: '0 0 10px' }}><AddAllMenu ids={res.ids} /></div>}
    {res && <div className="list">{res.ids.map((id) => <TrackRow key={id} id={id} current={id === curId} onPlay={() => { addSearch(res.q); playList(res.ids, id, src); }} />)}</div>}
    {res && !res.ids.length && !busy && <Empty title="Rien trouvé">Essaie avec d’autres mots.</Empty>}
    {res?.next && res.ids.length > 0 && <div className="row center" style={{ margin: '18px 0' }}><button className="btn ghost" disabled={busy} onClick={more}>{busy ? 'Chargement…' : 'Plus de résultats'}</button></div>}
  </>;
}

export function PlayerView({ tab, wide }: { tab?: 'queue' | 'lyrics'; wide: boolean }) {
  const source = useStore((s) => s.source);
  const id = useStore((s) => s.queue[s.index]);
  const m = moodOf(id);
  const setTab = (t: 'queue' | 'lyrics') => setState({ view: { name: 'player', tab: t } });
  const ref = useRef<HTMLDivElement>(null);
  // téléphone : glisser vers le bas pour réduire le lecteur
  useEffect(() => {
    const el = ref.current; if (!el || wide) return;
    let y0 = 0, t0 = 0, dy = 0, on = false;
    const start = (e: TouchEvent) => {
      const t = e.target as HTMLElement;
      if (e.touches.length !== 1 || window.scrollY > 2 || t.closest('.pv-panel, input, .progress, textarea')) return;
      on = true; y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; el.style.transition = 'none';
    };
    const move = (e: TouchEvent) => {
      if (!on) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) { el.style.transform = ''; return; }
      e.preventDefault();
      el.style.transform = `translateY(${dy}px)`; el.style.opacity = String(Math.max(0.4, 1 - dy / 900));
    };
    const end = () => {
      if (!on) return; on = false;
      const fast = dy / Math.max(1, Date.now() - t0) > 0.6;
      el.style.transition = 'transform .22s ease-out, opacity .22s ease-out';
      if (dy > 110 || (fast && dy > 40)) {
        el.style.transform = `translateY(${innerHeight}px)`; el.style.opacity = '0';
        setTimeout(closePlayer, 200);
      } else { el.style.transform = ''; el.style.opacity = ''; }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [wide]);
  return <div ref={ref} className={'playerview pm-' + m + (tab && !wide ? ' panel-open' : '')}>
    {id && <div className="pv-backdrop" aria-hidden="true"><Thumb key={id} id={id} /></div>}
    <div className="pv-vinyl"><Vinyl size={0} /></div>
    <div className="pv-center">
      <div className="pv-top">
        <button className="iconbtn ghost" onClick={() => morph(closePlayer)} aria-label="Réduire le lecteur"><Icon n="down" /></button>
        <span className="kicker">{source ? <>En lecture depuis <b>{source.title}</b></> : 'Lecteur'}</span>
      </div>
      <div className="deck"><div className="deck-vinyl"><Vinyl size={0} /></div><PlayerSlot className="pv-slot" /></div>
      <div className="row" style={{ marginTop: 22 }}>{id && <MoodChip mood={m} auto={!getState().moodOverride[id]} soul />}<Viz bars={18} height={22} />{wakeLockSupported() && <AwakeChip />}</div>
      <NowInfo big />
      <Progress />
      <Controls />
    </div>
    <aside className="pv-side glass">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <Tabs tab={tab} onTab={setTab} />
        {tab && !wide && <button className="iconbtn sm" onClick={() => setState({ view: { name: 'player' } })} aria-label="Fermer le panneau"><Icon n="close" size={18} /></button>}
      </div>
      {tab && <div className="pv-panel">{tab === 'queue' ? <QueuePanel /> : <LyricsPanel />}</div>}
    </aside>
  </div>;
}

export const SITE_URL = 'https://evanpao.github.io';

export function PhoneView() {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    import('qrcode').then((Q) => Q.toString(SITE_URL, { type: 'svg', margin: 1, color: { dark: '#17151a', light: '#ffffff' } })).then(setSvg).catch(() => setSvg(''));
  }, []);
  return <div className="view phoneview">
    <h1 className="title serif">Écho sur ton téléphone</h1>
    <div className="phone-grid">
      <div className="card glass qr">
        {svg ? <div className="qrimg" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="qrimg ph soft">QR code indisponible</div>}
        <div className="url">{SITE_URL}</div>
      </div>
      <ol className="steps">
        <li><b>Scanne le QR code</b> avec l’appareil photo, ou ouvre l’adresse dans <b>Safari</b>.</li>
        <li><b>Entre ton code</b> à 4 chiffres (une seule fois).</li>
        <li><b>Ajoute Écho à l’écran d’accueil :</b><br />iPhone (Safari) : bouton Partager → « Sur l’écran d’accueil ».<br />Android (Chrome) : menu ⋮ → « Ajouter à l’écran d’accueil ».</li>
        <li>Écho marche ensuite tout seul sur le téléphone, <b>sans le PC</b>.</li>
      </ol>
      <div className="card glass" style={{ padding: 18, marginTop: 4 }}>
        <b>La vraie app iPhone : sans pubs, en arrière-plan, écran verrouillé</b>
        <p className="soft small" style={{ margin: '6px 0 12px' }}>À installer une fois avec SideStore (gratuit), puis à renouveler tous les 7 jours depuis le téléphone.</p>
        <a className="btn" href="/iphone.html" target="_blank" rel="noreferrer"><Icon n="phone" size={18} />Guide d’installation</a>
      </div>
    </div>
  </div>;
}

function AwakeChip() {
  const on = useStore((s) => s.keepAwake);
  return <button className={'chip awake' + (on ? ' on' : '')} aria-pressed={on} title="Empêche l’écran de se mettre en veille pendant la lecture"
    onClick={() => { setState({ keepAwake: !on }); wakeHint(!on); }}><Icon n="sun2" size={16} />Écran allumé</button>;
}

const chartDate = (p?: Playlist) => (p?.scannedAt ? new Date(p.scannedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '');

// Accueil : aperçu des tendances
function TrendStrip() {
  const top = useStore((s) => s.discover[0]);
  if (!top || !top.tracks.length) return null;
  const ids = top.tracks.map((t) => t.id);
  const src = { kind: 'playlist' as const, id: top.id, title: top.title };
  return <>
    <div className="sec-head"><h2>Tendances du moment</h2><button className="linkbtn" onClick={() => go({ name: 'discover' })}>Tout voir</button></div>
    <div className="trend-row">{top.tracks.slice(0, 10).map((t, i) => <button key={t.id} className="trend" onClick={() => playList(ids, t.id, src)} title={t.title}>
      <span className="trend-img"><Thumb id={t.id} q="hqdefault" /><b className="rank">{i + 1}</b></span>
      <span className="tt"><b>{pretty(t).song}</b><small>{pretty(t).artist}</small></span>
    </button>)}</div>
  </>;
}

export function Discover() {
  const charts = useStore((s) => s.discover);
  const playlists = useStore((s) => s.playlists);
  const history = useStore((s) => s.history);
  const curId = useStore((s) => s.queue[s.index]);
  const mine = useMemo(() => new Set(playlists.flatMap((p) => p.tracks.map((t) => t.id))), [playlists]);
  // « Dans ton style » : morceaux des classements, pas encore dans tes playlists, dans tes ambiances préférées
  const forYou = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of playlists) for (const t of p.tracks.slice(0, 80)) { const m = moodOf(t.id); counts[m] = (counts[m] || 0) + 1; }
    for (const id of history.slice(0, 20)) { const m = moodOf(id); counts[m] = (counts[m] || 0) + 3; }
    const fav = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m);
    const seen = new Set<string>(); const out: string[] = [];
    for (const p of charts) for (const t of p.tracks) {
      if (seen.has(t.id) || mine.has(t.id) || t.unavailable || !t.title || isBlocked(t.id)) continue;
      seen.add(t.id); if (fav.includes(moodOf(t.id))) out.push(t.id);
    }
    return { ids: out.slice(0, 30), moods: fav };
  }, [charts, playlists, history, mine]);
  if (!charts.length) return <div className="view"><h1 className="title serif">Découvrir</h1>
    <Empty title="Les tendances arrivent…">Les classements YouTube se chargent. Reviens dans un instant, ou vérifie ta connexion.</Empty></div>;
  const top = charts[0];
  const topIds = top.tracks.map((t) => t.id);
  const topSrc = { kind: 'playlist' as const, id: top.id, title: top.title };
  const fySrc = { kind: 'track' as const, title: 'Dans ton style' };
  return <div className="view discover">
    <div className="kicker">Classements officiels YouTube · mis à jour le {chartDate(top)}</div>
    <h1 className="title serif">Découvrir</h1>
    <p className="soft lead">Les sons qui montent en ce moment. Ils se renouvellent tout seuls chaque semaine.</p>
    <NewReleases />

    <div className="sec-head"><h2>{top.title}</h2><button className="linkbtn" onClick={() => go({ name: 'playlist', id: top.id })}>Voir les {top.tracks.length}</button></div>
    <div className="row" style={{ margin: '0 0 14px' }}>
      <button className="btn" onClick={() => playList(topIds, undefined, topSrc, false)}><Icon n="play" size={18} />Lire le top</button>
      <button className="btn ghost" onClick={() => playList(topIds, undefined, topSrc, true)}><Icon n="shuffle" size={18} />Aléatoire</button>
    </div>
    <div className="list table">{top.tracks.slice(0, 20).map((t, i) => <TrackRow key={t.id} id={t.id} num={i + 1} current={t.id === curId} onPlay={() => playList(topIds, t.id, topSrc)} />)}</div>

    {forYou.ids.length > 0 && <>
      <div className="sec-head"><h2>Dans ton style</h2><span className="soft small">{forYou.moods.map((m) => MOODS[m as keyof typeof MOODS].name).join(' · ')}</span></div>
      <p className="soft small" style={{ marginTop: -6 }}>Des tendances qui ne sont pas encore dans tes playlists, dans les ambiances que tu écoutes le plus.</p>
      <div className="row" style={{ margin: '0 0 14px' }}><button className="btn ghost" onClick={() => playList(forYou.ids, undefined, fySrc, false)}><Icon n="play" size={18} />Tout écouter</button></div>
      <div className="grid2">{forYou.ids.slice(0, 12).map((id) => <TrackRow key={id} id={id} current={id === curId} onPlay={() => playList(forYou.ids, id, fySrc)} />)}</div>
    </>}

    <div className="sec-head"><h2>Tous les classements</h2></div>
    <div className="pl-row wrap">{charts.map((p) => <PlaylistCard key={p.id} p={p} />)}</div>
  </div>;
}

// iPhone : depuis l'icône de l'écran d'accueil, les extensions Safari (bloqueur de pubs) ne marchent pas.
// On propose d'ouvrir Écho dans un vrai onglet Safari.
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => (navigator as unknown as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
function SafariTip() {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('echo:v1:safariTip') === 'off'; } catch { return false; } });
  const [open, setOpen] = useState(false);
  if (hidden || !isIOS() || (window as unknown as { echo?: { ios?: boolean } }).echo?.ios) return null; // pas dans l'app iPhone
  const app = isStandalone();
  const hide = () => { setHidden(true); try { localStorage.setItem('echo:v1:safariTip', 'off'); } catch { /* */ } };
  return <div className="card glass safari-tip">
    <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <div>
        <b>{app ? 'Sans pubs : ouvre Écho dans Safari' : 'Sans pubs dans Safari'}</b>
        <p className="soft small" style={{ margin: '4px 0 0' }}>{app
          ? 'Le bloqueur de pubs ne marche que dans un onglet Safari, pas depuis l’icône.'
          : 'Avec l’extension gratuite uBlock Origin Lite, les pubs YouTube disparaissent dans Écho.'}</p>
      </div>
      <button className="iconbtn sm" onClick={hide} aria-label="Ne plus afficher"><Icon n="close" size={16} /></button>
    </div>
    <div className="row" style={{ marginTop: 12 }}>
      {app && <a className="btn" href={'x-safari-' + location.origin + '/'}><Icon n="ext" size={18} />Ouvrir dans Safari</a>}
      <button className="btn ghost" onClick={() => setOpen(!open)}>{open ? 'Masquer' : 'Comment faire'}</button>
      <a className="btn ghost" href="/iphone.html" target="_blank" rel="noreferrer">Vraie app iPhone</a>
    </div>
    {open && <ol className="steps small">
      <li>Installe <a href="https://apps.apple.com/app/ublock-origin-lite/id6745342698" target="_blank" rel="noreferrer"><b>uBlock Origin Lite</b></a> (gratuit) depuis l’App Store.</li>
      <li>Réglages → Apps → Safari → Extensions → <b>uBlock Origin Lite</b> : active-la et choisis <b>Autoriser</b> sur tous les sites.</li>
      <li>Ouvre <b>{location.host}</b> dans <b>Safari</b> (ajoute-le à tes favoris Safari pour le retrouver vite).</li>
      <li>Bonus écran verrouillé : lance la musique, verrouille, puis appuie sur ▶ sur l’écran verrouillé.</li>
    </ol>}
  </div>;
}
