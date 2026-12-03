// Écran de code à 4 chiffres (version en ligne). Demandé une fois par appareil.
import { useEffect, useState } from 'react';
import { PIN_HASH, PIN_SALT } from './config';

const KEY = 'echo:v1:unlocked';

async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function needsLock() {
  if ((window as unknown as { echo?: { desktop?: boolean } }).echo?.desktop) return false; // app PC
  if (!window.isSecureContext || !crypto?.subtle) return false; // réseau local de la maison
  try { return localStorage.getItem(KEY) !== PIN_HASH; } catch { return true; }
}

export function Lock({ onOpen }: { onOpen: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (code.length < 4) return;
    sha256(PIN_SALT + ':' + code).then((h) => {
      if (h === PIN_HASH) { try { localStorage.setItem(KEY, PIN_HASH); } catch { /* */ } onOpen(); }
      else { setErr(true); setTimeout(() => { setCode(''); setErr(false); }, 650); }
    });
  }, [code, onOpen]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setCode((c) => (c.length < 4 ? c + e.key : c));
      if (e.key === 'Backspace') setCode((c) => c.slice(0, -1));
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  const press = (d: string) => setCode((c) => (c.length < 4 ? c + d : c));
  return <div className="lock">
    <div className="lock-in">
      <div className="lock-vinyl"><div className="vinyl spin" /></div>
      <div className="wordmark" style={{ fontSize: 44 }}>écho<span className="dot" /></div>
      <p className="soft">Entre ton code à 4 chiffres</p>
      <div className={'pins' + (err ? ' err' : '')} aria-label={`${code.length} chiffres sur 4`}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < code.length ? 'on' : ''} />)}</div>
      <div className="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((d, i) => d === '' ? <span key={i} /> :
          <button key={i} onClick={() => (d === '⌫' ? setCode((c) => c.slice(0, -1)) : press(d))} aria-label={d === '⌫' ? 'Effacer' : d}>{d === '⌫' ? <span style={{ fontSize: 24 }}>←</span> : d}</button>)}
      </div>
    </div>
  </div>;
}
