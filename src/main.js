// Orbit : le launcher qui installe, met à jour et lance tes applications.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const APPS = require('./apps');
const gh = require('./github');
const inst = require('./installer');

/* Clé GitHub en lecture seule : ajoutée par la CI dans token.js (jamais dans le dépôt) */
let token = process.env.ORBIT_TOKEN || '';
try { if (!token) token = require('./token'); } catch (e) {}
gh.setToken(token);

// ORBIT_DATA : dossier de données séparé pour tester sans toucher aux vrais réglages
if (process.env.ORBIT_DATA && !app.isPackaged) app.setPath('userData', process.env.ORBIT_DATA);
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const DATA = app.getPath('userData');
const APPS_DIR = path.join(process.env.LOCALAPPDATA || DATA, 'Orbit', 'apps');
const DL_DIR = path.join(os.tmpdir(), 'orbit-downloads');
const STATE_F = path.join(DATA, 'state.json');
let state = { apps: {}, settings: { autoUpdate: true, minimizeOnLaunch: true, startWithWindows: false, askProfile: true }, profiles: [], current: null, history: [] };
try { const s = JSON.parse(fs.readFileSync(STATE_F, 'utf8')); state = { ...state, ...s, settings: { ...state.settings, ...(s.settings || {}) } }; } catch (e) {}
if (!Array.isArray(state.profiles)) state.profiles = [];
if (!Array.isArray(state.history)) state.history = [];
const saveState = () => { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(STATE_F, JSON.stringify(state, null, 2)); } catch (e) {} };

let win = null;
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
const remote = {};   // dernières versions trouvées sur GitHub, par appli
const busy = new Set();
const sessions = {}; // applis lancées depuis Orbit et encore ouvertes : { start, last, profile }
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ── Profils : chacun a ses favoris et son temps passé dans chaque appli ── */
const prof = id => state.profiles.find(p => p.id === (id || state.current)) || null;
const pub = () => ({ profiles: state.profiles, current: state.current, running: Object.keys(sessions), history: state.history.slice(0, 40) });
const pushStats = () => send('stats', pub());
function logHistory(id, kind, tag) { state.history.unshift({ id, kind, tag: tag || null, at: Date.now() }); state.history = state.history.slice(0, 40); saveState(); }

/* Compte le temps passé dans une appli lancée depuis Orbit (vérifié toutes les 15 s) */
async function track(a) {
  if (sessions[a.id]) return;
  const s = sessions[a.id] = { start: Date.now(), last: Date.now(), profile: state.current };
  pushStats();
  await wait(8000);
  for (;;) {
    const on = await inst.isRunning(a.exe).catch(() => false);
    const now = Date.now();
    if (!on) break;
    const p = prof(s.profile);
    if (p) { const st = p.stats[a.id] = p.stats[a.id] || { launches: 0, seconds: 0, last: 0 }; st.seconds += (now - s.last) / 1000; st.last = now; saveState(); }
    s.last = now; pushStats();
    await wait(15000);
  }
  delete sessions[a.id]; pushStats();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 1020, minHeight: 640, frame: false, backgroundColor: '#0c0c0f', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'), title: 'Orbit',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: !app.isPackaged },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('maximize', () => send('win', { max: true }));
  win.on('unmaximize', () => send('win', { max: false }));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
}

/* État complet d'une appli, pour l'interface */
async function appInfo(a) {
  const loc = await inst.detect(a, APPS_DIR).catch(() => null);
  const st = state.apps[a.id] || {};
  if (!loc && st.tag) { delete state.apps[a.id]; saveState(); }
  let tag = loc ? (st.tag || null) : null;
  // installée en dehors d'Orbit : on reconnaît la version si le n° correspond à un tag
  const r = remote[a.id];
  if (loc && !tag && loc.version && r && r.list) { const hit = r.list.find(x => x.tag.replace(/^v/, '') === loc.version); if (hit) tag = hit.tag; }
  const latest = r && r.latest;
  return {
    id: a.id, name: a.name, tagline: a.tagline, desc: a.desc, color: a.color, color2: a.color2, type: a.type,
    banner: fs.existsSync(path.join(__dirname, '..', 'ui', 'banners', a.id + '.webp')), bannerPos: a.bannerPos || 'center',
    installed: !!loc, path: loc && loc.path, tag, unknownVersion: !!loc && !tag,
    latest: latest ? { tag: latest.tag, date: latest.date, size: latest.asset ? latest.asset.size : 0 } : null,
    update: !!(loc && latest && latest.asset && tag !== latest.tag),
    notes: r && r.list ? r.list.slice(0, 6).map(x => ({ tag: x.tag, name: x.name, body: x.body, date: x.date })) : [],
    error: r && r.error, busy: busy.has(a.id),
  };
}
const allInfo = () => Promise.all(APPS.map(appInfo));

async function checkRemote() {
  if (!gh.hasToken()) { for (const a of APPS) remote[a.id] = { error: 'Clé d’accès GitHub manquante' }; return; }
  await Promise.all(APPS.map(async a => {
    try {
      const list = (await gh.releases(a.repo, 8)).filter(r => !r.pre);
      const latest = list.find(r => r.assets.some(x => a.asset.test(x.name)));
      remote[a.id] = { list, latest: latest ? { ...latest, asset: latest.assets.find(x => a.asset.test(x.name)) } : null };
    } catch (e) { remote[a.id] = { ...(remote[a.id] || {}), error: e.message }; }
  }));
}

/* Télécharge et installe la dernière version */
async function update(id, { force = false, kind = 'update' } = {}) {
  const a = APPS.find(x => x.id === id); const r = remote[id];
  if (!a || busy.has(id)) return;
  if (!r || !r.latest || !r.latest.asset) throw new Error(r && r.error ? r.error : 'Aucune version à télécharger');
  if (await inst.isRunning(a.exe)) {
    if (!force) return { needClose: true };
    await inst.kill(a.exe);
  }
  busy.add(id);
  try {
    fs.mkdirSync(DL_DIR, { recursive: true });
    const file = path.join(DL_DIR, `${a.id}-${r.latest.tag}-${r.latest.asset.name}`);
    const size = r.latest.asset.size;
    if (!(fs.existsSync(file) && fs.statSync(file).size === size)) {
      const tmp = file + '.part';
      let last = 0;
      await gh.download(r.latest.asset.url, tmp, (got, total) => {
        const now = Date.now(); if (now - last < 120 && got < (total || size)) return; last = now;
        send('progress', { id, phase: 'download', pct: (total || size) ? got / (total || size) : 0, got, total: total || size });
      });
      if (size && fs.statSync(tmp).size !== size) throw new Error('Téléchargement incomplet, réessaie');
      fs.renameSync(tmp, file);
    }
    send('progress', { id, phase: 'install', pct: 1 });
    const p = await inst.install(a, file, APPS_DIR);
    state.apps[id] = { tag: r.latest.tag, path: p, at: Date.now() }; saveState();
    logHistory(id, kind === 'install' ? 'install' : 'update', r.latest.tag);
    try { fs.rmSync(file, { force: true }); } catch (e) {}
    return { ok: true, tag: r.latest.tag };
  } finally { busy.delete(id); send('progress', { id, phase: 'done' }); }
}

/* Mise à jour automatique des applis installées (pas celles qui sont ouvertes) */
async function autoUpdate() {
  if (!state.settings.autoUpdate) return;
  for (const a of APPS) {
    const i = await appInfo(a);
    if (!i.update || i.unknownVersion) continue;
    if (await inst.isRunning(a.exe)) continue;
    try { const r = await update(a.id); if (r && r.ok) send('toast', `${a.name} est à jour (${r.tag})`); }
    catch (e) { send('toast', `${a.name} : ${e.message}`); }
  }
  send('refresh');
}

/* ── Mise à jour d'Orbit lui-même (dépôt privé RaDJ20/Orbit) ── */
function selfUpdate() {
  if (!app.isPackaged || !gh.hasToken()) return;
  let au; try { au = require('electron-updater').autoUpdater; } catch (e) { return; }
  au.setFeedURL({ provider: 'github', owner: gh.OWNER, repo: 'Orbit', private: true, token });
  au.autoDownload = true; au.autoInstallOnAppQuit = true;
  au.on('update-available', i => send('self', { state: 'downloading', version: i.version }));
  au.on('download-progress', p => send('self', { state: 'downloading', pct: p.percent / 100 }));
  au.on('update-downloaded', i => send('self', { state: 'ready', version: i.version }));
  au.on('error', () => {});
  ipcMain.handle('self:install', () => au.quitAndInstall(true, true));
  const check = () => au.checkForUpdates().catch(() => {});
  check(); setInterval(check, 60 * 60 * 1000);
}

/* ── Échanges avec l'interface ── */
ipcMain.handle('list', async (e, refresh) => { if (refresh || !Object.keys(remote).length) await checkRemote(); return { apps: await allInfo(), settings: state.settings, version: app.getVersion(), token: gh.hasToken(), ...pub() }; });
ipcMain.handle('update', async (e, id, force, kind) => { try { return (await update(id, { force, kind })) || {}; } catch (err) { return { error: err.message }; } });
ipcMain.handle('profiles', () => ({ ...pub(), settings: state.settings }));
ipcMain.handle('profile:save', (e, d) => {
  const name = String((d && d.name) || '').trim().slice(0, 24); if (!name) return pub();
  const color = Math.abs(parseInt(d.color, 10) || 0) % 8;
  const p = d.id && prof(d.id);
  if (p) { p.name = name; p.color = color; }
  else { const n = { id: 'p' + Date.now().toString(36), name, color, created: Date.now(), favorites: [], stats: {} }; state.profiles.push(n); state.current = n.id; }
  saveState(); return pub();
});
ipcMain.handle('profile:delete', (e, id) => {
  if (state.profiles.length < 2) return pub();
  state.profiles = state.profiles.filter(p => p.id !== id);
  if (!prof()) state.current = state.profiles[0].id;
  saveState(); return pub();
});
ipcMain.handle('profile:use', (e, id) => { if (state.profiles.some(p => p.id === id)) { state.current = id; saveState(); } return pub(); });
ipcMain.handle('fav', (e, appId) => {
  const p = prof(); if (!p || !APPS.some(a => a.id === appId)) return pub();
  p.favorites = p.favorites.includes(appId) ? p.favorites.filter(x => x !== appId) : [...p.favorites, appId];
  saveState(); return pub();
});
ipcMain.handle('launch', async (e, id) => {
  const a = APPS.find(x => x.id === id); const loc = await inst.detect(a, APPS_DIR);
  if (!loc) return { error: a.name + ' n’est pas installée' };
  try { inst.launch(loc.path); } catch (err) { return { error: 'Impossible de lancer ' + a.name }; }
  const p = prof();
  if (p) { const st = p.stats[id] = p.stats[id] || { launches: 0, seconds: 0, last: 0 }; st.launches++; st.last = Date.now(); saveState(); }
  track(a);
  if (state.settings.minimizeOnLaunch && win) setTimeout(() => win.minimize(), 400);
  return { ok: true };
});
ipcMain.handle('uninstall', async (e, id) => {
  const a = APPS.find(x => x.id === id);
  if (await inst.isRunning(a.exe)) await inst.kill(a.exe);
  busy.add(id); send('progress', { id, phase: 'uninstall' });
  try { await inst.uninstall(a, APPS_DIR);
    // le désinstalleur Windows continue un peu en arrière-plan : on attend qu'il ait fini (30 s max)
    for (let i = 0; i < 60 && await inst.detect(a, APPS_DIR); i++) await new Promise(r => setTimeout(r, 500)); delete state.apps[id]; logHistory(id, 'uninstall'); return { ok: true }; }
  catch (err) { return { error: err.message }; }
  finally { busy.delete(id); send('progress', { id, phase: 'done' }); }
});
ipcMain.handle('folder', async (e, id) => { const a = APPS.find(x => x.id === id); const loc = await inst.detect(a, APPS_DIR); if (loc) shell.showItemInFolder(loc.path); });
ipcMain.handle('github', (e, id) => { const a = APPS.find(x => x.id === id); shell.openExternal(`https://github.com/${gh.OWNER}/${a.repo}/releases`); });
ipcMain.handle('settings', (e, s) => {
  state.settings = { ...state.settings, ...s }; saveState();
  if ('startWithWindows' in s && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!s.startWithWindows, args: ['--hidden'] });
  return state.settings;
});
ipcMain.handle('autoupdate', () => autoUpdate());
ipcMain.on('win', (e, a) => { if (!win) return; if (a === 'min') win.minimize(); else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); else if (a === 'close') win.close(); });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
app.whenReady().then(() => {
  createWindow();
  selfUpdate();
  // vérifie les nouvelles versions toutes les 30 minutes
  setInterval(async () => { await checkRemote(); send('refresh'); autoUpdate(); }, 30 * 60 * 1000);
});
app.on('window-all-closed', () => app.quit());
