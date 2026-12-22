// Steam store and library art, all from one frozen moment of a real race (Track 10, seed 5, 3.51 s: Nyla's Phantom
// chasing K-7's drones and a hauler through the start gate), drawn by the game's renderer at each size, with the title
// screen's own logo laid over the capsules.
//
//   node tools/media/store-art.mjs --port 5196 --out <dir> [--scale 2] [--only header_capsule,library_logo] [--quality ultra]
//
// Each capsule is drawn at `scale` times its size and scaled down with ImageMagick (convert), for clean edges.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { args, usage, mkdir, launch, open, close, SIM, FREEZE, still } from './lib.mjs';

const A = args();
if (!A.port || !A.out) usage(`
usage: node tools/media/store-art.mjs --port <dev server port> --out <dir> [--scale 2] [--only name,name] [--quality ultra]
names: header_capsule small_capsule main_capsule vertical_capsule library_capsule library_hero library_logo`);
const out = mkdir(A.out), S = +(A.scale ?? 2);
const want = (n) => !A.only || String(A.only).split(',').includes(n);

/** the moment: a seeded race stepped to this race time, the last half second off the boost so the glare is small */
const MOMENT = { track: 'track10', racer: 'nyla', seed: 5, until: 3.51, coast: 0.5 };

// the title screen's logo (h1.logo + .brand .sub, the game's own CSS), at `u` px per layout unit
const logo = (u, x, y, shade) => `<div id="keyart" style="position:fixed;inset:0;pointer-events:none;z-index:99;--u:${u}px">
  <div style="position:absolute;inset:0;background:${shade}"></div>
  <div class="brand" style="position:absolute;left:${x};top:${y};transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center">
    <h1 class="logo" style="font-size:${u * 10}px">SPACE<span>WASTERS</span></h1>
    <div class="sub" style="font-size:${u * 2.8}px;margin-top:${u * 0.6}px"><i></i><b>WRECK RACING</b><i></i></div>
  </div></div>`;
const LEFT = 'linear-gradient(90deg, rgba(10,3,22,.82) 0%, rgba(10,3,22,.5) 36%, rgba(10,3,22,0) 58%)';
const TOP = 'linear-gradient(180deg, rgba(10,3,22,.8) 0%, rgba(10,3,22,.45) 24%, rgba(10,3,22,0) 42%)';
// cameras in the player's frame (x starboard, y up, z astern)
const CHASE = { x: 0, y: 7, z: 24, fov: 55, lz: -40 };
const ASSETS = [
  // [name, width, height, camera, logo [u, x, y, shade] or null]
  ['header_capsule', 920, 430, { ...CHASE, fov: 46, lx: -10 }, [4.4, '26%', '50%', LEFT]],
  ['small_capsule', 462, 174, { ...CHASE, fov: 50 }, [4.1, '50%', '48%', 'radial-gradient(ellipse at 50% 48%, rgba(10,3,22,.72) 0%, rgba(10,3,22,.5) 55%, rgba(10,3,22,.25) 100%)']],
  ['main_capsule', 1232, 706, { ...CHASE, fov: 50, lx: -10 }, [5.8, '26%', '48%', LEFT]],
  ['vertical_capsule', 748, 896, { ...CHASE, y: 9, z: 26, fov: 56, ly: -3 }, [7, '50%', '15%', TOP]],
  ['library_capsule', 600, 900, { ...CHASE, y: 9, z: 26, fov: 56, ly: -3 }, [5.6, '50%', '14%', TOP]],
  // library hero: no text (Steam puts the library logo over it); the key content in the middle
  ['library_hero', 3840, 1240, { ...CHASE, fov: 40 }, null],
];

const browser = await launch();
// the game's top preset by default (more wreckage, a sharper sky, ambient occlusion)
const page = await open(browser, A.port, 640, 360, { quality: A.quality ?? 'ultra' });
await page.evaluate(SIM, MOMENT);
await page.evaluate(FREEZE);
for (const [name, w, h, cam, lg] of ASSETS) {
  if (!want(name)) continue;
  const sc = name === 'library_hero' ? 1 : S; // the hero is already 3840 wide
  const raw = `${out}/${name}_raw.png`;
  await still(page, w * sc, h * sc, cam, raw, { overlay: lg ? logo(lg[0] * sc, lg[1], lg[2], lg[3]) : null });
  execFileSync('convert', [raw, '-filter', 'Lanczos', '-resize', `${w}x${h}!`, '-strip', `${out}/${name}.png`]);
  fs.rmSync(raw);
  console.log(name, `${w}x${h}`);
}
// library logo: the logo alone on transparency, 1280 wide
if (want('library_logo')) {
  await page.evaluate(() => { document.getElementById('game').style.visibility = 'hidden'; document.documentElement.style.background = 'transparent'; document.body.style.background = 'transparent'; });
  const raw = `${out}/library_logo_raw.png`;
  await still(page, 1280, 420, null, raw, { overlay: logo(11.2, '50%', '50%', 'transparent'), omitBackground: true });
  execFileSync('convert', [raw, '-trim', '+repage', '-bordercolor', 'none', '-border', '8', '-strip', `${out}/library_logo.png`]);
  fs.rmSync(raw);
  console.log('library_logo', execFileSync('identify', ['-format', '%wx%h', `${out}/library_logo.png`]).toString());
}
if (page.errs.length) console.log('page errors:', page.errs.slice(0, 3));
await close(page);
await browser.close();
