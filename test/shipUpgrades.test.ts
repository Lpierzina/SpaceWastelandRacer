import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { K } from '../src/render/shipParts';
import { pieces, shipEngines } from '../src/render/shipMesh';
import { shipDetail } from '../src/render/shipDetail';
import { fastRays } from '../src/render/fastRay';
import { SHOWS, flameScale, markParts, shows, upgradeParts, type MarkParts } from '../src/render/shipUpgrades';
import { PART_LINES, PART_MARKS, noMarks, type Marks } from '../src/data/parts';
import { HULLS, type ShipKind } from '../src/data/racers';

/*
 * The upgrades you can see: every engine mark, and the other lines at their milestones, on every hull. What they add is
 * bodywork on the hull: in reach of it, seen from outside, facing outward, touching the ship, and light enough to draw.
 */

const bare = (kind: ShipKind) => pieces(kind).map(p => p.geo);
const dressed = new Map<ShipKind, THREE.BufferGeometry[]>();
/** the ship as it comes, with its machinery */
function hull(kind: ShipKind) {
  let g = dressed.get(kind);
  if (!g) { const base = bare(kind), det = shipDetail(kind, base, shipEngines(kind)); dressed.set(kind, g = [...base, ...det.far.map(([, q]) => q), ...det.rest.map(([, q]) => q)]); }
  return g;
}
const all = (p: MarkParts) => [...p.far, ...p.near].map(([, g]) => g);
const tris = (gs: THREE.BufferGeometry[]) => gs.reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
function box(gs: THREE.BufferGeometry[]) { const b = new THREE.Box3(); for (const g of gs) { g.computeBoundingBox(); b.union(g.boundingBox!); } return b; }
const full = (n: number): Marks => Object.fromEntries(PART_LINES.map(l => [l.category, n])) as Marks;
const showing = PART_LINES.flatMap(({ category }) => SHOWS[category].map(m => [category, m] as const));
const solid = (gs: THREE.BufferGeometry[]) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); return gs.map(g => { const q = new THREE.Mesh(g, m); q.updateMatrixWorld(); fastRays(q); return q; }); };

describe('upgrades you can see', () => {
  it('every engine mark shows; the other lines at milestones, or not at all', () => {
    expect(SHOWS.engine).toEqual(Array.from({ length: PART_MARKS }, (_, i) => i + 1));
    for (const { category } of PART_LINES) { expect([...SHOWS[category]].sort((a, b) => a - b)).toEqual([...SHOWS[category]]); for (const m of SHOWS[category]) { expect(m).toBeGreaterThan(0); expect(m).toBeLessThanOrEqual(PART_MARKS); } }
    expect(shows('engine', 1)).toBe(true); expect(shows('armor', 1)).toBe(false); expect(shows('armor', 3)).toBe(true); expect(shows('nanites', 10)).toBe(false);
  });

  for (const kind of HULLS) {
    it(`${kind}: every mark that shows adds something to the hull, on it, with usable normals`, () => {
      const room = box(hull(kind)).expandByScalar(24 * K);
      for (const [category, m] of showing) {
        const p = markParts(kind, category, m, () => bare(kind)), gs = all(p), name = `${kind} ${category} ${m}`;
        expect(p.far.length, name).toBeGreaterThan(0); // (it shows from the chase camera, not only up close)
        expect(tris(gs), name).toBeGreaterThan(20); expect(tris(gs), name).toBeLessThan(9000);
        const b = box(gs); expect(room.containsBox(b), `${name} ${JSON.stringify(b)} in ${JSON.stringify(room)}`).toBe(true);
        let bad = 0, total = 0;
        for (const g of gs) {
          const q = g.attributes.position, n = g.attributes.normal; expect(n, name).toBeTruthy();
          for (let i = 0; i < n.count; i++) { total++; const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (!(Math.abs(l - 1) < 0.05) || !Number.isFinite(q.getX(i) + q.getY(i) + q.getZ(i))) bad++; }
        }
        expect(bad, `${name}: ${bad} of ${total}`).toBeLessThanOrEqual(total * 0.02);
      }
      for (const { category } of PART_LINES) for (let m = 1; m <= PART_MARKS; m++) if (!shows(category, m)) expect(all(markParts(kind, category, m, () => bare(kind)))).toEqual([]);
    });

    it(`${kind}: what each mark adds can be seen from outside, on both sides of the ship`, () => {
      const ship = solid(hull(kind)), ray = new THREE.Raycaster(), c = new THREE.Vector3(), dir = new THREE.Vector3();
      for (const [category, m] of showing) for (const side of [1, -1]) {
        const p = markParts(kind, category, m, () => bare(kind)); let seen = 0, tried = 0;
        for (const [, g] of p.far) for (let i = 0; i < 60; i++) {
          c.fromBufferAttribute(g.attributes.position, Math.floor((i / 60) * g.attributes.position.count)); if (c.x * side < 0) continue; tried++;
          for (const [x, y, z] of [[0, 1, 0], [side, 0.4, 0], [0, 0.5, 1], [0, 0.5, -1], [0, -1, 0]] as const) {
            dir.set(x, y, z).normalize(); ray.set(c.clone().addScaledVector(dir, 0.02), dir);
            if (!ray.intersectObjects(ship, false).length) { seen++; break; }
          }
        }
        expect(tried, `${kind} ${category} ${m}`).toBeGreaterThan(0); expect(seen / tried, `${kind} ${category} ${m} side ${side}`).toBeGreaterThan(0.25);
      }
    });

    it(`${kind}: no line of light is hidden under something fitted to the hull`, () => {
      const ship = solid(hull(kind)), ray = new THREE.Raycaster(), c = new THREE.Vector3(), n = new THREE.Vector3();
      for (const m of SHOWS.boost) for (const [mat, g] of markParts(kind, 'boost', m, () => bare(kind)).far) {
        if (mat !== 'lit') continue;
        const p = g.attributes.position, q = g.attributes.normal, cells = new Map<string, [number, number]>();
        for (let i = 0; i < p.count; i += 2) { // a stretch of it at a time, so a hidden one can't pass on the strength of the rest
          c.fromBufferAttribute(p, i); n.fromBufferAttribute(q, i); const key = [c.x, c.y, c.z].map(v => Math.round(v / (16 * K))).join();
          const t = cells.get(key) ?? [0, 0]; cells.set(key, t); t[1]++;
          ray.set(c.addScaledVector(n, 0.06 * K), n); ray.far = 12 * K; if (!ray.intersectObjects(ship, false).length) t[0]++;
        }
        const list = [...cells.values()].filter(t => t[1] >= 8), dark = list.filter(([seen, of]) => seen / of < 0.2).length;
        expect(dark / list.length, `${kind} boost ${m}: ${dark} of ${list.length} stretches hidden`).toBeLessThan(0.3);
      }
    });

    it(`${kind}: the bodywork faces outward, or it would be lit from the wrong side`, () => {
      const ray = new THREE.Raycaster(), n = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
      for (const [category, m] of showing) for (const [mat, g] of markParts(kind, category, m, () => bare(kind)).far) {
        if (mat !== 'shell' && mat !== 'carbon') continue;
        const mesh = solid([g])[0], q = g.attributes.position; let hits = 0, wrong = 0;
        for (let i = 0; i < 90; i++) { // from all round, at points on it: the first face met looks back at us
          to.fromBufferAttribute(q, (i * 7919) % q.count); const a = i * 2.39996, h = 1 - 2 * ((i + 0.5) / 90), r = Math.sqrt(1 - h * h);
          from.set(Math.cos(a) * r, h, Math.sin(a) * r).multiplyScalar(40).add(to); ray.set(from, to.clone().sub(from).normalize());
          const hit = ray.intersectObject(mesh, false)[0]; if (!hit?.face) continue;
          // (panels are open underneath, where the hull is: only what the hull doesn't hide counts)
          hits++; if (n.copy(hit.face.normal).dot(ray.ray.direction) > 0.05 && !solidHull(kind, ray, hit.distance)) wrong++;
        }
        expect(hits, `${kind} ${category} ${m} ${mat}`).toBeGreaterThan(20); expect(wrong / hits, `${kind} ${category} ${m} ${mat}: ${wrong} of ${hits}`).toBeLessThan(0.12);
      }
    });

    it(`${kind}: with everything fitted: merged, few draw calls, within budget`, () => {
      const up = upgradeParts(kind, full(PART_MARKS), () => bare(kind));
      expect(up.all.far.length + up.all.near.length).toBeLessThanOrEqual(6); expect(up.fresh).toBeNull();
      const n = tris(all(up.all)); console.info(kind, n); expect(n).toBeLessThan(42000);
    });
  }

  it('a mark more is more ship; the one just bought comes on its own, and the rest is as before', () => {
    const at = (m: Marks, fresh?: Parameters<typeof upgradeParts>[3]) => upgradeParts('scrap', m, () => bare('scrap'), fresh);
    const count = (p: MarkParts) => tris(all(p));
    let last = 0;
    for (let n = 1; n <= PART_MARKS; n++) { const t = count(at({ ...noMarks(), engine: n }).all); expect(t).toBeGreaterThan(last); last = t; }
    const with5 = at({ ...noMarks(), engine: 5, armor: 3 }), buying = at({ ...noMarks(), engine: 5, armor: 3 }, { cat: 'engine', mark: 5 });
    expect(buying.fresh).not.toBeNull();
    expect(count(buying.all) + count(buying.fresh!)).toBe(count(with5.all));
    expect(count(buying.all)).toBe(count(at({ ...noMarks(), engine: 4, armor: 3 }).all));
    expect(count(at(noMarks()).all)).toBe(0);
    // a mark that doesn't change the look: nothing to show going on, and the ship as it was
    const quiet = at({ ...noMarks(), engine: 5, armor: 4 }, { cat: 'armor', mark: 4 });
    expect(quiet.fresh).toBeNull(); expect(count(quiet.all)).toBe(count(with5.all));
  });

  it('the flame grows with the engine, a little', () => {
    expect(flameScale()).toBe(1); expect(flameScale(noMarks())).toBe(1);
    expect(flameScale(full(10))).toBeGreaterThan(1.1); expect(flameScale(full(10))).toBeLessThan(1.5);
  });
});

const solids = new Map<ShipKind, THREE.Mesh[]>();
/** is the ship itself in the way before `far`? */
function solidHull(kind: ShipKind, ray: THREE.Raycaster, far: number) {
  let s = solids.get(kind); if (!s) solids.set(kind, s = solid(hull(kind)));
  const h = ray.intersectObjects(s, false)[0]; return !!h && h.distance < far + 0.05;
}
