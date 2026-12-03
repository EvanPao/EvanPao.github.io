// Un seul lecteur YouTube pour toute l'app : il se place sur l'emplacement (« slot ») de l'écran affiché.
import { useEffect, useRef, useState } from 'react';
import { mountPlayer } from '../lib/player';

const slots: HTMLElement[] = [];

export function PlayerSlot({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!; slots.push(el);
    return () => { const i = slots.indexOf(el); if (i >= 0) slots.splice(i, 1); };
  }, []);
  return <div ref={ref} className={'yt-slot ' + className} />;
}

export function PlayerHost() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    const inner = el.querySelector('.yt-inner') as HTMLElement;
    mountPlayer(inner);
    let raf = 0; let last = '';
    const follow = () => {
      const slot = [...slots].reverse().find((s) => s.isConnected && s.offsetParent !== null);
      if (!slot && last !== 'none') { last = 'none'; el.style.visibility = 'hidden'; }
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
