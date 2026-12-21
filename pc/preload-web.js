const { contextBridge, ipcRenderer } = require('electron');
const s = (fn, a, b) => ipcRenderer.sendSync('mx-sync', fn, a, b);
contextBridge.exposeInMainWorld('MX', {
  pc: true,
  user: () => s('user'),
  cfg: () => s('cfg'),
  vod: () => s('vod'),
  series: () => s('series'),
  vurl: (id, ext) => s('vurl', String(id), ext),
  eurl: (id, ext) => s('eurl', String(id), ext),
  http: () => 'ERR:pc',
  sinfo: () => '{}',
  sinfoP: (id) => ipcRenderer.invoke('mx-sinfo', String(id)),
  play: (u, t) => ipcRenderer.send('mx-play', String(u), String(t || ''))
});
