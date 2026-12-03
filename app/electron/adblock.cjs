// Bloqueur de pubs de l'app PC (usage personnel) :
// 1) coupe les requêtes vers les serveurs publicitaires ;
// 2) dans le lecteur YouTube, passe les pubs vidéo qui arriveraient quand même et ferme les bannières.
const { session } = require('electron');

const BLOCK = [
  '*://*.doubleclick.net/*', '*://*.googlesyndication.com/*', '*://*.googleadservices.com/*', '*://*.adservice.google.com/*',
  '*://*.youtube.com/pagead/*', '*://*.youtube.com/api/stats/ads*', '*://*.youtube.com/get_midroll_*', '*://*.youtube.com/ptracking*',
  '*://*.youtube-nocookie.com/pagead/*', '*://*.youtube-nocookie.com/api/stats/ads*',
];

const SKIPPER = `(() => {
  if (window.__echoSkip) return; window.__echoSkip = true;
  let muted = false;
  setInterval(() => {
    const p = document.querySelector('.html5-video-player'); const v = document.querySelector('video');
    const ad = p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'));
    if (ad && v) {
      if (!v.muted) { v.muted = true; muted = true; }
      if (isFinite(v.duration) && v.duration > 0) v.currentTime = v.duration;
      v.playbackRate = 16;
    } else if (v && muted) { v.muted = false; v.playbackRate = 1; muted = false; }
    document.querySelectorAll('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-overlay-close-button').forEach((b) => b.click());
    document.querySelectorAll('.ytp-ad-overlay-container, .ytp-ad-image-overlay, .ytp-ad-module .ytp-ad-overlay-slot').forEach((e) => { e.style.display = 'none'; });
  }, 250);
})();`;

function installAdBlock(win) {
  session.defaultSession.webRequest.onBeforeRequest({ urls: BLOCK }, (_d, cb) => cb({ cancel: true }));
  const inject = () => {
    for (const f of win.webContents.mainFrame.framesInSubtree) {
      if (/youtube(-nocookie)?\.com\/embed\//.test(f.url)) f.executeJavaScript(SKIPPER).catch(() => {});
    }
  };
  win.webContents.on('did-frame-finish-load', inject);
  setInterval(inject, 3000); // le lecteur peut être recréé
}

module.exports = { installAdBlock };
