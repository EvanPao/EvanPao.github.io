import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { Lock, needsLock } from './Lock';
import { useState } from 'react';
import { getState } from './lib/store';

function Root() {
  const [locked, setLocked] = useState(needsLock);
  return locked ? <Lock onOpen={() => setLocked(false)} /> : <App />;
}

// App PC : affichage allégé (pas de flou en temps réel, plus fluide et sans écran noir sous Windows)
if ((window as unknown as { echo?: { pc?: boolean } }).echo?.pc) {
  document.documentElement.classList.add('pc');
  // clic roulette (bouton du milieu) : rien (pas de défilement automatique ni d'ouverture de fenêtre)
  const stop = (e: MouseEvent) => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); } };
  addEventListener('mousedown', stop, true); addEventListener('auxclick', stop, true);
}

createRoot(document.getElementById('root')!).render(<Root />);

// Retour dans l'app après un moment : si une nouvelle version d'Écho est en ligne, on la charge
// (sauf pendant la musique, pour ne pas la couper).
let hiddenAt = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const pc = document.documentElement.classList.contains('pc'); // PC : seulement après une longue absence
  if (!hiddenAt || Date.now() - hiddenAt < (pc ? 45 : 3) * 60e3 || getState().playing || import.meta.env.DEV) return;
  try {
    const html = await (await fetch('/', { cache: 'no-store' })).text();
    const live = html.match(/assets\/index-[\w-]+\.js/)?.[0];
    const mine = [...document.scripts].map((s) => s.src).find((s) => /assets\/index-/.test(s));
    if (live && mine && !mine.includes(live)) location.reload();
  } catch { /* hors ligne */ }
});

// Mode hors ligne (PWA) : seulement là où le navigateur l'autorise (https ou localhost)
if ('serviceWorker' in navigator && window.isSecureContext && !import.meta.env.DEV) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
