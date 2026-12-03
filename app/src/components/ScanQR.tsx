// Scanner un code de synchronisation avec la webcam du PC (ou la caméra du téléphone).
import { useEffect, useRef, useState } from 'react';
import { applySync } from '../lib/data';
import { toast } from '../lib/store';
import { haptic } from '../lib/feel';

export function ScanQR({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [msg, setMsg] = useState('Montre le code affiché sur l’iPhone à la caméra.');
  const done = useRef(new Set<string>());
  useEffect(() => {
    let stream: MediaStream | null = null, raf = 0, alive = true;
    const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    (async () => {
      const jsQR = (await import('jsqr')).default;
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }); }
      catch { setMsg('Caméra indisponible. Utilise « Coller un code » à la place.'); return; }
      if (!alive) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current!; v.srcObject = stream; await v.play().catch(() => {});
      let total = 0;
      const tick = async () => {
        if (!alive) return;
        if (v.videoWidth) {
          canvas.width = v.videoWidth; canvas.height = v.videoHeight; ctx.drawImage(v, 0, 0);
          const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
          const m = code?.data.match(/^echo:\/\/sync#(.+)$/);
          if (m && !done.current.has(m[1])) {
            done.current.add(m[1]); haptic('success');
            const parts = m[1].match(/^(\d+)\.(\d+)\./); total = parts ? +parts[2] : 1;
            const r = await applySync(m[1]); toast(r);
            if (done.current.size >= total) { setMsg('Synchronisation terminée.'); setTimeout(onClose, 900); return; }
            setMsg(`Code ${done.current.size} sur ${total} reçu. Montre le suivant.`);
          }
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
    })();
    return () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onClose]);
  return <div className="scan-modal" role="dialog" aria-label="Scanner un code">
    <div className="scan-box glass">
      <video ref={video} playsInline muted />
      <div className="scan-frame" aria-hidden="true" />
      <p>{msg}</p>
      <button className="btn ghost" onClick={onClose}>Fermer</button>
    </div>
  </div>;
}

export function PasteCode() {
  const [v, setV] = useState('');
  const go = async () => {
    const codes = v.match(/echo:\/\/sync#\S+/g) || [];
    if (!codes.length) { toast('Aucun code Écho trouvé dans le texte collé.'); return; }
    for (const c of codes) toast(await applySync(c.replace(/^echo:\/\/sync#/, '')));
    setV('');
  };
  return <form className="paste-code" onSubmit={(e) => { e.preventDefault(); go(); }}>
    <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Colle ici un lien echo://sync…" aria-label="Code de synchronisation" />
    <button className="btn ghost" disabled={!v.trim()}>Importer</button>
  </form>;
}
