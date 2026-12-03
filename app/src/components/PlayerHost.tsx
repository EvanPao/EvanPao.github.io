// Un seul lecteur YouTube pour toute l'app : il se place sur l'emplacement (« slot ») de l'écran affiché.
import { useEffect, useRef } from 'react';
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
