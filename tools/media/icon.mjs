// The Steam community icon (184x184, transparent) from the game's own app icon (public/icon.svg), drawn by Chromium.
//
//   node tools/media/icon.mjs --out <file.png> [--size 184]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { args, usage, launch } from './lib.mjs';

const A = args();
if (!A.out) usage('usage: node tools/media/icon.mjs --out <file.png> [--size 184]');
const N = +(A.size ?? 184);
const svg = fs.readFileSync(fileURLToPath(new URL('../../public/icon.svg', import.meta.url)), 'utf8');
const browser = await launch();
const page = await browser.newPage({ viewport: { width: N, height: N } });
await page.setContent(`<html><body style="margin:0;background:transparent"><img style="width:${N}px;height:${N}px;display:block" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`);
await page.screenshot({ path: A.out, omitBackground: true });
await browser.close();
console.log(A.out, `${N}x${N}`);
