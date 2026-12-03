// Version PC d'Écho : ouvre la version en ligne (toujours à jour). Sans Internet, ouvre la copie intégrée (serveur local).
const { app, BrowserWindow, shell, globalShortcut, Menu, nativeImage } = require('electron');
const path = require('path');
const { start } = require('../server/server.cjs');
const { installAdBlock } = require('./adblock.cjs');

let win = null;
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
  globalShortcut.register('MediaPlayPause', () => send('toggle'));
  globalShortcut.register('MediaNextTrack', () => send('next'));
  globalShortcut.register('MediaPreviousTrack', () => send('prev'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
