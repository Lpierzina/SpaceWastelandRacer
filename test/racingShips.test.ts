import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { K } from '../src/render/shipParts';
import { lookOf, pieces, shipEngines, type ShipModel } from '../src/render/shipMesh';
import { rigShip, type RigInput } from '../src/render/shipRig';
import { RACERS } from '../src/data/racers';
import { RIVALS } from '../src/data/rivals';
import { campaignRacer } from '../src/game/campaign';
import { defaultSave } from '../src/core/save';
import { shipDetail } from '../src/render/shipDetail';
import type { ShipKind } from '../src/data/racers';

const KINDS: ShipKind[] = ['scrap', 'phantom', 'hauler', 'drone', 'bomber', 'junky'];

/** the footprint each hull was drawn to (art units: x across, y along), from the concept planforms */
const PLANFORM: Record<ShipKind, { x: [number, number]; y: [number, number] }> = {
  scrap: { x: [-152, 102], y: [-122, 110] },
  phantom: { x: [-118, 118], y: [-150, 112] },
  hauler: { x: [-104, 104], y: [-136, 114] },
  drone: { x: [-152, 152], y: [-116, 86] },
  bomber: { x: [-130, 130], y: [-114, 106] },
  junky: { x: [-100, 100], y: [-152, 118] },
};

function build(kind: ShipKind) {
  const base = pieces(kind), det = shipDetail(kind, base.map(p => p.geo), shipEngines(kind));
  const geos: THREE.BufferGeometry[] = [...base.map(p => p.geo), ...det.far.map(([, g]) => g)];
  // control surfaces at rest, back on their hinges
  for (const s of det.surfaces) geos.push(s.geo.clone().translate(s.pivot.x, s.pivot.y, s.pivot.z));
  return { base, det, geos };
}
function box(geos: THREE.BufferGeometry[]) {
  const b = new THREE.Box3();
  for (const g of geos) { g.computeBoundingBox(); b.union(g.boundingBox!); }
  return b;
}
const tris = (list: [string, THREE.BufferGeometry][]) => list.reduce((n, [, g]) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);

describe('racing ships (Phase 5)', () => {
  for (const kind of KINDS) {
    it(`${kind}: keeps its silhouette (within 10% of its planform)`, () => {
      const { geos } = build(kind), b = box(geos), f = PLANFORM[kind];
      const spanX = (f.x[1] - f.x[0]) * K, spanZ = (f.y[1] - f.y[0]) * K;
      expect(Math.abs(b.min.x - f.x[0] * K)).toBeLessThan(spanX * 0.1);
      expect(Math.abs(b.max.x - f.x[1] * K)).toBeLessThan(spanX * 0.1);
      expect(Math.abs(b.min.z - f.y[0] * K)).toBeLessThan(spanZ * 0.1);
      // the tail: engine bells stand behind the planform (as the old nozzles did), but not far
      expect(b.max.z - f.y[1] * K).toBeLessThan(spanZ * 0.12);
      expect(b.max.z).toBeGreaterThan(f.y[1] * K - spanZ * 0.1);
    });

    it(`${kind}: every vertex has a usable normal`, () => {
      const { det, geos } = build(kind);
      const all = [...geos, ...det.near.map(([, g]) => g), ...det.damage.flatMap(d => d.parts.map(([, g]) => g)), ...det.spinners.map(s => s.geo)];
      let bad = 0, total = 0;
      for (const g of all) {
        const n = g.attributes.normal; if (!n) { bad++; continue; }
        for (let i = 0; i < n.count; i++) { total++; const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (!(Math.abs(l - 1) < 0.05)) bad++; }
      }
      expect(total).toBeGreaterThan(1000);
      expect(bad).toBeLessThan(total * 0.002); // (a few cap points on the lofts' tips)
    });

    it(`${kind}: has its machinery, within budget`, () => {
      const { det } = build(kind);
      const far = tris(det.far), near = tris(det.near);
      expect(far).toBeGreaterThan(800);
      expect(far).toBeLessThan(26000);
      expect(near).toBeLessThan(16000);
      expect(det.throats.length).toBe(shipEngines(kind).length);
      expect(det.hurt.length).toBe(2);
      expect(det.rcs.length).toBeGreaterThanOrEqual(4);
      expect(det.damage.length).toBeGreaterThanOrEqual(2);
      for (const s of det.surfaces) { expect(Math.abs(s.axis.length() - 1)).toBeLessThan(1e-6); expect(s.max).toBeGreaterThan(0); }
      for (const p of [...det.hurt, ...det.rcs.map(r => r.p)]) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    });
  }

  it('control surfaces where a hull has them: ailerons and a rudder, elevons, rudders and canards; vanes on the Drone; none on the Hauler', () => {
    expect(build('scrap').det.surfaces.length).toBe(3);
    expect(build('phantom').det.surfaces.length).toBe(6);
    expect(build('hauler').det.surfaces.length).toBe(0);
    expect(build('drone').det.surfaces.length).toBe(3);
  });
});

/** the moving parts of a ship as buildShip makes them (no textures: the rig only turns, shows and tints) */
function rigged(kind: ShipKind): ShipModel {
  const det = build(kind).det;
  return {
    kind, hull: new THREE.Group(),
    surfaces: det.surfaces.map(s => ({ pivot: new THREE.Object3D(), axis: s.axis, gain: s.gain, max: s.max, cur: 0 })),
    spinners: det.spinners.map(s => ({ obj: new THREE.Object3D(), axis: s.axis, rate: s.rate })),
    heat: new THREE.MeshStandardMaterial({ emissiveIntensity: 0.35 }), throat: new THREE.MeshBasicMaterial(), throatBase: new THREE.Color(1, 0.6, 0.3),
    damage: det.damage.map(d => ({ obj: new THREE.Object3D(), at: d.at })), strobe: new THREE.SpriteMaterial(),
  } as unknown as ShipModel;
}
const pose = (o: Partial<RigInput>): RigInput => ({ roll: 0, pitch: 0, yaw: 0, thrust: 0.5, boost: 0, damage: 0, dt: 1 / 60, t: 0, ...o });
function fly(m: ShipModel, o: Partial<RigInput>, seconds = 1) { for (let t = 0; t < seconds; t += 1 / 60) rigShip(m, pose({ ...o, t })); }
/** how far a surface's trailing edge has gone down (+) or up (-), for one hinged across the ship */
const down = (s: ShipModel['surfaces'][number]) => s.cur * Math.sign(s.axis.x);
const wings = (m: ShipModel) => m.surfaces.filter(s => s.gain[0] !== 0);

describe('racing ships: the rig (visual only)', () => {
  it('control surfaces ease toward the stick and never pass their limit', () => {
    for (const kind of KINDS) {
      const m = rigged(kind);
      rigShip(m, pose({ roll: 1, pitch: 1, yaw: 1 }));
      for (const s of m.surfaces) expect(Math.abs(s.cur)).toBeLessThan(s.max * 0.2); // one frame: barely started
      fly(m, { roll: 1, pitch: 1, yaw: 1 }, 2);
      for (const s of m.surfaces) { expect(Math.abs(s.cur)).toBeLessThanOrEqual(s.max + 1e-9); expect(Math.abs(s.cur)).toBeGreaterThan(s.max * 0.3); }
    }
  });

  it('a bank moves the two wings\' trailing edges opposite ways; pulling up raises both', () => {
    for (const kind of ['scrap', 'phantom'] as const) {
      const m = rigged(kind), side = build(kind).det.surfaces.map(s => Math.sign(s.pivot.x));
      fly(m, { roll: 1 });
      // banking to port: the port wing's edge rises (less lift that side), the starboard's drops
      for (const s of wings(m)) expect(Math.sign(down(s))).toBe(side[m.surfaces.indexOf(s)] < 0 ? -1 : 1);
      fly(m, { pitch: 1 });
      for (const s of wings(m)) expect(down(s)).toBeLessThan(0);
    }
  });

  it('damage shows on the hull as it is lost, and goes again when mended', () => {
    for (const kind of KINDS) {
      const m = rigged(kind);
      rigShip(m, pose({ damage: 0.2 })); expect(m.damage.some(d => d.obj.visible)).toBe(false);
      rigShip(m, pose({ damage: 0.9 })); expect(m.damage.every(d => d.obj.visible)).toBe(true);
      rigShip(m, pose({ damage: 0.45 })); expect(m.damage.filter(d => d.obj.visible).length).toBe(m.damage.filter(d => d.at <= 0.45).length);
      rigShip(m, pose({ damage: 0 })); expect(m.damage.some(d => d.obj.visible)).toBe(false);
    }
  });

  it('the bells glow with the throttle and flare on boost; the Drone floats still, the Hauler thrums', () => {
    const m = rigged('scrap');
    fly(m, { thrust: 0 }, 3); const idle = m.heat.emissiveIntensity;
    fly(m, { thrust: 1 }, 3); const full = m.heat.emissiveIntensity;
    fly(m, { thrust: 1, boost: 1 }, 3);
    expect(full).toBeGreaterThan(idle); expect(m.heat.emissiveIntensity).toBeGreaterThan(full);
    const d = rigged('drone'), h = rigged('hauler');
    fly(d, { thrust: 1 }, 0.5); fly(h, { thrust: 1 }, 0.5);
    expect(d.hull.position.length()).toBe(0);
    expect(h.hull.position.length()).toBeGreaterThan(0); expect(h.hull.position.length()).toBeLessThan(0.05);
  });
});

describe('racing ships: who they belong to', () => {
  it('a legend in their own colours wears their own marks; a rival wears its people\'s and a hull number of its own', () => {
    for (const r of RACERS) expect(lookOf(r)).toBeUndefined();
    const seen = new Set<number>();
    for (const r of RIVALS) {
      const l = lookOf(r)!;
      expect(l.faction).toBe(r.faction);
      expect(l.seed).toBeGreaterThanOrEqual(1); expect(l.seed).toBeLessThanOrEqual(997);
      expect(lookOf(r)!.seed).toBe(l.seed); // the same every race
      seen.add(l.seed!);
    }
    expect(seen.size).toBeGreaterThan(RIVALS.length * 0.8);
  });

  it('your campaign ship wears your people\'s mark', () => {
    for (const f of ['belt', 'coalition', 'thrask', 'choir'] as const) {
      const save = defaultSave(); save.campaign.faction = f;
      expect(lookOf(campaignRacer(save, 'scrap'))?.faction).toBe(f);
    }
  });
});
