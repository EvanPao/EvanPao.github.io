const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('echo', {
  desktop: true,
  onMedia: (cb) => ipcRenderer.on('echo-media', (_e, a) => cb(a)),
});
