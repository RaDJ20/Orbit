const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('orbit', {
  list: refresh => ipcRenderer.invoke('list', refresh),
  update: (id, force) => ipcRenderer.invoke('update', id, force),
  launch: id => ipcRenderer.invoke('launch', id),
  uninstall: id => ipcRenderer.invoke('uninstall', id),
  folder: id => ipcRenderer.invoke('folder', id),
  github: id => ipcRenderer.invoke('github', id),
  settings: s => ipcRenderer.invoke('settings', s),
  autoUpdate: () => ipcRenderer.invoke('autoupdate'),
  selfInstall: () => ipcRenderer.invoke('self:install'),
  win: a => ipcRenderer.send('win', a),
  on: (ch, fn) => { const ok = ['progress', 'toast', 'refresh', 'self', 'win']; if (ok.includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
});
