// Cut a video from captured clips: an edit list of shots and title cards becomes one MP4 with its sound mixed.
//   - pictures: each shot's frames (capture.mjs), cards and text drawn by the browser in the game's own fonts and
//     colours, fades by ffmpeg; one encode at the end
//   - sound: each shot's own sound (its audio.wav, from replay.mjs), music beds and one-off hits, mixed here, then
//     brought up toward a store page's loudness (one fixed gain aimed at -14 LUFS, then a peak limiter)
// Used by trailer.mjs; needs ffmpeg on the PATH, and a dev server for the cards.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { launch, mkdir, readWav, writeWav } from './lib.mjs';

const SR = 48000;
/** a sound file's integrated loudness (EBU R128), in LUFS */
const loudness = (file) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  if (!m) throw new Error(`no loudness for ${file}`);
  return Number(m[1]);
};
const run = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });

/**
 * Draw each graphic ({ id, html, transparent }) to `<dir>/<id>.png` at w x h in a page of the game, so it has the
 * game's stylesheet (its fonts, colours and logo). The game's own interface and picture are hidden.
 */
export async function graphics(port, list, dir, w = 1920, h = 1080) {
  mkdir(dir);
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForSelector('.screen.title .btn', { timeout: 180000 });
  await page.addStyleTag({ content: '#ui, canvas { visibility: hidden !important; } html, body { background: transparent !important; }' });
  for (const g of list) {
    await page.evaluate(html => { document.getElementById('gfx')?.remove(); document.body.insertAdjacentHTML('beforeend', `<div id="gfx" style="position:fixed;inset:0;z-index:99">${html}</div>`); }, g.html);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dir, g.id + '.png'), omitBackground: !!g.transparent });
  }
  await browser.close();
}

/** frames from seconds on a timeline, rounded once so cuts do not drift */
const fr = (s, fps) => Math.round(s * fps + 1e-6);

/** an edit list laid out on the timeline: each entry's first frame and frame count */
export function layout(edl, fps) {
  let t = 0; const out = [];
  for (const e of edl) { const a = fr(t, fps), b = fr(t + e.dur, fps); out.push({ ...e, at: a / fps, f0: a, n: b - a }); t += e.dur; }
  return { entries: out, total: fr(t, fps) / fps };
}

/** one entry's picture as a short intermediate clip */
function entryVideo(e, i, { clips, gfx, work, fps, w, h }) {
  const out = path.join(work, `seg${String(i).padStart(3, '0')}.mp4`), d = e.n / fps;
  const inputs = [], f = [];
  if (e.shot) {
    const dir = path.join(clips, e.shot), first = fr(e.from ?? 0, fps);
    const have = fs.readdirSync(dir).filter(x => x.endsWith('.jpg')).length;
    if (first + e.n > have) throw new Error(`${e.shot}: needs frames ${first}-${first + e.n - 1}, has ${have}`);
    inputs.push('-framerate', String(fps), '-start_number', String(first), '-i', path.join(dir, '%05d.jpg'));
    f.push(`[0:v]scale=${w}:${h}:flags=lanczos,setsar=1,format=yuv420p[v0]`);
  } else {
    inputs.push('-loop', '1', '-framerate', String(fps), '-t', d.toFixed(4), '-i', path.join(gfx, e.card + '.png'));
    f.push(`[0:v]scale=${w}:${h},setsar=1,format=yuv420p[v0]`);
  }
  let last = 'v0';
  if (e.text) {
    const [t0, t1] = e.textAt ?? [0, d], k = Math.min(0.35, (t1 - t0) / 3);
    inputs.push('-loop', '1', '-framerate', String(fps), '-t', d.toFixed(4), '-i', path.join(gfx, e.text + '.png'));
    f.push(`[1:v]format=rgba,fade=in:st=${t0}:d=${k}:alpha=1,fade=out:st=${(t1 - k).toFixed(3)}:d=${k}:alpha=1[t]`);
    f.push(`[${last}][t]overlay=shortest=1:format=auto,format=yuv420p[v1]`); last = 'v1';
  }
  const fx = [];
  if (e.flash) fx.push(`fade=in:st=0:d=${e.flash}:color=white`);
  if (e.fadeIn) fx.push(`fade=in:st=0:d=${e.fadeIn}`);
  if (e.fadeOut) fx.push(`fade=out:st=${(d - e.fadeOut).toFixed(3)}:d=${e.fadeOut}`);
  if (fx.length) { f.push(`[${last}]${fx.join(',')}[v2]`); last = 'v2'; }
  run([...inputs, '-filter_complex', f.join(';'), '-map', `[${last}]`, '-frames:v', String(e.n), '-r', String(fps),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', out]);
  return out;
}

/** piecewise-linear gain in dB over a clip's own time: [[t, dB], ...] */
const envAt = (pts, t) => {
  if (!pts?.length) return 0;
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + (y - x) * (t - a) / Math.max(1e-6, b - a); }
  return pts[pts.length - 1][1];
};

/** a low-pass whose cutoff follows [[t, hz], ...] (a 2-pole RBJ filter, coefficients updated every 32 samples) */
function sweep(ch, pts) {
  for (const x of ch) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % 32 === 0) {
        const fc = Math.min(20000, Math.max(40, envAt(pts, i / SR))), w0 = 2 * Math.PI * fc / SR, al = Math.sin(w0) / (2 * 0.8), c = Math.cos(w0), a0 = 1 + al;
        b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
      }
      const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
  }
}

/**
 * The sound: each shot's own (from its clip's audio.wav, `gain` dB, `env` over the shot), then `layers`: other WAVs
 * placed on the timeline ({ file, at, from?, dur?, gain?, env?, lp? }), music beds and hits. Returns stereo channels.
 */
export function mixdown({ entries, total }, clips, layers = [], fps = 30) {
  const N = Math.ceil(total * SR), L = new Float32Array(N), R = new Float32Array(N);
  const place = (src, at, from, dur, gain, env, lp, edge = 0.012) => {
    const s0 = Math.round(from * SR), n = Math.min(Math.round(dur * SR), src.ch[0].length - s0), p0 = Math.round(at * SR), e = Math.round(edge * SR);
    if (n <= 0) return;
    let ch = src.ch.map(c => c.slice(s0, s0 + n));
    if (ch.length === 1) ch = [ch[0], ch[0].slice()];
    if (lp) sweep(ch, lp);
    for (let i = 0; i < n && p0 + i < N; i++) {
      if (p0 + i < 0) continue;
      const g = 10 ** ((gain + envAt(env, i / SR)) / 20) * Math.min(1, (i + 1) / Math.max(1, e), (n - i) / Math.max(1, e));
      L[p0 + i] += ch[0][i] * g; R[p0 + i] += ch[1][i] * g;
    }
  };
  for (const e of entries) {
    if (!e.shot) continue;
    const wav = path.join(clips, e.shot, 'audio.wav'); if (!fs.existsSync(wav)) continue;
    place(readWav(wav), e.at, e.from ?? 0, e.n / fps, e.gain ?? 0, e.env, null, e.audioEdge ?? 0.012);
  }
  for (const l of layers) { const w = readWav(l.file); place(w, l.at, l.from ?? 0, l.dur ?? w.ch[0].length / SR, l.gain ?? 0, l.env, l.lp, l.edge ?? 0.005); }
  // a soft ceiling: nothing over -1 dBFS before the loudness pass
  let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0.89) { const k = 0.89 / peak; for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; } }
  return [L, R];
}

/**
 * The whole cut: `edl` entries are { shot, from, dur, gain?, env?, text?, textAt?, fadeIn?, fadeOut?, flash? } or
 * { card, dur, fadeIn?, fadeOut? }; graphics are drawn first (`gfxList`), then the pictures, then the sound.
 */
export async function compose({ port, edl, gfxList, clips, work, out, layers = [], fps = 30, w = 1920, h = 1080, crf = 17 }) {
  mkdir(work); const gfx = mkdir(path.join(work, 'gfx'));
  await graphics(port, gfxList, gfx, w, h);
  const lay = layout(edl, fps);
  console.log(`cut: ${lay.entries.length} entries, ${lay.total.toFixed(2)} s`);
  const segs = lay.entries.map((e, i) => entryVideo(e, i, { clips, gfx, work, fps, w, h }));
  fs.writeFileSync(path.join(work, 'list.txt'), segs.map(s => `file '${path.resolve(s)}'\n`).join(''));
  run(['-f', 'concat', '-safe', '0', '-i', path.join(work, 'list.txt'), '-c', 'copy', path.join(work, 'picture.mp4')]);
  const mix = path.join(work, 'mix.wav');
  writeWav(mix, SR, mixdown(lay, clips, layers, fps));
  // one fixed gain to -14 LUFS (measured first, so the mix keeps its own balance; a one-pass loudnorm would ride the
  // level every few seconds), and a limiter that keeps the peaks 2 dB down (1 dB more for the encoder)
  const I = loudness(mix), gain = -14 - I;
  console.log(`mix ${I.toFixed(1)} LUFS, ${gain >= 0 ? '+' : ''}${gain.toFixed(1)} dB`);
  run(['-i', path.join(work, 'picture.mp4'), '-i', mix, '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart',
    '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.79:attack=1:release=80:level=0`, '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', out]);
  return lay;
}
