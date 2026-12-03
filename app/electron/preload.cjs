const { contextBridge, ipcRenderer, webFrame } = require('electron');

// ---------- Dans le lecteur intégré : réglages de lecture (démarrage direct de la musique) ----------
const YT_CLEAN = `(() => {
  if (window.__echoClean) return; window.__echoClean = true;
  const KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];
  const prune = (o) => { try { if (o && typeof o === 'object') { for (const k of KEYS) if (k in o) delete o[k]; if (o.playerResponse && typeof o.playerResponse === 'object') for (const k of KEYS) delete o.playerResponse[k]; } } catch (e) {} return o; };
  const parse = JSON.parse; JSON.parse = function () { return prune(parse.apply(this, arguments)); };
  const rj = Response.prototype.json; Response.prototype.json = function () { return rj.apply(this, arguments).then(prune); };
  try { let ipr; Object.defineProperty(window, 'ytInitialPlayerResponse', { configurable: true, get: () => ipr, set: (v) => { ipr = prune(v); } }); } catch (e) {}
  window.__echoSkip = true; let muted = false;
  setInterval(() => {
    const p = document.querySelector('.html5-video-player'); const v = document.querySelector('video'); if (!v) return;
    const ad = p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'));
    if (ad) {
      if (!v.muted) { v.muted = true; muted = true; }
      if (isFinite(v.duration) && v.duration > 0) v.currentTime = v.duration;
      v.playbackRate = 16;
      document.querySelectorAll('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-overlay-close-button').forEach((b) => b.click());
    } else {
      if (muted) { v.muted = false; v.playbackRate = 1; muted = false; }
      try { if (v.muted && p && typeof p.isMuted === 'function' && !p.isMuted()) v.muted = false; } catch (e) {}
      if (v.playbackRate > 2) v.playbackRate = 1;
    }
  }, 50);
})();`;
const host = (() => { try { return location.hostname; } catch { return ''; } })();
const isYT = /(^|\.)youtube(-nocookie)?\.com$/.test(host);
if (isYT) { try { webFrame.executeJavaScript(YT_CLEAN); } catch { /* */ } }

// ---------- Dans la page d'Écho uniquement : le pont vers l'app ----------
if (!isYT && process.isMainFrame) {
let version = '';
try { version = ipcRenderer.sendSync('echo-version'); } catch { /* */ }
contextBridge.exposeInMainWorld('echo', {
  desktop: true, pc: true, version,
  // barre de titre aux couleurs d'Écho (boutons Windows intégrés en haut à droite)
  titlebar: process.platform === 'win32',
  setTitlebar: (color, symbol) => ipcRenderer.send('echo-titlebar', String(color || ''), String(symbol || '')),
  onMedia: (cb) => ipcRenderer.on('echo-media', (_e, a) => cb(a)),
  ytFetch: (p, body) => ipcRenderer.invoke('echo-yt', p, body),
  // état de lecture -> icône près de l'horloge, mini-lecteur, notifications, boutons de la barre des tâches
  setState: (playing, title, artist, id) => ipcRenderer.send('echo-state', { playing: !!playing, title: String(title || ''), artist: String(artist || ''), id: String(id || '') }),
  setPref: (k, v) => ipcRenderer.send('echo-pref', String(k), v),
  mini: () => ipcRenderer.send('echo-mini'),
  mem: () => ipcRenderer.invoke('echo-mem'),
  onVolume: (cb) => ipcRenderer.on('echo-volume', (_e, v) => cb(v)),
  setTheme: (a, b) => ipcRenderer.send('echo-theme', String(a || ''), String(b || '')),
  setVol: (v, muted) => ipcRenderer.send('echo-vol', +v || 0, !!muted),
  onBg: (cb) => ipcRenderer.on('echo-bg', (_e, on) => cb(!!on)),
  setProgress: (t, d) => ipcRenderer.send('echo-progress', +t || 0, +d || 0),
  restart: () => ipcRenderer.send('echo-restart'),
});
}
