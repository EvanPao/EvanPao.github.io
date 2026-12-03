// Un seul lecteur YouTube pour toute l'app : il se place sur l'emplacement (« slot ») de l'écran affiché.
import { useEffect, useRef, useState } from 'react';
import { mountPlayer } from '../lib/player';
import { saving, useStore } from '../lib/store';
import { Thumb } from './ui';

const slots: HTMLElement[] = [];

// Apps iPhone et PC (usage perso) : pas de fenêtre vidéo, la pochette du morceau la remplace.
// Le lecteur YouTube continue de tourner, invisible.
export const noVideo = () => !!(window as unknown as { echo?: unknown }).echo;

export function PlayerSlot({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useStore((s) => s.queue[s.index]);
  const hide = noVideo();
  useEffect(() => {
    if (hide) return;
    const el = ref.current!; slots.push(el);
    return () => { const i = slots.indexOf(el); if (i >= 0) slots.splice(i, 1); };
  }, [hide]);
  if (hide) return <div className={'yt-slot cover ' + className}>{id ? <Thumb id={id} q="hqdefault" /> : null}</div>;
  return <div ref={ref} className={'yt-slot ' + className} />;
}

export function PlayerHost() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    const inner = el.querySelector('.yt-inner') as HTMLElement;
    mountPlayer(inner);
    let raf = 0; let last = ''; const hidden = noVideo();
    const follow = () => {
      const slot = [...slots].reverse().find((s) => s.isConnected && s.offsetParent !== null);
      const ghostKey = 'ghost' + (saving() ? '-s' : '');
      if (!slot && hidden && last !== ghostKey) { // invisible mais actif (apps)
        last = ghostKey;
        // YouTube choisit la qualité (et donc le débit audio) selon la taille du lecteur en pixels réels :
        // un lecteur invisible équivalent à du 720p donne un son nettement meilleur qu'un petit carré.
        // iPhone : équivalent 480p (son de bonne qualité, démarrage rapide en 4G/5G, en voiture) ; PC : 720p.
        const dpr = window.devicePixelRatio || 1;
        // économie de données : équivalent 360p (son correct, beaucoup moins de données)
        const ph = saving() ? 360 : 480; // comme l'iPhone : démarrage rapide de chaque son, même qualité audio
        const w = Math.max(200, Math.round(ph * 16 / 9 / dpr)), h = Math.max(200, Math.round(ph / dpr));
        Object.assign(el.style, { left: '0px', top: '0px', width: w + 'px', height: h + 'px', visibility: 'visible', opacity: '0', pointerEvents: 'none', zIndex: '-1' });
      }
      if (!slot && !hidden && last !== 'none') { last = 'none'; el.style.visibility = 'hidden'; }
      if (slot) {
        const r = slot.getBoundingClientRect();
        const key = `${r.left}|${r.top}|${r.width}|${r.height}`;
        if (key !== last) {
          last = key;
          Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', visibility: 'visible' });
          el.style.borderRadius = getComputedStyle(slot).borderRadius;
        }
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={host} className="yt-host" style={{ visibility: 'hidden' }}><div className="yt-inner" /></div>;
}

// Mini-lecteur flottant (téléphone) : carré de 200 px (taille minimale du lecteur YouTube),
// à glisser dans le coin de son choix grâce à la poignée (la vidéo elle-même n'est jamais recouverte).
type Corner = 'tl' | 'tr' | 'bl' | 'br';
const CK = 'echo:v1:floatCorner';
export function FloatPlayer({ onOpen }: { onOpen: () => void }) {
  if (noVideo()) return null;
  return <FloatPlayerInner onOpen={onOpen} />;
}
function FloatPlayerInner({ onOpen }: { onOpen: () => void }) {
  const [corner, setCorner] = useState<Corner>(() => { try { return (localStorage.getItem(CK) as Corner) || 'br'; } catch { return 'br'; } });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const onDown = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    start.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current; if (!s) return;
    if (!drag && Math.hypot(e.clientX - s.px, e.clientY - s.py) < 6) return;
    setDrag({ x: s.x + e.clientX - s.px, y: s.y + e.clientY - s.py });
  };
  const onUp = () => {
    const s = start.current; start.current = null;
    if (!s) return;
    if (!drag) return;
    const r = box.current!.getBoundingClientRect();
    const c = ((r.top + r.height / 2 < innerHeight / 2 ? 't' : 'b') + (r.left + r.width / 2 < innerWidth / 2 ? 'l' : 'r')) as Corner;
    setCorner(c); setDrag(null); try { localStorage.setItem(CK, c); } catch { /* */ }
  };
  return <div ref={box} className={'float-player ' + (drag ? 'dragging' : corner)} style={drag ? { left: drag.x, top: drag.y } : undefined}>
    <div className="float-bar" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label="Déplacer le lecteur">
      <span className="grip" />
      <button className="float-open" onPointerDown={(e) => e.stopPropagation()} onClick={onOpen} aria-label="Ouvrir le lecteur">⤢</button>
    </div>
    <PlayerSlot className="float-slot" />
  </div>;
}
