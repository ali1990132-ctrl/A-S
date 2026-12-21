const { app, BrowserWindow, ipcMain, shell, safeStorage, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const CFG_URL = 'https://raw.githubusercontent.com/ali1990132-ctrl/Kara-Pro-IPTV/max-show-tv-update/config.json';
const SITE = 'https://ali1990132-ctrl.github.io/A-S/';
const PAGES = { vip: SITE + 'max-vip.html', store: SITE + 'max-store.html' };
const FALLBACK_HOSTS = [
  'http://karaali.online:2052', 'http://8ksh1856.site:8080', 'http://renvioweb.online:8080',
  'http://amlive.cc:80', 'http://ktvs.xyz:8080', 'http://ksr36104.online:80'
];

let win = null;
let S = { host: '', user: '', pass: '', info: null };
let CFG = {};
const CACHE = { vod: '[]', series: '[]' };

Menu.setApplicationMenu(null);

const dataDir = () => app.getPath('userData');
const cfgFile = () => path.join(dataDir(), 'cfg-cache.json');
const credFile = () => path.join(dataDir(), 'cred.bin');

async function getText(url, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms || 20000);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    return await r.text();
  } finally { clearTimeout(t); }
}
async function getJSON(url, ms) { return JSON.parse(await getText(url, ms)); }

async function loadCfg() {
  try {
    CFG = await getJSON(CFG_URL + '?t=' + Date.now(), 10000);
    fs.writeFileSync(cfgFile(), JSON.stringify(CFG));
  } catch (e) {
    try { CFG = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch (_) { CFG = CFG || {}; }
  }
  return CFG;
}
const hosts = () => (Array.isArray(CFG.hosts) && CFG.hosts.length ? CFG.hosts : FALLBACK_HOSTS);

function callApi(action, extra) {
  const q = new URLSearchParams(Object.assign({ username: S.user, password: S.pass, action }, extra || {}));
  return getText(S.host + '/player_api.php?' + q.toString(), 90000);
}

async function prefetch() {
  try { CACHE.vod = await callApi('get_vod_streams'); JSON.parse(CACHE.vod); } catch (e) { CACHE.vod = '[]'; }
  try { CACHE.series = await callApi('get_series'); JSON.parse(CACHE.series); } catch (e) { CACHE.series = '[]'; }
}

ipcMain.handle('cfg', async () => (Object.keys(CFG).length ? CFG : await loadCfg()));
ipcMain.handle('session', () => ({ host: S.host, user: S.user, pass: S.pass }));
ipcMain.handle('version', () => app.getVersion());

ipcMain.handle('login', async (e, u, p) => {
  if (!Object.keys(CFG).length) await loadCfg();
  for (const h of hosts()) {
    try {
      const base = String(h).replace(/\/+$/, '');
      const q = new URLSearchParams({ username: u, password: p });
      const j = await getJSON(base + '/player_api.php?' + q.toString(), 15000);
      if (j && j.user_info && String(j.user_info.auth) === '1') {
        S = { host: base, user: u, pass: p, info: j.user_info };
        prefetch();
        return { ok: true, info: j.user_info };
      }
    } catch (_) { /* try next host */ }
  }
  return { ok: false };
});

ipcMain.handle('api', async (e, action, extra) => JSON.parse(await callApi(action, extra)));

ipcMain.handle('logout', () => { S = { host: '', user: '', pass: '', info: null }; CACHE.vod = '[]'; CACHE.series = '[]'; return true; });

ipcMain.handle('secret:set', (e, v) => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return false;
    fs.writeFileSync(credFile(), safeStorage.encryptString(JSON.stringify(v)));
    return true;
  } catch (_) { return false; }
});
ipcMain.handle('secret:get', () => {
  try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(credFile()))); } catch (_) { return null; }
});
ipcMain.handle('secret:clear', () => { try { fs.unlinkSync(credFile()); } catch (_) {} return true; });

ipcMain.on('ext', (e, u) => { if (/^https?:\/\//i.test(String(u))) shell.openExternal(String(u)); });
ipcMain.on('open', (e, which) => { if (PAGES[which]) openWeb(PAGES[which]); });

// ---- MX shim for the web pages (VIP / store) ----
ipcMain.on('mx-sync', (e, fn, a, b) => {
  let r = '';
  try {
    if (fn === 'user') r = S.user || '';
    else if (fn === 'cfg') r = JSON.stringify(CFG || {});
    else if (fn === 'vod') r = CACHE.vod || '[]';
    else if (fn === 'series') r = CACHE.series || '[]';
    else if (fn === 'vurl') r = S.host + '/movie/' + S.user + '/' + S.pass + '/' + a + '.' + (b || 'mp4');
    else if (fn === 'eurl') r = S.host + '/series/' + S.user + '/' + S.pass + '/' + a + '.' + (b || 'mp4');
    else r = 'ERR:pc';
  } catch (_) { r = ''; }
  e.returnValue = r;
});
ipcMain.handle('mx-sinfo', async (e, id) => {
  try { return await callApi('get_series_info', { series_id: String(id) }); } catch (_) { return '{}'; }
});
ipcMain.on('mx-play', (e, u, t) => {
  if (win && !win.isDestroyed()) { win.webContents.send('play', String(u), String(t || '')); win.show(); win.focus(); }
});

function openWeb(url) {
  const w = new BrowserWindow({
    width: 1100, height: 780, backgroundColor: '#07150f', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload-web.js'), contextIsolation: true, nodeIntegration: false }
  });
  const isExternal = (u) => { try { return new URL(u).host !== new URL(SITE).host; } catch (_) { return true; } };
  w.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https?:/i.test(u)) shell.openExternal(u); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (ev, u) => { if (isExternal(u)) { ev.preventDefault(); if (/^https?:/i.test(u)) shell.openExternal(u); } });
  w.loadURL(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600, backgroundColor: '#07150f',
    title: 'MAX TV PRO', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
      webSecurity: false // local trusted UI only: lets the player read IPTV streams without CORS / mixed-content blocks
    }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { loadCfg(); createWindow(); });
  app.on('window-all-closed', () => app.quit());
}
