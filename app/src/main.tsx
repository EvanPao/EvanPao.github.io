import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { Lock, needsLock } from './Lock';
import { useState } from 'react';

function Root() {
  const [locked, setLocked] = useState(needsLock);
  return locked ? <Lock onOpen={() => setLocked(false)} /> : <App />;
}

createRoot(document.getElementById('root')!).render(<Root />);

// Mode hors ligne (PWA) : seulement là où le navigateur l'autorise (https ou localhost)
if ('serviceWorker' in navigator && window.isSecureContext && !import.meta.env.DEV) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
