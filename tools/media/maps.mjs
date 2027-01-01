// The pictures on the track cards (src/assets/maps): each track's own 3D model, as the card with focus shows it live
// (src/render/trackModel.ts), drawn by the game's stage. Make them again whenever a track or the models change:
//
//   npm run dev -- --port 5199 &
//   node tools/media/maps.mjs --port 5199            all ten, and the stamp test/trackMaps.test.ts checks them against
//   node tools/media/maps.mjs --port 5199 --only 3,7 --out /tmp/look   a few, somewhere else, to look at
import fs from 'node:fs';
import path from 'node:path';
import { args, launch, mkdir, open, usage } from './lib.mjs';
import { mapStamp } from './mapStamp.mjs';

const a = args(); if (!a.port) usage('node tools/media/maps.mjs --port <dev server> [--only 1,2] [--out dir] [--width 840]');
const root = path.resolve(import.meta.dirname, '../..'), home = path.join(root, 'src/assets/maps'), out = mkdir(a.out ? path.resolve(a.out) : home), w = +(a.width ?? 840), h = Math.round(w * 140 / 220);
const ids = String(a.only ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(n => `track${n.padStart(2, '0')}`);
const browser = await launch(), page = await open(browser, a.port, 640, 360, { quality: 'medium' });
const made = [];
for (const id of ids) {
  const url = await page.evaluate(([id, w, h]) => app.showcase.still({ track: id }, w, h), [id, w, h]);
  made.push([id, Buffer.from(url.split(',')[1], 'base64')]);
}
await browser.close();
// (written last: a new file under src makes the dev server load the page again)
if (page.errs.length) { console.error(page.errs.join('\n')); process.exit(1); }
for (const [id, data] of made) { fs.writeFileSync(path.join(out, `${id}.webp`), data); console.log(id, `${(data.length / 1024).toFixed(0)} KB`); }
if (out === home && !a.only) fs.writeFileSync(path.join(home, 'stamp.txt'), `${mapStamp(root)}\n`);
