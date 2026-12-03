// Mini-lecteur PC : reçoit l'état de lecture et renvoie les commandes à la fenêtre principale.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mini', {
  onState: (cb) => ipcRenderer.on('mini-state', (_e, st) => cb(st)),
  onProgress: (cb) => ipcRenderer.on('mini-progress', (_e, p) => cb(p)),
  cmd: (a) => ipcRenderer.send('mini-cmd', String(a)),
});
