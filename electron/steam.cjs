// Steam, through steamworks-ffi-node (https://github.com/ArtyProf/steamworks-ffi-node).
//
// Everything here is optional. With no Steam App ID, no Steam client running, or no Steamworks SDK library beside the
// game (Valve's licence keeps it out of this public repo: see README › Path to Steam), the game runs exactly as before
// and every call below does nothing.
//
// When Steam is there: achievements, Rich Presence (what your friends see you doing), a leaderboard per track for race
// and lap times, Steam Cloud for the save, Steam Deck detection, pausing when the overlay opens, and Steam's floating
// keyboard for text boxes on the Deck.
const fs = require('node:fs');
const path = require('node:path');

/** where the Steamworks SDK keeps the library for this platform, under its redistributable_bin folder */
function libFile(platform = process.platform, arch = process.arch) {
  if (platform === 'win32') return arch === 'ia32' ? 'redistributable_bin/steam_api.dll' : 'redistributable_bin/win64/steam_api64.dll';
  if (platform === 'darwin') return 'redistributable_bin/osx/libsteam_api.dylib';
  return arch === 'arm64' ? 'redistributable_bin/linuxarm64/libsteam_api.so' : 'redistributable_bin/linux64/libsteam_api.so';
}

/** the App ID: Steam's own (set when Steam launches the game), else STEAM_APP_ID, else the one in steamAppId.cjs */
function appIdFrom(env, configured) {
  for (const v of [env.SteamAppId, env.STEAM_APP_ID, configured]) { const n = Number(v); if (Number.isInteger(n) && n > 0) return n; }
  return 0;
}

const CLOUD_FILE = 'save.json';
/** your best-lap ghosts, one file beside the save (the game merges it with this computer's copy: src/game/ghost.ts) */
const GHOST_FILE = 'ghosts.json';
const BOARD = /^[a-z0-9_]{1,128}$/;
const TOKEN = /^#[A-Za-z0-9_]{1,64}$/;

/**
 * @param {object} o
 * @param {number} o.appId the game's App ID (0: Steam stays off)
 * @param {string[]} o.sdkDirs folders that may hold the SDK's redistributable_bin; the first with the library wins
 * @param {boolean} o.release a shipped build: relaunch through Steam when started outside it
 * @param {(msg: string) => void} [o.log]
 * @param {() => any} [o.load] loads steamworks-ffi-node (tests pass a fake)
 * @param {(p: string) => boolean} [o.exists]
 * @param {Record<string, string | undefined>} [o.env]
 */
function createSteam({ appId, sdkDirs, release, log = console.log, load = () => require('steamworks-ffi-node'), exists = fs.existsSync, env = process.env }) {
  // Steam sets SteamDeck=1 for games it starts on a Deck. (SDK 1.65 dropped the old IsSteamRunningOnSteamDeck call.)
  const deck = env.SteamDeck === '1';
  let lib = null, sdk = null, timer = null, name = '';
  const boards = new Map(); // leaderboard name -> Promise<handle | null>
  let lastPresence = '';

  const self = {
    /** starts Steam: true when it's on, false when the game runs without it, 'restart' when Steam relaunches the game */
    start() {
      if (!appId) { log('[steam] no App ID set: running without Steam'); return false; }
      const dir = sdkDirs.find(d => exists(path.join(d, libFile())));
      if (!dir) { log(`[steam] no Steamworks SDK library (${libFile()}) in ${sdkDirs.join(' or ')}: running without Steam`); return false; }
      try {
        lib = load();
        const SDK = lib.default ?? lib.SteamworksSDK;
        const s = SDK.getInstance();
        // the library's own warnings and errors go to the game's log (a packaged game has no console to read)
        s.setLogger?.({ debug() {}, info() {}, warn: (...a) => log(`[steamworks] ${a.join(' ')}`), error: (...a) => log(`[steamworks] ${a.join(' ')}`) });
        s.setSdkPath(dir);
        if (release && appId !== 480 && s.restartAppIfNecessary(appId)) { log('[steam] relaunching through Steam'); return 'restart'; }
        if (!s.init({ appId })) { log('[steam] Steam did not start (is the Steam client running and logged in?)'); return false; }
        sdk = s;
        try { name = s.friends.getPersonaName() || ''; } catch { name = ''; }
        // async calls poll for themselves; this keeps plain callbacks (the overlay opening and closing) coming
        timer = setInterval(() => { try { s.runCallbacks(); } catch { /* Steam went away */ } }, 100);
        timer.unref?.();
        log(`[steam] on for app ${appId}${deck ? ' (Steam Deck)' : ''}`);
        return true;
      } catch (e) {
        log(`[steam] failed to start: ${e && e.message}`); sdk = null; return false;
      }
    },
    available: () => sdk !== null,
    info: () => ({ steam: sdk !== null, deck, name }),

    unlockAchievement(id) {
      if (!sdk || typeof id !== 'string' || !/^[A-Z0-9_]{1,64}$/.test(id)) return;
      sdk.achievements.unlockAchievement(id).catch(e => log(`[steam] achievement ${id} failed: ${e && e.message}`));
    },

    /** Rich Presence: { display: a token from steam/rich_presence_english.vdf, params: the values it fills in, text } */
    setPresence(p) {
      if (!sdk || !p || typeof p.display !== 'string' || !TOKEN.test(p.display)) return;
      const key = JSON.stringify(p);
      if (key === lastPresence) return;
      lastPresence = key;
      try {
        sdk.richPresence.clearRichPresence();
        for (const [k, v] of Object.entries(p.params ?? {})) if (/^[a-z_]{1,32}$/.test(k)) sdk.richPresence.setRichPresence(k, String(v).slice(0, 255));
        if (typeof p.text === 'string') sdk.richPresence.setRichPresence('status', p.text.slice(0, 255));
        sdk.richPresence.setRichPresence('steam_display', p.display);
      } catch (e) { log(`[steam] presence failed: ${e && e.message}`); }
    },

    /** posts a time (ms, lower is better) to a leaderboard, keeping your best; returns where you stand on it, or null */
    async submitTime(board, ms, details = []) {
      if (!sdk || typeof board !== 'string' || !BOARD.test(board) || !Number.isInteger(ms) || ms <= 0) return null;
      try {
        const { LeaderboardSortMethod: Sort, LeaderboardDisplayType: Display, LeaderboardUploadScoreMethod: Upload, LeaderboardDataRequest: Req } = lib;
        if (!boards.has(board)) boards.set(board, sdk.leaderboards.findOrCreateLeaderboard(board, Sort.Ascending, Display.TimeMilliseconds).then(i => i?.handle ?? null));
        const handle = await boards.get(board);
        if (handle === null || handle === undefined) { boards.delete(board); return null; }
        const extra = (Array.isArray(details) ? details : []).slice(0, 64).map(n => Math.trunc(Number(n) || 0));
        const up = await sdk.leaderboards.uploadScore(handle, ms, Upload.KeepBest, extra);
        if (!up?.success) return null;
        const [mine] = await sdk.leaderboards.downloadLeaderboardEntries(handle, Req.GlobalAroundUser, 0, 0);
        const total = sdk.leaderboards.getLeaderboardInfo(handle)?.entryCount ?? 0;
        return { rank: mine?.globalRank || up.globalRankNew || 0, total, best: mine?.score ?? ms, improved: !!up.scoreChanged };
      } catch (e) { log(`[steam] leaderboard ${board} failed: ${e && e.message}`); return null; }
    },

    cloudOn() {
      if (!sdk) return false;
      try { return sdk.cloud.isCloudEnabledForAccount() && sdk.cloud.isCloudEnabledForApp(); } catch { return false; }
    },
    /** a file in Steam Cloud (the save, or the ghosts: GHOST_FILE) and when it was written ({ data, time } with time in ms), or null */
    cloudRead(file = CLOUD_FILE) {
      if (!self.cloudOn()) return null;
      try {
        if (!sdk.cloud.fileExists(file)) return null;
        const r = sdk.cloud.fileRead(file);
        if (!r?.success || !r.data) return null;
        return { data: r.data.toString('utf8'), time: (sdk.cloud.getFileTimestamp(file) || 0) * 1000 };
      } catch (e) { log(`[steam] cloud read of ${file} failed: ${e && e.message}`); return null; }
    },
    cloudWrite(data, file = CLOUD_FILE) {
      if (!self.cloudOn()) return false;
      try { return sdk.cloud.fileWrite(file, Buffer.from(data, 'utf8')); } catch (e) { log(`[steam] cloud write of ${file} failed: ${e && e.message}`); return false; }
    },

    /**
     * Steam's floating keyboard over a text box the player selected with a controller (Steam Deck, Big Picture): it
     * types into the box the way a keyboard would. r is the box in window pixels, so the keyboard comes up clear of it.
     * false when Steam can't show one here (a desktop away from Big Picture): the game then shows its own.
     */
    showKeyboard(r) {
      if (!sdk || !r) return false;
      const n = v => Math.max(0, Math.round(Number(v) || 0));
      try { return !!sdk.utils.showFloatingGamepadTextInput(lib.EFloatingGamepadTextInputMode?.SingleLine ?? 0, n(r.x), n(r.y), n(r.w), n(r.h)); }
      catch (e) { log(`[steam] keyboard failed: ${e && e.message}`); return false; }
    },

    /** cb(true) when the Steam overlay opens, cb(false) when it closes */
    onOverlay(cb) {
      if (!sdk) return () => {};
      try { return sdk.overlay.onGameOverlayActivated(e => cb(!!e.active)); } catch { return () => {}; }
    },

    shutdown() {
      if (timer) clearInterval(timer);
      timer = null;
      if (sdk) { try { sdk.shutdown(); } catch { /* already gone */ } }
      sdk = null;
    },
  };
  return self;
}

/** picks the newer of the local save and the Steam Cloud copy (each { data, time } or null) */
function newerSave(local, cloud) {
  if (!cloud) return local ? local.data : null;
  if (!local) return cloud.data;
  return cloud.time > local.time ? cloud.data : local.data;
}

module.exports = { createSteam, newerSave, appIdFrom, libFile, CLOUD_FILE, GHOST_FILE };
