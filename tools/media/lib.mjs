// Shared helpers for the media tools (store art, screenshots, the trailer): drive the game in headless Chromium on a
// running dev server, with a seeded Math.random and, for video, a virtual clock, so the same job gives the same
// pictures every time. Everything in the pictures is the game's own renderer, models and interface.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
/** Playwright: from this repo if it is installed here, else a global install (npm i -g playwright) */
export const { chromium } = (() => {
  try { return require('playwright'); } catch { /* fall through */ }
  try { return require(path.join(execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), 'playwright')); } catch { /* fall through */ }
  throw new Error('Playwright is needed: npm i -g playwright, then npx playwright install chromium');
})();

/** WebGL in a headless browser without a GPU: SwiftShader, and sound allowed to start without a click */
export const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

/** `--name value` and `--flag` from argv, plus the bare words in order */
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } else o._.push(a);
  }
  return o;
}
export const usage = (text) => { console.error(text.trim()); process.exit(2); };
export const mkdir = (d) => { fs.mkdirSync(d, { recursive: true }); return d; };

/**
 * Seeded Math.random (installed before the page loads; `__seed(n)` restarts it), so a race plays out the same every
 * run. Runs in the page.
 */
export const SEEDED = () => {
  let s = 1;
  window.__seed = n => { s = n >>> 0 || 1; };
  Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

/**
 * Virtual clock (runs in the page): once `__vclock.start()` is called, performance.now, Date.now, animation frames,
 * timers and the sound card's clock all run on virtual time, which moves only when `__vclock.step(ms)` is called, so a
 * frame is drawn exactly every 1/fps of game time however long the software renderer takes over it. Before that,
 * everything is real.
 */
export const VCLOCK = () => {
  const rNow = performance.now.bind(performance), rDate = Date.now, rRaf = window.requestAnimationFrame.bind(window);
  const rST = window.setTimeout.bind(window), rCT = window.clearTimeout.bind(window), rSI = window.setInterval.bind(window), rCI = window.clearInterval.bind(window);
  let manual = false, vt = 0, base = 0, raf = [], id = 1e7;
  const timers = new Map();
  performance.now = () => (manual ? vt : rNow());
  Date.now = () => (manual ? base + vt : rDate());
  window.requestAnimationFrame = cb => { if (!manual) return rRaf(cb); const i = id++; raf.push([i, cb]); return i; };
  const add = (fn, ms, a, every) => { const i = id++; timers.set(i, { at: vt + Math.max(0, +ms || 0), fn, a, every }); return i; };
  window.setTimeout = (fn, ms, ...a) => (manual ? add(fn, ms, a, 0) : rST(fn, ms, ...a));
  window.setInterval = (fn, ms, ...a) => (manual ? add(fn, ms, a, Math.max(1, +ms || 1)) : rSI(fn, ms, ...a));
  window.clearTimeout = i => { timers.delete(i); rCT(i); };
  window.clearInterval = i => { timers.delete(i); rCI(i); };
  // the sound card's clock: the music is scheduled against it, and its notes draw on Math.random, so on real time the
  // number of notes (and with them the race) would depend on how fast the machine renders
  const RealAC = window.AudioContext;
  if (RealAC) {
    window.AudioContext = function (opts) {
      const ctx = new RealAC(opts), t0 = () => (manual ? vt / 1000 : ctx.currentTime);
      return new Proxy(ctx, { get(t, k) { if (k === 'currentTime') return t0(); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
    };
  }
  window.__vclock = {
    start() { vt = rNow(); base = rDate() - vt; manual = true; },
    get on() { return manual; },
    get t() { return vt; },
    step(ms) {
      const end = vt + ms;
      for (;;) {
        let best = null;
        for (const e of timers) if (e[1].at <= end && (!best || e[1].at < best[1].at)) best = e;
        if (!best) break;
        const [i, t] = best; vt = Math.max(vt, t.at);
        if (t.every) t.at += t.every; else timers.delete(i);
        try { typeof t.fn === 'function' ? t.fn(...t.a) : (0, eval)(t.fn); } catch (e) { console.error(e); }
      }
      vt = end;
      const cbs = raf; raf = [];
      for (const [, cb] of cbs) cb(vt);
    },
  };
};

/** Launch the browser for a job */
export const launch = () => chromium.launch({ args: ARGS });

/**
 * A page on the game at `port`, `w` x `h`, at `quality`, past the title screen's loading; `video` adds the virtual
 * clock. The how-to-play card and the title's flashing-lights warning are marked as seen.
 */
export async function open(browser, port, w, h, { quality = 'high', video = false, sound = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(SEEDED);
  if (video) await ctx.addInitScript(VCLOCK);
  const page = await ctx.newPage();
  // one Ultra frame in the software renderer, with other jobs on the same cores, can outlast Playwright's 30 s default
  page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.errs = errs;
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForSelector('.screen.title .btn', { timeout: 180000 });
  await page.evaluate(([q, sound]) => {
    // a fixed resolution: automatic resolution would follow the software renderer's speed and blur every picture
    const s = app.save.settings; s.quality = q; s.autoResolution = false; s.resolutionScale = 1;
    // the real output is never heard: a video's sound is rendered offline from the calls (see replay.mjs)
    if (sound) { s.master = 0.8; s.music = 0.6; s.sfx = 0.8; } else s.master = 0;
    for (const t of ['howto', 'flash']) if (!app.save.tips.includes(t)) app.save.tips.push(t);
    app.applySettings(); app.persist();
  }, [quality, sound]);
  return page;
}

/** close a page and its context */
export const close = async (page) => { await page.context().close(); };

/**
 * In the page: log every top-level call into the sound system with its (virtual) time, then turn the sound on. The
 * state the calls start from comes back with the log (see replay.mjs).
 */
export const AUDIO_LOG = () => {
  const a = app.audio, P = Object.getPrototypeOf(a); let depth = 0; window.__alog = [];
  for (const k of Object.getOwnPropertyNames(P)) {
    const d = Object.getOwnPropertyDescriptor(P, k);
    if (k === 'constructor' || k === 'unlock' || !d || typeof d.value !== 'function') continue;
    const f = d.value;
    P[k] = function (...args) {
      if (depth === 0) { try { window.__alog.push({ t: performance.now(), m: k, a: JSON.parse(JSON.stringify(args)) }); } catch { /* not plain data: not a sound call */ } }
      depth++; try { return f.apply(this, args); } finally { depth--; }
    };
  }
  // the plain fields (volumes, music on, chord loop, tempo, duck level) as they are before the sound starts
  const state = {};
  for (const [k, v] of Object.entries(a)) if (v === null || ['number', 'boolean', 'string'].includes(typeof v) || (typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype))) { try { state[k] = JSON.parse(JSON.stringify(v)); } catch { /* skip */ } }
  window.__astate = state; window.__at0 = performance.now();
  depth++; try { a.unlock(); } finally { depth--; } // what unlock builds is built again by the replay's own unlock
};

/**
 * In the page: a camera of our own for races, set with `window.__cam` (null: the game's chase camera). Kinds:
 *  - ship: fixed to the player's ship, smoothed. {x, y, z} place and {lx, ly, lz} aim, in its frame (x starboard, y up,
 *    z astern), roll, fov
 *  - track: a fixed point by the track, `ahead` metres along it from where the player is when the shot starts, at {x, y}
 *    across it, turning to follow the player's ship. fov
 */
export const CAMERA_HOOK = () => {
  const v = app.view, fc = v.finishCam.bind(v);
  let T = null;
  v.finishCam = function (player, dt, look) {
    fc(player, dt, look);
    const c = window.__cam; if (!c) { T = null; return; }
    const me = v.ships.find(x => x.ship === player).model.group, cam = v.camera, race = app.race;
    if (!T || T.c !== c) {
      const P = cam.position.constructor;
      T = { c, pos: new P(), at: new P(), up: new P(), q: me.quaternion.clone(), fixed: null, aim: me.position.clone() };
      if (c.kind === 'track') { T.fixed = new P(); race.track.toWorld(player.progress + (c.ahead ?? 120), c.x ?? 0, c.y ?? 0, T.fixed); }
    }
    const k = 1 - Math.exp(-(c.smooth ?? 6) * Math.max(dt, 1 / 120));
    if (c.kind === 'track') {
      T.aim.lerp(me.position, k); cam.position.copy(T.fixed); cam.up.set(0, 1, 0); race.track.upAt(player.progress, cam.up); cam.lookAt(T.aim);
    } else {
      T.q.slerp(me.quaternion, k);
      T.pos.set(c.x ?? 0, c.y ?? 6, c.z ?? 20).applyQuaternion(T.q).add(me.position);
      T.at.set(c.lx ?? 0, c.ly ?? 0, c.lz ?? -40).applyQuaternion(T.q).add(me.position);
      T.up.set(Math.sin(c.roll ?? 0), Math.cos(c.roll ?? 0), 0).applyQuaternion(T.q);
      cam.position.copy(T.pos); cam.up.copy(T.up); cam.lookAt(T.at);
    }
    v.setFov(c.fov ?? 55);
  };
};

/**
 * In the page: start a race with the frame loop idle and step it by hand (the player flown by the game's own AI,
 * boosting, except for the last `coast` seconds) up to race time `until`. `probe` (a function's source) runs every
 * `every` seconds of race time and its results come back. With the frame loop idle nothing is drawn, so a moment
 * found here is the same moment however it is drawn later.
 */
export const SIM = async ({ track, racer, seed, until, every = 0, probe = null, coast = 0, intro = false }) => {
  const { AiPilot } = await import('/src/game/ai.ts');
  window.__seed(seed);
  app.save.lastTrack = track; app.startRace(racer);
  const loop = Object.getPrototypeOf(app).frame;
  app.frame = function () { requestAnimationFrame(() => app.frame()); };
  window.__amute = true; // instant: the sounds of the steps are played but not logged (see capture.mjs)
  if (!intro) { app.skipIntro(); app.skipIntro(); }
  const race = app.race, p = race.ships.find(s => s.isPlayer), me = new AiPilot(p, seed * 7 + 3), DT = 1 / 120;
  const fn = probe ? new Function('return ' + probe)() : null, seen = [];
  let next = every;
  while (!intro && race.time < until && race.phase !== 'done') {
    app.view.snapshot();
    for (const pl of app.pilots) app.controls[pl.ship.id] = pl.update(race, DT);
    const c = me.update(race, DT); c.boost = race.time < until - coast; app.controls[p.id] = c;
    race.step(DT, app.controls);
    app.handleEvents(race.drainEvents(), race);
    if (fn && race.phase === 'racing' && race.time >= next) { next += every; seen.push(fn(race, p)); }
  }
  window.__amute = false;
  // the player's ship stays with the AI when the game's own loop takes over again (see handOver)
  window.__bot = me; window.__loop = loop;
  return seen;
};

/**
 * In the page, before SIM: make the next race a Time Trial against a ghost. A race of `laps` laps on `track` is flown
 * off-screen with the game's AI in the player's seat (boosting all the way, like SIM), recorded as the game records
 * every lap, and its best lap stored as the track's ghost. SIM then starts the Time Trial, and the ghost flies in it.
 */
export const GHOST = async ({ track, racer, seed = 1, laps = 2 }) => {
  const [{ AiPilot }, { Race }, { GhostSession, ghostKey }] = await Promise.all([import('/src/game/ai.ts'), import('/src/game/race.ts'), import('/src/game/ghost.ts')]);
  window.__seed(seed);
  // a race on the track gives its world and the player's ship as the game builds them (paced for the race speed)
  app.save.lastTrack = track; app.save.quickMode = 'race'; app.save.settings.ghost = 'trial';
  app.startRace(racer, undefined, false);
  const live = app.race, me = live.ships.find(s => s.isPlayer);
  const race = new Race(app.track, laps), sh = race.addShip(me.racer, me.st, true), ai = new AiPilot(sh, seed * 7 + 3);
  const run = new GhostSession(null, { racer: me.racer.id, ship: me.racer.ship, color: me.racer.color }, app.track.length);
  for (let n = 0; !sh.finished && n < 120 * 60 * 10; n++) { const c = ai.update(race, 1 / 120); c.boost = true; race.step(1 / 120, [c]); race.drainEvents(); run.step(race, sh); }
  app.ghosts.offer(ghostKey(track, app.save.settings.raceSpeed || 1), run.best);
  app.quitToMenu();
  app.save.quickMode = 'trial';
  return { laps: sh.lapTimes, ghost: run.best?.time ?? null };
};

/**
 * In the page: give the frame loop back after SIM. The player's ship stays with the AI, steered every physics step
 * like the other ships (boosting unless `coast`); the keyboard and pads are ignored.
 */
export const HAND_OVER = ({ coast = false } = {}) => {
  const loop = window.__loop, me = window.__bot, p = app.race.ships.find(s => s.isPlayer);
  let last = null;
  app.input.raceControls = () => {};
  app.pilots.push({ ship: p, update: (r, dt) => { last = me.update(r, dt); last.boost = !coast; return last; } });
  Object.defineProperty(app, 'playerControls', { configurable: true, get: () => last ?? { steerX: 0, steerY: 0, throttle: 1, brake: 0, boost: false, perk: false, reserve: false } });
  app.last = performance.now();
  app.frame = function (t) { loop.call(app, t ?? performance.now()); };
  requestAnimationFrame(t => app.frame(t));
};

/** a WAV file (16-bit PCM) as float channels */
export function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') data = b.subarray(p + 8, p + 8 + n);
    p += 8 + n + (n & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error(`${file}: 16-bit PCM WAV expected`);
  const frames = data.length / (2 * fmt.ch), out = Array.from({ length: fmt.ch }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < fmt.ch; c++) out[c][i] = data.readInt16LE((i * fmt.ch + c) * 2) / 32768;
  return { sr: fmt.sr, ch: out };
}

/** float channels to a 16-bit PCM WAV file */
export function writeWav(file, sr, ch) {
  const n = ch[0].length, C = ch.length, b = Buffer.alloc(44 + n * C * 2);
  b.write('RIFF', 0, 'ascii'); b.writeUInt32LE(36 + n * C * 2, 4); b.write('WAVE', 8, 'ascii'); b.write('fmt ', 12, 'ascii');
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(C, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * C * 2, 28);
  b.writeUInt16LE(C * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36, 'ascii'); b.writeUInt32LE(n * C * 2, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, ch[c][i])) * 32767), 44 + (i * C + c) * 2);
  fs.writeFileSync(file, b);
}

/**
 * In the page, after SIM: stop the simulation where it is. From then on each frame only draws the frozen moment, from
 * `window.__shot.cam` (null: the chase camera; else a place and aim in the player's frame as for CAMERA_HOOK's ship
 * kind, unsmoothed). Used for stills drawn at any size (see still).
 */
export const FREEZE = () => {
  window.__shot = { cam: null };
  let T = null;
  app.frame = function () {
    requestAnimationFrame(() => app.frame());
    const s = window.__shot, race = app.race, p = race.ships.find(x => x.isPlayer), v = app.view;
    v.renderRace(race, p, 1, 0, app.time);
    if (s.cam) {
      const me = v.ships.find(x => x.ship === p).model.group, cam = v.camera, c = s.cam;
      T ??= { pos: me.position.clone(), at: me.position.clone(), up: me.position.clone() };
      T.pos.set(c.x ?? 0, c.y ?? 6, c.z ?? 20).applyQuaternion(me.quaternion).add(me.position);
      T.at.set(c.lx ?? 0, c.ly ?? 0, c.lz ?? 0).applyQuaternion(me.quaternion).add(me.position);
      T.up.set(Math.sin(c.roll ?? 0), Math.cos(c.roll ?? 0), 0).applyQuaternion(me.quaternion);
      cam.position.copy(T.pos); cam.up.copy(T.up); cam.lookAt(T.at);
      v.setFov(c.fov ?? 45);
      v.shipFx.update(0, cam, v.renderer.domElement.height, v.thrustOf);
      v.draw();
    }
    window.__frames = (window.__frames ?? 0) + 1;
  };
};

/**
 * Draw the frozen moment (see FREEZE) at `w` x `h` from `cam` into `file`, the game's interface hidden unless `ui`;
 * `overlay` is HTML laid over it (id keyart, replaced by the next still's).
 */
export async function still(page, w, h, cam, file, { ui = false, settle = 3, overlay = null, omitBackground = false } = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(([cam, ui]) => { window.__shot.cam = cam; document.getElementById('ui').style.display = ui ? '' : 'none'; }, [cam, ui]);
  await page.evaluate(html => { document.getElementById('keyart')?.remove(); if (html) document.body.insertAdjacentHTML('beforeend', html); }, overlay);
  // the drawing buffer follows the window on its resize event: wait for it to have the new shape
  await page.waitForFunction(([w, h]) => { const c = app.view.renderer.domElement; return c.clientWidth === w && Math.abs(c.width / c.height - w / h) < 0.01; }, [w, h], { timeout: 60000, polling: 100 });
  const f0 = await page.evaluate(() => window.__frames ?? 0);
  await page.waitForFunction(n => (window.__frames ?? 0) >= n, f0 + settle, { timeout: 300000, polling: 100 });
  await page.screenshot({ path: file, omitBackground });
}
