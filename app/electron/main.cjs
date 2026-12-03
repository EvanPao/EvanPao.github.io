// Version PC d'Écho : une fenêtre + le serveur local (qui sert aussi l'app au téléphone sur le Wi-Fi).
const { app, BrowserWindow, shell, globalShortcut, Menu, nativeImage } = require('electron');
const path = require('path');
const { start } = require('../server/server.cjs');

let win = null;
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
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://localhost:${port}`)) { e.preventDefault(); shell.openExternal(url); } });
  win.on('page-title-updated', (e) => e.preventDefault());
  await win.loadURL(`http://localhost:${port}/`);
  const send = (a) => win && win.webContents.send('echo-media', a);
  globalShortcut.register('MediaPlayPause', () => send('toggle'));
  globalShortcut.register('MediaNextTrack', () => send('next'));
  globalShortcut.register('MediaPreviousTrack', () => send('prev'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
