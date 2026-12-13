// Exposes a minimal, typed bridge to the game (see src/platform/desktop.ts). No Node APIs leak into the page.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spacewasteDesktop', {
  readSave: () => ipcRenderer.invoke('save:read'),
  writeSave: data => ipcRenderer.invoke('save:write', data),
  quit: () => ipcRenderer.send('app:quit'),
  setFullscreen: on => ipcRenderer.send('app:fullscreen', on),
  steamAvailable: () => ipcRenderer.sendSync('steam:available'),
  unlockAchievement: id => ipcRenderer.send('steam:achievement', id),
});
