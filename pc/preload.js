const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  login: (u, p) => ipcRenderer.invoke('login', u, p),
  call: (a, x) => ipcRenderer.invoke('api', a, x || {}),
  cfg: () => ipcRenderer.invoke('cfg'),
  session: () => ipcRenderer.invoke('session'),
  version: () => ipcRenderer.invoke('version'),
  logout: () => ipcRenderer.invoke('logout'),
  secret: {
    get: () => ipcRenderer.invoke('secret:get'),
    set: (v) => ipcRenderer.invoke('secret:set', v),
    clear: () => ipcRenderer.invoke('secret:clear')
  },
  open: (w) => ipcRenderer.send('open', w),
  ext: (u) => ipcRenderer.send('ext', u),
  onPlay: (cb) => ipcRenderer.on('play', (e, u, t) => cb(u, t))
});
