// Exposes a minimal, typed bridge to the game (see src/platform/desktop.ts). No Node APIs leak into the page.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spacewasteDesktop', {
  readSave: () => ipcRenderer.invoke('save:read'),
  writeSave: data => ipcRenderer.invoke('save:write', data),
  readGhosts: () => ipcRenderer.invoke('ghosts:read'),
  writeGhosts: data => ipcRenderer.invoke('ghosts:write', data),
  quit: () => ipcRenderer.send('app:quit'),
  setFullscreen: on => ipcRenderer.send('app:fullscreen', on),
  steamInfo: () => ipcRenderer.sendSync('steam:info'),
  unlockAchievement: id => ipcRenderer.send('steam:achievement', id),
  setPresence: p => ipcRenderer.send('steam:presence', p),
  submitTime: (board, ms, details) => ipcRenderer.invoke('steam:time', board, ms, details),
  onOverlay: cb => { ipcRenderer.on('steam:overlay', (_e, open) => cb(!!open)); },
  showKeyboard: r => ipcRenderer.sendSync('steam:keyboard', r) === true,
  onSuspend: cb => { ipcRenderer.on('app:suspend', () => cb()); },
});
