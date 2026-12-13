// Electron entry point: wraps the Vite build as a desktop app (the path to Steam).
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const steam = require('./steam.cjs');

const savePath = () => path.join(app.getPath('userData'), 'save.json');
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 960, minHeight: 600,
    backgroundColor: '#05010c', autoHideMenuBar: true, title: 'SpaceWasters: Wreck Racing',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  // never navigate away or open external windows from inside the game
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
}

ipcMain.handle('save:read', async () => { try { return await fs.readFile(savePath(), 'utf8'); } catch { return null; } });
ipcMain.handle('save:write', async (_e, data) => {
  if (typeof data !== 'string' || data.length > 1_000_000) return;
  await fs.mkdir(path.dirname(savePath()), { recursive: true });
  const tmp = savePath() + '.tmp';
  await fs.writeFile(tmp, data, 'utf8'); await fs.rename(tmp, savePath()); // atomic replace
});
ipcMain.on('app:quit', () => app.quit());
ipcMain.on('app:fullscreen', (_e, on) => win?.setFullScreen(!!on));
ipcMain.on('steam:achievement', (_e, id) => steam.unlockAchievement(String(id)));
ipcMain.on('steam:available', e => { e.returnValue = steam.available(); });

app.whenReady().then(() => { steam.init(); createWindow(); });
app.on('window-all-closed', () => app.quit());
