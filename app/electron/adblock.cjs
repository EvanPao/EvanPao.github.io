// Bloqueur de pubs de l'app PC (usage personnel) :
// 1) coupe les requêtes vers les serveurs publicitaires ;
// 2) dans le lecteur YouTube, passe les pubs vidéo qui arriveraient quand même et ferme les bannières.
const { session } = require('electron');

const BLOCK = [
  // exactement la même liste que l'app iPhone (qui enchaîne les sons sans attente)
  '*://*.doubleclick.net/*', '*://*.googlesyndication.com/*', '*://*.googleadservices.com/*', '*://*.adservice.google.com/*',
  '*://*.youtube.com/pagead/*', '*://*.youtube.com/api/stats/ads*', '*://*.youtube.com/get_midroll_*', '*://*.youtube.com/ptracking*',
  '*://*.youtube-nocookie.com/pagead/*', '*://*.youtube-nocookie.com/api/stats/ads*',
];

// Même méthode que l'app iPhone : toute pub est coupée, accélérée et envoyée à sa fin, tout de suite.
const SKIPPER = `(() => {
  if (window.__echoSkip) return; window.__echoSkip = true;
  let muted = false;
  const tick = () => {
    const p = document.querySelector('.html5-video-player'); const v = document.querySelector('video');
    const ad = p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'));
    if (ad && v) {
      if (!v.muted) { v.muted = true; muted = true; }
      if (isFinite(v.duration) && v.duration > 0) v.currentTime = v.duration;
      v.playbackRate = 16;
    } else if (v) {
      if (muted) { v.muted = false; v.playbackRate = 1; muted = false; }
      // sécurité : hors pub, la vidéo ne reste jamais muette ou accélérée par erreur
      try { if (v.muted && p && typeof p.isMuted === 'function' && !p.isMuted()) v.muted = false; } catch (e) {}
      if (v.playbackRate > 2) v.playbackRate = 1;
    }
    document.querySelectorAll('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-overlay-close-button').forEach((b) => b.click());
    document.querySelectorAll('.ytp-ad-overlay-container, .ytp-ad-image-overlay').forEach((e) => { e.style.display = 'none'; });
  };
  setInterval(() => {
    tick();
    // réaction immédiate quand une pub commence ou finit (changement de classe du lecteur)
    const p = document.querySelector('.html5-video-player');
    if (p && !p.__echoObs) { p.__echoObs = true; new MutationObserver(tick).observe(p, { attributes: true, attributeFilter: ['class'] }); }
  }, 250);
})();`;

function installAdBlock(win) {
  session.defaultSession.webRequest.onBeforeRequest({ urls: BLOCK }, (_d, cb) => cb({ cancel: true }));
  let timer = null;
  const inject = () => {
    // fenêtre fermée (ou deuxième Écho qui se referme) : on arrête tout, sans erreur
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) { clearInterval(timer); return; }
    try {
      for (const f of win.webContents.mainFrame.framesInSubtree) {
        if (/youtube(-nocookie)?\.com\/embed\//.test(f.url)) f.executeJavaScript(SKIPPER).catch(() => {});
      }
    } catch { /* cadre en cours de rechargement */ }
  };
  win.webContents.on('did-frame-finish-load', inject);
  timer = setInterval(inject, 3000); // le lecteur peut être recréé
  win.on('closed', () => clearInterval(timer));
}

module.exports = { installAdBlock };
