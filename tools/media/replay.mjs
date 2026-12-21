// A captured segment's sound, rendered offline: the game's own sound system (src/core/audio.ts) built on an
// OfflineAudioContext, fed every logged call at its own time, and trimmed to the segment's frames.
//
//   node tools/media/replay.mjs --port 5173 <segdir>... [--music]   ->  <segdir>/audio.wav (48 kHz stereo)
//
// The game's music is left out unless --music is given (or the segment asked for it): a trailer lays one bed of it
// over the cuts instead (see trailer.mjs). Needs a dev server and Playwright.
import fs from 'node:fs';
import path from 'node:path';
import { args, usage, launch } from './lib.mjs';

/** In the page: render one log to 16-bit stereo WAV bytes (base64) */
export const RENDER = async ({ data, music }) => {
  const { AudioSys } = await import('/src/core/audio.ts');
  const SR = 48000, from = data.start ?? 0, len = Math.ceil((from + data.dur) * SR) + SR;
  const off = new OfflineAudioContext(2, len, SR);
  // the sound code reads ctx.currentTime to schedule: a proxy lets every logged call run up front, at its own time
  let now = 0;
  const proxy = new Proxy(off, { get(t, k) { if (k === 'currentTime') return now; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
  const Real = window.AudioContext, RealSI = window.setInterval;
  window.AudioContext = function () { return proxy; };
  window.setInterval = () => 0; // the music timer's calls are in the log already
  const a = new AudioSys();
  Object.assign(a, data.state ?? {});
  const keepMusic = music || data.music;
  if (!keepMusic) { a.vol = { ...a.vol, music: 0 }; const sv = a.setVolumes.bind(a); a.setVolumes = (m, _mu, s) => sv(m, 0, s); }
  a.unlock();
  window.AudioContext = Real; window.setInterval = RealSI;
  for (const e of data.log) { now = Math.max(now, e.t); try { a[e.m](...e.a); } catch (err) { console.error(e.m, String(err)); } }
  const buf = await off.startRendering();
  const s0 = Math.round(from * SR), n = Math.round(data.dur * SR), L = buf.getChannelData(0), R = buf.getChannelData(1);
  const out = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o, str) => { for (let i = 0; i < str.length; i++) out.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, SR, true); out.setUint32(28, SR * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true);
  const cl = x => Math.max(-1, Math.min(1, x || 0)) * 32767;
  for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, cl(L[s0 + i]), true); out.setInt16(46 + i * 4, cl(R[s0 + i]), true); }
  const bytes = new Uint8Array(out.buffer); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** render each directory's audio.json to audio.wav in one page on the dev server at `port` */
export async function replay(port, dirs, { music = false } = {}) {
  const browser = await launch();
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('page error', String(e)));
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForSelector('.screen.title .btn', { timeout: 180000 });
  for (const dir of dirs) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, 'audio.json'), 'utf8'));
    const b64 = await page.evaluate(RENDER, { data, music });
    fs.writeFileSync(path.join(dir, 'audio.wav'), Buffer.from(b64, 'base64'));
    console.log('wav', dir, data.dur.toFixed(2) + 's', data.log.length, 'calls');
  }
  await browser.close();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args();
  if (!o.port || !o._.length) usage('node tools/media/replay.mjs --port <dev server port> <segdir>... [--music]');
  await replay(o.port, o._, { music: !!o.music });
}
