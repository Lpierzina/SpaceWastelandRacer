// Frame-exact video capture of the game: each segment of a job in a fresh page on the virtual clock, one JPEG per
// frame plus a log of every sound call (turned into audio.wav by replay.mjs).
//
//   node tools/media/capture.mjs <job.mjs> --port 5173 --out <dir> [--only a,b] [--scale 0.333] [--every 1] [--redo]
//
// A job module exports { w, h, fps, quality, segments } (see trailer.mjs for one). --scale and --every make a quick
// preview of the same frames (smaller, every n-th); the clock still steps every frame, so the moments match.
// Writes <out>/<segment>/00000.jpg ... and <out>/<segment>/audio.json. Needs a dev server (npm run dev) and Playwright.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { args, usage, mkdir, launch, open, close, AUDIO_LOG, CAMERA_HOOK, SIM, HAND_OVER, GHOST } from './lib.mjs';


/** the game's own interface, less what a trailer does not want: captions, skip prompts, the story teller's tag */
const CSS = '.cutscene .csub, .cutscene .cplace, .cutscene .ctitle, .cutscene .cdim, .cutscene .cskip { display: none !important; } ';

/**
 * In the page: how many of a screenshot's 32 x 8 cells (base64 JPEG) are the page's own background (#05010c). The
 * game's canvas is opaque, so a finished frame hardly ever shows it; under heavy load the software renderer is
 * sometimes caught with part of a frame not yet on screen, and that part shows the page.
 */
const UNFINISHED = async (b64) => {
  const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode();
  const c = (window.__chk ??= document.createElement('canvas')); c.width = 32; c.height = 8;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 32, 8);
  const d = g.getImageData(0, 0, 32, 8).data; let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] >= 2 && d[i] <= 7 && d[i + 1] <= 3 && d[i + 2] >= 9 && d[i + 2] <= 16) n++;
  return n >= 16 ? n : 0;
};

/** In the page: get one segment ready to film (the clock is virtual and the sound logged by now). */
const SETUP = async (seg) => {
  const save = app.save.campaign;
  if (seg.faction !== undefined) save.faction = seg.faction;
  if (seg.kind === 'scene') {
    const done = () => {};
    window.__seed(seg.seed ?? 1);
    if (seg.play === 'intro') app.playIntro(done);
    else if (seg.play === 'seat') app.playSeat(done);
    else if (seg.play === 'field') app.playFieldSupport(done);
    else if (seg.play === 'debrief') app.playDebrief(seg.circuit, done);
    else if (seg.play === 'circuit') app.playCircuitScene(seg.circuit, done);
    // the seek is instant: its sounds would all land at once, so they are played but not logged
    const cs = app.cutscene, vh = app.view.viewHeight;
    window.__amute = true; while (cs.time < (seg.from ?? 0)) cs.update(1 / 60, vh); window.__amute = false;
  } else if (seg.kind === 'race' || seg.kind === 'intro') {
    // a Time Trial: its ghost lap flown first, off-screen (the steps' sounds played but not logged, as in SIM)
    if (seg.trial) { window.__amute = true; await window.__GHOST({ track: seg.track, racer: seg.racer, seed: seg.seed }); window.__amute = false; }
    window.__simResult = await window.__SIM({ track: seg.track, racer: seg.racer, seed: seg.seed, until: seg.from ?? 0, coast: seg.coast ?? 0, intro: seg.kind === 'intro' });
    if (seg.kind === 'intro') app.introT = seg.from ?? 0;
    window.__HAND_OVER({ coast: !!seg.coastAfter });
    window.__cam = seg.cam ?? null;
  } else if (seg.kind === 'page') {
    window.__seed(seg.seed ?? 1);
    await (0, eval)(`(async () => { ${seg.setup} })()`);
  }
  app.last = performance.now();
  return { len: app.cutscene?.length ?? 0 };
};

/** film `job`'s segments (all, or those named in `only`) into `out`/<segment>/ */
export async function capture(job, { port, out, only = null, scale = 1, every = 1, redo = false }) {
  const W = Math.round(job.w * scale), H = Math.round(job.h * scale), FPS = job.fps;
  const browser = await launch();
  for (const seg of job.segments) {
    if (only && !only.includes(seg.name)) continue;
    const dir = mkdir(path.join(out, seg.name));
    if (!redo && fs.existsSync(path.join(dir, 'audio.json'))) { console.log('have', seg.name); continue; }
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.jpg')) fs.rmSync(path.join(dir, f));
    const t0 = Date.now();
    const page = await open(browser, port, W, H, { quality: job.quality ?? 'high', video: true, sound: true });
    await page.addStyleTag({ content: CSS + (job.css ?? '') + (seg.css ?? '') });
    if (seg.ui === false) await page.addStyleTag({ content: '#ui { display: none !important; }' });
    // the real frame loop hands over to the virtual one on its next frame, then the sound starts on virtual time
    await page.evaluate(() => __vclock.start());
    await page.waitForTimeout(300);
    await page.evaluate(AUDIO_LOG);
    await page.evaluate(`window.__SIM = ${SIM.toString()}; window.__HAND_OVER = ${HAND_OVER.toString()}; window.__GHOST = ${GHOST.toString()};`);
    await page.evaluate(CAMERA_HOOK);
    // a muted stretch is executed but not logged
    await page.evaluate(() => { const log = window.__alog; window.__alog = new Proxy(log, { get(t, k) { if (k === 'push' && window.__amute) return () => 0; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } }); });
    await page.evaluate(SETUP, seg);
    const step = () => page.evaluate(ms => __vclock.step(ms), 1000 / FPS);
    // warm-up: run and draw without keeping frames (the camera settles, the engines spool up)
    for (let i = 0; i < Math.round((seg.warm ?? 0.4) * FPS); i++) await step();
    if (seg.camAfterWarm !== undefined) await page.evaluate(c => { window.__cam = c; }, seg.camAfterWarm);
    const start = await page.evaluate(() => (performance.now() - window.__at0) / 1000);
    const n = Math.round(seg.dur * FPS);
    let retakes = 0; const stuck = [];
    for (let i = 0; i < n; i++) {
      await step();
      if (seg.each) await page.evaluate(seg.each);
      if (i % every === 0) {
        // a try again draws the same moment afresh (the clock steps by nothing) and takes it again
        let shot = null;
        for (let k = 0; k < 4; k++) {
          if (k) await page.evaluate(() => __vclock.step(0));
          shot = await page.screenshot({ type: 'jpeg', quality: 93 });
          if (!(await page.evaluate(UNFINISHED, shot.toString('base64')))) break;
          if (k === 3) stuck.push(i); else retakes++;
        }
        fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), shot);
      }
      if (i % 150 === 0) console.log(seg.name, i, '/', n, ((Date.now() - t0) / 1000).toFixed(0) + 's');
    }
    const info = await page.evaluate(() => ({ state: window.__astate, log: window.__alog.map(e => ({ t: (e.t - window.__at0) / 1000, m: e.m, a: e.a })), sim: window.__simResult ?? null }));
    if (page.errs.length) console.log(seg.name, 'page errors', JSON.stringify(page.errs.slice(0, 5)));
    fs.writeFileSync(path.join(dir, 'audio.json'), JSON.stringify({ fps: FPS, start: start + 1 / FPS, dur: n / FPS, music: seg.music ?? false, ...info }));
    console.log('done', seg.name, n, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's', retakes ? `(${retakes} unfinished frames taken again)` : '');
    // the same every time: the page's colour is in the picture itself (the camera inside something dark, say); moving
    // the segment's start by a fraction of a frame usually clears it
    if (stuck.length) console.log(`  ${seg.name}: frames ${stuck.join(', ')} still show the page's background colour; look at them`);
    await close(page);
  }
  await browser.close();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args();
  if (!o._[0] || !o.port || !o.out) usage('node tools/media/capture.mjs <job.mjs> --port <dev server port> --out <dir> [--only a,b] [--scale s] [--every n] [--redo]');
  const job = (await import(pathToFileURL(path.resolve(o._[0])).href)).default;
  await capture(job, { port: o.port, out: o.out, only: o.only ? String(o.only).split(',') : null, scale: Number(o.scale ?? 1), every: Math.max(1, Number(o.every ?? 1)), redo: !!o.redo });
}
