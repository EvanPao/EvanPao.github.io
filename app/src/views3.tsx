// Historique d'écoute, mix du jour, bilan du mois.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './components/Icons';
import { Empty, Thumb, TrackRow, moodVars } from './components/ui';
import { go, moodOf, trackById, useStore, type LogEntry } from './lib/store';
import { playList, prewarm } from './lib/player';
import { pretty } from './lib/clean';
import { MOODS, MOOD_SOUL, tasteFrom, type Mood } from './lib/moods';
import { buildMix, cachedMix } from './lib/mix';
import { shareImage } from './lib/share';

const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function dayLabel(t: number) {
  const d = new Date(t), now = new Date();
  const diff = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  if (diff === 0) return 'Aujourd’hui';
  if (diff === 1) return 'Hier';
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const hhmm = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// ---------- Historique ----------
export function History() {
  const log = useStore((s) => s.log); const curId = useStore((s) => s.queue[s.index]);
  const [limit, setLimit] = useState(150);
  const days = useMemo(() => {
    const rows: LogEntry[] = [];
    for (let k = log.length - 1; k >= 0 && rows.length < limit; k--) {
      const l = log[k]; if (l.s < 15 && k !== log.length - 1) continue;
      if (rows.length && rows[rows.length - 1].i === l.i) continue;
      rows.push(l);
    }
    const out: { key: string; label: string; rows: LogEntry[] }[] = [];
    for (const r of rows) {
      const key = dayKey(r.t);
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, label: dayLabel(r.t), rows: [] });
      out[out.length - 1].rows.push(r);
    }
    return out;
  }, [log, limit]);
  return <div className="view">
    <div className="kicker">Écho</div>
    <h1 className="title serif">Écoutés récemment</h1>
    {!days.length && <Empty title="Rien pour l’instant">Les sons que tu écoutes apparaîtront ici, jour par jour.</Empty>}
    {days.map((d) => {
      const ids = d.rows.map((r) => r.i);
      return <section key={d.key} className="hist-day">
        <div className="sec-head"><h2>{d.label}</h2><button className="linkbtn" onClick={() => playList(ids, undefined, { kind: 'track', title: `Écoutés ${d.label.toLowerCase()}` }, false)}>Tout relire</button></div>
        <div className="list">{d.rows.map((r) => <TrackRow key={r.i + r.t} id={r.i} current={r.i === curId}
          onPlay={() => playList(ids, r.i, { kind: 'track', title: `Écoutés ${d.label.toLowerCase()}` }, false)}
          extra={<span className="hist-time">{hhmm(r.t)}</span>} />)}</div>
      </section>;
    })}
    {days.length > 0 && log.length > limit && <button className="btn ghost" style={{ margin: '10px auto 30px', display: 'flex' }} onClick={() => setLimit(limit + 200)}>Voir plus ancien</button>}
  </div>;
}

// ---------- Mix du jour ----------
export function playDailyMix() {
  buildMix().then((m) => { if (m?.ids.length) playList(m.ids, undefined, { kind: 'radio', title: 'Ton mix du jour' }, false); });
}
export function DailyMix() {
  const logLen = useStore((s) => s.log.length);
  const [mix, setMix] = useState(() => cachedMix());
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!mix && logLen >= 5) { setBusy(true); buildMix().then(setMix).finally(() => setBusy(false)); } }, [logLen >= 5]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mix?.ids.length) return busy ? <div className="mix-card glass loading"><span className="spinner" /> Préparation de ton mix du jour…</div> : null;
  const covers = mix.ids.slice(0, 4);
  const fresh = Object.keys(mix.tracks).length;
  return <button className="mix-card glass" onPointerEnter={(e) => { if (e.pointerType === 'mouse' && mix.ids[0]) prewarm(mix.ids[0]); }} onPointerLeave={() => prewarm(null)} onClick={() => playList(mix.ids, undefined, { kind: 'radio', title: 'Ton mix du jour' }, false)}>
    <span className="mix-covers">{covers.map((id) => <Thumb key={id} id={id} w={64} />)}</span>
    <span className="mix-txt"><span className="kicker">Pour toi · aujourd’hui</span><b className="serif">Ton mix du jour</b>
      <small className="soft">{mix.ids.length} sons · tes préférés{fresh ? ` et ${fresh} découverte${fresh > 1 ? 's' : ''}` : ''}</small></span>
    <span className="mix-play"><Icon n="play" size={22} /></span>
  </button>;
}

// ---------- Bilan du mois ----------
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthName = (k: string) => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); };
export function defaultRecapMonth(log: LogEntry[]): string {
  const now = new Date(); const prev = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  return now.getDate() <= 7 && log.some((l) => monthKey(new Date(l.t)) === prev) ? prev : monthKey(now);
}

type Recap = { minutes: number; plays: number; distinct: number; days: number; songs: [string, number][]; artists: [string, number, string][]; mood: Mood | null; share: number; best: { t: number; s: number } | null; perDay: number[] };
function useRecap(month: string): Recap {
  const log = useStore((s) => s.log);
  return useMemo(() => {
    const rows = log.filter((l) => l.s >= 20 && monthKey(new Date(l.t)) === month);
    const songs = new Map<string, number>(); const artists = new Map<string, [number, string]>(); const days = new Map<string, number>();
    for (const l of rows) {
      songs.set(l.i, (songs.get(l.i) || 0) + l.s);
      const t = trackById(l.i); const a = t ? pretty(t).artist.split(/,|&| feat/i)[0].trim() : '';
      if (a) { const x = artists.get(a) || [0, l.i]; artists.set(a, [x[0] + l.s, x[1]]); }
      const k = dayKey(l.t); days.set(k, (days.get(k) || 0) + l.s);
    }
    const [yy, mm] = month.split('-').map(Number); const n = new Date(yy, mm, 0).getDate();
    const perDay = Array.from({ length: n }, () => 0);
    for (const l of rows) perDay[new Date(l.t).getDate() - 1] += l.s / 60;
    const best = [...days].sort((a, b) => b[1] - a[1])[0];
    const bestRow = best ? rows.find((r) => dayKey(r.t) === best[0])! : null;
    const taste = tasteFrom(rows.map((r) => ({ ...r, t: Date.now() })), moodOf);
    return {
      minutes: Math.round(rows.reduce((a, l) => a + l.s, 0) / 60), plays: rows.length, distinct: songs.size, days: days.size,
      songs: [...songs].sort((a, b) => b[1] - a[1]).slice(0, 5),
      artists: [...artists].sort((a, b) => b[1][0] - a[1][0]).slice(0, 3).map(([a, [s, id]]) => [a, s, id]),
      mood: taste?.mood || null, share: taste?.share || 0, best: best && bestRow ? { t: bestRow.t, s: best[1] } : null, perDay,
    };
  }, [log, month]);
}

export function RecapCard() {
  const log = useStore((s) => s.log);
  const month = defaultRecapMonth(log);
  const r = useRecap(month);
  if (r.plays < 10) return null;
  const prev = month !== monthKey(new Date());
  return <button className="card glass stats-card recap-card" style={r.mood ? moodVars(r.mood) : undefined} onClick={() => go({ name: 'recap', month })}>
    <span className="recap-ico">✦</span>
    <span><b>{prev ? `Ton bilan de ${monthName(month).split(' ')[0]} est prêt` : `Ton mois de ${monthName(month).split(' ')[0]} en musique`}</b>
      <small className="soft">{Math.round(r.minutes / 60) >= 2 ? `${Math.round(r.minutes / 60)} h` : `${r.minutes} min`} · {r.mood ? MOOD_SOUL[r.mood].title : `${r.distinct} sons`} · voir le bilan</small></span>
  </button>;
}

export function RecapView({ month: m0 }: { month?: string }) {
  const log = useStore((s) => s.log);
  const [month, setMonth] = useState(() => m0 || defaultRecapMonth(log));
  const r = useRecap(month);
  const shift = (n: number) => { const [y, m] = month.split('-').map(Number); setMonth(monthKey(new Date(y, m - 1 + n, 1))); };
  const isNow = month === monthKey(new Date());
  const canvas = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const share = async () => { setBusy(true); try { const c = await drawRecap(month, r); shareImage(`Echo-bilan-${month}.png`, c); } finally { setBusy(false); } };
  const hours = r.minutes >= 120 ? String(Math.round(r.minutes / 6) / 10).replace('.', ',') : null;
  return <div className="view recap" style={r.mood ? moodVars(r.mood) : undefined}>
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <div className="kicker">Bilan du mois</div>
      <div className="row" style={{ gap: 6 }}><button className="iconbtn sm ghost" onClick={() => shift(-1)} aria-label="Mois précédent"><Icon n="prev" size={16} /></button>
        <button className="iconbtn sm ghost" onClick={() => shift(1)} disabled={isNow} aria-label="Mois suivant"><Icon n="next" size={16} /></button></div>
    </div>
    <h1 className="title serif recap-title">{isNow ? 'Ce mois-ci' : 'Ton mois de'} <i className="accent">{monthName(month).split(' ')[0]}</i></h1>
    {r.plays < 3 ? <Empty title="Pas assez d’écoutes">Écoute un peu de musique ce mois-ci et ton bilan apparaîtra ici.</Empty> : <>
      <div className="recap-hero glass">
        <div><span className="recap-big serif">{hours ?? r.minutes}</span><span className="recap-unit">{hours ? 'heures' : 'minutes'} de musique</span></div>
        <div className="recap-mini"><b>{r.distinct}</b><span>sons différents</span></div>
        <div className="recap-mini"><b>{r.days}</b><span>jour{r.days > 1 ? 's' : ''} d’écoute</span></div>
      </div>
      {r.mood && <div className="recap-mood" style={moodVars(r.mood)}><span className="kicker">Ton ambiance</span><b className="serif">{MOOD_SOUL[r.mood].title}</b><small>{r.share} % de ton temps d’écoute · {MOODS[r.mood].name}</small></div>}
      <MonthBars perDay={r.perDay} month={month} />
      <div className="recap-cols"><div>
      <div className="sec-head"><h2>Tes sons du mois</h2><button className="linkbtn" onClick={() => playList(r.songs.map(([id]) => id), undefined, { kind: 'track', title: `Top de ${monthName(month)}` }, false)}>Tout lire</button></div>
      <div className="list">{r.songs.map(([id, s], k) => <TrackRow key={id} id={id} num={k + 1} onPlay={() => playList(r.songs.map(([x]) => x), id, { kind: 'track', title: `Top de ${monthName(month)}` }, false)} extra={<span className="hist-time">{Math.round(s / 60)} min</span>} />)}</div>
      </div><div>
      {r.artists.length > 0 && <><div className="sec-head"><h2>Tes artistes</h2></div>
        <div className="recap-artists">{r.artists.map(([a, s, id], k) => <button key={a} className="recap-artist" onClick={() => go({ name: 'artist', artist: a })}>
          <span className="ra-n serif">{k + 1}</span><Thumb id={id} w={64} radius={32} /><span><b>{a}</b><small className="soft">{Math.round(s / 60)} min · {Math.round((s / 60 / Math.max(1, r.minutes)) * 100)} % du mois</small><i className="ra-bar"><i style={{ width: Math.round((s / r.artists[0][1]) * 100) + '%' }} /></i></span></button>)}</div></>}
      {r.best && <p className="soft recap-best">Ton plus gros jour : <b>{dayLabel(r.best.t).toLowerCase()}</b>, {Math.round(r.best.s / 60)} min de musique.</p>}
      </div></div>
      <button className="btn" style={{ margin: '8px 0 40px' }} onClick={share} disabled={busy}><Icon n="share" size={18} />{busy ? 'Création de l’image…' : 'Partager mon bilan'}</button>
    </>}
    <canvas ref={canvas} hidden />
  </div>;
}

// Barres jour par jour du mois (bureau seulement)
function MonthBars({ perDay, month }: { perDay: number[]; month: string }) {
  const max = Math.max(1, ...perDay); const now = new Date();
  const today = month === monthKey(now) ? now.getDate() : 0;
  const [y, m] = month.split('-').map(Number);
  return <div className="card glass daybars month-bars desk-only">
    <div className="db-head"><b>Jour après jour</b><span className="soft small">{perDay.filter((v) => v >= 1).length} jours d’écoute</span></div>
    <div className="db-bars" style={{ gridTemplateColumns: `repeat(${perDay.length}, 1fr)` }}>{perDay.map((v, i) => {
      const d = new Date(y, m - 1, i + 1); const wk = d.getDay() === 1 || i === 0;
      return <div key={i} className={'db-col' + (i + 1 === today ? ' today' : '') + (today && i + 1 > today ? ' future' : '')} title={`${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })} · ${Math.round(v)} min`}>
        <i style={{ height: Math.max(3, (v / max) * 100) + '%' }} /><small>{wk ? i + 1 : '\u00a0'}</small></div>; })}</div>
  </div>;
}

// Image du bilan (format story 1080 × 1920)
function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i.naturalWidth > 120 ? i : null); i.onerror = () => res(null); i.src = src; });
}
async function cover(id: string) { return (await loadImg(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`)) || loadImg(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`); }
function drawSquare(x: CanvasRenderingContext2D, img: HTMLImageElement | null, dx: number, dy: number, size: number, r: number) {
  x.save(); x.beginPath(); x.roundRect(dx, dy, size, size, r); x.clip();
  if (img) { const ar = img.naturalWidth / img.naturalHeight; const content = ar < 1.5 ? img.naturalWidth * 9 / 16 : img.naturalHeight; const s = Math.min(content, img.naturalWidth);
    x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, dx, dy, size, size); }
  else { x.fillStyle = '#333'; x.fillRect(dx, dy, size, size); }
  x.restore();
}
async function drawRecap(month: string, r: Recap): Promise<HTMLCanvasElement> {
  const W = 1080, H = 1920; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  const mood = r.mood ? MOODS[r.mood] : MOODS.pop;
  await document.fonts.ready;
  x.fillStyle = '#0b0a0e'; x.fillRect(0, 0, W, H);
  const g1 = x.createRadialGradient(150, 200, 0, 150, 200, 900); g1.addColorStop(0, mood.a + 'cc'); g1.addColorStop(1, 'transparent'); x.fillStyle = g1; x.fillRect(0, 0, W, H);
  const g2 = x.createRadialGradient(W, H - 200, 0, W, H - 200, 1000); g2.addColorStop(0, mood.b + 'aa'); g2.addColorStop(1, 'transparent'); x.fillStyle = g2; x.fillRect(0, 0, W, H);
  const serif = '"Instrument Serif", Georgia, serif', sans = '"Geist Variable", system-ui, sans-serif';
  x.fillStyle = '#f5f2ee'; x.font = `italic 64px ${serif}`; x.fillText('écho', 80, 140);
  x.font = `500 34px ${sans}`; x.fillStyle = 'rgba(245,242,238,.7)'; x.fillText('MON BILAN DU MOIS', 80, 250);
  x.font = `150px ${serif}`; x.fillStyle = '#f5f2ee'; const mn = monthName(month); x.fillText(mn.charAt(0).toUpperCase() + mn.slice(1, mn.lastIndexOf(' ')), 76, 400);
  const hours = r.minutes >= 120; x.font = `220px ${serif}`; x.fillStyle = mood.a; x.fillText(hours ? String(Math.round(r.minutes / 6) / 10).replace('.', ',') : String(r.minutes), 72, 640);
  x.font = `500 40px ${sans}`; x.fillStyle = '#f5f2ee'; x.fillText(`${hours ? 'heures' : 'minutes'} de musique · ${r.distinct} sons · ${r.days} jours`, 80, 710);
  if (r.mood) { x.font = `italic 74px ${serif}`; x.fillStyle = mood.b; x.fillText(MOOD_SOUL[r.mood].title, 80, 830); x.font = `500 34px ${sans}`; x.fillStyle = 'rgba(245,242,238,.7)'; x.fillText(`Mon ambiance du mois · ${r.share} %`, 80, 885); }
  x.font = `600 38px ${sans}`; x.fillStyle = 'rgba(245,242,238,.7)'; x.fillText('MES SONS DU MOIS', 80, 990);
  const imgs = await Promise.all(r.songs.slice(0, 5).map(([id]) => cover(id)));
  r.songs.slice(0, 5).forEach(([id], k) => {
    const y = 1025 + k * 140; drawSquare(x, imgs[k], 80, y, 120, 18);
    const t = trackById(id); const p = t ? pretty(t) : { song: '', artist: '' };
    x.fillStyle = mood.a; x.font = `italic 60px ${serif}`; x.fillText(String(k + 1), 230, y + 82);
    x.fillStyle = '#f5f2ee'; x.font = `600 42px ${sans}`; x.fillText(clip(x, p.song, 660), 300, y + 55);
    x.fillStyle = 'rgba(245,242,238,.65)'; x.font = `400 34px ${sans}`; x.fillText(clip(x, p.artist, 660), 300, y + 100);
  });
  if (r.artists[0]) { x.fillStyle = 'rgba(245,242,238,.7)'; x.font = `600 38px ${sans}`; x.fillText('MON ARTISTE N°1', 80, 1800); x.fillStyle = '#f5f2ee'; x.font = `64px ${serif}`; x.fillText(clip(x, r.artists[0][0], 920), 80, 1872); }
  return c;
}
function clip(x: CanvasRenderingContext2D, s: string, w: number) { if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
