import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
/** what the track pictures were made from: the tracks, and the code that models them */
const TRACKS = Array.from({ length: 10 }, (_, i) => `src/data/track${String(i + 1).padStart(2, '0')}.ts`);
const FROM = [...TRACKS, 'src/data/trackTypes.ts', 'src/render/miniKit.ts', 'src/render/trackModel.ts', 'src/render/trackMinis.ts', 'src/render/mapStage.ts', 'src/render/flightMap.ts'];
export function mapStamp(root) {
  const h = createHash('sha256'); for (const f of FROM) h.update(fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'));
  return h.digest('hex').slice(0, 16);
}
/** the pictures as they are: what they were made from, and each one's name and size in bytes (0: not a webp), on the cards and in a race */
export function mapPics(root) {
  const dir = path.join(root, 'src/assets/maps');
  const sizes = d => Object.fromEntries(fs.readdirSync(d).filter(f => f.endsWith('.webp')).map(f => { const b = fs.readFileSync(path.join(d, f)); return [f.slice(0, -5), b.toString('latin1', 8, 12) === 'WEBP' ? b.length : 0]; }));
  return { stamp: fs.readFileSync(path.join(dir, 'stamp.txt'), 'utf8').trim(), pics: sizes(dir), flight: sizes(path.join(dir, 'flight')) };
}
