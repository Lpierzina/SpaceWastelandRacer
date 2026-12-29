import * as THREE from 'three';
import { K, at, loft, mergeAll } from './shipParts';
import { Probe, type Hit } from './shipDetail';

/**
 * Bodywork: shapes that belong to the hull they are on, for the parts fitted in the Garage (render/shipUpgrades.ts).
 * Nothing here is a box set down on a ship. Panels and light lines are laid over the hull's own surface and take its
 * curve; fairings swell out of it and run back into it; fins have a wing's section and grow out of the wing they are
 * on; cowls are turned about their engine. Art units throughout, as in render/shipParts.ts (x across, h up, y aft);
 * everything is built for the starboard side and mirrored by `flipX`. Plain geometry, no canvas.
 */
export type P2 = [number, number];
/** a point: x, height, y */
export type P3 = [number, number, number];

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
/** 0 to 1, easing at both ends */
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** a point along control points, any number of numbers each: a smooth curve through them (straight between two) */
export function along<T extends number[]>(p: T[], t: number): T {
  const n = p.length - 1; if (n < 1) return p[0];
  const f = Math.min(1, Math.max(0, t)) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
  const b = p[i], c = p[i + 1], a = p[i - 1] ?? b.map((q, j) => 2 * q - c[j]), d = p[i + 2] ?? c.map((q, j) => 2 * q - b[j]);
  return b.map((q, j) => 0.5 * (2 * q + (c[j] - a[j]) * k + (2 * a[j] - 5 * q + 4 * c[j] - d[j]) * k * k + (3 * q - a[j] - 3 * c[j] + d[j]) * k * k * k)) as T;
}

/** the same on the other side of the ship */
export function flipX(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const k of ['position', 'normal']) { const a = g.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  for (const k of Object.keys(g.attributes)) { // (a mirrored triangle runs the other way round)
    const a = g.attributes[k] as THREE.BufferAttribute, w = a.itemSize, q = a.array;
    for (let t = 0; t < a.count; t += 3) for (let j = 0; j < w; j++) { const x = q[(t + 1) * w + j]; q[(t + 1) * w + j] = q[(t + 2) * w + j]; q[(t + 2) * w + j] = x; }
  }
  return g;
}

// ------------------------------------------------------------------------------------------------ surfaces
/** a stretch of hull with its own two coordinates; `near` moves (dx across, dy aft) art units from a place on it */
export interface Surf { hit(u: number, v: number): Hit | null; near(u: number, v: number, dx: number, dy: number): Hit | null }

/** round a body: degrees about its axis (0 to starboard, 90 up, -90 down) and art y; dx goes up and over */
export function round(pr: Probe, cx: number, ch: number): Surf {
  const hit = (deg: number, y: number) => { const a = THREE.MathUtils.degToRad(deg), c = Math.cos(a), s = Math.sin(a); return pr.hit(at(cx + c * 200, ch + s * 200, y), V().set(-c, -s, 0)); };
  return { hit, near(deg, y, dx, dy) { const h = hit(deg, y); if (!h) return null; const r = Math.hypot(h.p.x / K - cx, h.p.y / K - ch); return hit(deg + (dx / Math.max(2, r)) * 57.3, y + dy); } };
}
/**
 * From straight above (or below): art x and y; or, given a wing's corners (leading edge at the root and the tip, then the
 * trailing edge at the tip and the root), how far out (0 root, 1 tip) and how far back (0 leading edge, 1 trailing).
 */
export function flat(pr: Probe, from: 'top' | 'under' = 'top', wing?: [P2, P2, P2, P2]): Surf {
  const xy = (u: number, v: number): P2 => { if (!wing) return [u, v]; const [a, b, c, d] = wing, f = (i: 0 | 1) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v; return [f(0), f(1)]; };
  const cast = (x: number, y: number) => (from === 'top' ? pr.hit(at(x, 300, y), DOWN) : pr.hit(at(x, -300, y), UP));
  return { hit: (u, v) => cast(...xy(u, v)), near(u, v, dx, dy) { const [x, y] = xy(u, v); return cast(x + dx, y + dy); } };
}
/** from the starboard side: height and art y */
export function wall(pr: Probe): Surf {
  const hit = (h: number, y: number) => pr.hit(at(400, h, y), V().set(-1, 0, 0));
  return { hit, near: (h, y, dx, dy) => hit(h + dx, y + dy) };
}
/** the hull round one place on it, in art units from there, turned `turn` degrees */
export function local(s: Surf, u: number, v: number, turn = 0): Surf {
  const a = THREE.MathUtils.degToRad(turn), c = Math.cos(a), n = Math.sin(a);
  const hit = (x: number, y: number) => s.near(u, v, x * c - y * n, x * n + y * c);
  return { hit, near: (x, y, dx, dy) => hit(x + dx, y + dy) };
}

// ------------------------------------------------------------------------------------------------ laid on the hull
/** a grid of points on the hull with smooth normals */
interface Sheet { us: number[]; vs: number[]; p: THREE.Vector3[]; n: THREE.Vector3[]; w: number[]; len: number }
const grid = (nu: number, nv: number, flip = false) => {
  const idx: number[] = [];
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  return idx;
};
function shape(p: THREE.Vector3[], idx: number[], uv?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry().setFromPoints(p); g.setIndex(idx);
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}
function lay(s: Surf, L: P2[], R: P2[], us: number[], vs: number[]): Sheet | null {
  const p: THREE.Vector3[] = [], out: THREE.Vector3[] = [], nu = us.length;
  for (const v of vs) {
    const l = along(L, v), r = along(R, v), row = us.map(u => s.hit(l[0] + (r[0] - l[0]) * u, l[1] + (r[1] - l[1]) * u));
    // where there is no hull below, the nearest that there is
    for (let i = 0; i < nu; i++) { let h = row[i]; for (let k = 1; !h && k < nu; k++) h = row[i - k] ?? row[i + k] ?? null; if (!h) return null; p.push(h.p.clone()); out.push(h.n); }
  }
  const g = shape(p, grid(nu, vs.length)), q = g.attributes.normal, n: THREE.Vector3[] = [];
  let sum = 0; for (let i = 0; i < p.length; i++) { n.push(V().fromBufferAttribute(q, i)); sum += n[i].dot(out[i]); }
  if (sum < 0) for (const x of n) x.negate();
  for (let i = 0; i < n.length; i++) if (n[i].lengthSq() < 0.5) n[i].copy(out[i]); // (a point where the sides meet)
  g.dispose();
  const w = vs.map((_, j) => { let d = 0; for (let i = 1; i < nu; i++) d += p[j * nu + i].distanceTo(p[j * nu + i - 1]); return d / K; });
  let len = 0; const m = nu >> 1; for (let j = 1; j < vs.length; j++) len += p[j * nu + m].distanceTo(p[(j - 1) * nu + m]) / K;
  return { us, vs, p, n, w, len };
}
/** the sheet lifted off the hull by a height at each place (art units); `inside`: seen from below */
function lift(s: Sheet, high: (u: number, v: number, j: number) => number, inside = false): THREE.BufferGeometry {
  const nu = s.us.length, p = s.p.map((q, i) => q.clone().addScaledVector(s.n[i], high(s.us[i % nu], s.vs[Math.floor(i / nu)], Math.floor(i / nu)) * K));
  // which way round the triangles go: outward
  const a = s.p[0 + (s.vs.length >> 1) * nu + (nu >> 1)], i = (s.vs.length >> 1) * nu + (nu >> 1), e1 = V().subVectors(s.p[i - 1], a), e2 = V().subVectors(s.p[i - nu], a);
  return shape(p, grid(nu, s.vs.length, (e2.cross(e1).dot(s.n[i]) < 0) !== inside));
}

/** a narrow strip along points on the hull, `w` wide, standing `up` off it, its edges let into the surface; `taper`: pointed ends */
export function ribbon(p: THREE.Vector3[], n: THREE.Vector3[], w: number, up: number, o: { closed?: boolean; taper?: number } = {}): THREE.BufferGeometry | null {
  const P: THREE.Vector3[] = [], N: THREE.Vector3[] = [];
  p.forEach((q, i) => { if (!P.length || q.distanceTo(P[P.length - 1]) > 0.12 * K) { P.push(q); N.push(n[i]); } });
  if (o.closed && P.length > 2 && P[0].distanceTo(P[P.length - 1]) <= 0.12 * K) { P.pop(); N.pop(); }
  const m = P.length; if (m < 2) return null;
  const out: THREE.Vector3[] = [], idx: number[] = [], rows = o.closed ? m + 1 : m;
  for (let k = 0; k < rows; k++) {
    const i = k % m, a = o.closed ? P[(i + m - 1) % m] : P[Math.max(0, i - 1)], b = o.closed ? P[(i + 1) % m] : P[Math.min(m - 1, i + 1)];
    const f = o.taper ? Math.min(1, 0.4 + Math.min(k, rows - 1 - k) / (o.taper * rows)) : 1, side = V().subVectors(b, a).cross(N[i]).normalize(), hw = (w / 2) * f * K;
    for (const [x, h] of [[-1, -0.3], [-1, up], [1, up], [1, -0.3]] as const) out.push(P[i].clone().addScaledVector(side, x * (hw + (h < 0 ? 0.2 * K : 0))).addScaledVector(N[i], h * K));
  }
  for (let k = 0; k < rows - 1; k++) for (let j = 0; j < 3; j++) { const a = k * 4 + j, b = a + 1, c = a + 4, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = shape(out, idx), q = g.attributes.normal; // (the middle of it faces out)
  if (V().fromBufferAttribute(q, 1).add(V().fromBufferAttribute(q, 2)).dot(N[0]) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
/** a strip along a line on the hull (in the surface's own coordinates) */
export function line(s: Surf, path: P2[], w: number, up: number, taper = 0.045, n = 0): THREE.BufferGeometry | null {
  const p: THREE.Vector3[] = [], q: THREE.Vector3[] = [], m = n || Math.max(12, (path.length - 1) * 14);
  for (let i = 0; i <= m; i++) { const [u, v] = along(path, i / m), h = s.hit(u, v); if (h) { p.push(h.p); q.push(h.n); } }
  for (let k = 0; k < 2; k++) for (let i = 1; i < q.length - 1; i++) q[i] = q[i].clone().add(q[i - 1]).add(q[i + 1]).normalize();
  return ribbon(p, q, w, up, { taper });
}

/**
 * A panel in the hull's own curve between two edges (each a line of points in the surface's coordinates, front to back):
 * a soft bevel all round and a flush shut-line about it. `t`: how far it stands proud.
 */
export function panel(s: Surf, L: P2[], R: P2[], t = 0.9, bevel = 1.3, seam = 0.95): { skin: THREE.BufferGeometry; seam: THREE.BufferGeometry | null } | null {
  const probe = lay(s, L, R, [0, 0.25, 0.5, 0.75, 1], [0, 0.25, 0.5, 0.75, 1]); if (!probe) return null;
  const cut = (len: number, step: number) => {
    const b = Math.min(0.2, bevel / Math.max(0.1, len)), n = Math.max(1, Math.ceil((len - 5 * b * len) / step)), k = [0, b, 2.4 * b];
    for (let i = 1; i < n; i++) k.push(2.4 * b + (1 - 4.8 * b) * (i / n));
    return [...k, 1 - 2.4 * b, 1 - b, 1];
  };
  const wide = Math.max(...probe.w), sh = lay(s, L, R, cut(wide, 4), cut(probe.len, 6)); if (!sh) return null;
  const high = (u: number, v: number, j: number) => { const e = Math.min(Math.min(u, 1 - u) * sh.w[j], Math.min(v, 1 - v) * sh.len) / bevel; return -0.25 + (t + 0.25) * Math.sin(Math.min(1, e) * Math.PI / 2); };
  const skin = lift(sh, high), nu = sh.us.length, nv = sh.vs.length, loop: number[] = [];
  for (let i = 0; i < nu; i++) loop.push(i); for (let j = 1; j < nv; j++) loop.push(j * nu + nu - 1);
  for (let i = nu - 2; i >= 0; i--) loop.push((nv - 1) * nu + i); for (let j = nv - 2; j > 0; j--) loop.push(j * nu);
  return { skin, seam: seam > 0 ? ribbon(loop.map(i => sh.p[i]), loop.map(i => sh.n[i]), seam, 0.26, { closed: true }) : null };
}

/** how a fairing's width and height run from its front (0) to its back (1) */
const FORM = {
  /** a drop: round in front, drawn out behind */
  drop: { w: (v: number) => Math.pow(Math.sin(Math.PI * Math.pow(v, 0.55)), 0.75), h: (v: number) => Math.pow(Math.sin(Math.PI * Math.pow(v, 0.55)), 0.9) },
  /** an intake: open in front, running out to nothing behind */
  scoop: { w: (v: number) => (0.86 + 0.14 * Math.sin(Math.min(1, v / 0.3) * Math.PI / 2)) * (1 - Math.pow(v, 1.7)), h: (v: number) => Math.pow(1 - Math.pow(v, 1.25), 1.35) * (1 + 0.16 * Math.sin(Math.min(1, v / 0.3) * Math.PI)) },
  /** a long ridge, fading in and out */
  ridge: { w: (v: number) => 0.35 + 0.65 * ease(v / 0.3) * (1 - 0.45 * ease((v - 0.6) / 0.4)), h: (v: number) => ease(v / 0.3) * ease((1 - v) / 0.32) },
  /** a tail: full height in front (against something), drawn out behind */
  tail: { w: (v: number) => 1 - 0.45 * ease(v), h: (v: number) => 1 - ease(v) },
} as const;
export type Form = keyof typeof FORM;
/** a fairing swelling out of the hull round a place (see `local`): from `y0` to `y1`, half as wide as `w`, `high` at its crest */
export class Fairing {
  private s: Surf; private f: (typeof FORM)[Form];
  constructor(s: Surf, private o: { y0: number; y1: number; w: number; high: number; form: Form; /** how square its section is */ full?: number }) { this.s = s; this.f = FORM[o.form]; }
  private up(u: number, v: number) { const c = 1 - Math.pow(Math.abs(2 * u - 1), 2 + (this.o.full ?? 0)); return this.o.high * this.f.h(v) * Math.pow(c, 0.85) * (0.35 + 0.65 * c); }
  private sheet: Sheet | null = null;
  private lay() {
    if (this.sheet) return this.sheet;
    const { y0, y1, w } = this.o, vs = Array.from({ length: 17 }, (_, i) => i / 16), nu = 11;
    const e = vs.map(v => Math.max(0.02, this.f.w(v)) * w / 2), us = Array.from({ length: nu }, (_, i) => i / (nu - 1));
    const L: P2[] = vs.map((v, i) => [-e[i], y0 + (y1 - y0) * v]), R: P2[] = vs.map((v, i) => [e[i], y0 + (y1 - y0) * v]);
    return (this.sheet = lay(this.s, L, R, us, vs));
  }
  /** the fairing itself; for an intake, its throat (dark) and its lip as well */
  build(): { skin: THREE.BufferGeometry; throat?: THREE.BufferGeometry; lip?: THREE.BufferGeometry } | null {
    const sh = this.lay(); if (!sh) return null;
    const h = (u: number, v: number) => (u <= 0 || u >= 1 ? -0.35 : this.up(u, v)), skin = lift(sh, h);
    if (this.o.form !== 'scoop') return { skin };
    const nu = sh.us.length, part: Sheet = { ...sh, vs: sh.vs.slice(0, 5), p: sh.p.slice(0, nu * 5), n: sh.n.slice(0, nu * 5) };
    const roof = lift(part, (u, v) => Math.max(0.1, h(u, v) - 0.35), true), wallP: THREE.Vector3[] = [], j = nu * 2;
    for (const top of [0, 1]) for (let i = 0; i < nu; i++) wallP.push(sh.p[j + i].clone().addScaledVector(sh.n[j + i], (top ? Math.max(0.06, h(sh.us[i], sh.vs[2]) - 0.45) : 0.05) * K));
    const a = shape(wallP, grid(nu, 2)), b = shape(wallP.map(q => q.clone()), grid(nu, 2, true)), rim: THREE.Vector3[] = [];
    for (let i = 0; i < nu; i++) rim.push(sh.p[i].clone().addScaledVector(sh.n[i], h(sh.us[i], 0) * K));
    return { skin, throat: mergeAll([roof, a, b])!, lip: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 20, 0.42 * K, 5) };
  }
  /** its surface, to lay lines on: from the middle of the hull place out, and aft */
  get top(): Surf {
    const { y0, y1, w } = this.o;
    const hit = (x: number, y: number) => {
      const v = (y - y0) / (y1 - y0), h = this.s.hit(x, y); if (!h || v < 0 || v > 1) return h;
      const e = Math.max(0.02, this.f.w(v)) * w / 2, u = 0.5 + x / (2 * e); if (u <= 0 || u >= 1) return h;
      return { p: h.p.clone().addScaledVector(h.n, this.up(u, v) * K), n: h.n };
    };
    return { hit, near: (x, y, dx, dy) => hit(x + dx, y + dy) };
  }
}

// ------------------------------------------------------------------------------------------------ fins and bodies
/** one section of a fin: its leading and trailing edge, and how thick it is */
export interface Rib { le: P3; te: P3; t: number }
const CHORD = [0, 0.012, 0.05, 0.14, 0.3, 0.55, 0.8, 1], HALF = [0, 0.26, 0.52, 0.82, 1, 0.8, 0.4, 0.05];
const world = ([x, h, y]: P3) => at(x, h, y);
const ribAt = (r: Rib[], t: number): Rib => { const q = along(r.map(i => [...i.le, ...i.te, i.t]), t); return { le: [q[0], q[1], q[2]], te: [q[3], q[4], q[5]], t: Math.max(0.12, q[6]) }; };
/** a fin with a wing's section, drawn smoothly through its ribs from the root to a rounded tip */
export function foil(ribs: Rib[], n = Math.max(5, (ribs.length - 1) * 4)): THREE.BufferGeometry {
  const row = Array.from({ length: n + 1 }, (_, i) => ribAt(ribs, i / n)), p: THREE.Vector3[] = [], idx: number[] = [], m = CHORD.length * 2 - 1;
  const mid = row.map(r => world(r.le).add(world(r.te)).multiplyScalar(0.5)), last = row[n], out = V().subVectors(mid[n], mid[n - 1]).normalize();
  const ring = (r: Rib, i: number, k: number, push: number) => {
    const a = world(r.le), c = world(r.te).sub(a), span = V().subVectors(mid[Math.min(n, i + 1)], mid[Math.max(0, i - 1)]), up = c.clone().cross(span).normalize();
    for (let j = 0; j < m; j++) { const s = j - (CHORD.length - 1), q = Math.abs(s); p.push(a.clone().addScaledVector(c, CHORD[q]).addScaledVector(up, Math.sign(s) * HALF[q] * (r.t / 2) * k * K).addScaledVector(out, push * K)); }
  };
  row.forEach((r, i) => ring(r, i, 1, 0)); ring(last, n, 0.55, last.t * 0.3); ring(last, n, 0.05, last.t * 0.42);
  for (let i = 0; i < n + 2; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = shape(p, idx), i = (n >> 1) * m + m - 4, up = world(row[n >> 1].te).sub(world(row[n >> 1].le)).cross(V().subVectors(mid[(n >> 1) + 1], mid[(n >> 1) - 1]));
  if (V().fromBufferAttribute(g.attributes.normal, i).dot(up) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
/** a line of light down a fin's leading edge, from `a` to `b` of the way out */
export function edge(ribs: Rib[], a = 0.05, b = 1, r = 0.42): THREE.BufferGeometry {
  const p = Array.from({ length: 13 }, (_, i) => { const q = ribAt(ribs, a + (b - a) * (i / 12)); return world([q.le[0], q.le[1], q.le[2] - 0.1]); });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 16, r * K, 5);
}

/** a slim pod along the hull: round in front, drawn in to `back` of its radius behind; `flat`: its height by its width */
export function pod(x: number, h: number, y0: number, y1: number, r: number, back = 0.05, flat = 1, seg = 20): THREE.BufferGeometry {
  const st = [0.004, 0.03, 0.09, 0.2, 0.36, 0.55, 0.74, 0.9, 1].map(v => { const k = v < 0.36 ? Math.sqrt(1 - (1 - v / 0.36) ** 2) : back + (1 - back) * Math.pow(Math.cos(((v - 0.36) / 0.64) * Math.PI / 2), 0.9); return { y: y0 + (y1 - y0) * v, w: r * k, top: r * k * flat, bot: r * k * flat, dy: h }; });
  return loft(st, 2, seg).translate(x * K, 0, 0);
}

export interface Turned { arcs?: [number, number][]; flat?: number; seg?: number; /** how square the section is (2: round) */ box?: number; /** a zigzag back edge: how many points, how deep */ saw?: P2; heat?: P2 }
/** a shape turned about an engine's axis: its outline as [y, radius], going aft down the outside and forward again up the inside */
export function turned(x: number, h: number, prof: P2[], o: Turned = {}): THREE.BufferGeometry {
  const { flat: fl = 1, seg = 44, box = 2 } = o, e = 2 / box, sq = (c: number) => Math.sign(c) * Math.pow(Math.abs(c), e), ys = prof.map(q => q[0]), y1 = Math.max(...ys), y0 = Math.min(...ys), all: THREE.BufferGeometry[] = [];
  for (const [d0, d1] of o.arcs ?? [[0, 360]]) {
    const whole = d1 - d0 >= 360, n = Math.max(3, Math.round(seg * (d1 - d0) / 360)), p: THREE.Vector3[] = [], uv: number[] = [];
    for (const [y, r] of prof) for (let i = 0; i <= n; i++) {
      const deg = d0 + (d1 - d0) * (i / n), a = THREE.MathUtils.degToRad(deg), k = o.saw ? ease((y - y0) / (y1 - y0) * 1.6 - 0.6) : 0;
      const tooth = o.saw ? Math.abs(((deg / 360) * o.saw[0] * 2 + 1e-6) % 2 - 1) * o.saw[1] * k : 0;
      p.push(at(x + sq(Math.cos(a)) * r, h + sq(Math.sin(a)) * r * fl, y - tooth)); uv.push(i / n, o.heat ? o.heat[0] + (o.heat[1] - o.heat[0]) * ((y - y0) / (y1 - y0)) : 0);
    }
    const g = shape(p, grid(n + 1, prof.length, true), uv), q = g.attributes.normal;
    if (whole) for (let j = 0; j < prof.length; j++) { const a = j * (n + 1), b = a + n, m = V().fromBufferAttribute(q, a).add(V().fromBufferAttribute(q, b)).normalize(); q.setXYZ(a, m.x, m.y, m.z); q.setXYZ(b, m.x, m.y, m.z); }
    all.push(g);
  }
  return mergeAll(all)!;
}
/** a cowl's outline: from `r0` at `y0` swelling by `bulge` to `r1` at `y1`, a rounded lip `t` thick, and back inside by `inside` */
export function cowl(y0: number, y1: number, r0: number, r1: number, bulge: number, t = 1.2, inside = 6): P2[] {
  const p: P2[] = []; for (let i = 0; i <= 9; i++) { const k = i / 9; p.push([y0 + (y1 - y0) * k, r0 + (r1 - r0) * k + bulge * Math.sin(Math.PI * Math.pow(k, 0.7))]); }
  for (const a of [35, 90, 145]) { const c = THREE.MathUtils.degToRad(a); p.push([y1 + Math.sin(c) * t * 0.5, r1 - t / 2 + Math.cos(c) * t / 2]); }
  p.push([y1 - inside * 0.5, r1 - t], [y1 - inside, r1 - t]); return p;
}
/** a wing's section bent into a ring round an engine: `c` long, `t` thick, `r` from the axis at its waist */
export function duct(x: number, h: number, y: number, c: number, r: number, t: number, flat = 1, box = 2): THREE.BufferGeometry {
  const p: P2[] = []; const cam = (k: number) => 0.9 * t * Math.sin(Math.PI * k);
  for (let j = CHORD.length - 1; j > 0; j--) p.push([y + CHORD[j] * c, r - HALF[j] * t * 0.35 + cam(CHORD[j]) * 0.3]);
  for (let j = 0; j < CHORD.length; j++) p.push([y + CHORD[j] * c, r + HALF[j] * t * 0.65 + cam(CHORD[j]) * 0.3]);
  // (outside first, aft; then forward inside)
  return turned(x, h, [...p.slice(CHORD.length - 1), ...p.slice(0, CHORD.length - 1)], { flat, box, seg: 72 });
}
