// A wreck's sound, against a sound system that only writes down what it is asked to play: the stages land on the crash
// cam's own times, wait when the picture waits, stop with the shot, and every ship has its own.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HULLS, type ShipKind } from '../src/data/racers';
import { AHEAD, BREATH, HULL_SOUND, WreckSound, type SoundKit, type WreckPass, type WreckShot } from '../src/core/wreckSound';
import { CRASH } from '../src/render/crashCam';
import { RESPAWN_TIME } from '../src/game/race';

interface Voice { what: 'osc' | 'nz' | 'metal'; t: number; a: number; peak: number; d: number; f: number; to: unknown }
let voices: Voice[] = [], ctx: { currentTime: number }, pans: number[] = [], out: any, world: any, bad = 0;

const param = (v = 0) => ({ value: v, log: [] as [string, number, number][],
  setValueAtTime(x: number, t: number) { this.log.push(['set', x, t]); return this; }, linearRampToValueAtTime(x: number, t: number) { this.log.push(['line', x, t]); return this; },
  exponentialRampToValueAtTime(x: number, t: number) { if (!(x > 0)) bad++; this.log.push(['exp', x, t]); return this; }, setTargetAtTime(x: number, t: number) { this.log.push(['to', x, t]); return this; }, cancelScheduledValues() { return this; } });
const node = () => { const n: any = { gain: param(1), frequency: param(350), Q: param(1), pan: param(), type: '', outs: [] as any[], connect(o: any) { n.outs.push(o); return o; }, start() {}, stop() {} }; return n; };
/** everything `n` ends up in */
const into = (n: any, seen = new Set<any>()): Set<any> => { if (n && !seen.has(n)) { seen.add(n); for (const o of n.outs ?? []) into(o, seen); } return seen; };

const make = () => {
  ctx = { currentTime: 10 };
  const c: any = Object.assign(ctx, { createGain: node, createBiquadFilter: node, createOscillator: node, createStereoPanner: () => { const n = node(); Object.defineProperty(n.pan, 'value', { set: v => { if (!(v >= -1 && v <= 1)) bad++; pans.push(v); }, get: () => 0 }); return n; } });
  const add = (what: Voice['what'], to: unknown, t: number, a: number, peak: number, d: number, f: number) => { if (![t, a, peak, d, f].every(Number.isFinite) || d <= 0 || a < 0 || f <= 0) bad++; voices.push({ what, t, a, peak, d, f, to }); };
  const kit: SoundKit = { ctx: c, verb: node(),
    osc: (to, _w, f, t, a, peak, d, slide) => { if (slide !== undefined && !(slide > 0)) bad++; add('osc', to, t, a, peak, d, f); return node(); },
    nz: (to, _k, _w, t, a, peak, d, f0) => { add('nz', to, t, a, peak, d, f0); return node(); },
    metal: (to, t, f, vol, ring) => add('metal', to, t, 0, vol, ring, f), shaper: () => node() as any };
  out = node(); world = node(); return new WreckSound(kit, out, world);
};
const passes: WreckPass[] = [{ at: 0.5, pan: 0.6, size: 2, near: 9 }, { at: 0.62, pan: -0.4, size: 0.3, near: 9, chip: true }], shot: WreckShot = { ...CRASH, total: RESPAWN_TIME, passes };
/** the picture runs from `from` to `to` seconds into the shot, `fps` frames a second */
const film = (w: WreckSound, from: number, to: number, fps = 60) => { for (let t = from; t < to; t += 1 / fps) { ctx.currentTime = 10 + t; w.at(t); } };
const peakAt = (a: number, b: number) => voices.filter(v => v.t >= 10 + a && v.t < 10 + b).reduce((s, v) => s + v.peak, 0);
beforeEach(() => { voices = []; pans = []; bad = 0; });

describe('your ship going, with the crash cam on', () => {
  it.each(HULLS)('%s: the hit, a breath of nothing, the blast, the engines, and the way back in', kind => {
    const w = make(); w.start(kind, shot, 400); film(w, 0, RESPAWN_TIME); w.stop();
    expect(bad).toBe(0); expect(voices.length).toBeGreaterThan(80); expect(voices.length).toBeLessThan(400);
    // nothing begins in the breath before the blast, and the blast is the biggest moment of the shot
    expect(voices.filter(v => v.t > 10 + CRASH.hold - BREATH && v.t < 10 + CRASH.hold - 0.001)).toEqual([]);
    const blast = peakAt(CRASH.hold - 0.001, CRASH.hold + 0.05); expect(blast).toBeGreaterThan(peakAt(0, 0.05)); expect(blast).toBeGreaterThan(peakAt(CRASH.engines - 0.001, CRASH.engines + 0.05));
    expect(peakAt(CRASH.engines - 0.001, CRASH.engines + 0.05)).toBeGreaterThan(1);
    // the air comes back in on the cut, and nothing is started after it
    const air = voices.filter(v => v.t > 10 + RESPAWN_TIME - 0.7 && v.a > 0.4); expect(air.length).toBeGreaterThan(1); for (const v of air) expect(v.t + v.a).toBeCloseTo(10 + RESPAWN_TIME, 1);
    expect(Math.max(...voices.map(v => v.t))).toBeLessThan(10 + RESPAWN_TIME);
    // heard on both sides, and all of it past the muffling that the race is under
    expect(Math.min(...pans)).toBeLessThan(-0.6); expect(Math.max(...pans)).toBeGreaterThan(0.6);
    for (const v of voices) { const s = into(v.to); expect(s.has(out)).toBe(true); expect(s.has(world)).toBe(false); }
  });
  it('is built as the shot goes along, on its times however slow the pictures come', () => {
    const w = make(); w.start('scrap', shot, 400); const first = voices.length; film(w, 0, 0.1);
    expect(voices.length).toBe(first); expect(Math.max(...voices.map(v => v.t))).toBeLessThan(10 + CRASH.hold);
    // the scatter of the small pieces is left to chance in the game; here it is held still, so that only the frames differ
    const chance = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const times = (fps: number) => { voices = []; const x = make(); x.start('scrap', shot, 400); film(x, 0, RESPAWN_TIME, fps); return voices.map(v => v.t - 10).sort((a, b) => a - b); };
      // (a frame shorter than the look-ahead moves nothing)
      const slow = times(12), quick = times(120); expect(1 / 12).toBeLessThan(AHEAD); expect(slow.length).toBe(quick.length);
      slow.forEach((t, i) => expect(t).toBeCloseTo(quick[i], 6));
      for (const at of [CRASH.hold, CRASH.engines]) expect(slow.filter(t => Math.abs(t - at) < 0.0025).length).toBeGreaterThan(2);
    } finally { chance.mockRestore(); }
  });
  it('waits when the game is paused, and is cut short when the race is left', () => {
    const w = make(); w.start('drone', shot, 300); film(w, 0, 0.8); const n = voices.length;
    ctx.currentTime += 60; w.at(0.8); expect(voices.length).toBe(n); // a minute on the pause menu
    for (let t = 0.8; t < 1.3; t += 1 / 60) { ctx.currentTime += 1 / 60; w.at(t); } expect(voices.length).toBeGreaterThan(n);
    const bus = [...into(voices[n].to)].find(o => o.outs?.includes(out) && o.gain.log); const m = voices.length; w.stop(); film(w, 1.3, 3);
    expect(voices.length).toBe(m); expect(bus.gain.log.some(([k, v]: [string, number]) => k === 'to' && v === 0)).toBe(true);
  });
  it('lets the last of it ring out when the shot ends as it should', () => {
    const w = make(); w.start('drone', shot, 300); film(w, 0, RESPAWN_TIME); const bus = [...into(voices[0].to)].find(o => o.outs?.includes(out)); w.stop();
    expect(bus.gain.log.some(([k, v]: [string, number]) => k === 'to' && v === 0)).toBe(false);
  });
  it('sends each piece by on its own side', () => {
    const count = (p: WreckPass[]) => { voices = []; const w = make(); w.start('hauler', { ...shot, passes: p }, 400); film(w, 0, 3); return voices.length; };
    const none = count([]); expect(count([passes[0]])).toBe(none + 2); expect(count(passes)).toBe(none + 4);
  });
});

describe('the other wrecks', () => {
  it('with the crash cam off it is all there at once, at full speed', () => {
    for (const kind of HULLS) { voices = []; const w = make(); w.start(kind, null, 400); expect(bad).toBe(0); const n = voices.length; expect(n).toBeGreaterThan(50); film(w, 0, 3); expect(voices.length).toBe(n); expect(Math.max(...voices.map(v => v.t))).toBeLessThan(10 + 2); w.stop(); }
  });
  it("a rival's goes to the race's own effects, thinner with distance, and not at all from far off", () => {
    const n = (kind: ShipKind, v: number) => { voices = []; const w = make(); w.rival(kind, v, 3); expect(bad).toBe(0); for (const q of voices) { const s = into(q.to); expect(s.has(world)).toBe(true); expect(s.has(out)).toBe(false); } return voices.length; };
    for (const kind of HULLS) { expect(n(kind, 0)).toBe(0); expect(n(kind, 0.1)).toBeGreaterThan(3); expect(n(kind, 1)).toBeGreaterThan(n(kind, 0.4)); expect(n(kind, 0.4)).toBeGreaterThan(n(kind, 0.1)); }
  });
  it('every hull has a sound of its own', () => {
    expect(new Set(HULLS.map(k => HULL_SOUND[k].plate)).size).toBe(HULLS.length); expect(new Set(HULLS.map(k => HULL_SOUND[k].whine)).size).toBe(HULLS.length);
    expect(HULL_SOUND.hauler.size).toBeGreaterThan(HULL_SOUND.phantom.size); expect(HULL_SOUND.hauler.sub).toBeLessThan(HULL_SOUND.phantom.sub);
    for (const kind of HULLS) { voices = []; make().relight(kind); expect(bad).toBe(0); expect(voices.length).toBeGreaterThan(2); }
  });
});
