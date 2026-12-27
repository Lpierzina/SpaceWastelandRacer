// Look for broken pixels: colours that aren't numbers, or overflow, in the picture the glow (bloom) is made from. One such
// pixel spreads through the glow into a black block over much of the screen (see src/render/pixelGuard.ts).
//
// The software renderer used here forgives maths that a real card does not: pow, sqrt or log of a number a hair below zero
// gives a small number here and "not a number" on a graphics card. So every shader is made as strict as a card first.
// Then a seeded race is stepped by hand and drawn at a few moments, with comets put in view where the track has them, and
// your ship destroyed once (the crash cam; --crash: at every moment).
//
//   node tools/media/badpixels.mjs --port 5173 <track> [<track> ...] [--at 2,9,20,34] [--racer k7] [--seed 5]
//        [--quality ultra] [--size 480x300] [--crash] [--lax]        (--lax: the renderer as it is, without the strict maths)
import { args, usage, launch, open, close, SIM } from './lib.mjs';

/** in the page, before the game: shaders whose pow, sqrt, log... give NaN out of range, as graphics cards do */
const STRICT = () => {
  const T = ['float', 'vec2', 'vec3', 'vec4'], C = { float: [''], vec2: ['.x', '.y'], vec3: ['.x', '.y', '.z'], vec4: ['.x', '.y', '.z', '.w'] };
  const NAN = 'uintBitsToFloat(0x7fc00000u)';
  const one = { sqrt: 'x < 0.0', inversesqrt: 'x < 0.0', log: 'x < 0.0', log2: 'x < 0.0', acos: 'abs(x) > 1.0', asin: 'abs(x) > 1.0' };
  let defs = `float st_pow(float x, float y) { return x < 0.0 ? ${NAN} : pow(x, y); }\n`;
  for (const t of T.slice(1)) defs += `${t} st_pow(${t} x, ${t} y) { return ${t}(${C[t].map(c => `st_pow(x${c}, y${c})`)}); }\n`;
  for (const [f, bad] of Object.entries(one)) {
    defs += `float st_${f}(float x) { return ${bad} ? ${NAN} : ${f}(x); }\n`;
    for (const t of T.slice(1)) defs += `${t} st_${f}(${t} x) { return ${t}(${C[t].map(c => `st_${f}(x${c})`)}); }\n`;
  }
  const set = WebGL2RenderingContext.prototype.shaderSource;
  WebGL2RenderingContext.prototype.shaderSource = function (sh, src) {
    if (src.startsWith('#version 300 es')) {
      const body = src.replace(/\b(pow|sqrt|inversesqrt|log2|log|acos|asin)(\s*\()/g, 'st_$1$2');
      // after the precision lines at the top (a function needs them)
      const all = [...body.matchAll(/^\s*precision\s+\w+\s+\w+;.*$/gm)], last = all.length ? all[all.length - 1] : null;
      const at = last ? last.index + last[0].length : body.indexOf('\n') + 1;
      src = body.slice(0, at) + '\n' + defs + body.slice(at);
    }
    set.call(this, sh, src);
  };
};

/**
 * In the page: count the broken pixels in the picture as the glow gets it, each time a frame is drawn. The picture is
 * kept in full floats for this: the software renderer turns a broken colour into 0 or the largest number when it stores
 * it in the game's half floats, where a card keeps it broken. Above 65504 a half float overflows.
 */
const WATCH = () => {
  const v = app.view, b = v.bloom, draw = b.render.bind(b), FLOAT = 1015;
  for (const t of [v.composer.renderTarget1, v.composer.renderTarget2]) { t.texture.type = FLOAT; t.dispose(); }
  b.render = (renderer, write, read, ...rest) => {
    const w = read.width, h = read.height, u = new Float32Array(w * h * 4), at = []; let nan = 0, over = 0;
    renderer.readRenderTargetPixels(read, 0, 0, w, h, u);
    for (let i = 0; i < u.length; i += 4) {
      const m = Math.max(u[i], u[i + 1], u[i + 2]); // (NaN if any is)
      if (m <= 65504) continue;
      if (m > 65504) over++; else nan++;
      if (at.length < 6) at.push([(i / 4) % w, h - 1 - Math.floor(i / 4 / w)]);
    }
    window.__bad = { nan, over, at };
    draw(renderer, write, read, ...rest);
  };
};

const LOOK = ({ comets, crash }) => {
  const v = app.view, race = app.race, p = race.ships.find(s => s.isPlayer), out = [];
  const draw = name => { v.renderRace(race, p, 1, 0, app.time); out.push({ name, ...window.__bad }); };
  draw('race');
  const C = v.comets;
  if (comets && C) {
    const V = v.camera.position.constructor, q = v.camera.quaternion, ax = (x, y, z) => new V(x, y, z).applyQuaternion(q);
    for (let k = 0; k < comets; k++) {
      while (C.comets.length) { const c = C.comets.pop(); C.group.remove(c.head, c.tail); }
      for (let i = 0; i < 6; i++) { // a handful at once, all in view, fully faded in
        C.spawn(v.camera.position); const c = C.comets[i]; c.age = 2;
        c.pos.copy(v.camera.position).addScaledVector(ax(0, 0, -1), 4200).addScaledVector(ax(1, 0, 0), (Math.random() - 0.5) * 5000).addScaledVector(ax(0, 1, 0), (Math.random() - 0.3) * 2600);
      }
      draw(`comets ${k + 1}`);
    }
  }
  // the crash cam, moment by moment (render/crashCam.ts)
  const K = v.crash;
  if (crash && K) {
    for (let n = 0; n < 900 && K.state !== 'ready'; n++) { v.prepareCrash(); if (K.state === 'built') { v.crashWarm = 1; v.renderRace(race, p, 1, 0, app.time); } }
    p.respawn = 3; let t = 0; v.renderRace(race, p, 1, 0, app.time);
    for (const at of [0.15, 0.32, 0.36, 0.6, 1.2, 2.4]) { v.renderRace(race, p, 1, at - t, app.time); t = at; out.push({ name: `crash cam ${at}s${K.on ? '' : ' (OFF)'}`, ...window.__bad }); }
    p.respawn = 0; v.renderRace(race, p, 1, 0, app.time);
  }
  return out;
};

const o = args(), tracks = o._;
if (!o.port || !tracks.length) usage('node tools/media/badpixels.mjs --port <dev server port> <track> [...] [--at 2,9,20,34] [--racer k7] [--seed 5] [--quality ultra] [--size 480x300] [--crash] [--lax]');
const [w, h] = (o.size ?? '480x300').split('x').map(Number), times = String(o.at ?? '2,9,20,34').split(',').map(Number);
const browser = await launch(), make = browser.newContext.bind(browser);
if (!o.lax) browser.newContext = async opts => { const c = await make(opts); await c.addInitScript(STRICT); return c; };
let bad = 0;
for (const track of tracks) {
  const page = await open(browser, o.port, w, h, { quality: o.quality ?? 'ultra' });
  await page.evaluate(`window.__SIM = ${SIM.toString()};`);
  for (const [i, at] of times.entries()) {
    await page.evaluate(a => window.__SIM(a), { track, racer: o.racer ?? 'k7', seed: Number(o.seed ?? 5) + i, until: at });
    if (!i) await page.evaluate(WATCH);
    await page.evaluate(() => { app.frame = () => {}; });
    for (const r of await page.evaluate(LOOK, { comets: i < 2 ? 2 : 0, crash: !i || !!o.crash })) {
      if (r.nan || r.over) bad++;
      console.log([track, `${at}s`, r.name, `nan ${r.nan}`, `over ${r.over}`, r.at.length ? JSON.stringify(r.at) : ''].join('\t'));
    }
  }
  if (page.errs.length) { bad++; console.log(track, 'errors', page.errs.slice(0, 3)); }
  await close(page);
}
await browser.close();
console.log(bad ? `${bad} pictures with broken pixels` : 'no broken pixels');
process.exitCode = bad ? 1 : 0;
