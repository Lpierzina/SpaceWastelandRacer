#!/usr/bin/env node
// Packs the demo build (dist-demo/, from `npm run build:demo`) into two zips in release/demo/:
//   SpaceWasters-Demo-<version>-shadw.zip  the repo layout Shadw deploys from: fluid.json, vercel.json and site/
//   SpaceWasters-Demo-<version>-web.zip    the files alone, index.html at the top, for any static host
// No dependencies: a small zip writer on Node's zlib. Entries are sorted and dated to the version's release, so the same
// build gives byte-identical zips.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const src = join(root, 'dist-demo'), out = join(root, 'release', 'demo');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
// MS-DOS date and time, fixed so the zips don't change from one build to the next
const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/** @param {{ name: string, data: Buffer }[]} files */
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const f of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const name = Buffer.from(f.name, 'utf8'), packed = deflateRawSync(f.data, { level: 9 });
    const stored = packed.length >= f.data.length, body = stored ? f.data : packed, crc = crc32(f.data);
    const head = Buffer.alloc(30); // local file header
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(stored ? 0 : 8, 8);
    head.writeUInt16LE(DOS_TIME, 10); head.writeUInt16LE(DOS_DATE, 12); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(body.length, 18); head.writeUInt32LE(f.data.length, 22); head.writeUInt16LE(name.length, 26); head.writeUInt16LE(0, 28);
    const cen = Buffer.alloc(46); // central directory entry
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(0x031e, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(stored ? 0 : 8, 10);
    cen.writeUInt16LE(DOS_TIME, 12); cen.writeUInt16LE(DOS_DATE, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(f.data.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE((0o100644 << 16) >>> 0, 38); cen.writeUInt32LE(at, 42);
    parts.push(head, name, body); dir.push(cen, name); at += head.length + name.length + body.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 8); end.writeUInt16LE(dir.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  if (at > 0xffffffff || dir.length / 2 > 0xffff) throw new Error('too big for a plain zip');
  return Buffer.concat([...parts, cd, end]);
}

const walk = (d) => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
let built;
try { built = walk(src); } catch { console.error('No dist-demo/: run `npm run build:demo`.'); process.exit(1); }
// never pack the full game as the demo: a demo build's page carries this tag (vite.config.ts adds it in --mode demo)
const page = join(src, 'index.html');
if (!built.includes(page)) { console.error('dist-demo/ has no index.html.'); process.exit(1); }
if (!readFileSync(page, 'utf8').includes('<meta name="spacewasters-edition" content="demo">')) { console.error('dist-demo/ is not a demo build: run `npm run build:demo`.'); process.exit(1); }
const site = built.map(p => ({ name: relative(src, p).split(sep).join('/'), data: readFileSync(p) }));

mkdirSync(out, { recursive: true });
const base = `SpaceWasters-Demo-${version}`;
const shadw = zip([
  { name: 'fluid.json', data: readFileSync(join(root, 'fluid.json')) },
  { name: 'vercel.json', data: readFileSync(join(root, 'vercel.json')) },
  ...site.map(f => ({ name: `site/${f.name}`, data: f.data })),
]);
const web = zip(site);
writeFileSync(join(out, `${base}-shadw.zip`), shadw);
writeFileSync(join(out, `${base}-web.zip`), web);
const mb = (b) => `${(b.length / 1048576).toFixed(1)} MB`;
console.log(`release/demo/${base}-shadw.zip  ${mb(shadw)}  fluid.json, vercel.json and site/ (${site.length} files)`);
console.log(`release/demo/${base}-web.zip    ${mb(web)}  index.html at the top (${site.length} files)`);
