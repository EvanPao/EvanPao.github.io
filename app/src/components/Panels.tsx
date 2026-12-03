import { useEffect, useRef, useState } from 'react';
import { getTime, setState, trackById, useStore, useTime } from '../lib/store';
import { fetchLyrics, type Lyrics } from '../lib/lyrics';
import { jumpTo, moveInQueue, removeFromQueue, seek } from '../lib/player';
import { Icon } from './Icons';
import { TrackRow } from './ui';

export function QueuePanel() {
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), source = useStore((s) => s.source);
  const [drag, setDrag] = useState<number | null>(null);
  const [showPast, setShowPast] = useState(false);
  const cur = queue[index];
  if (!queue.length) return <div className="panel-empty soft">La file d’attente est vide. Lance une playlist ou un morceau.</div>;
  const upcoming = queue.map((id, i) => ({ id, i })).slice(index + 1);
  const past = queue.map((id, i) => ({ id, i })).slice(0, index);
  return <div className="queue">
    <div className="kicker">En cours{source ? ` · ${source.title}` : ''}</div>
    {cur && <TrackRow id={cur} num="▶" current onPlay={() => {}} />}
    <div className="kicker" style={{ marginTop: 14 }}>À suivre · {upcoming.length} morceau{upcoming.length > 1 ? 'x' : ''}</div>
    {upcoming.map(({ id, i }, k) => <div key={id + i} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()}
      onDrop={() => { if (drag !== null && drag !== i) moveInQueue(drag, i); setDrag(null); }} className="qrow">
      <TrackRow id={id} num={k + 1} onPlay={() => jumpTo(i)} extra={<button className="iconbtn sm" aria-label="Retirer de la file" title="Retirer de la file" onClick={() => removeFromQueue(i)}><Icon n="close" size={16} /></button>} />
    </div>)}
    {past.length > 0 && <button className="linkbtn" onClick={() => setShowPast(!showPast)}>{showPast ? 'Masquer' : 'Afficher'} les morceaux déjà écoutés ({past.length})</button>}
    {showPast && past.map(({ id, i }) => <TrackRow key={id + i} id={id} num="·" onPlay={() => jumpTo(i)} />)}
  </div>;
}

export function LyricsPanel() {
  const id = useStore((s) => s.queue[s.index]);
  const pasted = useStore((s) => (id ? s.pasted[id] : undefined));
  const [ly, setLy] = useState<Lyrics | undefined>(undefined);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState('');
  const { t } = useTime();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!id) return; setLy(undefined); setEdit(false);
    const tr = trackById(id); if (!tr) { setLy(null); return; }
    let alive = true;
    const run = () => fetchLyrics(id, tr.title, tr.author, getTime().d).then((r) => alive && setLy(r));
    const h = setTimeout(run, getTime().d ? 0 : 1500); // laisse le temps de connaître la durée
    return () => { alive = false; clearTimeout(h); };
  }, [id]);
  const active = ly?.synced ? Math.max(0, ly.synced.findIndex((l, i) => t >= l.t && (i === ly.synced!.length - 1 || t < ly.synced![i + 1].t))) : -1;
  useEffect(() => {
    const el = box.current?.querySelector('.ly.on') as HTMLElement | null;
    if (el && box.current) box.current.scrollTo({ top: el.offsetTop - box.current.clientHeight / 2.6, behavior: 'smooth' });
  }, [active]);
  if (!id) return <div className="panel-empty soft">Lance un morceau pour voir ses paroles.</div>;
  if (edit || (!pasted && ly === null)) return <div className="lyrics-edit">
    {!edit && <p className="soft">Pas de paroles trouvées sur LRCLIB pour ce morceau. Tu peux les coller ici, elles seront gardées pour la prochaine fois.</p>}
    <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Colle les paroles ici…" rows={10} />
    <div style={{ display: 'flex', gap: 8 }}>
      <button className="btn" onClick={() => { setState((s) => ({ pasted: { ...s.pasted, [id]: draft } })); setEdit(false); }} disabled={!draft.trim()}>Enregistrer</button>
      {edit && <button className="btn ghost" onClick={() => setEdit(false)}>Annuler</button>}
    </div>
  </div>;
  if (pasted) return <div className="lyrics" ref={box}><div className="plain">{pasted}</div>
    <button className="linkbtn" onClick={() => { setDraft(pasted); setEdit(true); }}>Modifier les paroles collées</button></div>;
  if (ly === undefined) return <div className="panel-empty soft">Recherche des paroles…</div>;
  return <div className="lyrics" ref={box}>
    {ly!.synced ? ly!.synced.map((l, i) => <button key={i} className={'ly' + (i === active ? ' on' : i < active ? ' past' : '')} onClick={() => seek(l.t)}>{l.line || '♪'}</button>)
      : <div className="plain">{ly!.plain}</div>}
    <div className="src soft">Paroles : {ly!.source}{ly!.synced ? ' · synchronisées' : ''} · <button className="linkbtn" onClick={() => { setDraft(ly?.plain || ''); setEdit(true); }}>corriger</button></div>
  </div>;
}

export function Tabs({ tab, onTab }: { tab?: 'queue' | 'lyrics'; onTab: (t: 'queue' | 'lyrics') => void }) {
  return <div className="tabs" role="tablist">
    <button role="tab" aria-selected={tab === 'queue'} className={tab === 'queue' ? 'on' : ''} onClick={() => onTab('queue')}>File d’attente</button>
    <button role="tab" aria-selected={tab === 'lyrics'} className={tab === 'lyrics' ? 'on' : ''} onClick={() => onTab('lyrics')}>Paroles</button>
  </div>;
}
