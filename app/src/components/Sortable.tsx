// Liste réorganisable : on attrape la poignée ⠿ et on glisse (doigt ou souris).
import { useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icons';
import { haptic } from '../lib/feel';

type Drag = { from: number; dy: number; h: number; to: number };

export function Sortable({ count, onMove, row }: { count: number; onMove: (from: number, to: number) => void; row: (i: number, handle: ReactNode) => ReactNode }) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const y0 = useRef(0);
  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < i && i <= drag.to) return -drag.h;
    if (drag.to <= i && i < drag.from) return drag.h;
    return 0;
  };
  const handle = (i: number) => <span className="sort-handle" role="button" aria-label="Glisser pour déplacer" tabIndex={-1}
    onPointerDown={(e) => {
      const el = (e.currentTarget.closest('.sort-row') as HTMLElement);
      e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
      y0.current = e.clientY; haptic('select');
      setDrag({ from: i, dy: 0, h: el.offsetHeight, to: i });
    }}
    onPointerMove={(e) => {
      if (!drag) return;
      const dy = e.clientY - y0.current;
      const to = Math.max(0, Math.min(count - 1, drag.from + Math.round(dy / drag.h)));
      if (to !== drag.to) haptic('select');
      setDrag({ ...drag, dy, to });
    }}
    onPointerUp={() => { if (drag) { if (drag.to !== drag.from) onMove(drag.from, drag.to); setDrag(null); } }}
    onPointerCancel={() => setDrag(null)}>
    <Icon n="grip" size={18} />
  </span>;
  return <div className={'sortable' + (drag ? ' dragging' : '')}>
    {Array.from({ length: count }, (_, i) => <div key={i} className={'sort-row' + (drag?.from === i ? ' lifted' : '')}
      style={{ transform: drag ? `translateY(${drag.from === i ? drag.dy : shift(i)}px)` : undefined }}>
      {row(i, handle(i))}
    </div>)}
  </div>;
}
