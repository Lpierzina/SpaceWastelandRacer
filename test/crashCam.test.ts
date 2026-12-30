import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { defaultSave, migrate } from '../src/core/save';
import { TRACKS } from '../src/data/tracks';
import { FORK, Track } from '../src/game/track';
import { RESPAWN_TIME } from '../src/game/race';
import { comfort } from '../src/render/comfort';
import { ANGLES, CRASH, CrashCam, STAND, crashClock, crashEye, crashRate, pickAngle, shotRoom } from '../src/render/crashCam';
import { buildShip, type ShipModel } from '../src/render/shipMesh';
import { SEEDS, breakShip, cutShip } from '../src/render/shipBreak';

const KINDS = ['scrap', 'phantom', 'hauler', 'drone'] as const;
const ship = (kind: (typeof KINDS)[number]) => buildShip(kind, new THREE.Texture(), null);
beforeAll(() => {
  // a canvas that takes any drawing: the hulls' textures are not looked at here
  const ctx: object = new Proxy({}, { get: (t: any, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : () => ctx), set: (t: any, k, v) => { t[k] = v; return true; } });
  (globalThis as any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});
const box = (geos: THREE.BufferGeometry[], at = new THREE.Vector3()) => {
  const b = new THREE.Box3(), v = new THREE.Vector3();
  for (const g of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).add(at)); }
  return b;
};

describe('cutting a ship to pieces', () => {
  it.each(KINDS)('%s: every piece has something in it, all of it finite, and together they are the ship', kind => {
    const m = ship(kind), chunks = breakShip(m), whole = new THREE.Box3();
    expect(chunks.length).toBeGreaterThanOrEqual(10); expect(chunks.length).toBeLessThanOrEqual(SEEDS[kind].length);
    let burnt = 0;
    for (const c of chunks) {
      expect(c.parts.length).toBeGreaterThan(0); expect(c.size).toBeGreaterThan(0.3); if (c.inside && c.edge) burnt++;
      for (const g of [...c.parts.map(p => p.geo), c.inside, c.edge]) for (const a of Object.values(g?.attributes ?? {})) expect((a.array as Float32Array).every(Number.isFinite)).toBe(true);
      whole.union(box(c.parts.map(p => p.geo), c.at));
    }
    expect(burnt).toBeGreaterThan(chunks.length / 2); // (torn metal is what is seen of them)
    // put back where they came from, they fill the ship's own size
    const size = whole.getSize(new THREE.Vector3()), hull = new THREE.Box3();
    m.group.updateMatrixWorld(true);
    m.group.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh && !m.flames.includes(q)) hull.expandByObject(q); });
    const want = hull.getSize(new THREE.Vector3());
    expect(size.x / want.x).toBeGreaterThan(0.9); expect(size.z / want.z).toBeGreaterThan(0.9); expect(size.x / want.x).toBeLessThan(1.1);
  });
  it('is spread over many short steps, so it never holds a frame up', () => {
    for (const kind of KINDS) { const job = cutShip(ship(kind)); let n = 0; while (!job.next().done) n++; expect(n, kind).toBeGreaterThan(30); }
  });
});

describe('the crash cam', () => {
  it('fits in the wait to respawn: the hull goes early, and time slows to a fifth', () => {
    expect(RESPAWN_TIME).toBe(3); expect(CRASH.hold).toBeLessThan(0.5); expect(CRASH.engines).toBeLessThan(RESPAWN_TIME / 2);
    expect(crashRate(CRASH.hold + 0.01)).toBe(1); expect(crashRate(2)).toBeCloseTo(0.2);
    let was = -1; for (let t = 0; t < 4; t += 0.01) { const c = crashClock(t); expect(c).toBeGreaterThan(was); expect(c).toBeLessThanOrEqual(t + 1e-6); was = c; }
    expect(crashClock(RESPAWN_TIME)).toBeLessThan(1.1); // three seconds on the clock, about one of the explosion
  });
  it('looks up at the ship first, and never moves in on it', () => {
    for (const g of ANGLES.slice(0, 8)) for (const t of [0, 1, 2, 3]) expect(crashEye(g, t)[2]).toBeLessThan(0);
    for (const g of ANGLES) { const d = (t: number) => Math.hypot(...crashEye(g, t)); expect(d(0)).toBeGreaterThan(10); expect(d(3)).toBeGreaterThan(d(0)); }
  });
  it.each(TRACKS.map(t => [t.id, t] as const))('%s: the camera stays inside the track and nearly always has a clear view', (_, def) => {
    const tr = new Track(def); let blocked = 0, n = 0, low = 0;
    for (let s = 40; s < tr.length; s += 97) for (const flip of [false, true]) {
      const fork = tr.forkAt(s), x = fork ? FORK.hub + 14 : ((n * 7) % 21) - 10, y = ((n * 5) % 15) - 7, g = pickAngle(tr, n * 1.3, s, x, y, flip);
      n++; if (shotRoom(tr, n * 1.3 - 1.3, s, x, y, g) < 0) blocked++; if (g.h < 0) low++;
      for (const t of [0, 1.5, 3]) { const e = crashEye(g, t); expect(Math.hypot(x + e[1], y + e[2])).toBeLessThan(def.radius); }
    }
    expect(blocked / n).toBeLessThan(0.12); expect(low / n).toBeGreaterThan(0.6);
  });

  const cam = (model: ShipModel) => { const c = new CrashCam(new THREE.Texture(), 'low'); c.setShip(model, null); for (let i = 0; i < 2000 && c.state === 'cutting'; i++) c.prepare(20); return c; };
  const pieces = (c: CrashCam) => (c as unknown as { pieces: { obj: THREE.Object3D; size: number }[] }).pieces;
  const tr = new Track(TRACKS[0]), F = new THREE.Vector3(0, 0, -1), U = new THREE.Vector3(0, 1, 0);
  it.each(KINDS)('%s: the pieces fly apart, and none of them into the lens', kind => {
    const m = ship(kind), c = cam(m); expect(c.state).toBe('built');
    for (let k = 0; k < 4; k++) {
      expect(c.start(tr, 1, m.group, 300 + k * 400, 0, 0, F, U)).toBe(true); expect(c.on).toBe(true);
      // what goes by the lens, for the sound: a few pieces and splinters, once the hull has gone and before the shot is over, some a side
      expect(c.passes.filter(p => !p.chip).length).toBeGreaterThan(2); expect(c.passes.length).toBeLessThanOrEqual(11);
      for (const p of c.passes) { expect(p.at).toBeGreaterThan(CRASH.hold); expect(p.at).toBeLessThan(RESPAWN_TIME - 0.5); expect(Math.abs(p.pan)).toBeLessThanOrEqual(1); expect(p.near).toBeGreaterThan(0.5); expect(p.near).toBeLessThan(16); }
      const spread = () => pieces(c).reduce((a, p) => a + p.obj.position.length(), 0), from = spread(), at = new THREE.Vector3();
      for (let t = 0; t < RESPAWN_TIME; t += 1 / 30) {
        c.update(1 / 30); c.group.updateMatrixWorld(true); const eye = c.look(false).pos;
        for (const p of pieces(c)) expect(p.obj.getWorldPosition(at).distanceTo(eye) - p.size, `${kind} ${t.toFixed(2)} s`).toBeGreaterThan(0.5);
      }
      expect(spread()).toBeGreaterThan(from * 1.8);
      c.stop(); expect(c.on).toBe(false); expect(c.group.visible).toBe(false); expect(c.rate).toBe(1);
    }
    c.dispose();
  });
  it('stands further back from a bigger ship', () => { expect(STAND.hauler).toBeGreaterThan(STAND.scrap); expect(pickAngle(tr, 0, 300, 0, 0, false, 2).r0).toBeCloseTo(pickAngle(tr, 0, 300, 0, 0, false, 1).r0 * 2, 0); });
  it('does nothing without a ship, or before its pieces are cut', () => {
    const c = new CrashCam(new THREE.Texture(), 'high'), m = ship('scrap');
    c.setShip(null, null); expect(c.state).toBe('none'); expect(c.start(tr, 0, m.group, 300, 0, 0, F, U)).toBe(false); expect(c.rate).toBe(1);
  });
  it('flashes less with Reduce flashing on', () => {
    const c = cam(ship('drone')), flash = (c as unknown as { flash: THREE.Sprite }).flash, was = comfort.flash;
    const peak = () => { c.start(tr, 0, new THREE.Group(), 300, 0, 0, F, U); let m = 0; for (let t = 0; t < 1; t += 1 / 60) { c.update(1 / 60); if (flash.visible) m = Math.max(m, flash.material.opacity); } c.stop(); return m; };
    comfort.flash = 1; const full = peak(); comfort.flash = 0.35; const calm = peak(); comfort.flash = was;
    expect(full).toBeGreaterThan(0.5); expect(calm).toBeLessThan(full * 0.4);
  });
});

describe('the crash cam setting', () => {
  it('is on by default and for older saves, and stays off once turned off', () => {
    expect(defaultSave().settings.crashCam).toBe(true);
    const old = JSON.parse(JSON.stringify(defaultSave())); delete old.settings.crashCam; expect(migrate(old).settings.crashCam).toBe(true);
    const off = defaultSave(); off.settings.crashCam = false; expect(migrate(JSON.parse(JSON.stringify(off))).settings.crashCam).toBe(false);
  });
});
