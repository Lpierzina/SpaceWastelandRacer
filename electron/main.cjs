// Electron entry point: the desktop build of the game (the one that ships on Steam), and its bridge to Steam.
const { app, BrowserWindow, ipcMain, shell, Menu, session, powerMonitor } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { createSteam, newerSave, appIdFrom, GHOST_FILE } = require('./steam.cjs');
const { STEAM_APP_ID } = require('./steamAppId.cjs');

// One fixed folder for the save and the log, whatever the build is called (Steam Cloud and the README point at it):
// Windows %APPDATA%\SpaceWasters, Linux and Steam Deck ~/.config/SpaceWasters.
app.setPath('userData', path.join(app.getPath('appData'), 'SpaceWasters'));
const savePath = () => path.join(app.getPath('userData'), 'save.json');
const ghostPath = () => path.join(app.getPath('userData'), GHOST_FILE);
const logPath = () => path.join(app.getPath('userData'), 'logs', 'main.log');

/** a line in logs/main.log (started afresh when it passes 1 MB), and on the console */
function log(msg) {
  console.log(msg);
  try {
    fs.mkdirSync(path.dirname(logPath()), { recursive: true });
    fs.appendFileSync(logPath(), `${new Date().toISOString()} ${msg}\n`);
  } catch { /* nowhere to write: keep going */ }
}
try { if (fs.statSync(logPath()).size > 1_000_000) fs.rmSync(logPath()); } catch { /* no log yet */ }
process.on('uncaughtException', e => log(`[main] ${e && e.stack || e}`));

const steam = createSteam({
  appId: appIdFrom(process.env, STEAM_APP_ID),
  // the Steamworks SDK's redistributable_bin: in the packaged game's resources, beside the executable, or in the repo
  sdkDirs: app.isPackaged
    ? [path.join(process.resourcesPath, 'steamworks_sdk'), path.join(path.dirname(app.getPath('exe')), 'steamworks_sdk')]
    : [path.join(__dirname, '..', 'steamworks_sdk')],
  release: app.isPackaged,
  log,
});

let win = null;

if (!app.requestSingleInstanceLock()) {
  app.quit(); // the game is already running: that window comes to the front (below)
} else if (steam.start() === 'restart') {
  app.quit(); // started outside Steam: Steam launches it again
} else {
  run();
}

/** the graphics chips Chromium found, and which one draws the game, into the log */
function logGpus() {
  const vendors = { 0x10de: 'NVIDIA', 0x1002: 'AMD', 0x8086: 'Intel' };
  app.getGPUInfo('basic').then(info => {
    const chips = (info.gpuDevice || []).map(d =>
      `${vendors[d.vendorId] || `vendor ${Number(d.vendorId).toString(16)}`} ${d.deviceString || `device ${Number(d.deviceId).toString(16)}`}${d.active ? ' (in use)' : ''}`);
    log(`[gpu] ${chips.join(', ') || 'none found'}${process.env.SPACEWASTERS_LOW_POWER_GPU ? ' (SPACEWASTERS_LOW_POWER_GPU set)' : ''}`);
  }).catch(e => log(`[gpu] ${e}`));
}

function run() {
  const deck = steam.info().deck;
  // laptops with two graphics chips: draw on the faster one (Windows otherwise often gives Chromium the built-in chip)
  if (!process.env.SPACEWASTERS_LOW_POWER_GPU) app.commandLine.appendSwitch('force_high_performance_gpu');
  // the Steam overlay draws over Chromium's output only when the GPU work happens in the main process (Windows)
  if (steam.available() && process.platform === 'win32' && !process.env.SPACEWASTERS_NO_OVERLAY_FIX) {
    app.commandLine.appendSwitch('in-process-gpu');
    app.commandLine.appendSwitch('disable-direct-composition');
  }
  Menu.setApplicationMenu(null); // no menu bar, and no reload or dev-tools shortcuts in the shipped game

  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

  function createWindow() {
    win = new BrowserWindow({
      width: 1280, height: 800, minWidth: 960, minHeight: 600, fullscreen: deck, show: false,
      backgroundColor: '#05010c', title: 'SpaceWasters: Wreck Racing',
      icon: path.join(__dirname, '..', 'build', 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
    });
    win.once('ready-to-show', () => win.show());
    // the page may ask for the microphone (voice chat asks when the player joins one), and never gets the camera
    const allowed = (what, d) => what !== 'media' || !(d?.mediaTypes ?? [d?.mediaType]).includes('video');
    win.webContents.session.setPermissionRequestHandler((_wc, what, done, d) => done(allowed(what, d)));
    win.webContents.session.setPermissionCheckHandler((_wc, what, _origin, d) => allowed(what, d));
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    // never navigate away or open other windows from inside the game: links open in the browser
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', e => e.preventDefault());
    // errors from the page go into the log; a crashed page reloads (a few times at most)
    win.webContents.on('console-message', (e, level, message) => {
      const lv = typeof e?.level === 'string' ? e.level : level, msg = e?.message ?? message;
      if (lv === 'error' || lv === 3) log(`[page] ${msg}`);
    });
    let reloads = 0;
    win.webContents.on('render-process-gone', (_e, d) => {
      log(`[main] page gone: ${d.reason} (${d.exitCode})`);
      if (d.reason !== 'clean-exit' && reloads++ < 3) win.reload();
    });
    if (!app.isPackaged) win.webContents.on('before-input-event', (_e, input) => { if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools(); });
    steam.onOverlay(open => win?.webContents.send('steam:overlay', open));
    win.on('closed', () => { win = null; });
  }

  // the save: on disk (written atomically) and, with Steam Cloud on, in the cloud too; whichever is newer loads
  ipcMain.handle('save:read', async () => {
    let local = null;
    try { local = { data: await fsp.readFile(savePath(), 'utf8'), time: (await fsp.stat(savePath())).mtimeMs }; } catch { /* first run */ }
    return newerSave(local, steam.cloudRead());
  });
  ipcMain.handle('save:write', async (_e, data) => {
    if (typeof data !== 'string' || data.length > 1_000_000) return;
    await fsp.mkdir(path.dirname(savePath()), { recursive: true });
    const tmp = savePath() + '.tmp';
    await fsp.writeFile(tmp, data, 'utf8'); await fsp.rename(tmp, savePath());
    steam.cloudWrite(data);
  });
  // the best-lap ghosts: a file of their own beside the save, and in Steam Cloud; both copies go to the game, which
  // keeps the fastest ghost for each track and speed (src/game/ghost.ts)
  ipcMain.handle('ghosts:read', async () => {
    let local = null;
    try { local = await fsp.readFile(ghostPath(), 'utf8'); } catch { /* none yet */ }
    return [local, steam.cloudRead(GHOST_FILE)?.data ?? null];
  });
  ipcMain.handle('ghosts:write', async (_e, data) => {
    if (typeof data !== 'string' || data.length > 3_000_000) return;
    await fsp.mkdir(path.dirname(ghostPath()), { recursive: true });
    const tmp = ghostPath() + '.tmp';
    await fsp.writeFile(tmp, data, 'utf8'); await fsp.rename(tmp, ghostPath());
    steam.cloudWrite(data, GHOST_FILE);
  });
  ipcMain.on('app:quit', () => app.quit());
  ipcMain.on('app:fullscreen', (_e, on) => win?.setFullScreen(!!on));
  ipcMain.on('steam:info', e => { e.returnValue = { ...steam.info(), deck }; });
  ipcMain.on('steam:achievement', (_e, id) => steam.unlockAchievement(id));
  ipcMain.on('steam:presence', (_e, p) => steam.setPresence(p));
  ipcMain.handle('steam:time', (_e, board, ms, details) => steam.submitTime(board, ms, details));
  ipcMain.on('steam:keyboard', (e, r) => { e.returnValue = steam.showKeyboard(r); });

  app.whenReady().then(() => {
    // the game has no text boxes worth checking; this also stops Chromium downloading spelling dictionaries from Google
    session.defaultSession.setSpellCheckerEnabled(false);
    createWindow();
    logGpus();
    // the machine going to sleep (a Steam Deck's power button, a laptop's lid) or locking: the race pauses
    for (const ev of ['suspend', 'lock-screen']) powerMonitor.on(ev, () => win?.webContents.send('app:suspend'));
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => steam.shutdown());
}
