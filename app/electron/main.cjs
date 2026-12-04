// Version PC d'Écho : ouvre la version en ligne (toujours à jour). Sans Internet, ouvre la copie intégrée (serveur local).
const { app, BrowserWindow, shell, globalShortcut, Menu, nativeImage, Tray, ipcMain, powerSaveBlocker, net, Notification, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { start } = require('../server/server.cjs');
const { installPlayer } = require('./player-net.cjs');

const alive = () => !!win && !win.isDestroyed() && !win.webContents.isDestroyed();
let win = null, tray = null, quitting = false, told = false;
let now = { playing: false, title: '', artist: '', id: '' }, blocker = -1;
let vol = { v: 100, muted: false }, theme = null, moveFrom = null;
let mini = null, prefs = { notify: true }, update = null, lastNotified = '';
const REPO = 'EvanPao/EvanPao.github.io';
const EXE = process.env.PORTABLE_EXECUTABLE_FILE || '';
const IC = (n) => nativeImage.createFromPath(path.join(__dirname, 'icons', n + '.png'));
// identifiant neuf : Windows gardait en mémoire l'icône Electron associée à l'ancien
const AUMID = 'Echo.Musique.PC';
app.setAppUserModelId(AUMID);
const ICO = path.join(process.resourcesPath || '', 'icon.ico');
// La page demande la version dès son ouverture (appel bloquant) : la réponse doit exister AVANT la fenêtre,
// sinon la page reste figée sur un écran noir.
ipcMain.on('echo-version', (e) => { e.returnValue = app.getVersion(); });
// Écran noir quand la fenêtre revient (réduite, cachée près de l'horloge, derrière une autre) : bug connu de Chromium sous Windows
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
// (l'accélération graphique reste activée : sans elle, chaque vidéo mettait beaucoup plus longtemps à démarrer)
app.commandLine.appendSwitch('disable-background-timer-throttling');
// liens echo://sync#… (code de synchronisation envoyé depuis l'iPhone)
// ---------- Installation locale (démarrage rapide) ----------
// Le fichier téléchargé (« portable ») se décompresse en entier à chaque lancement : plusieurs secondes d'attente.
// Au premier lancement, Écho se copie donc une fois pour toutes dans un dossier à lui et crée un raccourci
// (Bureau + menu Démarrer). Les lancements suivants partent de cette copie : plus de décompression, démarrage immédiat.
const ROOT = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'EchoApp');
const UPD = path.join(ROOT, 'Echo-update.exe'), UPD_INFO = path.join(ROOT, 'update.json');
const INSTALLED = process.platform === 'win32' && app.isPackaged && process.execPath.toLowerCase().startsWith(ROOT.toLowerCase() + path.sep);
function cleanEnv() { const env = { ...process.env }; for (const k of Object.keys(env)) if (/^PORTABLE_EXECUTABLE_/.test(k)) delete env[k]; return env; }
function installAndRelaunch() {
  if (process.platform !== 'win32' || !app.isPackaged || INSTALLED || !EXE) return false;
  try {
    const ofs = require('original-fs'); // (fs d'Electron traite app.asar comme un dossier : on veut une copie telle quelle)
    const src = path.dirname(process.execPath), dst = path.join(ROOT, 'app-' + app.getVersion());
    const exe = path.join(dst, path.basename(process.execPath));
    if (!ofs.existsSync(path.join(dst, '.ok'))) {
      ofs.rmSync(dst, { recursive: true, force: true }); ofs.mkdirSync(dst, { recursive: true });
      ofs.cpSync(src, dst, { recursive: true }); ofs.writeFileSync(path.join(dst, '.ok'), '');
    }
    const link = { target: exe, cwd: dst, icon: exe, iconIndex: 0, appUserModelId: AUMID, description: 'Écho' };
    for (const f of [path.join(app.getPath('desktop'), 'Écho.lnk'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Écho.lnk')]) {
      try { shell.writeShortcutLink(f, ofs.existsSync(f) ? 'replace' : 'create', link); } catch { /* */ }
    }
    // anciennes versions : on fait le ménage (celles encore ouvertes seront retirées la prochaine fois)
    try { for (const d of ofs.readdirSync(ROOT)) if (/^app-/.test(d) && d !== 'app-' + app.getVersion()) ofs.rmSync(path.join(ROOT, d), { recursive: true, force: true }); } catch { /* */ }
    try { ofs.rmSync(UPD_INFO, { force: true }); } catch { /* */ }
    try { app.setAsDefaultProtocolClient('echo', exe, []); } catch { /* */ }
    app.releaseSingleInstanceLock();
    spawn(exe, process.argv.slice(1).filter((a) => /^echo:\/\//i.test(a)), { detached: true, stdio: 'ignore', env: cleanEnv(), cwd: dst }).unref();
    return true;
  } catch { return false; }
}
// copie installée : une mise à jour déjà téléchargée s'installe au lancement
function runPendingUpdate() {
  if (!INSTALLED) return false;
  try {
    const info = JSON.parse(fs.readFileSync(UPD_INFO, 'utf8'));
    if (info && newer(info.v, app.getVersion()) && fs.existsSync(UPD) && fs.statSync(UPD).size === info.size) {
      app.releaseSingleInstanceLock();
      spawn(UPD, [], { detached: true, stdio: 'ignore', env: cleanEnv() }).unref();
      return true;
    }
  } catch { /* pas de mise à jour en attente */ }
  try { fs.rmSync(UPD, { force: true }); fs.rmSync(UPD_INFO, { force: true }); } catch { /* */ }
  return false;
}
if (process.platform === 'win32' && !EXE) { try { app.setAsDefaultProtocolClient('echo'); } catch { /* */ } }
const syncFrom = (argv) => (argv || []).find((a) => /^echo:\/\/sync/i.test(a));
let pendingLink = syncFrom(process.argv);
function deliverLink(url) {
  if (!url || !alive()) { pendingLink = url; return; }
  const h = decodeURI(url).replace(/^echo:\/\/sync\/?#?/i, '');
  win.webContents.executeJavaScript(`(function (h) { if (window.__echoImport) window.__echoImport(h); else window.__echoPendingImport = h; })(${JSON.stringify(h)})`).catch(() => {});
}
const ONLINE = 'https://evanpao.github.io/';
const ICON = path.join(__dirname, '..', 'dist', 'icons', 'icon-pc.png');

// Écho tourne déjà (près de l'horloge) : on le remet au premier plan et cette copie s'arrête aussitôt.
const firstInstance = app.requestSingleInstanceLock();
if (!firstInstance) app.exit(0);
// une erreur imprévue ne doit jamais afficher de fenêtre d'erreur en boucle : on la note dans un fichier
process.on('uncaughtException', (e) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'erreurs.log'), `${new Date().toISOString()} ${e && e.stack || e}\n`); } catch { /* */ } });
app.on('second-instance', (_e, argv) => { if (alive()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } const l = syncFrom(argv); if (l) deliverLink(l); });

async function createWindow() {
  const { port } = await start({ dir: path.join(__dirname, '..', 'dist'), port: 4321 });
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 380, minHeight: 600,
    title: 'Écho', backgroundColor: '#0b0a0e', autoHideMenuBar: true, show: false,
    ...(process.platform === 'win32' ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#0b0a0e', symbolColor: '#f3efe9', height: 36 } } : {}),
    icon: fs.existsSync(ICO) ? ICO : nativeImage.createFromPath(ICON),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, nodeIntegrationInSubFrames: true },
  });
  Menu.setApplicationMenu(null);
  // icône de la barre des tâches : donnée directement à Windows (fichier .ico à côté de l'app)
  if (process.platform === 'win32') {
    try { win.setAppDetails({ appId: AUMID, appIconPath: fs.existsSync(ICO) ? ICO : (EXE || process.execPath), appIconIndex: 0, relaunchCommand: EXE ? `"${EXE}"` : undefined, relaunchDisplayName: 'Écho' }); } catch { /* */ }
    try { if (fs.existsSync(ICO)) win.setIcon(ICO); } catch { /* */ }
  }
  installPlayer(win);
  // Écho ne télécharge jamais rien depuis Internet : seule la sauvegarde créée dans Réglages (fichier local) est autorisée
  win.webContents.session.on('will-download', (e, item) => { if (!/^(blob|data):/i.test(item.getURL())) { e.preventDefault(); item.cancel(); } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  const LOCAL = `http://localhost:${port}/`;
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(LOCAL) && !url.startsWith(ONLINE)) { e.preventDefault(); shell.openExternal(url); } });
  win.on('page-title-updated', (e) => e.preventDefault());
  // page plantée ou figée : on la recharge tout de suite au lieu de laisser un écran noir
  win.webContents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 300); });
  let hang = null;
  win.on('unresponsive', () => { clearTimeout(hang); hang = setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.forcefullyCrashRenderer(); }, 8000); });
  win.on('responsive', () => clearTimeout(hang));
  // clic sur la roulette (bouton du milieu) : pas de défilement automatique ni de nouvelle fenêtre
  win.webContents.on('did-finish-load', () => win.webContents.executeJavaScript(`(() => { if (window.__echoMid) return; window.__echoMid = 1;
    const stop = (e) => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); } };
    addEventListener('mousedown', stop, true); addEventListener('auxclick', stop, true); })()`).catch(() => {}));
  // version en ligne d'abord (mises à jour automatiques), copie locale si pas d'Internet
  let fellBack = false;
  win.webContents.on('did-fail-load', (_e, code, _d, url, isMain) => {
    if (isMain && !fellBack && url.startsWith(ONLINE) && code !== -3) { fellBack = true; win.loadURL(LOCAL).catch(() => {}); }
  });
  win.webContents.on('did-finish-load', () => { if (pendingLink) { const l = pendingLink; pendingLink = null; setTimeout(() => deliverLink(l), 1500); } thumbbar(); });
  // la fenêtre s'affiche quand la page est prête (plus de grand écran noir au démarrage)
  let shown = false; const reveal = () => { if (!shown && win && !win.isDestroyed()) { shown = true; win.show(); } };
  win.once('ready-to-show', reveal); setTimeout(reveal, 6000);
  // connexion trop lente : on ouvre la copie intégrée plutôt que d'attendre
  const slow = setTimeout(() => { if (!fellBack && !shown && win && !win.isDestroyed()) { fellBack = true; win.loadURL(LOCAL).catch(() => {}); } }, 8000);
  // pas d'attente ici : tout le reste (commandes, icône près de l'horloge…) se met en place pendant le chargement
  win.loadURL(ONLINE).then(() => clearTimeout(slow)).catch(() => { if (!fellBack && alive()) { fellBack = true; win.loadURL(LOCAL).catch(() => {}); } });
  const send = (a) => alive() && win.webContents.send('echo-media', a);
  // Fermer la fenêtre ne quitte pas Écho : la musique continue, l'app reste près de l'horloge (zone de notification).
  const show = () => { if (!alive()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }));
  tray.setToolTip('Écho');
  const menu = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: now.title ? (now.playing ? '♪ ' : '❚❚ ') + now.title.slice(0, 60) : 'Écho', enabled: false },
    { type: 'separator' },
    { label: now.playing ? 'Pause' : 'Lecture', click: () => send('toggle') },
    { label: 'Précédent', click: () => send('prev') },
    { label: 'Suivant', click: () => send('next') },
    { type: 'separator' },
    { label: 'Mini-lecteur', click: toggleMini },
    ...(update?.ready ? [{ label: `Redémarrer pour mettre à jour (v${update.v})`, click: () => applyUpdate(true) }] : []),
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
  // ---------- mini-lecteur ----------
  const miniFile = path.join(app.getPath('userData'), 'mini.json');
  function toggleMini() {
    if (mini) { mini.close(); return; }
    let pos = null; try { pos = JSON.parse(fs.readFileSync(miniFile, 'utf8')); } catch { /* */ }
    const wa = screen.getPrimaryDisplay().workArea;
    const W = 410, H = 100;
    const inside = pos && screen.getAllDisplays().some((d) => pos.x >= d.workArea.x && pos.y >= d.workArea.y && pos.x + W <= d.workArea.x + d.workArea.width && pos.y + H <= d.workArea.y + d.workArea.height);
    mini = new BrowserWindow({ width: W, height: H, x: inside ? pos.x : wa.x + wa.width - W - 16, y: inside ? pos.y : wa.y + wa.height - H - 16,
      frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true, skipTaskbar: true, show: false,
      title: 'Écho', icon: nativeImage.createFromPath(ICON),
      webPreferences: { preload: path.join(__dirname, 'mini-preload.cjs'), contextIsolation: true, sandbox: true } });
    // reste au-dessus de tout, même d'un jeu ou d'une vidéo en plein écran (sauf plein écran « exclusif » de certains jeux)
    const top = () => { try { mini.setAlwaysOnTop(true, 'screen-saver'); } catch { /* */ } };
    top(); try { mini.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); } catch { /* */ }
    // il ne disparaît que si tu le fermes : réduit (Win+D, « Afficher le bureau ») ou caché, il revient tout seul
    mini.on('minimize', () => setTimeout(() => { if (mini && !mini.isDestroyed()) { mini.restore(); mini.showInactive(); top(); } }, 50));
    mini.on('hide', () => setTimeout(() => { if (mini && !mini.isDestroyed() && !mini.isVisible()) { mini.showInactive(); top(); } }, 50));
    // un jeu qui passe en plein écran peut se mettre devant : on reprend la première place régulièrement
    const keep = setInterval(() => {
      if (!mini || mini.isDestroyed()) { clearInterval(keep); return; }
      if (mini.isMinimized()) mini.restore();
      if (!mini.isVisible()) mini.showInactive();
      // pas quand la souris est dessus (sinon Windows peut perdre le survol et les clics)
      const c = screen.getCursorScreenPoint(), b = mini.getBounds();
      if (c.x >= b.x && c.x <= b.x + b.width && c.y >= b.y && c.y <= b.y + b.height) return;
      if (!mini.isFocused()) { top(); try { mini.moveTop(); } catch { /* */ } }
    }, 2500);
    mini.on('closed', () => clearInterval(keep));
    mini.loadFile(path.join(__dirname, 'mini.html'));
    mini.once('ready-to-show', () => { mini.showInactive(); mini.webContents.send('mini-state', now); mini.webContents.send('mini-vol', vol); if (theme) mini.webContents.send('mini-theme', theme); });
    mini.on('moved', () => { try { const [x, y] = mini.getPosition(); fs.writeFileSync(miniFile, JSON.stringify({ x, y })); } catch { /* */ } });
    mini.on('closed', () => { mini = null; });
  }
  ipcMain.removeAllListeners('mini-cmd');
  ipcMain.on('mini-cmd', (_e, a) => {
    if (a === 'open') { show(); return; }
    if (a === 'close') { mini?.close(); return; }
    // déplacement du mini-lecteur (suit la souris)
    if (a === 'move-start' && mini) { const c = screen.getCursorScreenPoint(), [x, y] = mini.getPosition(), [w, h] = mini.getSize(); moveFrom = { cx: c.x, cy: c.y, x, y, w, h }; return; }
    if (a === 'move' && mini && moveFrom) { const c = screen.getCursorScreenPoint(); mini.setBounds({ x: Math.round(moveFrom.x + c.x - moveFrom.cx), y: Math.round(moveFrom.y + c.y - moveFrom.cy), width: moveFrom.w, height: moveFrom.h }); return; }
    if (a === 'move-end') { moveFrom = null; if (mini) try { const [x, y] = mini.getPosition(); fs.writeFileSync(miniFile, JSON.stringify({ x, y })); } catch { /* */ } return; }
    if (['toggle', 'next', 'prev'].includes(a)) send(a);
    // volume réglé depuis le mini-lecteur
    const m = /^vol:(\d{1,3})$/.exec(String(a)); if (m && alive()) win.webContents.send('echo-volume', Math.min(100, +m[1]));
    if (a === 'mute' && alive()) win.webContents.send('echo-volume', 'mute');
  });
  ipcMain.removeAllListeners('echo-mini');
  ipcMain.on('echo-mini', toggleMini);
  ipcMain.removeAllListeners('echo-pref');
  ipcMain.on('echo-pref', (_e, k, v) => { if (k === 'notify') prefs.notify = !!v; });
  ipcMain.removeAllListeners('echo-titlebar');
  ipcMain.on('echo-titlebar', (_e, color, symbol) => {
    if (process.platform !== 'win32' || !win || !/^#[0-9a-f]{6}$/i.test(color) || !/^#[0-9a-f]{6}$/i.test(symbol)) return;
    try { win.setTitleBarOverlay({ color, symbolColor: symbol, height: 36 }); } catch { /* */ }
  });
  // mémoire utilisée par toute l'app (affichée dans les réglages)
  ipcMain.removeHandler('echo-mem');
  ipcMain.handle('echo-mem', () => { try { return Math.round(app.getAppMetrics().reduce((n, m) => n + (m.memory?.workingSetSize || 0), 0) / 1024); } catch { return 0; } });
  // fenêtre réduite ou cachée : la page met ses animations en pause (seul le son continue)
  const bg = (on) => { if (alive()) win.webContents.send('echo-bg', on); };
  win.on('minimize', () => bg(true)); win.on('hide', () => bg(true)); win.on('restore', () => bg(false)); win.on('show', () => bg(false));
  // position de lecture pour le mini-lecteur
  // couleurs du thème (celles de la musique en cours) pour le mini-lecteur
  const okColor = (c) => typeof c === 'string' && c.length < 60 && /^[#a-z0-9(),.%\s-]+$/i.test(c);
  ipcMain.removeAllListeners('echo-theme');
  ipcMain.on('echo-theme', (_e, a, b) => { if (!okColor(a) || !okColor(b)) return; theme = { a, b }; if (mini && !mini.isDestroyed()) mini.webContents.send('mini-theme', theme); });
  ipcMain.removeAllListeners('echo-vol');
  ipcMain.on('echo-vol', (_e, v, muted) => { vol = { v: Math.max(0, Math.min(100, +v || 0)), muted: !!muted }; if (mini && !mini.isDestroyed()) mini.webContents.send('mini-vol', vol); });
  ipcMain.removeAllListeners('echo-progress');
  ipcMain.on('echo-progress', (_e, t, d) => { if (mini && !mini.isDestroyed()) mini.webContents.send('mini-progress', { t: +t || 0, d: +d || 0 }); });
  ipcMain.removeAllListeners('echo-restart');
  ipcMain.on('echo-restart', () => { if (update?.ready) applyUpdate(true); });

  // ---------- boutons sous l'aperçu de la barre des tâches ----------
  function thumbbar() {
    if (process.platform !== 'win32' || !alive()) return;
    try {
      win.setThumbarButtons([
        { tooltip: 'Précédent', icon: IC('prev'), click: () => send('prev') },
        { tooltip: now.playing ? 'Pause' : 'Lecture', icon: IC(now.playing ? 'pause' : 'play'), click: () => send('toggle') },
        { tooltip: 'Suivant', icon: IC('next'), click: () => send('next') },
      ]);
    } catch { /* */ }
  }
  win.on('show', thumbbar);
  win.on('session-end', () => { if (update?.ready) applyUpdate(false); });

  // ---------- notification à chaque nouveau son ----------
  async function notifySong(st) {
    if (!prefs.notify || !Notification.isSupported() || !st.id || st.id === lastNotified || !st.playing) return;
    lastNotified = st.id;
    if (win.isVisible() && win.isFocused() && !win.isMinimized()) return;
    let icon;
    try { const r = await net.fetch(`https://i.ytimg.com/vi/${st.id}/mqdefault.jpg`); if (r.ok) icon = nativeImage.createFromBuffer(Buffer.from(await r.arrayBuffer())); } catch { /* */ }
    if (now.id !== st.id) return;
    const n = new Notification({ title: st.title || 'Écho', body: st.artist ? `${st.artist} · Écho` : 'Écho', icon, silent: true });
    n.on('click', show); n.show();
  }

  ipcMain.on('echo-state', (_e, st) => {
    const changed = st.playing !== now.playing;
    now = { playing: !!st.playing, title: st.title || '', artist: st.artist || '', id: st.id || '' }; menu(); tray.setToolTip(st.title ? `Écho · ${st.title}` : 'Écho');
    mini?.webContents.send('mini-state', now);
    if (changed) thumbbar();
    notifySong(now);
    if (st.playing && blocker < 0) blocker = powerSaveBlocker.start('prevent-app-suspension');
    if (!st.playing && blocker >= 0) { powerSaveBlocker.stop(blocker); blocker = -1; }
  });
  globalShortcut.register('MediaPlayPause', () => send('toggle'));
  globalShortcut.register('MediaNextTrack', () => send('next'));
  globalShortcut.register('MediaPreviousTrack', () => send('prev'));

  // ---------- mise à jour automatique de l'app PC ----------
  setTimeout(checkUpdate, 20000);
  setInterval(checkUpdate, 6 * 3600e3);
  async function checkUpdate() {
    if ((!EXE && !INSTALLED) || process.platform !== 'win32' || update?.ready) return;
    try {
      const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { 'User-Agent': 'Echo-PC', Accept: 'application/vnd.github+json' } });
      if (!r.ok) return;
      const j = await r.json();
      const v = String(j.tag_name || '').replace(/^pc-v?/, '');
      if (!newer(v, app.getVersion())) return;
      if (j.draft || j.prerelease || !/^\d+\.\d+\.\d+$/.test(v)) return;
      // sécurité : seul le fichier fabriqué par le robot de GitHub (à partir du code du dépôt), hébergé sur GitHub, est accepté
      const asset = (j.assets || []).find((a) => /portable\.exe$/i.test(a.name)); if (!asset) return;
      if (!String(asset.browser_download_url || '').startsWith(`https://github.com/${REPO}/releases/download/`)) return;
      if (asset.uploader && asset.uploader.login !== 'github-actions[bot]') return;
      if (!(asset.size > 50e6 && asset.size < 400e6)) return;
      const tmp = INSTALLED ? UPD : EXE + '.new';
      if (!(fs.existsSync(tmp) && fs.statSync(tmp).size === asset.size)) {
        const d = await net.fetch(asset.browser_download_url); if (!d.ok) return;
        const buf = Buffer.from(await d.arrayBuffer()); if (buf.length !== asset.size) return;
        fs.writeFileSync(tmp + '.part', buf); fs.renameSync(tmp + '.part', tmp);
      }
      if (INSTALLED) fs.writeFileSync(UPD_INFO, JSON.stringify({ v, size: asset.size }));
      update = { ready: true, tmp, v }; menu();
      win.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('echo-update', { detail: ${JSON.stringify(v)} }))`).catch(() => {});
      if (process.platform === 'win32') tray.displayBalloon({ iconType: 'info', title: 'Mise à jour d’Écho prête', content: `La version ${v} s’installera au prochain lancement d’Écho (ou clic droit sur l’icône → Redémarrer).` });
    } catch { /* hors ligne : on réessaiera */ }
  }
}

function newer(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) > (pb[i] || 0)) return true; if ((pa[i] || 0) < (pb[i] || 0)) return false; }
  return false;
}
// Remplace l'exe une fois Écho fermé (un petit script attend la fermeture), puis relance si demandé.
let applied = false;
function applyUpdate(relaunch) {
  if (!update?.ready || applied) { if (relaunch) { quitting = true; app.quit(); } return; }
  if (INSTALLED) { // copie installée : la mise à jour se lance elle-même (maintenant si demandé, sinon au prochain lancement)
    if (relaunch) { applied = true; try { spawn(UPD, [], { detached: true, stdio: 'ignore', env: cleanEnv() }).unref(); } catch { /* */ } quitting = true; app.quit(); }
    return;
  }
  applied = true;
  const bat = path.join(os.tmpdir(), `echo-update-${Date.now()}.cmd`);
  const q = (p) => `"${p}"`;
  fs.writeFileSync(bat, [
    '@echo off', 'set n=0', ':retry', 'ping 127.0.0.1 -n 2 > nul', 'set /a n+=1',
    `move /y ${q(update.tmp)} ${q(EXE)} > nul 2>&1`, 'if errorlevel 1 if %n% lss 40 goto retry',
    relaunch ? `start "" ${q(EXE)}` : '', 'del "%~f0"',
  ].join('\r\n'));
  spawn('cmd.exe', ['/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  if (relaunch) { quitting = true; app.quit(); }
}

if (firstInstance) app.whenReady().then(() => { if (installAndRelaunch() || runPendingUpdate()) { app.exit(0); return; } createWindow(); });
app.on('before-quit', () => { quitting = true; if (update?.ready) applyUpdate(false); });
app.on('window-all-closed', () => { if (quitting) app.quit(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
