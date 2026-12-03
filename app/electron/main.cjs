// Version PC d'Écho : ouvre la version en ligne (toujours à jour). Sans Internet, ouvre la copie intégrée (serveur local).
const { app, BrowserWindow, shell, globalShortcut, Menu, nativeImage, Tray, ipcMain, powerSaveBlocker, net } = require('electron');
const path = require('path');
const { start } = require('../server/server.cjs');
const { installAdBlock } = require('./adblock.cjs');

let win = null, tray = null, quitting = false, told = false;
let now = { playing: false, title: '' }, blocker = -1;
const ONLINE = 'https://evanpao.github.io/';
const ICON = path.join(__dirname, '..', 'dist', 'icons', 'icon-512.png');

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

async function createWindow() {
  const { port } = await start({ dir: path.join(__dirname, '..', 'dist'), port: 4321 });
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 380, minHeight: 600,
    title: 'Écho', backgroundColor: '#0b0a0e', autoHideMenuBar: true,
    icon: nativeImage.createFromPath(ICON),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  installAdBlock(win);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  const LOCAL = `http://localhost:${port}/`;
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(LOCAL) && !url.startsWith(ONLINE)) { e.preventDefault(); shell.openExternal(url); } });
  win.on('page-title-updated', (e) => e.preventDefault());
  // version en ligne d'abord (mises à jour automatiques), copie locale si pas d'Internet
  let fellBack = false;
  win.webContents.on('did-fail-load', (_e, code, _d, url, isMain) => {
    if (isMain && !fellBack && url.startsWith(ONLINE) && code !== -3) { fellBack = true; win.loadURL(LOCAL); }
  });
  try { await win.loadURL(ONLINE); } catch { if (!fellBack) { fellBack = true; await win.loadURL(LOCAL); } }
  const send = (a) => win && win.webContents.send('echo-media', a);
  // Fermer la fenêtre ne quitte pas Écho : la musique continue, l'app reste près de l'horloge (zone de notification).
  const show = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }));
  tray.setToolTip('Écho');
  const menu = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: now.title ? (now.playing ? '♪ ' : '❚❚ ') + now.title.slice(0, 60) : 'Écho', enabled: false },
    { type: 'separator' },
    { label: now.playing ? 'Pause' : 'Lecture', click: () => send('toggle') },
    { label: 'Précédent', click: () => send('prev') },
    { label: 'Suivant', click: () => send('next') },
    { type: 'separator' },
    { label: 'Ouvrir Écho', click: show },
    { label: 'Quitter Écho', click: () => { quitting = true; app.quit(); } },
  ]));
  menu();
  tray.on('click', show); tray.on('double-click', show);
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!told && process.platform === 'win32') { told = true; tray.displayBalloon({ iconType: 'info', title: 'Écho continue de jouer', content: 'Écho est près de l’horloge. Clic droit sur son icône pour mettre en pause ou quitter.' }); }
  });
  // Recherche dans tout YouTube : seule la recherche interne de YouTube est autorisée.
  ipcMain.removeHandler('echo-yt');
  ipcMain.handle('echo-yt', async (_e, p, body) => {
    if (typeof p !== 'string' || !/^\/youtubei\/v1\/(search|next)(\?|$)/.test(p) || typeof body !== 'string' || body.length > 20000) throw new Error('refusé');
    const r = await net.fetch('https://www.youtube.com' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  });
  ipcMain.on('echo-state', (_e, st) => {
    now = st; menu(); tray.setToolTip(st.title ? `Écho · ${st.title}` : 'Écho');
    if (st.playing && blocker < 0) blocker = powerSaveBlocker.start('prevent-app-suspension');
    if (!st.playing && blocker >= 0) { powerSaveBlocker.stop(blocker); blocker = -1; }
  });
  globalShortcut.register('MediaPlayPause', () => send('toggle'));
  globalShortcut.register('MediaNextTrack', () => send('next'));
  globalShortcut.register('MediaPreviousTrack', () => send('prev'));
}

app.whenReady().then(createWindow);
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (quitting) app.quit(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
