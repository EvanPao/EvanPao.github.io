const { contextBridge, ipcRenderer } = require('electron');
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
  restart: () => ipcRenderer.send('echo-restart'),
});
