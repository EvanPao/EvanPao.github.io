// « Garder l'écran allumé » : l'écran ne se met pas en veille pendant la lecture (API Screen Wake Lock, iOS 16.4+).
import { useEffect } from 'react';
import { toast, useStore } from './store';

type Sentinel = { release: () => Promise<void>; released: boolean };
const api = () => (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock;
export const wakeLockSupported = () => !!api();

export function useWakeLock() {
  const on = useStore((s) => s.keepAwake), playing = useStore((s) => s.playing);
  useEffect(() => {
    if (!on || !playing || !api()) return;
    let lock: Sentinel | null = null, alive = true;
    const get = () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) api()!.request('screen').then((l) => { if (alive) lock = l; else l.release(); }).catch(() => { /* refusé (batterie faible…) */ }); };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { alive = false; document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); };
  }, [on, playing]);
}

export function wakeHint(on: boolean) {
  toast(on ? 'Écran toujours allumé pendant la lecture.' : 'L’écran se met de nouveau en veille normalement.');
}
