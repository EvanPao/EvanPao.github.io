// Bloqueur de pubs de l'app PC (usage personnel) :
// 1) coupe les requêtes vers les serveurs publicitaires ;
// 2) dans le lecteur YouTube, passe les pubs vidéo qui arriveraient quand même et ferme les bannières.
const { session } = require('electron');

const BLOCK = [
  '*://*.doubleclick.net/*', '*://*.googlesyndication.com/*', '*://*.googleadservices.com/*', '*://*.adservice.google.com/*',
  '*://*.youtube.com/pagead/*', '*://*.youtube.com/api/stats/ads*', '*://*.youtube-nocookie.com/pagead/*', '*://*.youtube-nocookie.com/api/stats/ads*',
  // (ptracking et get_midroll ne sont plus bloqués : le lecteur pouvait rester bloqué en pause en les attendant)
];

const SKIPPER = `(() => {
  if (window.__echoSkip) return; window.__echoSkip = true;
  const tick = () => {
    const p = document.querySelector('.html5-video-player'); if (!p) return;
    const v = p.querySelector('video');
    // une vraie pub : classe « ad-showing » ET module de pub présent dans le lecteur
    const ad = p.classList.contains('ad-showing') && !!p.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-text, .ytp-ad-preview-container, .video-ads .ytp-ad-module > *');
    if (ad && v) {
      if (!v.muted) { v.muted = true; v.__echoMuted = true; }
      if (v.playbackRate !== 16) { v.playbackRate = 16; v.__echoFast = true; }
      if (isFinite(v.duration) && v.duration > 0 && v.duration < 180) v.currentTime = v.duration;
    } else if (v) {
      // plus de pub : son et vitesse normale tout de suite (même si la vidéo a changé entre-temps)
      if (v.__echoMuted) { v.muted = false; v.__echoMuted = false; }
      if (v.__echoFast) { v.playbackRate = 1; v.__echoFast = false; }
      // ceinture et bretelles : si le lecteur dit « son activé » mais que la vidéo est muette ou accélérée, on répare
      try { if (v.muted && typeof p.isMuted === 'function' && !p.isMuted()) v.muted = false; } catch (e) {}
      if (v.playbackRate > 2) v.playbackRate = 1;
    }
    document.querySelectorAll('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-overlay-close-button').forEach((b) => b.click());
  };
  // réagit dès que le lecteur change d'état (pub qui commence / finit), plus une vérification régulière
  const watch = () => { const p = document.querySelector('.html5-video-player'); if (p && !p.__echoObs) { p.__echoObs = true; new MutationObserver(tick).observe(p, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true }); } };
  setInterval(() => { watch(); tick(); }, 250);
  document.addEventListener('loadedmetadata', tick, true);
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
