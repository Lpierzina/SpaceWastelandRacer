// The pictures of the tracks' own 3D models (src/render/trackModel.ts), drawn by the game's stage: on the track cards
// (src/assets/maps, as the card with focus shows it live), and on the map in a race (src/assets/maps/flight, see-through
// round the lap, through the camera of src/render/flightMap.ts). Make them again whenever a track or the models change:
//
//   npm run dev -- --port 5199 &
//   node tools/media/maps.mjs --port 5199            all ten of both, and the stamp test/trackMaps.test.ts checks them against
//   node tools/media/maps.mjs --port 5199 --only 3,7 --out /tmp/look   a few, somewhere else, to look at
import fs from 'node:fs';
import path from 'node:path';
import { args, launch, mkdir, open, usage } from './lib.mjs';
import { mapStamp } from './mapStamp.mjs';

const a = args(); if (!a.port) usage('node tools/media/maps.mjs --port <dev server> [--only 1,2] [--out dir] [--width 840]');
const root = path.resolve(import.meta.dirname, '../..'), home = path.join(root, 'src/assets/maps'), out = mkdir(a.out ? path.resolve(a.out) : home), w = +(a.width ?? 840);
// the race's map is at most 26 hundredths of the screen's height across: 780 is sharp on a 4K screen
const KINDS = [{ dir: out, spec: {}, w, h: Math.round(w * 140 / 220) }, { dir: mkdir(path.join(out, 'flight')), spec: { flight: true }, w: 780, h: 600 }];
const ids = String(a.only ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(n => `track${n.padStart(2, '0')}`);
const browser = await launch();
// two pages side by side: the cards' pictures on one, the race's on the other
const made = (await Promise.all(KINDS.map(async k => {
  const page = await open(browser, a.port, 640, 360, { quality: 'medium' }), done = [];
  for (const id of ids) {
    const url = await page.evaluate(([spec, w, h]) => app.showcase.still(spec, w, h), [{ track: id, ...k.spec }, k.w, k.h]);
    done.push([path.join(k.dir, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64')]);
  }
  if (page.errs.length) throw new Error(page.errs.join('\n'));
  return done;
}))).flat();
await browser.close();
// (written last: a new file under src makes the dev server load the page again)
for (const [file, data] of made) { fs.writeFileSync(file, data); console.log(path.relative(out, file), `${(data.length / 1024).toFixed(0)} KB`); }
if (out === home && !a.only) fs.writeFileSync(path.join(home, 'stamp.txt'), `${mapStamp(root)}\n`);
