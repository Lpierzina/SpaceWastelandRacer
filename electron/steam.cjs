// Steamworks adapter stub. Not wired up yet: when ready, `npm i steamworks.js`, set STEAM_APP_ID
// (480 = Spacewar test app) and this module will start forwarding achievements to Steam.
let client = null;

function init() {
  const appId = Number(process.env.STEAM_APP_ID || 0);
  if (!appId) return;
  try {
    const steamworks = require('steamworks.js'); // optional dependency
    client = steamworks.init(appId);
    steamworks.electronEnableSteamOverlay?.();
    console.log('[steam] initialised for app', appId, 'as', client.localplayer.getName());
  } catch (e) {
    console.warn('[steam] steamworks.js unavailable, running without Steam:', e.message);
    client = null;
  }
}

const available = () => client !== null;

function unlockAchievement(id) {
  if (!client) return;
  try { client.achievement.activate(id); } catch (e) { console.warn('[steam] achievement failed', id, e.message); }
}

module.exports = { init, available, unlockAchievement };
