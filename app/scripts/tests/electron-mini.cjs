const { app } = require('electron'); const fs = require('fs');
const t0 = Date.now(); const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
require(require('path').join(__dirname, '../../electron/main.cjs'));
let main = null; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.on('browser-window-created', (_e, w) => {
  if (!main) { main = w; setTimeout(() => w.webContents.executeJavaScript(`(() => { const s = window.__echoDebug.getState(); const pl = s.playlists[1]; window.__echoDebug.setState({ queue: pl.tracks.map(t => t.id), index: 0, volume: 60 }); window.echo.mini(); })()`), 12000); return; }
  setTimeout(async () => {
    const wc = w.webContents; const js = (c) => wc.executeJavaScript(c);
    const box = async (sel) => JSON.parse(await js(`JSON.stringify(document.querySelector('${sel}').getBoundingClientRect())`));
    const mouse = async (type, x, y, extra = {}) => wc.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...extra });
    // survol pochette
    const cv = await box('#cover'); await mouse('mouseMove', cv.x + 30, cv.y + 30); await wait(400);
    log('survol pochette : ⤢ visible', await js(`getComputedStyle(document.querySelector('.cover .open')).opacity`));
    // volume : clic à 20 % de la hauteur depuis le bas
    const vt = await box('#vt'); await mouse('mouseMove', vt.x + 2, vt.y + vt.height * 0.8); await mouse('mouseDown', vt.x + 2, vt.y + vt.height * 0.8); await mouse('mouseUp', vt.x + 2, vt.y + vt.height * 0.8); await wait(400);
    log('volume après clic (~20)', await main.webContents.executeJavaScript('window.__echoDebug.getState().volume'));
    // la souris continue de bouger sans bouton : le volume ne doit plus changer
    await mouse('mouseMove', vt.x + 2, vt.y + 2); await wait(300);
    log('volume après simple survol (inchangé)', await main.webContents.executeJavaScript('window.__echoDebug.getState().volume'));
    // bouton suivant
    const before = await main.webContents.executeJavaScript('window.__echoDebug.getState().index');
    const nx = await box('#next'); await mouse('mouseMove', nx.x + 10, nx.y + 10); await mouse('mouseDown', nx.x + 10, nx.y + 10); await mouse('mouseUp', nx.x + 10, nx.y + 10); await wait(600);
    log('suivant : index', before, '->', await main.webContents.executeJavaScript('window.__echoDebug.getState().index'));
    // déplacement par le fond
    const p0 = w.getPosition(); const tx = await box('.txt');
    await mouse('mouseMove', tx.x + 5, tx.y + 5); await mouse('mouseDown', tx.x + 5, tx.y + 5); await mouse('mouseMove', tx.x + 60, tx.y + 5, { button: 'left' }); await mouse('mouseUp', tx.x + 60, tx.y + 5); await wait(300);
    log('position avant/après (xvfb : curseur réel non bougé)', p0, w.getPosition(), 'taille', w.getSize());
    await main.webContents.executeJavaScript('window.__echoDebug.setState({ volume: 100 })'); app.exit(0);
  }, 3000);
});
