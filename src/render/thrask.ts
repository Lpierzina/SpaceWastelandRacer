import * as THREE from 'three';
import { panelSizes } from './surfaceDetail';
import { FORK, Track, type Fork, type Obstacle, type Route, type Section } from '../game/track';
import { frameQuat } from './titans';
import { hazardTexture, plateBands, plateTextures, windowTexture, type PlateStyle } from './textures';
import { box, glowSprite, type SetPiece } from './ashfall';
import { buildShip } from './shipMesh';

/*
 * Set pieces for Thrask Minor (Track 06), Grokk's homeworld: the forks (divider walls with hazard-striped noses, the
 * central column and the route boards), the Hall of Names and its name stones, the crane gantries over Crane Alley,
 * the thick air of the Skim, the tow rail's tugs and the Clan Marr hauler yards at the start. Heavy, rusty, warm:
 * iron, hazard paint, clan-green lights. Same rule as every track: nothing solid-looking crosses the racing tube
 * unless it also collides (the walls, column and stones do; light and haze don't).
 */

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
export const CLAN = 0xb5d45a, AMBER = 0xffa030, SHORT = 0xff7a2a;

export interface ThraskMaterials {
  iron: THREE.MeshStandardMaterial; wall: THREE.MeshStandardMaterial; column: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; rust: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial; stone: THREE.MeshStandardMaterial; green: THREE.MeshBasicMaterial; amber: THREE.MeshBasicMaterial;
}
/**
 * How the fork divider walls look on each track that has forks: plated slabs with lit trim and window rows, so a wall
 * beside you reads as a structure and not as a flat plane. Thrask Minor's are rusted yard iron with clan-green trim,
 * the Cinder Crown's scorched with forge-orange trim, Halcyon Yards' clean and lit like a working yard, and the Veil
 * Heart's the scorched side of a dead warship, with a few emergency lights still on.
 */
export type WallStyle = 'thrask' | 'cinder' | 'halcyon' | 'veil';
const WALLS: Record<WallStyle, { color: number; plate: PlateStyle }> = {
  thrask: { color: 0x9a7a60, plate: { seed: 61, windows: 0.14, winColors: ['#ffc070', '#ff9a40'], trim: '#b5d45a', scorch: 18, rust: 90, glow: '#1c1208' } },
  cinder: { color: 0x7e6a5a, plate: { seed: 71, windows: 0.06, winColors: ['#ff8a3a'], trim: '#ff7a2a', scorch: 40, rust: 60, glow: '#1e0e06', tears: 3, ember: '#e05a1a' } },
  halcyon: { color: 0x9aa2ae, plate: { seed: 81, windows: 0.32, winColors: ['#dff0ff', '#ffe2a8', '#bfe4ff'], trim: '#7ad8ff', scorch: 6, glow: '#10141a' } },
  veil: { color: 0x8a8aa6, plate: { seed: 91, windows: 0.1, winColors: ['#ffb070', '#ff6a5a'], trim: '#b48cff', scorch: 36, glow: '#2a2240', tears: 4, ember: '#d8743a' } },
};
/** the divider walls' plating, and the same plating darker for the central column the walls meet at */
function wallMaterials(style: WallStyle, env: THREE.Texture | null, plain: boolean) {
  const w = WALLS[style], { map, emissive, bump } = plateTextures(w.plate);
  if (plain) bump.dispose();
  const make = (color: THREE.ColorRepresentation, glow: number) => plateBands(new THREE.MeshStandardMaterial({ color, map, emissiveMap: emissive, emissive: 0xffffff,
    emissiveIntensity: glow, bumpMap: plain ? null : bump, bumpScale: 1.2, roughness: 0.55, metalness: 0.6, envMap: env, envMapIntensity: 0.5 }));
  return { wall: make(w.color, 1.3), column: make(new THREE.Color(w.color).multiplyScalar(0.6), 0.9) };
}

/** `plain`: the fork walls go without their bump map (the Low preset) */
export function thraskMaterials(env: THREE.Texture | null, walls: WallStyle = 'thrask', plain = false): ThraskMaterials {
  const { map, emissive } = windowTexture(61, '#3a2a1e', true); map.repeat.set(8, 2); emissive.repeat.set(8, 2);
  const plating = wallMaterials(walls, env, plain);
  const haz = hazardTexture(); haz.wrapS = haz.wrapT = THREE.RepeatWrapping; haz.repeat.set(6, 1);
  const out = {
    iron: new THREE.MeshStandardMaterial({ color: 0x8a7a68, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.7, metalness: 0.55, envMap: env, envMapIntensity: 0.45 }),
    wall: plating.wall, column: plating.column,
    dark: new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.6, metalness: 0.7, envMap: env, envMapIntensity: 0.4 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.85, metalness: 0.4, flatShading: true, envMap: env, envMapIntensity: 0.3 }),
    hazard: new THREE.MeshStandardMaterial({ map: haz, emissiveMap: haz, emissive: 0x3a2400, roughness: 0.6, metalness: 0.4 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x6e6a62, emissiveMap: nameStoneTexture(), emissive: 0xffc060, emissiveIntensity: 1.4, roughness: 0.9, metalness: 0.1, flatShading: true }),
    green: new THREE.MeshBasicMaterial({ color: new THREE.Color(CLAN).multiplyScalar(1.3) }),
    amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(AMBER).multiplyScalar(1.3) }),
  };
  panelSizes([[out.iron, 4], [out.dark, 2.5], [out.rust, 3]]);
  return out;
}

/** names cut into a stone: rows of short glowing strokes (the emissive map of the Hall of Names' stones) */
function nameStoneTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 256);
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#fff';
  for (let y = 18; y < 240; y += 13) { let px = 14; while (px < 110) { const w = 4 + r() * 14; x.fillRect(px, y, Math.min(w, 114 - px), 4); px += w + 3 + r() * 5; } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** a route board: the route's name and whether it is the short way or the safe way */
function routeBoard(rt: Route): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d')!;
  const short = rt.mult > 1, col = short ? '#ff8a3a' : '#c8f07a';
  x.fillStyle = 'rgba(10,8,6,0.88)'; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = col; x.lineWidth = 8; x.strokeRect(6, 6, 500, 148);
  x.font = '900 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = col; x.shadowBlur = 18; x.fillStyle = col; x.fillText(rt.name.toUpperCase(), 256, 62, 470);
  x.shadowBlur = 0; x.font = '800 36px system-ui, sans-serif'; x.fillStyle = '#fff';
  x.fillText(short ? `SHORT  ×${rt.mult.toFixed(2).replace(/0$/, '')}` : 'SAFE · LONG WAY', 256, 122);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** a group placed at track distance s, in the track's frame there (X right, Y up, Z back down the track) */
function atTrack(track: Track, s: number, x = 0, y = 0) {
  const g = new THREE.Group(); track.toWorld(s, x, y, g.position); frameQuat(track, s, g.quaternion); return g;
}
const points = (pos: number[], color: number, size: number, glow: THREE.Texture, opacity = 1) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glow, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
};

/**
 * A fork: the divider walls (one long slab per divider, in segments that follow the track), the central column,
 * hazard-striped noses with amber beacons where the walls start, lights down each face, the route boards at the
 * entry, and each route's own dressing (crane gantries, the Skim's haze, the hall's arches).
 */
export function forkPiece(track: Track, f: Fork, stones: Obstacle[], mats: ThraskMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, H = FORK.hub, W = FORK.wall;
  const n = Math.ceil((f.s1 - f.s0) / 24), step = (f.s1 - f.s0) / n; // pieces end where the fork does: no wall past its collision
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const walls = new THREE.InstancedMesh(unit, mats.wall, n * f.dividers.length);
  const radial = R + 8 - H, rMid = H + radial / 2;
  let k = 0;
  const lights: number[] = [], short: number[] = [];
  for (const a of f.dividers) {
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < n; i++) {
      const s = f.s0 + (i + 0.5) * step;
      track.toWorld(s, ca * rMid, sa * rMid, _p); frameQuat(track, s, _q).multiply(_q2.setFromAxisAngle(Z, a));
      walls.setMatrixAt(k++, _m.compose(_p, _q, _s.set(radial, W * 2, step + (i && i < n - 1 ? 1 : 0)))); // overlap between pieces, not past the ends
      if (i % 2 === 0) for (const side of [-1, 1]) for (const rr of [H + 14, rMid, R - 6]) {
        const px = ca * rr - sa * side * (W + 0.4), py = sa * rr + ca * side * (W + 0.4);
        track.toWorld(s, px, py, _p); lights.push(_p.x, _p.y, _p.z);
      }
    }
  }
  g.add(walls);
  g.add(points(lights, CLAN, 3.2, glow, 0.85));
  // the central column
  const colGeo = new THREE.CylinderGeometry(H, H, 1, 12); colGeo.rotateX(Math.PI / 2);
  const column = new THREE.InstancedMesh(colGeo, mats.column, n);
  for (let i = 0; i < n; i++) { const s = f.s0 + (i + 0.5) * step; track.toWorld(s, 0, 0, _p); frameQuat(track, s, _q); column.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, 1, step + (i && i < n - 1 ? 1 : 0)))); }
  g.add(column);
  // noses: a hazard-striped cap on each wall and the column, with amber beacons that blink
  const beacons: THREE.Sprite[] = [];
  const nose = atTrack(track, f.s0 + 2); g.add(nose);
  for (const a of f.dividers) {
    const cap = box(radial, W * 2 + 1.5, 6, mats.hazard, Math.cos(a) * rMid, Math.sin(a) * rMid, 0); cap.rotation.z = a; nose.add(cap);
    for (const rr of [H + 8, rMid, R - 4]) { const b = glowSprite(glow, AMBER, 16, 0.9); b.position.set(Math.cos(a) * rr, Math.sin(a) * rr, 4); nose.add(b); beacons.push(b); }
  }
  const capCol = new THREE.Mesh(new THREE.CylinderGeometry(H + 1, H + 1, 6, 12), mats.hazard); capCol.rotation.x = Math.PI / 2; nose.add(capCol);
  // route boards, on the tube rim ahead of the noses, and the route-coloured lights along each route's rim
  const boardAt = atTrack(track, f.s0 - 90); g.add(boardAt);
  for (const rt of f.routes) {
    const tex = routeBoard(rt), bw = 46, bh = bw * 160 / 512;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    board.position.set(Math.cos(rt.mid) * (R + 10), Math.sin(rt.mid) * (R + 10), 0); boardAt.add(board);
    for (let s = f.s0; s < f.s1; s += low ? 40 : 22) {
      for (const da of [-0.25, 0.25]) {
        const aa = rt.mid + da * (rt.a1 - rt.a0);
        track.toWorld(s, Math.cos(aa) * (R + 2), Math.sin(aa) * (R + 2), _p);
        (rt.mult > 1 ? short : lights).push(_p.x, _p.y, _p.z);
      }
    }
  }
  if (short.length) g.add(points(short, SHORT, 3.4, glow, 0.9));
  for (const rt of f.routes) routeDressing(track, f, rt, stones, mats, glow, g, low);
  return {
    group: g,
    update: (time: number) => { const on = (Math.sin(time * 6) > 0 ? 1 : 0.25); for (const b of beacons) b.material.opacity = on; },
  };
}

/** what a route looks like, by its style */
function routeDressing(track: Track, f: Fork, rt: Route, stones: Obstacle[], mats: ThraskMaterials, glow: THREE.Texture, g: THREE.Group, low: boolean) {
  const R = track.def.radius, len = f.s1 - f.s0;
  if (rt.style === 'heavy') {
    // the Skim: thick, hot air. Haze sprites fill the route; the hull squeezes as you go.
    const mat = new THREE.SpriteMaterial({ map: glow, color: 0xd88040, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let s = f.s0 + 40; s < f.s1; s += low ? 70 : 38) {
      const aa = rt.a0 + 0.25 + (rt.a1 - rt.a0 - 0.5) * ((s * 0.37) % 1), rr = FORK.hub + 14 + ((s * 0.61) % 1) * (R - FORK.hub - 24);
      const sp = new THREE.Sprite(mat); track.toWorld(s, Math.cos(aa) * rr, Math.sin(aa) * rr, sp.position); sp.scale.setScalar(70 + ((s * 0.13) % 1) * 50); g.add(sp);
    }
  }
  if (rt.style === 'hall') {
    // the Hall of Names: arches over the route on the tube rim, and the name stones (they are solid)
    const arch = new THREE.TorusGeometry(R + 6, 2.2, 6, 24, rt.a1 - rt.a0); arch.rotateZ(rt.a0);
    for (let s = f.s0 + 60; s < f.s1 - 20; s += 110) { const a = atTrack(track, s); a.add(new THREE.Mesh(arch, mats.dark)); g.add(a);
      for (const aa of [rt.a0 + 0.2, rt.a1 - 0.2]) { const l = glowSprite(glow, 0xffc060, 18, 0.85); l.position.set(Math.cos(aa) * (R + 4), Math.sin(aa) * (R + 4), 0); a.add(l); } }
    const stoneGeo = new THREE.BoxGeometry(1, 1, 1);
    for (const o of stones) {
      if (o.s < f.s0 || o.s > f.s1 || Track.routeAt(f, o.x, o.y) !== rt) continue;
      const st = atTrack(track, o.s, o.x, o.y); st.rotateZ(Math.atan2(o.y, o.x) - Math.PI / 2); g.add(st);
      const slab = new THREE.Mesh(stoneGeo, mats.stone); slab.scale.set(o.r * 0.9, o.r * 2.2, o.r * 0.6); st.add(slab);
      const top = new THREE.Mesh(new THREE.ConeGeometry(o.r * 0.68, o.r * 0.6, 4), mats.dark); top.position.y = o.r * 1.4; top.rotation.y = Math.PI / 4; st.add(top);
      const l = glowSprite(glow, 0xffc060, o.r * 3, 0.5); l.position.y = -o.r * 1.3; st.add(l);
    }
  }
  if (rt.style === 'crane') {
    // Crane Alley: a gantry along the route outside the tube, with arms out over the swinging loads
    const a = rt.mid, gx = Math.cos(a) * (R + 26), gy = Math.sin(a) * (R + 26);
    for (let s = f.s0 + 20; s < f.s1; s += 60) {
      const seg = atTrack(track, s, gx, gy); seg.rotateZ(a); g.add(seg);
      seg.add(box(10, 10, 62, mats.hazard));
      if (Math.floor((s - f.s0) / 60) % 2 === 0) { seg.add(box(18, 6, 6, mats.dark, -14, 0, 0)); const l = glowSprite(glow, AMBER, 12, 0.9); l.position.set(-24, 0, 0); seg.add(l); }
    }
  }
  if (rt.style === 'scrap' || rt.style === 'pods') {
    // breakers working the wreck lanes: welding light on the rim
    const pos: number[] = [];
    for (let s = f.s0 + 30; s < f.s1; s += 50) { const aa = rt.mid + ((s * 0.29) % 1 - 0.5) * (rt.a1 - rt.a0) * 0.7; track.toWorld(s, Math.cos(aa) * (R + 5), Math.sin(aa) * (R + 5), _p); pos.push(_p.x, _p.y, _p.z); }
    g.add(points(pos, rt.style === 'pods' ? 0x8affc0 : 0xfff0c0, 7, glow, 0.8));
  }
  void len; void X;
}

/**
 * The Clan Marr hauler yards, around the start: slipways on both sides of the track with Iron Haulers being built on
 * them (the racing hull, scaled up to a working hauler), gantry cranes running along the slipways, welding sparks
 * and the clan's green lights. `flash` adds a blinking spark (the world's flashers).
 */
export function marrYards(track: Track, s0: number, mats: ThraskMaterials, glow: THREE.Texture, env: THREE.Texture | null, rand: () => number, low: boolean,
  flash: (p: THREE.Vector3, color: number, size: number, period: number, dur: number) => void): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, cranes: THREE.Object3D[] = [];
  const slips = low ? 3 : 6;
  for (let i = 0; i < slips; i++) {
    const s = s0 + (i - slips / 2) * 260, side = i % 2 ? 1 : -1, off = side * (R + 140 + rand() * 60), up = -60 + rand() * 120;
    const slip = atTrack(track, s, off, up); slip.rotateY((rand() - 0.5) * 0.4); g.add(slip);
    // the slipway: a cradle of girders under the hull
    slip.add(box(90, 8, 300, mats.dark, 0, -46, 0));
    for (let z = -130; z <= 130; z += 52) { slip.add(box(8, 70, 8, mats.rust, -44, -10, z)); slip.add(box(8, 70, 8, mats.rust, 44, -10, z)); slip.add(box(96, 6, 6, mats.hazard, 0, 26, z)); }
    // an Iron Hauler on the ways
    const hull = buildShip('hauler', glow, env, ['#b5d45a', '#d4a24a', '#8a8a8a', '#c86a2a', '#6a8a9a'][i % 5]);
    hull.group.scale.setScalar(12); hull.group.position.y = -12; slip.add(hull.group);
    for (const fl of hull.flames) fl.visible = false; for (const gl of hull.glows) gl.visible = false;
    // the gantry crane that runs along it
    const crane = new THREE.Group(); crane.add(box(120, 10, 12, mats.hazard, 0, 60, 0), box(10, 70, 10, mats.dark, -56, 26, 0), box(10, 70, 10, mats.dark, 56, 26, 0));
    const hook = glowSprite(glow, AMBER, 18, 0.9); hook.position.set(0, 48, 0); crane.add(hook);
    crane.userData.span = 110; crane.userData.phase = rand() * 6; slip.add(crane); cranes.push(crane);
    // the clan's green lights along the ways, and welders at work
    const lp: number[] = []; for (let z = -140; z <= 140; z += 20) lp.push(-48, -42, z, 48, -42, z);
    slip.add(points(lp, CLAN, 7, glow, 0.9));
    slip.updateMatrixWorld(true);
    for (let k = 0; k < 3; k++) flash(slip.localToWorld(new THREE.Vector3((rand() - 0.5) * 40, 10 + rand() * 20, (rand() - 0.5) * 220)), 0xfff2c0, 26 + rand() * 18, 0.5 + rand() * 0.7, 0.2);
  }
  // a clan banner over the start straight, well outside the tube
  const ban = atTrack(track, s0 + 40, 0, R + 70);
  const tex = clanBanner(); const bm = new THREE.Mesh(new THREE.PlaneGeometry(220, 44), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ban.add(bm, box(240, 6, 6, mats.dark, 0, 25, 0)); g.add(ban);
  return {
    group: g,
    update: (time: number) => { for (const c of cranes) c.position.z = Math.sin(time * 0.12 + c.userData.phase) * c.userData.span; },
  };
}

function clanBanner(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 200; const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(20,16,10,0.9)'; x.fillRect(0, 0, 1024, 200);
  x.fillStyle = '#ffb000'; for (let i = -1; i < 26; i++) { x.beginPath(); x.moveTo(i * 40, 0); x.lineTo(i * 40 + 20, 0); x.lineTo(i * 40 + 20 + 20, 16); x.lineTo(i * 40 + 20, 16); x.fill(); }
  for (let i = -1; i < 26; i++) { x.beginPath(); x.moveTo(i * 40, 184); x.lineTo(i * 40 + 20, 184); x.lineTo(i * 40 + 40, 200); x.lineTo(i * 40 + 20, 200); x.fill(); }
  x.font = '900 100px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = '#b5d45a'; x.shadowBlur = 22; x.fillStyle = '#d8f07a'; x.fillText('CLAN MARR YARDS', 512, 104, 940);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * The tow rail: tugs hauling hulks to the breakers alongside the track, nose to tail, with their tow cables glowing.
 * They fly beside the tube, outside it, and creep along slowly.
 */
export function towRail(track: Track, sec: Section, mats: ThraskMaterials, glow: THREE.Texture, rand: () => number): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, convoys: { obj: THREE.Group; s: number; x: number; y: number }[] = [];
  for (let s = sec.s0 + 60, i = 0; s < sec.s1; s += 260, i++) {
    const side = i % 2 ? 1 : -1, x = side * (R + 60 + rand() * 30), y = -20 + rand() * 40;
    const c = new THREE.Group();
    c.add(box(14, 12, 30, mats.iron, 0, 0, -50)); // the tug
    const l = glowSprite(glow, CLAN, 14, 0.95); l.position.set(0, 8, -50); c.add(l);
    const cable = box(1.2, 1.2, 60, mats.amber, 0, 0, 0); c.add(cable);
    const hulk = box(40 + rand() * 20, 22 + rand() * 10, 70, mats.rust, 0, 0, 60); hulk.rotation.set(rand() * 0.4, rand() * 0.6, rand() * 0.4); c.add(hulk);
    g.add(c); convoys.push({ obj: c, s, x, y });
  }
  const place = (time: number) => { for (const v of convoys) { const s = v.s + (time * 12) % 200; track.toWorld(s, v.x, v.y, v.obj.position); frameQuat(track, s, v.obj.quaternion); } };
  place(0);
  return { group: g, update: (time: number) => place(time) };
}
