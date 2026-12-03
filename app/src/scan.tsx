// Mise à jour des playlists : un lecteur YouTube officiel visible, dans une petite carte, lit la liste des vidéos.
import { useEffect, useRef } from 'react';
import { useStore } from './lib/store';
import { scanPlaylists } from './lib/player';

let hostEl: HTMLElement | null = null;
let running: Promise<void> | null = null;
const queue: (string | undefined)[] = [];

export function requestScan(id?: string) {
  queue.push(id);
  if (!running) running = (async () => {
    while (queue.length) { const next = queue.shift(); if (hostEl) await scanPlaylists(hostEl, next); }
    running = null;
  })();
  return running;
}

export function ScanCard() {
  const ref = useRef<HTMLDivElement>(null);
  const scanning = useStore((s) => s.scanning);
  useEffect(() => { hostEl = ref.current; }, []);
  return <div className={'scancard glass' + (scanning ? ' show' : '')} aria-live="polite">
    <div className="scan-title"><span className="spinner" />Mise à jour de « {scanning?.title ?? ''} »…</div>
    <div className="scan-player" ref={ref} />
  </div>;
}
