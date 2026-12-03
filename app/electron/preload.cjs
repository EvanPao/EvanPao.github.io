const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('echo', {
  desktop: true,
  onMedia: (cb) => ipcRenderer.on('echo-media', (_e, a) => cb(a)),
  // état de lecture -> icône près de l'horloge + empêche Windows de mettre l'app en veille pendant la musique
  ytFetch: (p, body) => ipcRenderer.invoke('echo-yt', p, body),
  setState: (playing, title) => ipcRenderer.send('echo-state', { playing: !!playing, title: String(title || '') }),
});
