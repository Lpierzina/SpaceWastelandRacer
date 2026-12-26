import * as THREE from 'three';
import { Track, type Obstacle, type Beam } from '../game/track';
import { ABILITY, RING_BOOST, Race, type Ship } from '../game/race';
import type { Quality } from '../core/save';
import { rng } from '../core/rng';
import { bannerTexture, checkerTexture, flagTexture, hallMaterial, windowTexture, type HallStyle } from './textures';
import { THEMES, type ThemePalette } from './themes';
import { distantTitan, gunDeck, hangar, splitTitan, wreckMaterials } from './titans';
import { disposeTree } from './dispose';
import { clearProxy, fitOutside, pushClearShortest } from './clearance';
import { buildCapital, familyMaterials } from './capitalRegistry';
import { brokenHalf } from './capitalScene';
import { anchorage, blastDoors, catapult, corvaneMaterials, dockingSpines, mooredFleet, tractorField, PINK, type CorvaneMaterials } from './corvane';
import { ashStorm, beltMaterials, beltRocks, crusherGates, massDriver, oreLine, ring9, tailings, type Animator, type BeltMaterials } from './ashfall';
import type { Crusher } from '../game/track';
import { forkPiece, marrYards, thraskMaterials, towRail, type ThraskMaterials } from './thrask';
import { choirMaterials, choirRings, commandNode, graveyard, hollowCathedral, type ChoirMaterials } from './choir';
import { cinderForge, cinderMaterials, coronaEscape, crownRings, flareAlley, moltenHeart, ribcage, type CinderMaterials } from './cinder';
import { assemblyCanyon, constructionTunnel, engineRow, gantryGauntlet, halcyonMaterials, halcyonYards, launchCorridor, weldingStorm, type HalcyonMaterials } from './halcyon';
import { battleLine, firstShotStraight, heartOrbit, pulseCorridor, veilBattlefieldSteps, veilMaterials, veilState, wreckLine, type VeilMaterials, type VeilState } from './veilHeart';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HULL_SHARE, STRIPES, colored, fitBox, fragmentGeometry, girderGeometry, lumpyRockGeometry, rockGeometry } from './fragments';
import { detailObject, rockDetail } from './surfaceDetail';
import { comfort, flicker } from './comfort';

const _ringGold = new THREE.Color();
const _p = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _axis = new THREE.Vector3();
/** a quarter turn about the track (Z): a slab's X across becomes Y across */
const _qz90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
/** the loose debris round the track is split into this many stretches of the lap, each culled on its own */
export const DEBRIS_CHUNKS = 12;

/** Rotation whose local X/Y/Z follow the track's right/up/backward vectors at s. */
function frameQuat(track: Track, s: number, out: THREE.Quaternion) {
  track.rightAt(s, _r); track.upAt(s, _u); track.tangentAt(s, _t).negate();
  _m.makeBasis(_r, _u, _t); return out.setFromRotationMatrix(_m);
}


interface ObsRef { mesh: THREE.InstancedMesh; index: number; base: THREE.Quaternion; scale: THREE.Vector3; axis: THREE.Vector3; danger: THREE.InstancedBufferAttribute }

/** An ore bucket: a squat open bin (a four-sided frustum) heaped with ore, about 2 x 2 x 2 at scale 1. */
function oreBucketGeometry() {
  const bin = new THREE.CylinderGeometry(1, 0.72, 1.3, 4, 1, false).rotateY(Math.PI / 4).toNonIndexed();
  const ore = new THREE.DodecahedronGeometry(0.62, 0).scale(1.15, 0.55, 1.15).translate(0, 0.62, 0).toNonIndexed();
  for (const g of [bin, ore]) g.deleteAttribute('uv');
  const out = mergeGeometries([bin, ore]); out.computeVertexNormals(); return out;
}

/** Debris danger glow: pulses hot orange-red on pieces in the player's path */
const DANGER_COLOR = 0xff4a1a;

/** Everything static or semi-static in the level: gates, tube guides, debris, wrecks, section set dressing, pickups. */
export class World {
  readonly group = new THREE.Group();
  private gateMats: THREE.MeshBasicMaterial[] = [];
  /** how far back the player is (0 leading .. 1 last), eased: the next ring turns from cyan to gold as it's worth more boost */
  private ringWorth = 0; private ringAt = 0;
  private obsRefs = new Map<number, ObsRef>();
  private obsMeshes: THREE.InstancedMesh[] = [];
  private salvage!: THREE.InstancedMesh;
  private boxes: { mesh: THREE.Group; tag: string }[] = [];
  private reactor!: THREE.Mesh; private reactorGlow!: THREE.Sprite;
  private ghost!: THREE.Points;
  private near: Obstacle[] = []; private nearPath: Obstacle[] = [];
  /** debris currently lit as dangerous, and the pulse of that glow */
  private dangerLit: ObsRef[] = []; private dangerPulse = { value: 1 };
  private lastGateFlash = new Map<number, number>();
  private pal: ThemePalette;
  private env: THREE.Texture | null;
  private cometDrift: THREE.Points | null = null;
  /** Crossfire beams: instanced cores + glows, one instance per beam, and the battery muzzles that fire them */
  private beamFx: { beams: Beam[]; core: THREE.InstancedMesh; glow: THREE.InstancedMesh; muzzles: THREE.Sprite[]; mats: THREE.Matrix4[]; len: number[] } | null = null;
  /** moving set pieces (Ashfall Belt): updated every frame with race time */
  private animators: Animator[] = [];
  private beltMats: BeltMaterials | null = null;
  private corv: CorvaneMaterials | null = null;
  private thr: ThraskMaterials | null = null;
  private cin: CinderMaterials | null = null;
  private cho: ChoirMaterials | null = null;
  private hal: HalcyonMaterials | null = null;
  private vei: VeilMaterials | null = null;
  /** the Veil Heart: what the battlefield is doing for the player (the view tints the scene from it) */
  readonly veil: VeilState = veilState();
  /** the race and the player this frame, for set pieces that react to them (the Choir's guns watch you) */
  private view: { race: Race | null; player: Ship | null } = { race: null, player: null };
  private low = false;
  /** High and Ultra: walls the camera passes close to are drawn at twice the texture resolution */
  private hi = false;
  /** a crusher's jaws just slammed shut (for sound and camera shake) */
  onSlam: ((c: Crusher, distance: number) => void) | null = null;
  private slamFrom = { s: 0 };
  /** short flashes that repeat on a timer: cloud lightning, flak bursts */
  private flashers: { sp: THREE.Sprite; period: number; phase: number; dur: number; peak: number; size: number }[] = [];
  /** chevron boards on the outside of medium and hard bends; they flash in sequence toward the turn */
  private boards: { mesh: THREE.InstancedMesh; seq: number[]; color: THREE.Color[] } | null = null;
  /** start / finish line effects: strobes, curtain flash when the player crosses, banner text for the final lap */
  private finishFx = { strobes: [] as THREE.Sprite[], curtain: null as THREE.Mesh | null, banner: null as THREE.Mesh | null,
    textures: [] as THREE.Texture[], halo: null as THREE.MeshBasicMaterial | null, flash: 0, lastProgress: NaN, lastTime: 0 };

  /** what's left to build (see step) */
  private parts: Generator<void>;

  /** `staged`: build only the start now and the rest a part per step() (the menus: GameView.prepareTrack) */
  constructor(private track: Track, quality: Quality, private glowTex: THREE.Texture, env: THREE.Texture | null, staged = false) {
    this.pal = THEMES[track.def.theme]; this.env = env;
    // The textured walls (fork walls, tunnels, set pieces): High and Ultra draw them at twice the texture resolution and
    // with a bump map; Low and Medium (the default) go without the bump map, which costs them most of the walls' time.
    this.low = quality === 'low'; this.hi = quality === 'high' || quality === 'ultra';
    this.parts = this.make(track, quality, env);
    if (!staged) this.finish();
  }
  /** Build the next part. False when the world is complete. A world takes a quarter to two-thirds of a second of the
   *  processor in all (most of it the wrecks and set pieces), which stopped the menus' fly-through for that long. */
  step(): boolean { return !this.parts.next().done; }
  /** build whatever is left, at once */
  finish() { while (this.step()); }

  /** the build, in the order it always ran (the scene's random stream depends on it), with a pause between parts */
  private *make(track: Track, quality: Quality, env: THREE.Texture | null): Generator<void> {
    const plain = !this.hi;
    if (track.def.theme === 'ashfall') this.beltMats = beltMaterials(env, { plain, hi: this.hi });
    if (track.def.theme === 'corvane') this.corv = corvaneMaterials(env);
    if (track.def.theme === 'thrask') this.thr = thraskMaterials(env, 'thrask', plain);
    if (track.def.theme === 'cinder') { this.cin = cinderMaterials(env); this.thr = thraskMaterials(env, 'cinder', plain); }
    if (track.def.theme === 'choir') this.cho = choirMaterials(env);
    if (track.def.theme === 'halcyon') { this.hal = halcyonMaterials(env); this.thr = thraskMaterials(env, 'halcyon', plain); }
    if (track.def.theme === 'veilHeart') {
      // the Pulse Corridor's dividers are the plating of a dead warship here, not Thrask iron
      this.vei = veilMaterials(env); this.thr = thraskMaterials(env, 'veil', plain);
      (this.thr.dark as THREE.MeshStandardMaterial).color.setHex(0x2c2a38);
    }
    yield;
    const rand = rng(track.def.seed + 7);
    this.buildGuides();
    this.buildBendBoards();
    this.buildGates();
    this.buildObstacles(env, rand);
    yield;
    this.buildDecor(quality, env, rand);
    yield;
    yield* this.buildWrecks(rand, quality);
    yield;
    this.buildSections(rand);
    yield;
    this.buildPickups(env);
    this.buildGhost();
  }

  private buildGuides() {
    const tr = this.track, R = tr.def.radius, L = tr.length;
    // dotted light rails along four "corners" of the tube
    const pos: number[] = [], col: number[] = [];
    const cyan = new THREE.Color(this.pal.railB), pink = new THREE.Color(this.pal.railA);
    for (let s = 0; s < L; s += 9) for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2;
      tr.toWorld(s, Math.cos(a) * R, Math.sin(a) * R, _p); pos.push(_p.x, _p.y, _p.z);
      const c = k < 2 ? pink : cyan; col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.group.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2.4, map: this.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    // faint tube rings
    const lp: number[] = [], seg = 28;
    for (let s = 0; s < L; s += 80) for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      tr.toWorld(s, Math.cos(a0) * R, Math.sin(a0) * R, _p); lp.push(_p.x, _p.y, _p.z);
      tr.toWorld(s, Math.cos(a1) * R, Math.sin(a1) * R, _p); lp.push(_p.x, _p.y, _p.z);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    this.group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: this.pal.ring, transparent: true, opacity: this.pal.ringOpacity, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.buildFinish();
  }

  /**
   * Chevron boards for the medium (amber) and hard (red) bends: a row along the outside of the turn, starting a little
   * before it, arrows pointing the way it goes, so you can read a corner long before the HUD callout does.
   */
  private buildBendBoards() {
    const tr = this.track, R = tr.def.radius;
    const spots: { s: number; dx: number; dy: number; level: number; seq: number }[] = [];
    for (const b of tr.bends) {
      if (b.level < 2) continue;
      const len = tr.delta(b.s0, b.s1), step = b.level === 3 ? 42 : 52;
      let seq = 0;
      for (let d = -130; d <= len * 0.7; d += step) spots.push({ s: tr.wrap(b.s0 + d), dx: b.dx, dy: b.dy, level: b.level, seq: seq++ });
    }
    if (!spots.length) return;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d')!;
    g.fillStyle = 'rgba(14, 6, 24, 0.72)'; g.beginPath(); g.roundRect(4, 4, 248, 120, 14); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke();
    g.lineWidth = 18; g.lineJoin = 'miter'; g.lineCap = 'butt';
    for (let i = 0; i < 3; i++) { const x = 52 + i * 64; g.beginPath(); g.moveTo(x, 26); g.lineTo(x + 38, 64); g.lineTo(x, 102); g.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(30, 15), mat, spots.length);
    const amber = new THREE.Color(0xffc23a), red = new THREE.Color(0xff3a3a);
    spots.forEach((p, i) => {
      // on the outside wall, facing back up the track, local X turned to point the way the bend goes
      // (centred far enough out that the whole 30-wide board stands beyond the wall: it is not solid)
      tr.toWorld(p.s, -p.dx * (R + 19), -p.dy * (R + 19), _p);
      frameQuat(tr, p.s, _q).multiply(_q2.setFromAxisAngle(_axis.set(0, 0, 1), Math.atan2(p.dy, p.dx)));
      mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(1)));
      mesh.setColorAt(i, p.level === 3 ? red : amber);
    });
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.boards = { mesh, seq: spots.map(p => p.seq), color: spots.map(p => (p.level === 3 ? red : amber).clone()) };
  }

  /** a light chase along each row of chevron boards, running toward the turn */
  private updateBoards(time: number) {
    const b = this.boards; if (!b) return;
    const c = new THREE.Color();
    for (let i = 0; i < b.seq.length; i++) {
      const k = 0.45 + 0.55 * Math.max(0, Math.cos((time * 9 - b.seq[i] * 0.85) % (Math.PI * 2)));
      b.mesh.setColorAt(i, c.copy(b.color[i]).multiplyScalar(k));
    }
    if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
  }

  /**
   * The start / finish line at s = 0: a thick checkered ring with strobing pylons, a holo banner across the top,
   * a faint checkered curtain you fly through (it flashes as you cross), and lead-in rings on the approach.
   */
  private buildFinish() {
    const tr = this.track, R = tr.def.radius, L = tr.length;
    const g = new THREE.Group(); tr.toWorld(0, 0, 0, g.position); frameQuat(tr, 0, g.quaternion); this.group.add(g);
    const tex = checkerTexture(); tex.repeat.set(24, 1);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(R + 4, 4, 10, 96), new THREE.MeshBasicMaterial({ map: tex })));
    const gold = new THREE.MeshBasicMaterial({ color: 0xffd04a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const z of [-6, 6]) { const halo = new THREE.Mesh(new THREE.TorusGeometry(R + 9.5, 0.9, 6, 96), gold); halo.position.z = z; g.add(halo); }
    this.finishFx.halo = gold;
    // four pylons out from the ring, each topped by a strobe
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x24202c, metalness: 0.7, roughness: 0.4 });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2, pylon = new THREE.Mesh(new THREE.BoxGeometry(4, 30, 4), pylonMat);
      pylon.position.set(Math.cos(a) * (R + 20), Math.sin(a) * (R + 20), 0); pylon.rotation.z = a - Math.PI / 2; g.add(pylon);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffd04a, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.set(Math.cos(a) * (R + 36), Math.sin(a) * (R + 36), 0); sp.scale.setScalar(26); g.add(sp); this.finishFx.strobes.push(sp);
    }
    // the curtain: faint checkers across the whole tube, so the line itself is visible, not just its frame
    const curtain = new THREE.Mesh(new THREE.CircleGeometry(R + 1, 64), new THREE.MeshBasicMaterial({
      map: flagTexture(), transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    g.add(curtain); this.finishFx.curtain = curtain;
    // holo banner across the top of the tube, facing the approach
    this.finishFx.textures = [bannerTexture('START · FINISH', '#9ff8ff'), bannerTexture('FINISH', '#ffd04a')];
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(76, 15), new THREE.MeshBasicMaterial({
      map: this.finishFx.textures[0], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    banner.position.set(0, R - 13, 0); g.add(banner); this.finishFx.banner = banner;
    // lead-in: three thin checkered rings over the last 300 units, more and more of them gold as the line nears
    for (let i = 1; i <= 3; i++) {
      const t = checkerTexture(); t.repeat.set(16, 1);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 1.5, 1.2, 6, 64), new THREE.MeshBasicMaterial({ map: t }));
      tr.toWorld(L - i * 100, 0, 0, ring.position); frameQuat(tr, L - i * 100, ring.quaternion); this.group.add(ring);
    }
  }

  private buildGates() {
    const tr = this.track, geo = new THREE.TorusGeometry(tr.def.gateRadius, 0.7, 6, 48);
    for (const g of tr.gates) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x40e8ff });
      this.gateMats.push(mat);
      const m = new THREE.Mesh(geo, mat);
      tr.toWorld(g.s, g.cx, g.cy, m.position); frameQuat(tr, g.s, m.quaternion);
      for (let k = 0; k < 4; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: this.pal.beacon, blending: THREE.AdditiveBlending, depthWrite: false }));
        const a = Math.PI / 4 + k * Math.PI / 2; sp.position.set(Math.cos(a) * tr.def.gateRadius, Math.sin(a) * tr.def.gateRadius, 0); sp.scale.setScalar(5);
        m.add(sp);
      }
      this.group.add(m);
    }
  }

  private buildObstacles(env: THREE.Texture | null, rand: () => number) {
    const tr = this.track;
    // Rock wears rock (craters, strata, mottling), hull pieces wear plating, both laid out in each piece's own frame so
    // the surface turns with a tumbling piece; Low keeps the plain faces and the old twelve-sided rock.
    const mk = () => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.3, flatShading: true, envMap: env, envMapIntensity: 0.45, vertexColors: true });
    const rockMat = mk(), hullMat = mk();
    if (!this.low) { rockMat.metalness = 0.06; rockMat.roughness = 0.9; rockMat.envMapIntensity = 0.25; } // stone: no metal sheen at the edges
    // (a broken rock has many faces near edge-on at its outline: a sharper rim keeps the glow on the outline itself)
    if (this.low) this.readableDebris(rockMat); else this.readableDebris(rockMat, 7, 0.32);
    this.readableDebris(hullMat); this.outlineMat = this.makeOutlineMaterial();
    if (!this.low) { rockDetail(rockMat, 2.6); detailObject(hullMat, 1.1); }
    // On the battlefields loose chunks are pieces of hull (a length of armoured section, a bent stack of plates) and
    // plates are torn plating with its ribs; the mining rings and yards keep their rock. Which look a piece wears comes
    // from a hash of its id, so the stream below draws exactly as it always has. The hitbox is the obstacle's sphere,
    // as before: every look fits the same extents as the shape it replaces.
    const share = HULL_SHARE[tr.def.theme] ?? 0, h01 = (id: number) => { const s = Math.sin(id * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };
    type Look = 'rock' | 'section' | 'slab' | 'plate' | 'box' | 'girder' | 'bucket';
    const look = (o: Obstacle): Look => {
      if (o.kind === 'chunk') { const h = h01(o.id); return h < share ? (h < share / 2 ? 'section' : 'slab') : 'rock'; }
      if (o.kind === 'plate') return share > 0 ? 'plate' : 'box';
      return o.kind;
    };
    const geoFor = (l: Look): THREE.BufferGeometry => l === 'rock' ? (this.low ? rockGeometry() : lumpyRockGeometry(1)) : l === 'section' || l === 'slab' ? fragmentGeometry(l, STRIPES.plain, 5, 'field')
      : l === 'plate' ? fitBox(fragmentGeometry('plate', STRIPES.plain, 1, 'field'), 1, 1, 1) : l === 'box' ? colored(new THREE.BoxGeometry(1, 1, 1))
      : l === 'girder' ? girderGeometry() : colored(oreBucketGeometry());
    const byLook = new Map<Look, Obstacle[]>();
    for (const o of tr.obstacles) if (!o.hidden) { const l = look(o); if (!byLook.has(l)) byLook.set(l, []); byLook.get(l)!.push(o); } // hidden pieces belong to bigger shapes (barrels)
    const meshes = new Map<Look, { mesh: THREE.InstancedMesh; danger: THREE.InstancedBufferAttribute; n: number }>();
    for (const [l, list] of byLook) {
      const geo = geoFor(l), danger = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); danger.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aDanger', danger);
      const mesh = new THREE.InstancedMesh(geo, l === 'rock' ? rockMat : hullMat, list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      meshes.set(l, { mesh, danger, n: 0 });
    }
    const col = new THREE.Color();
    for (const kind of ['chunk', 'plate', 'girder', 'bucket'] as const) {
      const list = tr.obstacles.filter(o => !o.hidden && o.kind === kind); if (!list.length) continue;
      list.forEach(o => {
        const slot = meshes.get(look(o))!, mesh = slot.mesh, danger = slot.danger, i = slot.n++;
        // ore buckets hang square to their conveyor line; loose debris tumbles at any angle
        const base = o.belt ? frameQuat(tr, o.s, new THREE.Quaternion()).multiply(_q2.setFromAxisAngle(_axis.set(0, 0, 1), o.belt.angle))
          : new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
        const scale = kind === 'bucket' ? new THREE.Vector3(o.r * 1.25, o.r * 1.1, o.r * 1.25) : kind === 'chunk' ? new THREE.Vector3(o.r * (0.85 + rand() * 0.3), o.r * (0.7 + rand() * 0.3), o.r * (0.85 + rand() * 0.3))
          : kind === 'plate' ? new THREE.Vector3(o.r * 1.8, o.r * 0.25, o.r * 1.3) : new THREE.Vector3(o.r * 2.4, o.r * 0.35, o.r * 0.35);
        const axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
        this.obsRefs.set(o.id, { mesh, index: i, base, scale, axis, danger });
        mesh.setColorAt(i, kind === 'bucket' ? col.setHex(rand() < 0.5 ? 0xc89030 : 0xb06a28) : col.setHex(this.pal.debris[Math.floor(rand() * this.pal.debris.length)]).multiplyScalar(1.6));
        this.placeObstacle(o, 0, false);
      });
    }
    for (const { mesh } of meshes.values()) {
      this.obsMeshes.push(mesh); this.group.add(mesh);
      // crisp outline: a slightly larger back-face shell drawn in a flat glow colour (danger tints it hot orange)
      const outline = new THREE.InstancedMesh(mesh.geometry, this.outlineMat, mesh.count);
      outline.instanceMatrix = mesh.instanceMatrix; outline.frustumCulled = false; mesh.frustumCulled = false;
      this.group.add(outline);
    }
  }

  private outlineMat!: THREE.MeshBasicMaterial;
  private makeOutlineMaterial() {
    const pal = THEMES[this.track.def.theme];
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.rim).lerp(new THREE.Color(0xffffff), 0.3), side: THREE.BackSide });
    const pulse = this.dangerPulse;
    mat.onBeforeCompile = sh => {
      sh.uniforms.dangerColor = { value: new THREE.Color(DANGER_COLOR) }; sh.uniforms.dangerPulse = pulse;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDanger;\nvarying float vDanger;\nvarying float vCamDist;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDanger = aDanger;\ntransformed *= 1.0 + 0.09 + 0.07 * aDanger;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvCamDist = -mvPosition.z;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 dangerColor;\nuniform float dangerPulse;\nvarying float vDanger;\nvarying float vCamDist;')
        // no outline on debris grazing the camera (beside / behind the ship): its back faces would fill the view
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'if (vCamDist < 16.0) discard;\nvec4 diffuseColor = vec4( mix( diffuse * 0.75, dangerColor * (1.4 + dangerPulse), vDanger ), opacity );')
        .replace('#include <fog_fragment>', `#ifdef USE_FOG
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * 0.42 );
          #else
            float fogFactor = smoothstep( fogNear, fogFar * 1.5, vFogDepth );
          #endif
          gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
          #endif`);
    };
    return mat;
  }

  /**
   * Make race debris easy to read: a glowing rim in the track's rim-light colour outlines every piece against the
   * sky, fog washes it out less than the scenery, and pieces in the player's path pulse hot orange (aDanger).
   */
  private readableDebris(mat: THREE.MeshStandardMaterial, rimPow = 3, rimAmt = 0.4) {
    const rim = new THREE.Color(this.pal.rim).lerp(new THREE.Color(0xffffff), 0.25), pulse = this.dangerPulse;
    mat.onBeforeCompile = sh => {
      sh.uniforms.rimColor = { value: rim }; sh.uniforms.dangerColor = { value: new THREE.Color(DANGER_COLOR) }; sh.uniforms.dangerPulse = pulse;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDanger;\nvarying float vDanger;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDanger = aDanger;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform vec3 dangerColor;\nuniform float dangerPulse;\nvarying float vDanger;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float rimK = pow(1.0 - abs(dot(normalize(vViewPosition), nonPerturbedNormal)), ${rimPow.toFixed(1)}); // (the face's own normal: no rim from surface bumps)
          totalEmissiveRadiance += rimColor * rimK * ${rimAmt.toFixed(2)} + dangerColor * vDanger * (0.3 + 0.8 * rimK) * dangerPulse;`)
        .replace('#include <fog_fragment>', `#ifdef USE_FOG
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * 0.42 );
          #else
            float fogFactor = smoothstep( fogNear, fogFar * 1.5, vFogDepth );
          #endif
          gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
          #endif`);
    };
  }

  /**
   * Light up the debris the player would hit if they let go of the stick now: predict their path over the next
   * ~1.4 s (the nose settles back along the track) and glow pieces close to it, brighter the more central.
   */
  private updateDanger(race: Race, player: Ship, time: number) {
    for (const r of this.dangerLit) { r.danger.setX(r.index, 0); r.danger.needsUpdate = true; }
    this.dangerLit.length = 0;
    this.dangerPulse.value = 0.7 + 0.3 * Math.sin(time * 14);
    if (player.finished || player.respawn > 0 || player.phasing || (player.ramming && player.abilityT > ABILITY.ramCharge.warn)) return; // (lit again as a ram shield runs out)
    const tr = this.track, sw = tr.wrap(player.progress), fwd = Math.max(60, player.v * Math.cos(player.yaw) * Math.cos(player.pitch));
    const look = Math.max(110, fwd * 1.8), noseX = player.v * Math.sin(player.yaw) * Math.cos(player.pitch), noseY = player.v * Math.sin(player.pitch);
    for (const o of tr.obstaclesNear(player.progress + look / 2, look / 2 + 6, this.nearPath)) {
      if (o.hidden || race.smashed.has(o.id) || (player.st.perk === 'ramPlow' && o.small)) continue;
      const ahead = tr.delta(sw, o.s); if (ahead < -4) continue;
      const t = Math.max(0, ahead) / fwd, settle = (1 - Math.exp(-3 * t)) / 3, slide = (1 - Math.exp(-3.5 * t)) / 3.5;
      const px = player.x + noseX * settle + player.vx * slide, py = player.y + noseY * settle + player.vy * slide;
      const [ox, oy] = tr.obstaclePos(o, race.time + t);
      const zone = Race.reach(o) + 5, d = Math.hypot(px - ox, py - oy);
      if (d >= zone) continue;
      const ref = this.obsRefs.get(o.id); if (!ref) continue;
      ref.danger.setX(ref.index, Math.min(1, (1 - d / zone) * 1.8)); ref.danger.needsUpdate = true;
      this.dangerLit.push(ref);
    }
  }

  private placeObstacle(o: Obstacle, time: number, smashed: boolean) {
    const ref = this.obsRefs.get(o.id); if (!ref) return;
    const [x, y] = this.track.obstaclePos(o, time);
    this.track.toWorld(o.s, x, y, _p);
    _q.copy(ref.base); if (o.spin) _q.premultiply(_q2.setFromAxisAngle(ref.axis, o.spin * time));
    _s.copy(ref.scale); if (smashed) _s.setScalar(0.0001);
    ref.mesh.setMatrixAt(ref.index, _m.compose(_p, _q, _s));
  }

  private buildDecor(quality: Quality, env: THREE.Texture | null, rand: () => number) {
    const tr = this.track, R = tr.def.radius, n = Math.round((quality === 'low' ? 900 : quality === 'medium' ? 2200 : quality === 'ultra' ? 6500 : 4000) * (this.hal || this.vei ? 0.5 : 1));
    const mk = () => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.25, flatShading: true, envMap: env, envMapIntensity: 0.3, vertexColors: true });
    const rockMat = mk(), hullMat = mk();
    if (quality !== 'low') { rockMat.metalness = 0.06; rockMat.roughness = 0.92; rockMat.envMapIntensity = 0.2; rockDetail(rockMat, 3.6); detailObject(hullMat, 1.6); }
    // (Halcyon Yards has no rock: what drifts round a working yard is offcuts and cargo.) On the battlefields most of the
    // loose stuff is hull: lengths of section, bent plate stacks and rib frames among the rock, and the plates are torn
    // plating with their ribs. Each piece takes the same draws from the stream as before, whatever it looks like.
    const share = HULL_SHARE[tr.def.theme] ?? 0, nFrag = Math.round(n * share);
    const looks: THREE.BufferGeometry[] = [this.hal ? colored(new THREE.BoxGeometry(1.4, 0.8, 1)) : quality === 'low' ? rockGeometry() : lumpyRockGeometry(2)];
    if (nFrag) looks.push(fragmentGeometry('section', STRIPES.plain, 2, 'field'), fragmentGeometry('slab', STRIPES.plain, 3, 'field'), fragmentGeometry('frame', STRIPES.plain, 4, 'field'));
    const counts = looks.map((_, k) => k === 0 ? n - nFrag : Math.floor(nFrag / 3) + (k <= nFrag % 3 ? 1 : 0));
    const plateGeo = share > 0 ? fitBox(fragmentGeometry('plate', STRIPES.plain, 6, 'field'), 1, 0.2, 0.7) : colored(new THREE.BoxGeometry(1, 0.2, 0.7));
    const nPlates = Math.floor(n / 3);
    // Every piece is placed first (the same draws from the stream, in the same order, as one mesh a look took), then
    // filed by where it lies along the lap: a mesh per look per stretch of track, each with its own bounds, so the
    // renderer skips the stretches behind and beside the camera instead of drawing the whole lap's debris every frame.
    const pieces: { look: number; s: number; m: THREE.Matrix4; c: THREE.Color }[] = [];
    const col = new THREE.Color();
    const place = (look: number, plate: boolean) => {
      const s = rand() * tr.length; const dense = tr.sectionAt(s)?.kind === 'shards';
      const a = rand() * Math.PI * 2, d = R + 12 + Math.pow(rand(), dense ? 3 : 1.6) * (dense ? 300 : 700);
      tr.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, _p);
      let size = (plate ? 3 : 1.5) + Math.pow(rand(), 3) * (plate ? 40 : 28) * (d / 300 + 0.4);
      // never into the tube (here, or where the track comes back past): ships fly anywhere inside it, and nothing here is solid
      size = Math.min(size, fitOutside(tr, _p, size * (plate ? 0.85 : 1.3)) / (plate ? 0.85 : 1.3));
      _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
      _s.set(size * (0.7 + rand() * 0.6), size * (0.6 + rand() * 0.5), size * (0.7 + rand() * 0.6));
      pieces.push({ look, s, m: _m.compose(_p, _q, _s).clone(), c: col.setHex(this.pal.debris[Math.floor(rand() * this.pal.debris.length)]).multiplyScalar(1.3).clone() });
    };
    // interleave the looks along the stream, so hull and rock mix everywhere rather than in runs
    const used = counts.map(() => 0);
    for (let i = 0; i < n; i++) {
      let k = 0;
      if (nFrag && (i * nFrag) % n < nFrag) k = 1 + (i % 3);
      if (used[k] >= counts[k]) k = counts.findIndex((c, j) => used[j] < c);
      used[k]++; place(k, false);
    }
    for (let i = 0; i < nPlates; i++) place(looks.length, true);
    const geos = [...looks, plateGeo], L = tr.length;
    for (let ch = 0; ch < DEBRIS_CHUNKS; ch++) for (let k = 0; k < geos.length; k++) {
      const list = pieces.filter(p => p.look === k && Math.min(DEBRIS_CHUNKS - 1, Math.floor(p.s / L * DEBRIS_CHUNKS)) === ch);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geos[k], k === 0 && !this.hal ? rockMat : hullMat, list.length);
      list.forEach((p, i) => { mesh.setMatrixAt(i, p.m); mesh.setColorAt(i, p.c); });
      mesh.computeBoundingSphere(); mesh.name = 'debris';
      this.group.add(mesh);
    }
  }

  private hullMaterial(seed: number, repeat: [number, number]) {
    const { map, emissive } = windowTexture(seed);
    map.repeat.set(...repeat); emissive.repeat.set(...repeat);
    return new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.7, metalness: 0.4 });
  }

  /**
   * The inside walls of a tunnel through a ship or a station (render/textures.ts hallTextures), banded so neighbouring
   * segments differ (plateBands), lit faintly from within, bump-mapped above Low. The Dauntless twelve years dead (half
   * her lamps out, scorched and torn), her bridge darker and lit violet, the frigate being shot apart around you (lamps
   * still on, fresh scorch), the Admiralty archive clean and white, lit pink.
   */
  private halls = new Map<string, THREE.MeshStandardMaterial>();
  private hallMaterial(kind: 'dauntless' | 'bridge' | 'frigate' | 'archive') {
    const had = this.halls.get(kind); if (had) return had; // every tunnel of a kind shares one set of textures
    const H: Record<typeof kind, { color: number; glow: number; hall: HallStyle }> = {
      dauntless: { color: 0x8e94a4, glow: 1.25, hall: { seed: 11, trim: '#ffa040', lamp: '#ffd8a0', glow: '#160f08', status: ['#ff5a3a', '#ffb040'], scorch: 22, tears: 3, ember: '#ff7a2a', stencil: '#e8d8a0', lampsOn: 0.45 } },
      bridge: { color: 0x7c7a94, glow: 1.2, hall: { seed: 17, trim: '#c890ff', lamp: '#e0c8ff', glow: '#140e1e', status: ['#ff5a6a', '#c890ff'], scorch: 30, tears: 4, ember: '#d8743a', stencil: '#d8c8f0', lampsOn: 0.3 } },
      frigate: { color: 0xb8c4c8, glow: 1.2, hall: { seed: 23, trim: '#9affd0', lamp: '#eafff6', glow: '#0e1612', status: ['#ff4a3a', '#9affd0'], scorch: 10, tears: 2, ember: '#ff8a3a', stencil: '#f0f0e0', lampsOn: 0.9 } },
      archive: { color: 0xe4e8f2, glow: 1.0, hall: { seed: 29, trim: '#ff82d6', lamp: '#ffe8f6', glow: '#1a1420', status: ['#ff82d6', '#7fb8ff'], scorch: 0, stencil: '#ff82d6', lampsOn: 1 } },
    };
    const h = H[kind], m = hallMaterial(h.hall, { color: h.color, glow: h.glow, env: this.env, plain: !this.hi, hi: this.hi, bumpScale: 1.4, roughness: 0.6, metalness: 0.5 });
    this.halls.set(kind, m); return m;
  }

  private *buildWrecks(rand: () => number, quality: Quality): Generator<void> {
    const tr = this.track;
    if (tr.titans.length) {
      // Titan's Fall: colossal broken dreadnoughts, some of them split right across the track
      for (const t of tr.titans) {
        this.group.add(t.def.kind === 'split' ? splitTitan(tr, t, wreckMaterials(31 + Math.floor(t.s), this.env), this.glowTex, rand, quality) : distantTitan(tr, t, this.glowTex, rand));
        yield;
      }
      return;
    }
    if (this.vei) {
      // the Veil Heart: the Heart, the two dead fleets round it, the disc of wreckage, the final-lap awakening
      this.addPiece(yield* veilBattlefieldSteps(tr, this.vei, this.glowTex, rand, this.low, () => this.view, this.veil));
      return;
    }
    if (this.hal) {
      // Halcyon Yards: the dry docks over the planet, warships riding their assembly lines, the ring gate, the tugs
      this.addPiece(halcyonYards(tr, this.hal, this.glowTex, rand, this.low));
      return;
    }
    if (this.cho) {
      // the Silent Choir: the 39, the dead battle drifting round them, the wing's broken relay wheel
      this.addPiece(graveyard(tr, this.cho, this.glowTex, rand, this.low, () => this.view));
      return;
    }
    if (this.cin) {
      // Cinder Crown Forge: the forge's truss ring round the star and the titan burning below the circuit
      this.addPiece(cinderForge(tr, this.cin, this.glowTex, rand, this.low));
      return;
    }
    const corv = this.corv;
    if (corv) {
      // Corvane Station: a working anchorage, no wrecks. The hub off the start straight, the fleet at anchor.
      if (tr.def.anchorage) this.addPiece(anchorage(tr, tr.def.anchorage.at / tr.def.points.length * tr.length, corv, this.glowTex, rand, this.low));
      this.group.add(mooredFleet(tr, this.glowTex, rand, this.low));
      return;
    }
    // Thrask Minor: the Clan Marr hauler yards round the start (and the usual wrecks, waiting for the breakers)
    if (this.thr && tr.def.yards) {
      this.addPiece(marrYards(tr, tr.def.yards.at / tr.def.points.length * tr.length, this.thr, this.glowTex, this.env, rand, this.low,
        (p, color, size, period, dur) => this.addFlasher(p, color, size, period, dur, rand)));
      yield;
    }
    const ash = this.beltMats;
    if (ash) {
      // the Ashfall Belt: its rocks, Mining Ring 9 (the track threads it), and wrecks being cut up for scrap
      this.group.add(beltRocks(tr, 70, this.glowTex, rand, this.env, !this.low));
      if (tr.def.station) {
        const st = ring9(tr, tr.def.station.at / tr.def.points.length * tr.length, ash, this.glowTex, rand);
        this.group.add(st.group); this.animators.push(st.update);
      }
      yield;
    }
    // The dead capital ships, from the registry: twelve years cold at the Veil and over Jadeheart, cut half away on the
    // Belt (with the Belt's own salvage ships at work on two of them), and Hegemony hulls towed home to Thrask Minor for
    // the breakers, some in halves. Each wreck takes the same draws from the scene's stream as the plain hulls these
    // replaced, so everything placed after them lands where it did; its own detail comes from its own seed. A hull is
    // moved out along its bearing from the line (or up, or down) if any of it would reach into the tube.
    yield* this.fieldWrecks(rand, ash);
  }

  private *fieldWrecks(rand: () => number, ash: BeltMaterials | null | undefined): Generator<void> {
    const tr = this.track, theme = tr.def.theme;
    const LINEUP: Record<string, string[]> = {
      nebula: ['coalition.cruiser', 'thrask.cruiser', 'coalition.frigate', 'thrask.dreadnought', 'coalition.battleship', 'thrask.cruiser', 'coalition.cruiser'],
      gasGiant: ['thrask.cruiser', 'coalition.cruiser', 'coalition.frigate', 'thrask.cruiser', 'coalition.battleship', 'thrask.dreadnought', 'coalition.frigate'],
      ashfall: ['coalition.battleship', 'thrask.cruiser', 'coalition.cruiser', 'thrask.dreadnought', 'coalition.frigate', 'thrask.cruiser', 'coalition.cruiser'],
      thrask: ['thrask.cruiser', 'thrask.dreadnought', 'thrask.cruiser', 'coalition.cruiser', 'thrask.cruiser', 'thrask.dreadnought', 'thrask.cruiser'],
    };
    const lineup = LINEUP[theme] ?? LINEUP.nebula, SCALE: Record<string, number> = { battleship: 1.35, dreadnought: 1.3, cruiser: 1.1, frigate: 0.75 };
    const fam = { coalition: familyMaterials('coalition', 'wrecked'), thrask: familyMaterials('thrask', 'wrecked'), belt: familyMaterials('belt') };
    const q: Quality = 'low', up = new THREE.Vector3(), at = new THREE.Vector3(), box = new THREE.Box3();
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group(); const len = 260 + rand() * 520; rand(); // (the old plain hull's depth: drawn, unused)
      const id = lineup[i], L = len * (SCALE[id.split('.')[1]] ?? 1), own = rng(4100 + i * 131 + Math.floor(len));
      const half = (theme === 'thrask' || theme === 'nebula') && i % 3 === 2 ? (i % 2 ? 'engines' : 'bow') : null;
      const o = { glow: this.glowTex, rand: own, quality: q, length: L, state: 'wrecked' as const, fragments: false, lod: false,
        salvaged: theme !== 'gasGiant', materials: fam[id.startsWith('thrask') ? 'thrask' : 'coalition'] };
      const built = half ? brokenHalf(id, half, o) : buildCapital(id, o);
      g.name = `field-wreck ${id}`; g.add(built.group); this.animators.push(t => built.update(t));
      box.setFromObject(built.group);
      const hw = Math.max(-box.min.z, box.max.z), top = box.max.y, x0 = box.min.x, xs = box.max.x - box.min.x;
      // the Belt at work: a salvage mothership alongside one wreck, a mining hauler alongside another, cables across
      if (ash && (i === 0 || i === 3)) {
        const sid = i === 0 ? 'belt.salvage' : 'belt.hauler', SL = L * (i === 0 ? 0.55 : 0.42);
        const sv = buildCapital(sid, { glow: this.glowTex, rand: rng(5200 + i), quality: q, length: SL, fragments: false, lod: false, materials: fam.belt });
        const sb = new THREE.Box3().setFromObject(sv.group), side = hw + Math.max(-sb.min.z, sb.max.z) + SL * 0.12;
        sv.group.position.set(L * 0.08, top * 0.1, side); g.add(sv.group); this.animators.push(t => sv.update(t));
        const cable = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.8, metalness: 0.5 });
        for (let k = 0; k < 3; k++) {
          const a = new THREE.Vector3(L * (-0.12 + k * 0.14), top * 0.4, hw * 0.8), b = new THREE.Vector3(L * (-0.04 + k * 0.12), top * 0.25, side - SL * 0.05);
          const c = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, a.distanceTo(b), 5), cable);
          c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(c);
        }
      }
      clearProxy(g);
      const s = (i + rand() * 0.5) / 7 * tr.length, a = rand() * Math.PI * 2, d = 500 + rand() * 900;
      tr.toWorld(s, Math.cos(a) * d, Math.sin(a) * d * 0.6 + 120, g.position);
      g.rotation.set(rand() - 0.5, rand() * 6, rand() - 0.5);
      tr.upAt(s, up);
      pushClearShortest(tr, g, [g.position.clone().sub(tr.pointAt(s, at)).normalize(), up.clone(), up.clone().negate()]);
      this.group.add(g);
      // Ashfall: breakers' cutting torches spark along the hull
      if (ash) for (let k = 0; k < 3; k++) this.addFlasher(g.localToWorld(new THREE.Vector3(x0 + (0.1 + rand() * 0.8) * xs, top * 0.92, (rand() - 0.5) * hw)), 0xfff0c0, 30 + rand() * 30, 0.4 + rand() * 0.6, 0.25, rand);
      yield;
    }
  }

  private buildSections(rand: () => number) {
    const tr = this.track, R = tr.def.radius;
    for (const sec of tr.sections) {
      if (sec.kind === 'gunDeck') {
        this.group.add(gunDeck(tr, sec, tr.barrels.filter(b => b.s >= sec.s0 && b.s <= sec.s1), wreckMaterials(61, this.env), this.glowTex, rand, { plain: !this.hi, hi: this.hi }));
        continue;
      }
      const corv = this.corv;
      if (corv) {
        if (sec.kind === 'doors') { this.addPiece(blastDoors(tr, sec, tr.doors.filter(d => d.s >= sec.s0 && d.s <= sec.s1), corv, this.glowTex, { plain: !this.hi, hi: this.hi }, this.env)); continue; }
        if (sec.kind === 'tractor') { this.addPiece(tractorField(tr, sec, tr.tractors.filter(t => t.s >= sec.s0 && t.s <= sec.s1), corv, this.glowTex)); continue; }
        if (sec.kind === 'shards' && sec.theme === 'spines') this.group.add(dockingSpines(tr, sec, corv, this.glowTex, rand));
        if (sec.kind === 'ionRail' && sec.theme === 'catapult') { this.addPiece(catapult(tr, sec, corv, this.glowTex)); continue; }
      }
      const cho = this.cho;
      if (cho) {
        const inSec = <T extends { s: number }>(xs: T[]) => xs.filter(x => x.s >= sec.s0 && x.s <= sec.s1);
        if (sec.kind === 'cathedral') {
          this.addPiece(hollowCathedral(tr, sec, inSec(tr.barrels), inSec(tr.beams), cho, this.glowTex, rand, this.low, (p, color, size, period, dur) => this.addFlasher(p, color, size, period, dur, rand), this.hi));
          continue;
        }
        const ch = sec.kind === 'choir' ? tr.choirs.find(c => Math.abs(c.s0 - sec.s0) < 1) : undefined;
        if (ch) { this.addPiece(choirRings(tr, ch, cho, this.glowTex, this.low)); continue; }
        if (sec.kind === 'volley') { this.addPiece(commandNode(tr, sec, tr.guns.filter(g => g.volley), cho, this.glowTex, rand)); continue; }
        if (sec.kind === 'formation' || sec.kind === 'gallery') continue;
      }
      const hal = this.hal;
      if (hal) {
        const inSec = <T extends { s: number }>(xs: T[]) => xs.filter(x => x.s >= sec.s0 && x.s <= sec.s1);
        const flash = (p: THREE.Vector3, color: number, size: number, period: number, dur: number) => this.addFlasher(p, color, size, period, dur, rand);
        const fork = sec.kind === 'fork' ? tr.forks.find(f => Math.abs(f.s0 - sec.s0) < 1) : undefined;
        if (fork) {
          this.addPiece(forkPiece(tr, fork, [], this.thr!, this.glowTex, this.low));
          this.addPiece(assemblyCanyon(tr, fork, tr.bulkheads.filter(b => b.fork === fork.id), hal, this.glowTex, rand, this.low, flash)); continue;
        }
        if (sec.kind === 'gantry') { this.addPiece(gantryGauntlet(tr, sec, inSec(tr.gantries), hal, this.glowTex, this.low)); continue; }
        if (sec.kind === 'weld') { this.addPiece(weldingStorm(tr, sec, inSec(tr.welds), hal, this.glowTex, rand, this.low)); continue; }
        if (sec.kind === 'engines') { this.addPiece(engineRow(tr, sec, inSec(tr.engines), hal, this.glowTex, this.low)); continue; }
        if (sec.kind === 'tunnel' && sec.theme === 'yardTunnel') { this.addPiece(constructionTunnel(tr, sec, hal, this.glowTex, rand, this.low, this.thr?.wall)); continue; }
        const launch = sec.kind === 'launch' ? tr.launches.find(l => Math.abs(l.s0 - sec.s0) < 1) : undefined;
        if (launch) { this.addPiece(launchCorridor(tr, launch, hal, this.glowTex, rand, this.low, this.thr?.wall)); continue; }
      }
      const vei = this.vei;
      if (vei) {
        const inSec = <T extends { s: number }>(xs: T[]) => xs.filter(x => x.s >= sec.s0 && x.s <= sec.s1);
        const view = () => this.view;
        if (sec.kind === 'wreckfield') { this.addPiece(wreckLine(tr, sec, inSec(tr.slabs), inSec(tr.anchors), vei, this.glowTex, this.low, view)); continue; }
        if (sec.kind === 'defense') { this.addPiece(battleLine(tr, inSec(tr.guns), inSec(tr.echoes), vei, this.glowTex, view)); continue; }
        if (sec.kind === 'firstShot') { this.addPiece(firstShotStraight(tr, sec, inSec(tr.echoes), this.glowTex, view)); continue; }
        if (sec.kind === 'well') { this.addPiece(heartOrbit(tr, sec, this.glowTex, this.low, view)); continue; }
        const fork = sec.kind === 'fork' ? tr.forks.find(f => Math.abs(f.s0 - sec.s0) < 1) : undefined;
        if (fork) { this.addPiece(forkPiece(tr, fork, [], this.thr!, this.glowTex, this.low)); this.addPiece(pulseCorridor(tr, fork, this.glowTex, this.low, view)); continue; }
      }
      const cin = this.cin;
      if (cin) {
        const inSec = <T extends { s: number }>(xs: T[]) => xs.filter(x => x.s >= sec.s0 && x.s <= sec.s1);
        const fork = sec.kind === 'fork' ? tr.forks.find(f => Math.abs(f.s0 - sec.s0) < 1) : undefined;
        if (fork) {
          this.addPiece(forkPiece(tr, fork, [], this.thr!, this.glowTex, this.low));
          this.addPiece(ribcage(tr, fork, tr.bulkheads.filter(b => b.fork === fork.id), cin, this.glowTex, this.low)); continue;
        }
        if (sec.kind === 'rings') { this.addPiece(crownRings(tr, sec, inSec(tr.doors), cin, this.glowTex, this.low)); continue; }
        const flare = sec.kind === 'flare' ? tr.flares.find(f => Math.abs(f.s0 - sec.s0) < 1) : undefined;
        if (flare) { this.addPiece(flareAlley(tr, sec, flare, tr.plates.filter(p => p.s0 >= sec.s0 && p.s0 <= sec.s1), cin, this.glowTex, this.low)); continue; }
        if (sec.kind === 'heart') {
          this.addPiece(moltenHeart(tr, sec, inSec(tr.beams), cin, this.glowTex, rand, this.low, (p, color, size, period, dur) => this.addFlasher(p, color, size, period, dur, rand), this.thr?.wall));
          const cg = crusherGates(tr, inSec(tr.crushers), this.beltMats ?? (this.beltMats = beltMaterials(this.env, { plain: !this.hi, hi: this.hi })), this.glowTex);
          cg.onSlam = c => this.onSlam?.(c, Math.abs(tr.delta(this.slamFrom.s, c.s)));
          this.addPiece(cg); continue;
        }
        if (sec.kind === 'ionRail' && sec.theme === 'corona') { this.addPiece(coronaEscape(tr, sec, cin, this.glowTex, rand, this.low)); continue; }
      }
      const thr = this.thr;
      if (thr) {
        const fork = sec.kind === 'fork' ? tr.forks.find(f => Math.abs(f.s0 - sec.s0) < 1) : undefined;
        if (fork) { this.addPiece(forkPiece(tr, fork, tr.obstacles.filter(o => o.stone), thr, this.glowTex, this.low)); continue; }
        if (sec.kind === 'ionRail' && sec.theme === 'towRail') this.addPiece(towRail(tr, sec, thr, this.glowTex, rand));
      }
      if (sec.kind === 'tunnel' && sec.theme === 'hangar') { this.group.add(hangar(tr, sec, wreckMaterials(71, this.env), this.glowTex, rand, { plain: !this.hi, hi: this.hi })); continue; }
      const ash = this.beltMats ?? (this.beltMats = beltMaterials(this.env, { plain: !this.hi, hi: this.hi }));
      if (sec.kind === 'tunnel' && sec.theme === 'conveyor') { this.addPiece(oreLine(tr, sec, tr.conveyors.filter(b => b.s >= sec.s0 && b.s <= sec.s1), ash, this.glowTex, rand)); continue; }
      if (sec.kind === 'crusher') {
        const cg = crusherGates(tr, tr.crushers.filter(c => c.s >= sec.s0 && c.s <= sec.s1), ash, this.glowTex);
        cg.onSlam = c => this.onSlam?.(c, Math.abs(tr.delta(this.slamFrom.s, c.s)));
        this.addPiece(cg); continue;
      }
      if (sec.kind === 'storm') { this.group.add(ashStorm(tr, sec, this.glowTex, rand, (p, color, size, period, dur) => this.addFlasher(p, color, size, period, dur, rand))); continue; }
      if (sec.kind === 'shards' && sec.theme === 'tailings') this.group.add(tailings(tr, sec, this.glowTex, rand));
      if (sec.kind === 'ionRail' && sec.theme === 'massDriver') { this.addPiece(massDriver(tr, sec, ash, this.glowTex)); continue; }
      if (sec.kind === 'ionRail' && sec.theme === 'comet') { this.buildCometTail(sec, rand); continue; }
      if (sec.kind === 'crossfire') { this.buildCrossfire(sec, rand); continue; }
      if (sec.kind === 'ionRail' && sec.theme === 'ring') this.buildRingRun(sec, rand);
      if (sec.kind === 'shards' && sec.theme === 'flak') this.buildFlak(sec, rand);
      if (sec.kind === 'tunnel') {
        // CSV Dauntless: the track runs through the inside of its broken hull
        const step = 22, n = Math.ceil((sec.s1 - sec.s0) / step), frigate = sec.theme === 'frigate';
        const archive = sec.theme === 'archive' && this.corv; // Corvane: the Admiralty archive, white halls lit pink
        const mat = archive ? this.corv!.hull : frigate ? this.frigateMaterial() : this.hullMaterial(5, [3, 1]);
        // the walls are the ship's (or the archive's) inside: bulkhead frames, panels, conduits, hatches and lamps
        const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.hallMaterial(archive ? 'archive' : frigate ? 'frigate' : sec.theme === 'bridge' ? 'bridge' : 'dauntless'), n * 4);
        const W = R * 2 + 16;
        let k = 0;
        for (let i = 0; i < n; i++) {
          const s = sec.s0 + i * step; frameQuat(tr, s, _q);
          for (const [x, y, side] of [[0, R + 8, 0], [0, -R - 8, 0], [R + 8, 0, 1], [-R - 8, 0, 1]]) {
            tr.toWorld(s, x, y, _p);
            // the frigate is being shot apart: some hull panels are blown out, burning at the edges, open to the battle
            const breach = frigate && i > 1 && i < n - 2 && rand() < 0.16;
            // every wall is the same slab turned about the track (the side walls a quarter turn), so each shows the
            // same face of its box and the plating runs across the wall and down its length the same way on all four
            _s.set(W, 4, step + 1); if (breach) _s.setScalar(0.0001);
            wall.setMatrixAt(k++, _m.compose(_p, side ? _q2.copy(_q).multiply(_qz90) : _q, _s));
            if (breach) for (let f = 0; f < 2; f++) {
              const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: rand() < 0.5 ? 0xff6a20 : 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
              tr.toWorld(s + (f ? step / 2 : -step / 2), x * 1.05 + (x ? 0 : (rand() - 0.5) * W * 0.8), y * 1.05 + (y ? 0 : (rand() - 0.5) * W * 0.8), fire.position);
              fire.scale.setScalar(14 + rand() * 16); this.group.add(fire);
            }
          }
        }
        this.group.add(wall);
        // superstructure on top of the hull and the glowing broken ends
        for (let i = 0; i < 5; i++) {
          const s = sec.s0 + (i + 0.5) / 5 * (sec.s1 - sec.s0); const b = new THREE.Mesh(new THREE.BoxGeometry(40 + rand() * 50, 20 + rand() * 40, 50), mat);
          tr.toWorld(s, (rand() - 0.5) * 30, R + 20 + rand() * 20, b.position); frameQuat(tr, s, b.quaternion); this.group.add(b);
        }
        for (const s of [sec.s0, sec.s1]) {
          const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: archive ? 0x7fb8ff : sec.theme === 'bridge' ? 0xb46cff : 0xff6a20, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
          tr.toWorld(s, 0, 0, f.position); f.scale.setScalar(R * 4.5); this.group.add(f);
        }
        // interior strip lights
        const lp: number[] = [];
        for (let s = sec.s0; s < sec.s1; s += 7) for (const [x, y] of [[R + 5, R + 5], [-R - 5, R + 5], [R + 5, -R - 5], [-R - 5, -R - 5]]) { tr.toWorld(s, x * 0.98, y * 0.98, _p); lp.push(_p.x, _p.y, _p.z); }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
        this.group.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: archive ? PINK : frigate ? 0x9affd0 : sec.theme === 'bridge' ? 0xc890ff : 0xffa040, size: 3, map: this.glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      }
      if (sec.kind === 'veil') {
        const cloud = sec.theme === 'cloud'; // Jadeheart's upper atmosphere: green cloud tops lit by lightning
        const cols = cloud ? [0x3aff90, 0x9affc8, 0x1f9a60] : [0xff5ac8, 0xc070ff];
        for (let i = 0; i < (cloud ? 56 : 40); i++) {
          const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * 6.28, d = R * 0.5 + rand() * 260;
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: cols[Math.floor(rand() * cols.length)], blending: THREE.AdditiveBlending, depthWrite: false, opacity: (cloud ? 0.1 : 0.18) + rand() * (cloud ? 0.14 : 0.2) }));
          tr.toWorld(s, Math.cos(a) * d, cloud ? -Math.abs(Math.sin(a)) * d - R * 0.3 : Math.sin(a) * d, sp.position); sp.scale.setScalar(120 + rand() * 320); this.group.add(sp);
        }
        if (cloud) for (let i = 0; i < 10; i++) {
          const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * Math.PI, d = R + 60 + rand() * 220;
          this.addFlasher(tr.toWorld(s, Math.cos(a) * d, -Math.sin(a) * d * 0.8, new THREE.Vector3()), 0xd8ffe8, 160 + rand() * 220, 1.5 + rand() * 3, 0.16, rand);
        }
      }
      if (sec.kind === 'ionRail') {
        const geo = new THREE.TorusGeometry(R - 1, 0.35, 4, 40), mat = new THREE.MeshBasicMaterial({ color: 0x1f8a9a });
        for (let s = sec.s0; s < sec.s1; s += 70) { const m = new THREE.Mesh(geo, mat); tr.toWorld(s, 0, 0, m.position); frameQuat(tr, s, m.quaternion); this.group.add(m); }
      }
      if (sec.kind === 'reactor') {
        const mid = (sec.s0 + sec.s1) / 2, sign = tr.innerSign(mid);
        const drive = sec.theme === 'driveCore'; // Titan's Fall: a breached hyperdrive core, blue-white plasma
        const smelter = sec.theme === 'smelter';  // Ashfall Belt: a smelter's crucible of molten metal, pouring
        this.reactor = new THREE.Mesh(new THREE.IcosahedronGeometry(34, 2), new THREE.MeshBasicMaterial({ color: drive ? 0xbfe4ff : smelter ? 0xffc050 : 0xffa050 }));
        tr.toWorld(mid, sign * (R + 95), 0, this.reactor.position); this.group.add(this.reactor);
        this.reactorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: drive ? 0x3a8aff : smelter ? 0xff6a10 : 0xff5020, blending: THREE.AdditiveBlending, depthWrite: false }));
        this.reactorGlow.position.copy(this.reactor.position); this.reactorGlow.scale.setScalar(380); this.group.add(this.reactorGlow);
        if (smelter) {
          // the crucible cradles the melt; ladles above pour bright streams into it
          const iron = new THREE.MeshStandardMaterial({ color: 0x6a5a50, emissive: 0x3a1406, metalness: 0.55, roughness: 0.5, side: THREE.DoubleSide });
          const crucible = new THREE.Mesh(new THREE.CylinderGeometry(58, 40, 70, 24, 1, true), iron), q = new THREE.Group();
          q.position.copy(this.reactor.position); frameQuat(tr, mid, q.quaternion); crucible.position.y = -14; q.add(crucible);
          const stream = new THREE.MeshBasicMaterial({ color: 0xffb040 });
          for (const x of [-30, 26]) {
            const ladle = new THREE.Mesh(new THREE.CylinderGeometry(14, 10, 16, 12), iron); ladle.position.set(x, 120, 0); ladle.rotation.z = x > 0 ? 0.5 : -0.5; q.add(ladle);
            const pour = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 90, 8), stream); pour.position.set(x * 0.8, 68, 0); q.add(pour);
          }
          for (let i = 0; i < 6; i++) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff7a20, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 })); h.position.set((rand() - 0.5) * 120, 40 + rand() * 120, (rand() - 0.5) * 120); h.scale.setScalar(60 + rand() * 80); q.add(h); }
          this.group.add(q);
        } else {
          const cage = new THREE.Mesh(new THREE.TorusGeometry(52, 2, 6, 40), new THREE.MeshStandardMaterial({ color: 0x3a2a30, metalness: 0.6, roughness: 0.5 }));
          cage.position.copy(this.reactor.position); cage.rotation.set(1, 0.4, 0); this.group.add(cage);
        }
        if (drive) for (let i = 0; i < 3; i++) { // shattered drive housing around the core
          const ring = new THREE.Mesh(new THREE.TorusGeometry(64 + i * 14, 5, 6, 30, Math.PI * (1.1 + rand() * 0.6)), new THREE.MeshStandardMaterial({ color: 0x4a4c54, metalness: 0.7, roughness: 0.45 }));
          ring.position.copy(this.reactor.position); ring.rotation.set(rand() * 3, rand() * 3, rand() * 3); this.group.add(ring);
        }
        // shortcut lane markers (hazard orange) on the infield side
        const lp: number[] = [];
        for (let s = sec.s0; s < sec.s1; s += 10) { tr.toWorld(s, sign * R * 0.68, 0, _p); lp.push(_p.x, _p.y, _p.z); }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
        this.group.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xff7a20, size: 4, map: this.glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      }
    }
  }

  private addPiece(p: { group: THREE.Group; update: Animator }) { this.group.add(p.group); this.animators.push(p.update); }

  private addFlasher(p: THREE.Vector3, color: number, size: number, period: number, dur: number, rand: () => number) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    sp.position.copy(p); sp.scale.setScalar(size); this.group.add(sp);
    this.flashers.push({ sp, period, phase: rand() * period, dur, peak: 0.9, size });
  }

  private frigateMaterial() {
    const { map, emissive } = windowTexture(88, '#263036');
    map.repeat.set(3, 1); emissive.repeat.set(3, 1);
    return new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xc8fff0, emissiveIntensity: 1.1, roughness: 0.6, metalness: 0.5, color: 0xb8c4c8 });
  }

  /**
   * Crossfire: laser batteries outside the tube fire beams straight across it. A beam glows thin while it
   * charges, then fires bright; it only hurts while fully on (see Track.generateBeams).
   */
  private buildCrossfire(sec: { s0: number; s1: number }, rand: () => number) {
    const tr = this.track, R = tr.def.radius, beams = tr.beams.filter(b => b.s >= sec.s0 && b.s <= sec.s1);
    if (!beams.length) return;
    const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    const mk = () => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), beams.length); m.frustumCulled = false; return m; };
    const core = mk(), glow = mk();
    const battery = new THREE.MeshStandardMaterial({ color: 0x3a4044, metalness: 0.7, roughness: 0.45 });
    const mats: THREE.Matrix4[] = [], lens: number[] = [], muzzles: THREE.Sprite[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3();
    for (const bm of beams) {
      const nx = -Math.sin(bm.angle), ny = Math.cos(bm.angle), dx = Math.cos(bm.angle), dy = Math.sin(bm.angle);
      const near = R + 240 + rand() * 120, far = 2200;
      const side = rand() < 0.5 ? 1 : -1; // which side the battery sits on
      tr.toWorld(bm.s, nx * bm.c - dx * near * side, ny * bm.c - dy * near * side, a);
      tr.toWorld(bm.s, nx * bm.c + dx * far * side, ny * bm.c + dy * far * side, b);
      dir.copy(b).sub(a); const len = dir.length(); dir.normalize();
      _q.setFromUnitVectors(_axis.set(0, 1, 0), dir);
      mats.push(new THREE.Matrix4().compose(_p.copy(a).addScaledVector(dir, len / 2), _q.clone(), new THREE.Vector3(1, 1, 1))); lens.push(len);
      // the battery: an armoured block with a glowing muzzle pointing across the track
      const g = new THREE.Group(); g.position.copy(a); g.quaternion.copy(_q);
      const body = new THREE.Mesh(new THREE.BoxGeometry(34, 40, 34), battery); body.position.y = -26; g.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 30, 10), battery); barrel.position.y = 4; g.add(barrel);
      const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff4050, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      muzzle.position.y = 20; muzzle.scale.setScalar(60); g.add(muzzle); muzzles.push(muzzle);
      this.group.add(g);
    }
    this.group.add(glow, core);
    this.beamFx = { beams, core, glow, muzzles, mats, len: lens };
    this.updateBeams(0);
  }

  private beamCol = new THREE.Color();
  private animT = 0;
  private updateBeams(time: number) {
    const fx = this.beamFx; if (!fx) return;
    fx.beams.forEach((bm, i) => {
      const st = Track.pulseState(bm.pulse, time), flick = 0.85 + Math.sin(time * 90 + i) * 0.15;
      let cw = 0.0001, gw = 0.0001, ci = 0, gi = 0;
      if (st.on) { cw = bm.radius * 0.55 * flick; gw = bm.radius * 2; ci = 1.05; gi = 0.24; }
      else if (st.charge > 0) { cw = 0.35 + st.charge * 0.5; ci = (0.25 + st.charge * 0.5) * (Math.sin(time * 40) > 0 ? 1 : 0.5); }
      fx.mats[i].decompose(_p, _q, _s);
      fx.core.setMatrixAt(i, _m.compose(_p, _q, _s.set(cw, fx.len[i], cw)));
      fx.glow.setMatrixAt(i, _m.compose(_p, _q, _s.set(gw, fx.len[i], gw)));
      fx.core.setColorAt(i, this.beamCol.setRGB(1, st.on ? 0.75 : 0.2, st.on ? 0.8 : 0.25).multiplyScalar(ci));
      fx.glow.setColorAt(i, this.beamCol.setRGB(1, 0.12, 0.22).multiplyScalar(gi));
      fx.muzzles[i].material.opacity = st.on ? 1 : st.charge;
      fx.muzzles[i].scale.setScalar(st.on ? 90 : 30 + st.charge * 50);
    });
    for (const m of [fx.core, fx.glow]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  /** Ring Run: the track cuts through Jadeheart's ring plane, a flat sea of ice and rock on both sides. */
  private buildRingRun(sec: { s0: number; s1: number }, rand: () => number) {
    const tr = this.track, R = tr.def.radius, n = 1400;
    const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1, flatShading: true, envMap: this.env, envMapIntensity: 0.5 }), n);
    const col = new THREE.Color(), ice = [0xdfe8ee, 0xbcc8cc, 0x9aa6a8, 0xe8f4ff, 0x8c8478];
    for (let i = 0; i < n; i++) {
      const s = sec.s0 - 250 + rand() * (sec.s1 - sec.s0 + 500);
      let x = 0, y = 0;
      do { x = (rand() - 0.5) * 1500; y = (rand() - 0.5) * 34 - 12; } while (Math.hypot(x, y) < R + 8);
      tr.toWorld(s, x, y, _p);
      const k = Math.min(0.8 + Math.pow(rand(), 4) * 22 * (0.4 + Math.abs(x) / 600), fitOutside(tr, _p, 60) / 1.3);
      _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
      mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(k * (0.7 + rand() * 0.6), k * (0.6 + rand() * 0.4), k * (0.7 + rand() * 0.6))));
      mesh.setColorAt(i, col.setHex(ice[Math.floor(rand() * ice.length)]));
    }
    this.group.add(mesh);
    const pos: number[] = [];
    for (let i = 0; i < 1500; i++) { const s = sec.s0 - 250 + rand() * (sec.s1 - sec.s0 + 500); tr.toWorld(s, (rand() - 0.5) * 1800, (rand() - 0.5) * 20 - 12, _p); pos.push(_p.x, _p.y, _p.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xa8c4bc, size: 2.0, map: this.glowTex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })));
  }

  /** Flak Field: anti-ship flak bursting all around the debris. */
  private buildFlak(sec: { s0: number; s1: number }, rand: () => number) {
    const tr = this.track, R = tr.def.radius;
    for (let i = 0; i < 22; i++) {
      const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * Math.PI * 2, d = R + 40 + rand() * 260;
      this.addFlasher(tr.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, new THREE.Vector3()), rand() < 0.5 ? 0xffb050 : 0xff7a30, 50 + rand() * 90, 1.2 + rand() * 2.5, 0.35, rand);
    }
    // smouldering embers on the fresh wreckage
    for (let i = 0; i < 26; i++) {
      const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * Math.PI * 2, d = R + 10 + rand() * 120;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff6020, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 + rand() * 0.3 }));
      tr.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, sp.position); sp.scale.setScalar(10 + rand() * 22); this.group.add(sp);
    }
  }

  /** Comet Tail: a comet's nucleus off to the side and its glowing tail of ice streaming along the track. */
  private buildCometTail(sec: { s0: number; s1: number }, rand: () => number) {
    const tr = this.track, R = tr.def.radius, side = -tr.innerSign(sec.s0);
    const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(70, 1), new THREE.MeshStandardMaterial({ color: 0xdcecff, emissive: 0x5a8fd0, emissiveIntensity: 0.45, flatShading: true, roughness: 0.35, metalness: 0.1 }));
    tr.toWorld(sec.s0 - 260, side * (R + 320), 140, nucleus.position); this.group.add(nucleus);
    const coma = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x9fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
    coma.position.copy(nucleus.position); coma.scale.setScalar(900); this.group.add(coma);
    // the tail: soft glows that start at the nucleus and settle around the tube, so you race inside it
    const len = sec.s1 - sec.s0 + 260;
    for (let i = 0; i < 40; i++) {
      // glows wrap around the tube (never on the racing line, where stacked additive sprites would white out the view)
      const f = i / 39, s = sec.s0 - 260 + f * len, k = Math.max(0, 1 - f * 1.6), a = rand() * Math.PI * 2, d = R + 70 + rand() * 120;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: rand() < 0.6 ? 0xa8d8ff : 0xfff0d0, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.05 + rand() * 0.05 }));
      tr.toWorld(s, side * (R + 320) * k + Math.cos(a) * d * (1 - k), 140 * k + Math.sin(a) * d * (1 - k), sp.position); sp.scale.setScalar(160 + rand() * 200); this.group.add(sp);
    }
    // ice crystals streaming through the tube
    const pos: number[] = [];
    for (let i = 0; i < 1400; i++) { const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * 6.28, d = rand() * R * 2.6; tr.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, _p); pos.push(_p.x, _p.y, _p.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.cometDrift = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe8ff, size: 1.8, map: this.glowTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.group.add(this.cometDrift);
  }

  private buildPickups(env: THREE.Texture | null) {
    const tr = this.track;
    const salv = tr.pickups.filter(p => p.kind === 'salvage');
    this.salvage = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.8, 0),
      new THREE.MeshStandardMaterial({ color: 0xffc83a, emissive: 0xffa000, emissiveIntensity: 1.6, metalness: 0.8, roughness: 0.3, envMap: env }), salv.length);
    this.salvage.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.salvage);
    // boost pads: chevrons
    const pads = tr.pickups.filter(p => p.kind === 'boostPad');
    const chev = new THREE.Shape([new THREE.Vector2(-6, -2), new THREE.Vector2(0, 4), new THREE.Vector2(6, -2), new THREE.Vector2(6, 1), new THREE.Vector2(0, 7), new THREE.Vector2(-6, 1)]);
    const cg = new THREE.ExtrudeGeometry(chev, { depth: 0.6, bevelEnabled: false }); cg.rotateX(-Math.PI / 2);
    const padMesh = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: 0x9ffcff }), pads.length);
    pads.forEach((p, i) => { tr.toWorld(p.s, p.x, p.y, _p); frameQuat(tr, p.s, _q); padMesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(1.4, 1, 1.4))); });
    this.group.add(padMesh);
    for (const p of tr.pickups.filter(p => p.kind === 'blackBox')) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 4), new THREE.MeshStandardMaterial({ color: 0xff3a2a, emissive: 0xff2010, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.4 })));
      const blink = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff2020, blending: THREE.AdditiveBlending, depthWrite: false })); blink.scale.setScalar(14); g.add(blink);
      tr.toWorld(p.s, p.x, p.y, g.position);
      this.group.add(g); this.boxes.push({ mesh: g, tag: p.tag! });
    }
  }

  private buildGhost() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(160 * 3), 3));
    this.ghost = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x7ff8ff, size: 3.2, map: this.glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ghost.frustumCulled = false; this.ghost.visible = false; this.group.add(this.ghost);
  }

  flashGate(index: number, missed: boolean, time: number) { this.lastGateFlash.set(index, time); this.gateMats[index].color.setHex(comfort.calm ? (missed ? 0xc05060 : 0x9ff4ff) : missed ? 0xff3040 : 0xffffff); }

  update(time: number, race: Race | null, player: Ship | null, foundBoxes: string[]) {
    const tr = this.track;
    this.view.race = race; this.view.player = player;
    // gates: highlight the next gate for the player
    if (player) {
      const worth = race && !player.finished ? (race.ringMul(player) - 1) / (RING_BOOST.last - 1) : 0;
      this.ringWorth += (worth - this.ringWorth) * (1 - Math.exp(-5 * Math.min(0.1, Math.max(0, time - this.ringAt)))); this.ringAt = time;
      this.gateMats.forEach((m, i) => {
        const f = this.lastGateFlash.get(i);
        if (f !== undefined && time - f < 0.35) return;
        if (i === player.nextGate) { const l = 0.65 + Math.sin(time * 10) * 0.15; m.color.setHSL(0.5, 1, l).lerp(_ringGold.setHSL(0.115, 1, l - 0.15), this.ringWorth); }
        else m.color.setHex(0x40e8ff);
      });
    }
    // obstacles near the camera move; far ones stay put (hidden by fog anyway)
    const centre = player ? player.progress + 250 : 0;
    for (const o of tr.obstaclesNear(centre, 900, this.near)) this.placeObstacle(o, race ? race.time : time, race ? race.smashed.has(o.id) : false);
    for (const m of this.obsMeshes) m.instanceMatrix.needsUpdate = true;
    if (race && player) this.updateDanger(race, player, time);
    this.updateBoards(time);
    // salvage pods spin; hide the ones the player already took this lap
    const lap = player?.lap ?? 0;
    const P = tr.pickups;
    let i = 0;
    for (const p of P) {
      if (p.kind !== 'salvage') continue;
      const taken = player?.collected.has(`${lap}:${p.id}`);
      tr.toWorld(p.s, p.x, p.y, _p);
      _q.setFromAxisAngle(_axis.set(0, 1, 0), time * 2 + p.id);
      this.salvage.setMatrixAt(i++, _m.compose(_p, _q, _s.setScalar(taken ? 0.0001 : 1 + Math.sin(time * 4 + p.id) * 0.12)));
    }
    this.salvage.instanceMatrix.needsUpdate = true;
    for (const b of this.boxes) {
      b.mesh.visible = !foundBoxes.includes(b.tag) && !(player?.blackBoxes.includes(b.tag));
      b.mesh.rotation.y = time; (b.mesh.children[1] as THREE.Sprite).material.opacity = Math.sin(time * 6) > 0 ? 1 : 0.2;
    }
    this.updateBeams(race ? race.time : time);
    if (this.animators.length) {
      const t = race ? race.time : time, dt = Math.min(0.1, Math.max(0, t - this.animT)); this.animT = t;
      this.slamFrom.s = player ? player.progress : 0;
      for (const a of this.animators) a(t, dt);
    }
    for (const f of this.flashers) {
      const u = ((time + f.phase) % f.period) / f.dur;
      f.sp.material.opacity = u < 1 ? f.peak * comfort.flash * (1 - u) * flicker(u) : 0;
      f.sp.scale.setScalar(f.size * (0.7 + Math.min(1, u) * 0.5));
    }
    this.updateFinish(time, race, player);
    if (this.cometDrift) (this.cometDrift.material as THREE.PointsMaterial).opacity = 0.65 + Math.sin(time * 5) * 0.25;
    if (this.reactor) { const k = 1 + Math.sin(time * 3) * 0.06; this.reactor.scale.setScalar(k); this.reactorGlow.material.opacity = 0.7 + Math.sin(time * 3) * 0.25; }
    // ghost line (K-7's passive): the ideal path through the upcoming gate centres
    if (player && player.st.perk === 'ghostLine' && !player.finished) {
      this.ghost.visible = true;
      const arr = (this.ghost.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const G = tr.gates;
      for (let k = 0; k < 160; k++) {
        const s = player.progress + 30 + k * 9, w = tr.wrap(s);
        let gi = G.findIndex(g => g.s > w); if (gi < 0) gi = 0;
        const g1 = G[gi], g0 = G[(gi - 1 + G.length) % G.length];
        const span = tr.delta(g0.s, g1.s), f = span > 0 ? Math.min(1, Math.max(0, tr.delta(g0.s, w) / span)) : 0;
        const e = f * f * (3 - 2 * f);
        tr.toWorld(s, g0.cx + (g1.cx - g0.cx) * e, g0.cy + (g1.cy - g0.cy) * e, _p);
        arr.set([_p.x, _p.y, _p.z], k * 3);
      }
      this.ghost.geometry.attributes.position.needsUpdate = true;
      (this.ghost.material as THREE.PointsMaterial).opacity = 0.55 + Math.sin(time * 4) * 0.15;
    } else this.ghost.visible = false;
  }

  private updateFinish(time: number, race: Race | null, player: Ship | null) {
    const f = this.finishFx, dt = Math.min(0.1, Math.max(0, time - f.lastTime)); f.lastTime = time;
    const L = this.track.length;
    const finalLap = !!(race && player && !player.finished && player.lap === race.laps - 1 && race.phase !== 'countdown');
    const done = !!player?.finished;
    // crossing the line (start, each lap, the finish): flash the curtain
    if (player) {
      if (Number.isFinite(f.lastProgress) && Math.floor(f.lastProgress / L) !== Math.floor(player.progress / L)) f.flash = comfort.flash;
      f.lastProgress = player.progress;
    } else f.lastProgress = NaN;
    f.flash = Math.max(0, f.flash - dt * 1.4);
    // the curtain fades out right around the line so it never fills the screen as the camera passes through it
    const near = player ? Math.abs(this.track.delta(0, this.track.wrap(player.progress))) : 999;
    const fade = Math.min(1, Math.max(0, (near - 25) / 90));
    const curtain = f.curtain!.material as THREE.MeshBasicMaterial;
    curtain.opacity = (0.07 + (finalLap ? 0.09 + Math.sin(time * 7) * 0.05 : 0)) * fade;
    curtain.color.setHex(finalLap || done ? 0xffe9a8 : 0xffffff);
    f.halo!.opacity = Math.min(1, 0.55 + (finalLap ? 0.3 + Math.sin(time * 7) * 0.15 : 0) + f.flash);
    f.halo!.color.setHex(f.flash > 0.05 ? 0xffffff : 0xffd04a);
    const banner = f.banner!.material as THREE.MeshBasicMaterial, tex = f.textures[finalLap || done ? 1 : 0];
    if (banner.map !== tex) { banner.map = tex; banner.needsUpdate = true; }
    banner.opacity = finalLap ? 0.75 + Math.sin(time * 7) * 0.25 : 0.9;
    const rate = finalLap ? 9 : 3;
    f.strobes.forEach((sp, k) => {
      const on = Math.sin(time * rate + k * Math.PI / 2) > 0.2;
      sp.material.opacity = on ? 1 : 0.25; sp.scale.setScalar((finalLap ? 34 : 24) * (on ? 1 : 0.7) * (1 + f.flash * 0.8));
    });
  }

  /** Free everything this world built (the shared glow texture and environment map are kept). */
  dispose() {
    const shown = (this.finishFx.banner?.material as THREE.MeshBasicMaterial | undefined)?.map;
    for (const t of this.finishFx.textures) if (t !== shown) t.dispose();
    disposeTree(this.group, [this.glowTex, this.env]);
  }
}
