// Sensations : petites vibrations (app iPhone) et transitions fluides entre le mini-lecteur et le lecteur.
import { flushSync } from 'react-dom';

type Kind = 'light' | 'medium' | 'success' | 'select';
export function haptic(k: Kind = 'light') {
  (window as unknown as { echo?: { haptic?: (k: string) => void } }).echo?.haptic?.(k);
}

// La pochette du mini-lecteur grandit jusqu'à la grande pochette (et inversement), quand le navigateur le permet.
export function morph(update: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!d.startViewTransition || reduce || innerWidth > 900) { update(); return; }
  d.startViewTransition(() => flushSync(update));
}
