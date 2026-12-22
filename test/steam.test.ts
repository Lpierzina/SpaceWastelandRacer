import { describe, expect, it } from 'vitest';
import steamCjs from '../electron/steam.cjs';
import vdf from '../steam/rich_presence_english.vdf?raw';
import { PRESENCE_TOKENS, leaderboardNames, presenceFor, standingText, toMs } from '../src/platform/steamText';
import { TRACKS } from '../src/data/tracks';
import { RACE_SPEEDS } from '../src/core/save';

const { createSteam, newerSave, appIdFrom, libFile, CLOUD_FILE, GHOST_FILE } = steamCjs;
type Bytes = { toString(enc?: string): string };

/** a stand-in for steamworks-ffi-node that records what the game asked of Steam */
function fakeSdk(opts: { init?: boolean; restart?: boolean; cloud?: boolean; keyboard?: boolean | 'throw' } = {}) {
  const calls: string[] = [];
  const presence = new Map<string, string>();
  const files = new Map<string, { data: Bytes; time: number }>();
  let overlay: ((e: { active: boolean }) => void) | null = null;
  let logger: { warn: (...a: unknown[]) => void; error: (...a: unknown[]) => void } | null = null;
  const inst = {
    setSdkPath: (p: string) => calls.push(`sdk ${p}`),
    restartAppIfNecessary: () => !!opts.restart,
    init: ({ appId }: { appId: number }) => { calls.push(`init ${appId}`); return opts.init !== false; },
    runCallbacks: () => {},
    shutdown: () => calls.push('shutdown'),
    setLogger: (l: typeof logger) => { logger = l; },
    friends: { getPersonaName: () => 'Waster' },
    achievements: { unlockAchievement: async (id: string) => { calls.push(`ach ${id}`); return true; } },
    richPresence: { clearRichPresence: () => presence.clear(), setRichPresence: (k: string, v: string) => { presence.set(k, v); return true; } },
    leaderboards: {
      findOrCreateLeaderboard: async (name: string) => { calls.push(`find ${name}`); return { handle: 7n, name }; },
      uploadScore: async (_h: bigint, score: number) => { calls.push(`upload ${score}`); return { success: true, scoreChanged: true, globalRankNew: 3 }; },
      downloadLeaderboardEntries: async () => [{ globalRank: 3, score: 61234 }],
      getLeaderboardInfo: () => ({ entryCount: 40 }),
    },
    cloud: {
      isCloudEnabledForAccount: () => opts.cloud !== false, isCloudEnabledForApp: () => true,
      fileExists: (f: string) => files.has(f),
      fileRead: (f: string) => ({ success: files.has(f), data: files.get(f)?.data ?? null }),
      getFileTimestamp: (f: string) => files.get(f)?.time ?? 0,
      fileWrite: (f: string, d: Bytes) => { files.set(f, { data: d, time: 2_000_000_000 }); return true; },
    },
    overlay: { onGameOverlayActivated: (cb: (e: { active: boolean }) => void) => { overlay = cb; return () => {}; } },
    utils: {
      showFloatingGamepadTextInput: (mode: number, x: number, y: number, w: number, h: number) => {
        if (opts.keyboard === 'throw') throw new Error('no keyboard');
        calls.push(`keyboard ${mode} ${x} ${y} ${w} ${h}`); return opts.keyboard !== false;
      },
    },
  };
  const lib = {
    default: { getInstance: () => inst },
    LeaderboardSortMethod: { Ascending: 1 }, LeaderboardDisplayType: { TimeMilliseconds: 3 },
    LeaderboardUploadScoreMethod: { KeepBest: 1 }, LeaderboardDataRequest: { GlobalAroundUser: 1 },
    EFloatingGamepadTextInputMode: { SingleLine: 0, MultipleLines: 1 },
  };
  return { lib, calls, presence, files, fireOverlay: (active: boolean) => overlay?.({ active }), libLogger: () => logger };
}

const quiet = () => {};
const make = (f: ReturnType<typeof fakeSdk>, o: Partial<{ appId: number; release: boolean; exists: (p: string) => boolean; env: Record<string, string>; log: (m: string) => void }> = {}) =>
  createSteam({ appId: o.appId ?? 480, sdkDirs: ['/sdk'], release: o.release ?? false, log: o.log ?? quiet, load: () => f.lib, exists: o.exists ?? (() => true), env: o.env ?? {} });

describe('Steam adapter (electron/steam.cjs)', () => {
  it('stays off without an App ID or the SDK library, and every call is then a no-op', async () => {
    const f = fakeSdk();
    const none = make(f, { appId: 0 });
    expect(none.start()).toBe(false);
    const noLib = make(f, { exists: () => false });
    expect(noLib.start()).toBe(false);
    expect(noLib.available()).toBe(false);
    noLib.unlockAchievement('FIRST_WIN'); noLib.setPresence({ display: '#Status_Menu', params: {}, text: '' });
    expect(await noLib.submitTime('track01_race_90', 1000)).toBeNull();
    expect(noLib.cloudRead()).toBeNull();
    expect(f.calls).toEqual([]);
  });

  it('starts, finds the Deck and the player name, and points the SDK at the library folder', () => {
    const f = fakeSdk(), s = make(f, { env: { SteamDeck: '1' } });
    expect(s.start()).toBe(true);
    expect(s.info()).toEqual({ steam: true, deck: true, name: 'Waster' });
    expect(f.calls).toEqual(['sdk /sdk', 'init 480']);
    s.shutdown();
    const pc = make(fakeSdk());
    expect(pc.start()).toBe(true);
    expect(pc.info().deck).toBe(false);
    pc.shutdown();
    // Steam sets SteamDeck=1 whether or not the Steam API starts
    expect(make(fakeSdk(), { appId: 0, env: { SteamDeck: '1' } }).info()).toEqual({ steam: false, deck: true, name: '' });
  });

  it("writes the library's warnings and errors to the game's log", () => {
    const f = fakeSdk(), lines: string[] = [];
    const s = make(f, { log: m => lines.push(m) });
    s.start();
    f.libLogger()?.error('[Steamworks] Failed to do a thing:', 'boom');
    f.libLogger()?.warn('careful');
    expect(lines).toContain('[steamworks] [Steamworks] Failed to do a thing: boom');
    expect(lines).toContain('[steamworks] careful');
    s.shutdown();
  });

  it('relaunches through Steam only in a release build with a real App ID', () => {
    expect(make(fakeSdk({ restart: true }), { appId: 123456, release: true }).start()).toBe('restart');
    const test = make(fakeSdk({ restart: true }), { appId: 480, release: true }); expect(test.start()).toBe(true); test.shutdown();
    const dev = make(fakeSdk({ restart: true }), { appId: 123456, release: false }); expect(dev.start()).toBe(true); dev.shutdown();
  });

  it('posts times: one lookup per board, best kept, then the standing', async () => {
    const f = fakeSdk(), s = make(f); s.start();
    expect(await s.submitTime('track01_race_90', 61234, [0, 12])).toEqual({ rank: 3, total: 40, best: 61234, improved: true });
    await s.submitTime('track01_race_90', 60000);
    expect(f.calls.filter(c => c.startsWith('find'))).toEqual(['find track01_race_90']);
    expect(await s.submitTime('Bad Board!', 1000)).toBeNull();
    expect(await s.submitTime('track01_lap_90', 12.5)).toBeNull();
    s.shutdown();
  });

  it('sets Rich Presence once per change, and only for real tokens', () => {
    const f = fakeSdk(), s = make(f); s.start();
    s.setPresence({ display: '#Status_Race', params: { track: 'The Veil Graveyard', lap: '2', laps: '3', place: '4' }, text: 'Racing' });
    expect(f.presence.get('steam_display')).toBe('#Status_Race');
    expect(f.presence.get('track')).toBe('The Veil Graveyard');
    f.presence.set('steam_display', 'tampered');
    s.setPresence({ display: '#Status_Race', params: { track: 'The Veil Graveyard', lap: '2', laps: '3', place: '4' }, text: 'Racing' });
    expect(f.presence.get('steam_display')).toBe('tampered'); // unchanged: not sent again
    s.setPresence({ display: 'not a token', params: {}, text: '' });
    expect(f.presence.get('steam_display')).toBe('tampered');
    s.shutdown();
  });

  it('keeps the save in Steam Cloud and loads whichever copy is newer', () => {
    const f = fakeSdk(), s = make(f); s.start();
    expect(s.cloudRead()).toBeNull();
    expect(s.cloudWrite('{"v":1}')).toBe(true);
    expect(s.cloudRead()).toEqual({ data: '{"v":1}', time: 2_000_000_000_000 });
    expect(newerSave({ data: 'local', time: 5 }, { data: 'cloud', time: 9 })).toBe('cloud');
    expect(newerSave({ data: 'local', time: 9 }, { data: 'cloud', time: 5 })).toBe('local');
    expect(newerSave(null, { data: 'cloud', time: 1 })).toBe('cloud');
    expect(newerSave({ data: 'local', time: 1 }, null)).toBe('local');
    expect(newerSave(null, null)).toBeNull();
    const off = make(fakeSdk({ cloud: false })); off.start();
    expect(off.cloudWrite('x')).toBe(false);
    s.shutdown(); off.shutdown();
  });

  it('keeps the ghosts in a Steam Cloud file of their own, beside the save', () => {
    const f = fakeSdk(), s = make(f); s.start();
    expect([CLOUD_FILE, GHOST_FILE]).toEqual(['save.json', 'ghosts.json']);
    expect(s.cloudWrite('{"save":1}')).toBe(true);
    expect(s.cloudRead(GHOST_FILE)).toBeNull();
    expect(s.cloudWrite('{"v":1,"reset":0,"ghosts":{}}', GHOST_FILE)).toBe(true);
    expect(s.cloudRead(GHOST_FILE)?.data).toBe('{"v":1,"reset":0,"ghosts":{}}');
    expect(s.cloudRead()?.data).toBe('{"save":1}'); // the save is untouched
    s.shutdown();
  });

  it('passes the overlay opening on, and unlocks achievements by id', async () => {
    const f = fakeSdk(), s = make(f); s.start();
    const seen: boolean[] = []; s.onOverlay((open: boolean) => seen.push(open));
    f.fireOverlay(true); f.fireOverlay(false);
    expect(seen).toEqual([true, false]);
    s.unlockAchievement('VEIL_CHAMPION'); s.unlockAchievement('<script>');
    await Promise.resolve();
    expect(f.calls.filter(c => c.startsWith('ach'))).toEqual(['ach VEIL_CHAMPION']);
    s.shutdown();
  });

  it("asks Steam for its floating keyboard over the text box, in whole screen pixels", () => {
    const f = fakeSdk(), s = make(f);
    expect(s.showKeyboard({ x: 10, y: 20, w: 100, h: 30 })).toBe(false); // not started
    s.start();
    expect(s.showKeyboard({ x: 10.4, y: -3, w: 99.6, h: 30 })).toBe(true);
    expect(f.calls.filter(c => c.startsWith('keyboard'))).toEqual(['keyboard 0 10 0 100 30']);
    expect(s.showKeyboard(null)).toBe(false);
    s.shutdown();
    // Steam says no (not on a Deck or in Big Picture), or the call fails: the game shows its own keyboard instead
    const no = make(fakeSdk({ keyboard: false })); no.start(); expect(no.showKeyboard({ x: 0, y: 0, w: 1, h: 1 })).toBe(false); no.shutdown();
    const lines: string[] = [];
    const bad = make(fakeSdk({ keyboard: 'throw' }), { log: m => lines.push(m) }); bad.start();
    expect(bad.showKeyboard({ x: 0, y: 0, w: 1, h: 1 })).toBe(false);
    expect(lines.some(l => l.includes('keyboard failed'))).toBe(true);
    bad.shutdown();
  });

  it('reads the App ID from Steam, then the environment, then the config', () => {
    expect(appIdFrom({ SteamAppId: '111', STEAM_APP_ID: '480' }, 999)).toBe(111);
    expect(appIdFrom({ STEAM_APP_ID: '480' }, 999)).toBe(480);
    expect(appIdFrom({}, 999)).toBe(999);
    expect(appIdFrom({}, 0)).toBe(0);
    expect(libFile('win32', 'x64')).toBe('redistributable_bin/win64/steam_api64.dll');
    expect(libFile('linux', 'x64')).toBe('redistributable_bin/linux64/libsteam_api.so');
  });
});

describe('Rich Presence text', () => {
  const tokens = new Map([...vdf.matchAll(/"(#\w+)"\s+"([^"]*)"/g)].map(m => [m[1], m[2]]));

  it('only sends tokens the Steamworks file defines, with every value each one needs', () => {
    expect([...tokens.keys()].sort()).toEqual([...PRESENCE_TOKENS].sort());
    const states = [
      { kind: 'menu' }, { kind: 'story' }, { kind: 'lobby' }, { kind: 'results', track: 'Titan’s Fall', place: 2 },
      { kind: 'race', track: 'Titan’s Fall', lap: 2, laps: 3, place: 5, online: false, circuit: null },
      { kind: 'race', track: 'Titan’s Fall', lap: 2, laps: 3, place: 5, online: false, circuit: 4 },
      { kind: 'race', track: 'Titan’s Fall', lap: 2, laps: 3, place: 5, online: true, circuit: null },
    ] as const;
    for (const st of states) {
      const p = presenceFor(st);
      const line = tokens.get(p.display);
      expect(line, p.display).toBeDefined();
      const needed = [...line!.matchAll(/%(\w+)%/g)].map(m => m[1]).sort();
      expect(Object.keys(p.params).sort(), p.display).toEqual(needed);
    }
  });

  it('keeps the lap in range on the grid and after the line', () => {
    expect(presenceFor({ kind: 'race', track: 'X', lap: 0, laps: 3, place: 1, online: false, circuit: null }).params.lap).toBe('1');
    expect(presenceFor({ kind: 'race', track: 'X', lap: 4, laps: 3, place: 1, online: false, circuit: null }).params.lap).toBe('3');
  });
});

describe('leaderboards', () => {
  it('names a race and a lap board per track and race speed, all valid Steam names', () => {
    expect(leaderboardNames('track01', 0.9)).toEqual({ race: 'track01_race_90', lap: 'track01_lap_90' });
    const all = new Set<string>();
    for (const t of TRACKS) for (const sp of RACE_SPEEDS) { const n = leaderboardNames(t.id, sp.value); all.add(n.race); all.add(n.lap); }
    expect(all.size).toBe(TRACKS.length * RACE_SPEEDS.length * 2);
    for (const n of all) expect(n).toMatch(/^[a-z0-9_]{1,128}$/);
  });
  it('posts whole milliseconds, never a non-time', () => {
    expect(toMs(61.2345)).toBe(61235);
    expect(toMs(Infinity)).toBe(0);
    expect(toMs(0)).toBe(0);
  });
  it('writes the results line, or nothing when Steam had no answer', () => {
    expect(standingText('STANDARD', { rank: 3, total: 40, best: 1, improved: true }, { rank: 12, total: 41, best: 1, improved: false }))
      .toBe('Steam leaderboards (standard speed): Race <b>#3</b> of 40 <b class="pb">NEW BEST</b> · Best lap <b>#12</b> of 41');
    expect(standingText('FULL', null, null)).toBe('');
    expect(standingText('FULL', { rank: 0, total: 0, best: 0, improved: false }, null)).toBe('');
  });
});
