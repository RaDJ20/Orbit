const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('orbit', {
  list: refresh => ipcRenderer.invoke('list', refresh),
  update: (id, force, kind) => ipcRenderer.invoke('update', id, force, kind),
  profiles: () => ipcRenderer.invoke('profiles'),
  saveProfile: d => ipcRenderer.invoke('profile:save', d),
  deleteProfile: id => ipcRenderer.invoke('profile:delete', id),
  useProfile: id => ipcRenderer.invoke('profile:use', id),
  fav: id => ipcRenderer.invoke('fav', id),
  launch: id => ipcRenderer.invoke('launch', id),
  uninstall: id => ipcRenderer.invoke('uninstall', id),
  folder: id => ipcRenderer.invoke('folder', id),
  github: id => ipcRenderer.invoke('github', id),
  settings: s => ipcRenderer.invoke('settings', s),
  autoUpdate: () => ipcRenderer.invoke('autoupdate'),
  selfInstall: () => ipcRenderer.invoke('self:install'),
  win: a => ipcRenderer.send('win', a),
  on: (ch, fn) => { const ok = ['progress', 'toast', 'refresh', 'self', 'win', 'stats']; if (ok.includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
});
