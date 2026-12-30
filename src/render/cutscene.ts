import * as THREE from 'three';
import type { Ambience } from '../core/audio';
import { Blasts, Bolts, FACTIONS, Particles } from './battle';
import { buildCapital, buildFlagBridgePiece, familyMaterials, type BuiltCapital, type FlagBridge } from './capitalRegistry';
import { battleLines } from './capitalScene';
import { EYE_AT } from './choir';
import { thraskFighter, wingFighter } from './fighters';
import { STRIPES, fragmentGeometry, type FragmentKind } from './fragments';
import { NebulaBanks, nebulaTextures } from './nebulaBanks';
import { buildShip, type ShipModel } from './shipMesh';
import { buildEscapePod, type EscapePod } from './escapePod';
import { buildThraskTorpedo, type Torpedo } from './torpedo';
import { Breakup, FACE_MID as BOW_FACE } from './breakup';
import { CORE_DIR } from './sky';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import type { Look } from './film';

/**
 * The campaign opener: the Battle of Lyra's Veil, twelve years ago, in about 77 seconds, shot by shot. The shots are
 * long and the camera moves slowly, so each line of the story can be read while the scene it tells plays out.
 *  1. 0-7.2     the nebula: looking up into the gas, the camera tilts down and drifts in on both fleets across the gap
 *  2. 7.2-16    under the Dauntless's prow and up along her flank: her name, her island, the wing's flights beyond
 *  3. 16-23.2   from close beside an interceptor, pulling back through the wing: the Thrask line across the gap, amber
 *               and broad; the wing turns as one, then fires
 *  4. 23.2-29.6 scale: a flight skims the Dauntless's deck past her hangars and island; a blast at the island's base
 *               tears the flag bridge off, and it drifts away
 *  5. 29.6-32.8 wide between the lines as it all erupts, the camera circling slowly
 *  6. 32.8-42.2 STARBREAK-2: alongside Nyla Vos, then behind her; she is hit and ejects; the camera stays with the pod
 *               as the interceptor, K-7 still aboard, tumbles away below
 *  7. 42.2-50.0 the Thrask torpedo, then wide as the Dauntless breaks in two: her air blows out of both broken ends
 *               in white plumes, and hull, cargo and crew go out with it (breakup.ts)
 *  8. 50.0-54.0 pushing in on the bow half's broken end: open decks burning, red strobes, the air still roaring out,
 *               crates, lockers, seats and her crew tumbling out toward the camera, one of them past the lens
 *  9. 54.0-58.2 close: one of her crew adrift in a pressure suit, turning slowly, its beacon still blinking, a snapped
 *               tether trailing; the burning bow behind ("Neither came back for its dead")
 * 10. 58.2-61.6 pulling back from the body: her dead and her cargo strewn across the dark between the burning halves
 * 11. 61.6-76.6 a dip to black, and the same wreck today: cold, claim beacons blinking; the salvage racers dive past
 *               for it, a chase along her flank, and a slow pull away
 * The battle's own motion (the lines' drift, the dogfight's, the halves parting) runs on `battleClock`: the original
 * 36-second pacing it was laid out on, stretched to the longer shots.
 * The ships come from the capital-ship registry (battleLines lays both lines out from the same seed that Circuit 10 and
 * the ending lay their dead fleets out from). Captions and the letterbox are DOM (see ui/cutsceneUi.ts); this class
 * owns the 3D scene and camera.
 */

export { CUTSCENE_CAPTIONS, CUTSCENE_LENGTH, type Caption } from '../data/cutsceneScript';
import { CUTSCENE_LENGTH } from '../data/cutsceneScript';
import { comfort } from './comfort';

/** where each shot starts (see the list above) */
const S_DAUNT = 7.2, S_WING = 16.0, S_SCALE = 23.2, S_ERUPT = 29.6, S_NYLA = 32.8, S_BOW = 50.0, S_DEAD = 54.0, S_PULL = 58.2;
/** the wing turns onto the Thrask line together, then every interceptor fires at once */
const T_TURN = 19.6, T_VOLLEY = 21.2;
/** STARBREAK-2 is hit, then the pod fires; she flies into shot from NYLA_T0 */
const T_HIT = 37.4, T_EJECT = 38.2, NYLA_T0 = 32.0;
/** the Dauntless breaks in two */
const T_BREAK = 46.2;

/** a shock front seen face on: clear inside, a bright soft band near the rim, gone at the edge */
function softRing(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d')!, g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, a] of [[0, 0], [0.5, 0], [0.8, 0.07], [0.93, 0.26], [0.968, 0.8], [0.982, 0.3], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** the Thrask torpedo (the bomb) launches here and detonates against the Dauntless at T_BREAK */
const T_TORP = 42.2;
/** the camera rides with the torpedo until here (the narration is silent while it flies), then cuts wide for the hit */
const T_TORP_SHOT = 45.2;
/** the flag bridge is torn off the Dauntless's island: the war's first minute (what did it is not shown) */
const T_TEAR = 25.4;
/** the cut to the present day, under a dip to black; today's chase along her flank, and the pull away */
const T_NOW = 61.6, N_CHASE = 67.6, N_WIDE = 71.4;
/**
 * The battle's clock: the original 36-second cut's time at this scene's time `t`. The fleets' drift, the dogfight's,
 * the wing's advance and the halves parting were laid out on it; on the longer shots they keep the same places at
 * every beat (the volley, the bridge, the hit, the torpedo, the break, today), only slower between them.
 */
const BEATS: [number, number][] = [[0, 0], [T_TURN, 7.6], [T_VOLLEY, 8.8], [T_TEAR, 10.9], [T_HIT, 16.3], [T_TORP, 19.7], [T_BREAK, 22.2], [T_NOW, 28.6]];
export function battleClock(t: number) {
  for (let i = 1; i < BEATS.length; i++) if (t <= BEATS[i][0]) { const [a, oa] = BEATS[i - 1], [b, ob] = BEATS[i]; return oa + (t - a) * (ob - oa) / (b - a); }
  const [a, oa] = BEATS[BEATS.length - 1]; return oa + (t - a);
}
/** the flag bridge's seat on the island, in the Dauntless's own space (see capitalCoalition: the island's top) */
const ISLAND = new THREE.Vector3(-440, 189.4, -120.6);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _r = new THREE.Quaternion(), _r2 = new THREE.Quaternion();
const _s = new THREE.Vector3(), _e = new THREE.Euler(), _t = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** a slow camera move's ease: gentler at both ends than `smooth` */
const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return 0.5 - 0.5 * Math.cos(Math.PI * k); };
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, k: number, out: THREE.Vector3) => out.copy(a).lerp(b, k);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** shot 8, in the bow half's own frame (her broken end at x = 0, her hull along +x): the camera's push, and its aim */
const BOW_A = V(-200, 60, 200), BOW_B = V(-112, 34, 112), BOW_LOOK = V(0, 6, 36);
const bowCam = (t: number, out: THREE.Vector3) => lerpV(BOW_A, BOW_B, ease((t - S_BOW) / (S_DEAD - S_BOW)), out);
/** the fire in the bow's broken end, as a light (the bomb's light, once the bomb's flash is gone) */
const FIRE_LIGHT = 300;

/** What the app needs from a cut-scene: its scene and camera, a clock, and hooks for sound and the flash. */
export interface CutscenePlayer {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** seconds, for the caption timing and the fades */
  readonly length: number;
  readonly time: number;
  readonly done: boolean;
  /** an explosion: 0..1 loudness; `big` also flashes the screen (`flash`: how white, 0..1; 0.95 by default) */
  onBlast: ((volume: number, big: boolean, flash?: number) => void) | null;
  /** the bloom's strength for this scene (the view's own by default) */
  readonly bloom?: number;
  /** a heavy machine slamming (0..1 loudness) */
  onClang?: ((volume: number) => void) | null;
  /** the room the scene is in, for its ambient bed (space by default); engines tagged `userData.engine` are heard as they pass */
  readonly ambience?: Ambience;
  /** the Veil Heart's sounds: Node 0's note, K-7's note, a pulse, the great pulse */
  onNote?: ((sound: 'node' | 'k7' | 'pulse' | 'great') => void) | null;
  /** a dip to black mid-scene (0..1), for a cut between times; none by default */
  dip?(t: number): number;
  /** how its picture is graded (render/film.ts); by default from the room it is in */
  readonly look?: Look;
  /** seconds a cut takes to fade into the next picture at this moment; 0 (a straight cut) by default */
  soft?(t: number): number;
  /** the distance in focus, when it isn't what is in the middle of the frame */
  readonly focus?: number;
  update(dt: number, viewH: number): void;
  dispose(): void;
}

interface Capital { group: THREE.Object3D; faction: number; len: number; turrets: THREE.Vector3[]; next: number; salvo: number; lights: BuiltCapital['lights'] }
/** a point-defence turret that throws up flak: position local to `obj` */
interface FlakSource { obj: THREE.Object3D; p: THREE.Vector3; faction: number }
interface Missile { p0: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3; k: number; dur: number; cut: number; faction: number }
/**
 * A fighter. The Coalition's are the 7th Fleet's interceptor wing, thirteen flights of three: a wingman (`lead` >= 0)
 * holds `off` in its leader's frame, so a flight turns, banks and dives as one. The Thrask fly singly.
 */
interface Craft {
  faction: 0 | 1; slot: THREE.Vector3; c: THREE.Vector3; r: THREE.Vector3; w: THREE.Vector3; ph: THREE.Vector3; next: number;
  pos: THREE.Vector3; prev: THREE.Vector3; q: THREE.Quaternion; roll: number; yaw: number; lead: number; off: THREE.Vector3;
  /** a flight on a set course after the volley (the one that skims the Dauntless in the scale shot) */
  path?: { from: THREE.Vector3; dir: THREE.Vector3; speed: number; t0: number };
}
/** a piece of hull thrown off the Dauntless (instanced, one mesh per look) */
interface Piece { look: number; p: THREE.Vector3; v: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; s: number }
/** a salvage racer today, on a path of waypoints */
interface Racer { m: ShipModel; pts: THREE.Vector3[]; t0: number; speed: number; pos: THREE.Vector3; dir: THREE.Vector3 }

/** the interceptor wing's flights, row by row (x along the line, rows stepping towards the Thrask) */
const WING_ROWS = [[-660, -220, 220, 660], [-440, 0, 440], [-660, -220, 220], [-440, 0, 440]];
/** the flight the camera rides with in shot 3, and the one that skims the Dauntless in shot 4 */
const CAM_FLIGHT = 1, SCALE_FLIGHT = 0;

export class Cutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly length = CUTSCENE_LENGTH;
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 30000);
  /** a lower bloom than the races': the glows stay tight */
  readonly bloom = 0.62;
  /** an explosion: 0..1 loudness by size and distance (sound, and the UI flash for the big one) */
  onBlast: ((volume: number, big: boolean, flash?: number) => void) | null = null;
  time = 0;
  private rand = rng(1207);
  private caps: Capital[] = [];
  /** registry hulls, for their damage effects (fires, venting, faltering engines) */
  private hulls: BuiltCapital[] = [];
  /** ships built damaged that look whole until they are hit (nothing has been fired when the scene opens) */
  private hits: { ship: BuiltCapital; len: number; at: number; done: boolean }[] = [];
  private bolts: Bolts[]; private small: Bolts[];
  private blasts: Blasts; private smoke: Particles; private fire: Particles;
  private crafts: Craft[] = [];
  private craftMeshes: THREE.InstancedMesh[];
  /** the fighters' lit details (navigation lights, engine throats, the Thrask visor), on the same instances */
  private craftGlows: THREE.InstancedMesh[];
  /** engine glows per faction, and the wing's cyan targeting eyes */
  private engines: THREE.Points[]; private eyes: THREE.Points;
  private bow: THREE.Group; private stern: THREE.Group; private dauntless = new THREE.Group();
  private daunt: BuiltCapital[];
  private debris: THREE.InstancedMesh[]; private pieces: Piece[] = []; private perLook: number;
  private nyla: ShipModel; private pod: EscapePod;
  /** what her broken ends throw out: her air, cargo and crew (breakup.ts) */
  private breakup: Breakup;
  private nylaPos = new THREE.Vector3(); private podPos = new THREE.Vector3();
  private shake = 0; private broke = false; private hit = false;
  private fx = { nextChain: T_BREAK - 2, smokeT: 0, flakT: 0, bridgeT: 0 };
  private low: boolean;
  private flak: Particles; private flakSrc: FlakSource[] = []; private missiles: Missile[] = [];
  /** the bomb: a Thrask heavy torpedo, then a nuclear flash, a plasma bubble and two shockwave rings */
  private torp = { p0: new THREE.Vector3(), p1: new THREE.Vector3(), p2: new THREE.Vector3(), pos: new THREE.Vector3(), launched: false };
  private torpedo: Torpedo; private torpDir = new THREE.Vector3(1, 0, 0);
  /** which side of the torpedo its shot rides on (picked at launch to stay clear of every ship) */
  private torpCam = { side: 1, up: 1 };
  private nuke: { core: THREE.Sprite; bubble: THREE.Sprite; ring: THREE.Mesh; wave: THREE.Mesh; light: THREE.PointLight };
  /** the flag bridge: on the island until T_TEAR, then adrift, up and away */
  private bridge: FlagBridge; private torn = false; private bridgeV = V(12, 24, 34); private bridgeKick = V(10, 95, 45); private bridgeSpin = V(0.05, 0.11, 0.08);
  private banks: NebulaBanks;
  /** today: the wreck as the salvagers found it, with claim beacons on it, and the racers */
  private now = false;
  private wreck!: { bow: BuiltCapital; stern: BuiltCapital; beacons: { sp: THREE.Sprite; ph: number }[] };
  private quality: 'low' | 'medium' | 'high';
  private racers: Racer[] = [];
  private nowCam = { a: V(0, 0, 0), look: V(0, 0, 0), chase: V(0, 0, 0), chaseLook: V(0, 0, 0) };
  private lights: { key: THREE.DirectionalLight; hemi: THREE.HemisphereLight };

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand; this.low = low;
    this.scene.background = sky; this.scene.environment = null;
    // a thin violet haze: the far line sits back in the nebula without the near hulls going flat
    this.scene.fog = new THREE.FogExp2(0x24102f, 0.00006);
    const hemi = new THREE.HemisphereLight(0xffa8e0, 0x1a0830, 1.1); this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffd0f0, 2.2); key.position.copy(CORE_DIR).multiplyScalar(1000); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x60e8ff, 1.1); rim.position.set(-CORE_DIR.x, -0.3, -CORE_DIR.z).multiplyScalar(1000); this.scene.add(rim);
    this.lights = { key, hemi };
    this.bolts = FACTIONS.map(f => new Bolts(low ? 90 : 200, f.laser));
    this.small = FACTIONS.map(f => new Bolts(low ? 90 : 180, f.laser));
    this.blasts = new Blasts(glow, low ? 60 : 120);
    // (capped on screen: a burst beside the camera is a sharp pop, not a blur over half the frame)
    this.smoke = new Particles(low ? 1500 : 3500, glow, false, 3.5).maxScreen(0.3);
    this.fire = new Particles(low ? 600 : 1400, glow, true, -0.4).maxScreen(0.12);
    this.flak = new Particles(low ? 700 : 1800, glow, true, 0.8).maxScreen(0.07);
    for (const b of [...this.bolts, ...this.small]) this.scene.add(b.mesh);
    this.scene.add(this.blasts.group, this.smoke.points, this.fire.points, this.flak.points);
    // two battle lines, broadside to broadside, both steaming along +X (ships from the capital-ship registry);
    // the Unbroken Oath, Admiral Tuvak's flagship, holds the centre of the Hegemony line
    const fam = [familyMaterials('coalition'), familyMaterials('thrask')];
    // a duller finish than the races' hulls: the key light comes in low along the lines, and glossy decks flared white
    for (const f of fam) for (const m of Object.values(f.mats)) if (m instanceof THREE.MeshStandardMaterial) m.roughness = Math.max(m.roughness, 0.6);
    // a ship at each end of both lines is hit early (built damaged, its damage hidden until the hit)
    const lines = battleLines(rand, (id, len, f, i) => buildCapital(id, { glow, rand, quality, length: len, materials: fam[f], state: (f === 0 && i === 0) || (f === 1 && i === 4) ? 'damaged' : 'intact' }));
    for (const { ship, faction: f, len, next, salvo } of lines) {
      this.hulls.push(ship); this.scene.add(ship.group);
      this.caps.push({ group: ship.group, faction: f, len, turrets: ship.turrets, next, salvo, lights: ship.lights });
      for (const p of ship.pd) this.flakSrc.push({ obj: ship.group, p, faction: f });
      if (ship.state === 'damaged') { ship.showDamage(false); this.hits.push({ ship, len, at: T_VOLLEY + (f ? 1.3 : 2.6), done: false }); }
    }
    // CSV Dauntless: built as two halves that meet at x = 0; the burning cut faces stay hidden inside her until she breaks.
    // Her damage shows from the moment her flag bridge is torn away; she is burning when the torpedo comes.
    const half = (h: 'bow' | 'stern') => buildCapital('coalition.dauntless', { glow, rand, quality, state: 'damaged', half: h, materials: fam[0] });
    const bow = half('bow'), stern = half('stern');
    this.daunt = [bow, stern];
    for (const h of this.daunt) h.showDamage(false);
    this.hulls.push(bow, stern);
    this.bow = bow.group; this.stern = stern.group;
    for (const h of [bow, stern]) for (const p of h.pd) this.flakSrc.push({ obj: h.group, p, faction: 0 });
    this.dauntless.add(this.bow, this.stern); this.dauntless.position.set(0, -60, -1050); this.scene.add(this.dauntless);
    this.caps.push({ group: this.dauntless, faction: 0, len: 2200, turrets: [...bow.turrets, ...stern.turrets], next: 0.5, salvo: 99, lights: [...bow.lights, ...stern.lights] });
    // her flag bridge, whole and lit, on the island's torn base (which it hides until it goes)
    this.bridge = buildFlagBridgePiece({ glow, quality, state: 'intact', materials: fam[0] });
    this.bridge.group.position.copy(ISLAND); this.stern.add(this.bridge.group);
    this.caps.push({ group: this.bridge.group, faction: 0, len: 0, turrets: [], next: 99, salvo: 99, lights: this.bridge.lights });
    // the bomb
    this.torpedo = buildThraskTorpedo(fam[1].mats, glow);
    this.torpedo.group.visible = false; this.scene.add(this.torpedo.group);
    const add = (o: THREE.Object3D) => { o.visible = false; this.scene.add(o); return o; };
    const glowMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.nuke = {
      core: add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))) as THREE.Sprite,
      // the fireball and the shock front as soft glows (a lit sphere and a flat band read as discs pasted on the shot)
      bubble: add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0e0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))) as THREE.Sprite,
      ring: add(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 160), glowMat(0xa8e4ff))) as THREE.Mesh,
      wave: add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), Object.assign(glowMat(0xffe2c4), { map: softRing() }))) as THREE.Mesh,
      light: new THREE.PointLight(0xfff2e0, 0, 9000, 1.2),
    };
    this.nuke.ring.rotation.set(-Math.PI / 2 + 0.28, 0, 0.12);
    this.scene.add(this.nuke.light);
    // fighters: the interceptor wing in its flights in front of the Coalition line; the Thrask fighters in front of theirs
    this.buildCrafts(low);
    // (painted in vertex colours: hull, panels, markings, glass and gunmetal; their lights on a second, additive mesh)
    const fighters = [wingFighter(), thraskFighter()];
    const counts = [0, 1].map(f => this.crafts.filter(c => c.faction === f).length);
    const instanced = (g: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.scene.add(m); return m;
    };
    this.craftMeshes = fighters.map((g, f) => instanced(g.body, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: FACTIONS[f].accent, emissiveIntensity: 0.05, metalness: 0.4, roughness: 0.56, flatShading: true }), counts[f]));
    this.craftGlows = fighters.map((g, f) => instanced(g.glow, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), counts[f]));
    const points = (n: number, color: number, size: number) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ map: glow, color, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      p.frustumCulled = false; this.scene.add(p); return p;
    };
    this.engines = [points(counts[0], 0x9fdcff, 9), points(counts[1] * 2, 0xffa050, 10)];
    this.eyes = points(counts[0], 0x4ef4ff, 4.5);
    // hull fragments thrown off when the bridge goes and when she breaks (sections, slabs, plates and frames)
    const debrisMat = fam[0].mats.panel.clone(); debrisMat.vertexColors = true;
    const looks: [FragmentKind, [number, number, number]][] = [['section', STRIPES.coalition], ['slab', STRIPES.plain], ['plate', STRIPES.coalition], ['frame', STRIPES.plain]];
    this.perLook = low ? 8 : 16;
    this.debris = looks.map(([k, stripe], i) => {
      const m = new THREE.InstancedMesh(fragmentGeometry(k, stripe, 31 + i), debrisMat, this.perLook);
      m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); return m;
    });
    // her broken ends: the air, sparks and strobes, the cargo and the crew they throw out (its own random stream)
    this.breakup = new Breakup(this.scene, this.bow, this.stern, glow, quality, T_BREAK, fam[0].mats.burn);
    // two of her crew thrown out early and fast, past shot 8's camera as it pushes in
    // (and three more further off, crossing the frame)
    for (const [i, delay, at, dist, sx, sy] of [[0, 0.5, 51.5, 16, 4, 1.5], [3, 1.3, 53.3, 12, -3.5, -1.2], [11, 0.9, 51.0, 42, -14, 6], [12, 1.6, 52.2, 55, 18, -5], [13, 2.2, 53.0, 34, -9, -7]] as const) {
      const c = bowCam(at, V(0, 0, 0)), f = BOW_LOOK.clone().sub(c).normalize(), side = new THREE.Vector3().crossVectors(f, UP).normalize();
      this.breakup.aim(i, delay, at, c.addScaledVector(f, dist).addScaledVector(side, sx).addScaledVector(UP, sy));
    }
    // and some of the rest strewn round the one the close-up finds, for the pull back from it
    this.breakup.gather(59.6, low ? 3 : 7, 4);
    // STARBREAK-2 (Nyla's interceptor, K-7 aboard) and her escape pod
    this.nyla = buildShip('phantom', glow, env); this.scene.add(this.nyla.group);
    this.pod = buildEscapePod(glow, env); this.pod.group.visible = false; this.scene.add(this.pod.group);
    // the nebula in depth: banks of gas and dust round the battle, a few hung in the opening shot's foreground
    this.banks = new NebulaBanks({ count: low ? 12 : quality === 'medium' ? 22 : 30, center: V(0, 0, 0), radius: [6500, 12500], spreadY: 2800, size: [3800, 8000], seed: 1207,
      gas: [0xb04ca8, 0x8a3cc0, 0xd05890, 0x5a3cb0], dust: 0x0e0510, dustShare: 0.3, opacity: [0.14, 0.27],
      extra: [
        { p: V(-2985, 1353, -5155), size: 1000, color: 0xa04898, opacity: 0.22 },
        { p: V(-3443, 338, -3517), size: 1600, color: 0x0e0510, opacity: 0.42, dust: true },
        { p: V(-1500, 1900, -2600), size: 2200, color: 0x7a40b8, opacity: 0.1 },
        { p: V(2600, -900, 4300), size: 3400, color: 0x0e0510, opacity: 0.45, dust: true },
        { p: V(-200, 1400, 3600), size: 3000, color: 0xc0509c, opacity: 0.18 },
      ] });
    this.scene.add(this.banks.group);
    this.quality = quality;
    this.camera.position.set(-5200, 1700, -7000); this.camera.lookAt(0, 0, 0);
  }


  /**
   * Today's set: the same two halves, wrecked (the same seed: as Circuit 10 and the Belt find them), claim beacons and
   * the racers. Built under the dip to black, where the pause it takes cannot be seen, not with the battle.
   */
  private buildToday() {
    const { glow, env, quality, rand } = this, low = quality === 'low';
    const wfam = familyMaterials('coalition', 'wrecked');
    const wreck = (h: 'bow' | 'stern') => { const w = buildCapital('coalition.dauntless', { glow, rand, quality, state: 'wrecked', half: h, materials: wfam, fragments: !low }); w.group.visible = false; this.scene.add(w.group); return w; };
    this.wreck = { bow: wreck('bow'), stern: wreck('stern'), beacons: [] };
    // Belt claim beacons blinking on her (first ship to the wreck owns it)
    const claim = (g: THREE.Group, p: THREE.Vector3, ph: number) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      sp.position.copy(p); sp.scale.setScalar(26); g.add(sp); this.wreck.beacons.push({ sp, ph });
    };
    [V(60, 124, 150), V(480, 128, -140), V(900, 92, 120), V(40, -40, -110)].forEach((p, i) => claim(this.wreck.bow.group, p, i * 1.7));
    [V(-70, 128, -140), V(-600, 126, 150), V(-1000, 64, -60)].forEach((p, i) => claim(this.wreck.stern.group, p, 0.8 + i * 2.3));
    // the racers: Scrap Comets in their crews' colours and a Hauler
    const field: [Parameters<typeof buildShip>[0], string][] = [['scrap', '#d8692a'], ['scrap', '#2fa89c'], ['hauler', '#c8a83a'], ['scrap', '#9a4ad8']];
    for (const [kind, livery] of field) {
      const m = buildShip(kind, glow, env, livery); m.group.visible = false; m.group.userData.engine = { kind: 'small', ref: 40 }; this.scene.add(m.group);
      this.racers.push({ m, pts: [], t0: 0, speed: 0, pos: V(0, 0, 0), dir: V(1, 0, 0) });
    }
  }

  get done() { return this.time >= CUTSCENE_LENGTH; }

  /** the dip to black round the cut to the present day (the narration's next line reads over it, as a title card) */
  dip(t: number) { const d0 = T_NOW - 0.55; return t < d0 ? 0 : t < T_NOW ? smooth((t - d0) / 0.4) : 1 - smooth((t - T_NOW - 0.2) / 0.8); }

  /** the interceptor wing in thirteen flights of three, and the Thrask fighters */
  private buildCrafts(low: boolean) {
    const rand = this.rand;
    const orbit = (): Pick<Craft, 'c' | 'r' | 'w' | 'ph'> => ({ c: V((rand() - 0.5) * 3000, (rand() - 0.3) * 600, (rand() - 0.5) * 1400), r: V(250 + rand() * 450, 80 + rand() * 160, 150 + rand() * 350),
      w: V(0.25 + rand() * 0.35, 0.3 + rand() * 0.4, 0.25 + rand() * 0.35), ph: V(rand() * 6, rand() * 6, rand() * 6) });
    const craft = (faction: 0 | 1, slot: THREE.Vector3, lead = -1, off = V(0, 0, 0)): Craft =>
      ({ faction, slot, ...orbit(), next: rand() * 2, pos: slot.clone(), prev: slot.clone(), q: new THREE.Quaternion(), roll: 0, yaw: Math.PI / 2, lead, off });
    let flight = 0;
    WING_ROWS.forEach((row, r) => row.forEach((x, j) => {
      const lead = this.crafts.length, slot = V(x - 300, 120 + r * 30 + (j % 2) * 18, -640 + r * 200);
      const c = craft(0, slot);
      if (flight === SCALE_FLIGHT) c.path = { from: V(-1700, 205, -800), dir: V(1400, -55, -160).normalize(), speed: 620, t0: S_SCALE };
      this.crafts.push(c);
      for (const s of [-1, 1]) this.crafts.push(craft(0, slot.clone(), lead, V(s * 26, -4, -30)));
      flight++;
    }));
    for (let i = 0, per = low ? 10 : 18; i < per; i++) {
      const row = Math.floor(i / 6), col = i % 6;
      this.crafts.push(craft(1, V(-1500 + col * 260 + row * 90, 80 + row * 70, 1050 - row * 60)));
    }
  }

  /** Battle intensity over time: silent standoff, the volley, all-out battle, then dying away. */
  private intensity(t: number) { const end = T_BREAK + 3.8; return this.now || t < T_VOLLEY ? 0 : t < T_VOLLEY + 1.2 ? 0.3 : t < end ? 1 : Math.max(0, 1 - (t - end) / 3); }

  /** a formation slot's place at `t`: steaming with the line, the wing closing on the Thrask once it has turned */
  private formation(slot: THREE.Vector3, t: number, wing: boolean, out: THREE.Vector3) {
    const bt = battleClock(t);
    out.copy(slot); out.x += bt * 40; if (wing) out.z += 60 * Math.max(0, bt - 7.9);
    return out;
  }

  private hullPoint(c: Capital, out: THREE.Vector3) {
    return out.set((this.rand() - 0.5) * c.len * 0.8, (this.rand() - 0.5) * c.len * 0.06, (this.rand() - 0.5) * c.len * 0.1).applyMatrix4(c.group.matrixWorld);
  }

  private blast(p: THREE.Vector3, size: number) {
    this.blasts.boom(p, size);
    for (let i = 0; i < 3; i++) this.smoke.emit(_w.copy(p).add(_a.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(size * 0.4)), Math.min(size * 0.6, 110), SMOKE, this.time, 3 + this.rand() * 2);
    const d = p.distanceTo(this.camera.position);
    if (d < 1500) this.shake = Math.min(0.9, this.shake + (1 - d / 1500) * size / 400);
    this.onBlast?.(Math.min(1, size / 180) * Math.max(0, 1 - d / 6000), size > 400, 0.45);
  }

  /** hull fragments thrown from `at`: `n` of them, outward at `speed` (a range), `size` (a range), biased up by `up` */
  private throwPieces(at: THREE.Vector3, n: number, speed: [number, number], size: [number, number], up = 0) {
    const rand = this.rand;
    for (let i = 0; i < n && this.pieces.length < this.perLook * 4; i++) {
      const dir = _a.set(rand() - 0.5, (rand() - 0.5) * 0.7 + up, rand() - 0.5).normalize();
      this.pieces.push({ look: this.pieces.length % 4, p: at.clone().addScaledVector(dir, 30), v: dir.clone().multiplyScalar(speed[0] + rand() * (speed[1] - speed[0])),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6), spin: V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.4), s: size[0] + rand() * (size[1] - size[0]) });
    }
  }

  update(dt: number, viewH: number) {
    const t0 = this.time, t = (this.time += dt), rand = this.rand, heat = this.intensity(t);
    if (!this.wreck && t >= T_NOW - 0.14) this.buildToday();
    if (!this.now && t >= T_NOW) this.goNow();
    if (this.now) { this.updateNow(t, dt); this.banks.update(this.camera); return; }
    // both battle lines drift along +X; once the guns fall silent they limp away for home (on the battle's clock)
    const bt = battleClock(t), bdt = bt - battleClock(t0), leave = bt > 25 ? Math.min(1, (bt - 25) / 3) * 260 : 0;
    for (const c of this.caps) { if (c.group !== this.dauntless && c.group !== this.bridge.group) c.group.position.x += bdt * (12 + leave); c.group.updateMatrixWorld(); }
    // running lights blink
    for (const c of this.caps) for (const l of c.lights) l.sp.material.opacity = Math.sin(t * l.rate * 6.283 + l.ph) > 0.55 ? 1 : 0.1;
    for (const h of this.hulls) h.update(t);
    // the first hits: a ship at each end of the lines
    for (const h of this.hits) if (!h.done && t >= h.at) {
      h.done = true; h.ship.showDamage(true);
      const c: Capital = { group: h.ship.group, faction: 0, len: h.len, turrets: [], next: 0, salvo: 0, lights: [] };
      for (let i = 0; i < 3; i++) this.blast(this.hullPoint(c, new THREE.Vector3()), 70 + rand() * 60);
    }
    // flak: point-defence turrets fill the gap between the lines with bursts (thicker while the torpedo is inbound)
    if (heat > 0) {
      this.fx.flakT += dt * (this.low ? 80 : 190) * heat * (t > T_TORP && t < T_BREAK ? 2.2 : 1);
      while (this.fx.flakT >= 1) { this.fx.flakT--; this.flakBurst(t); }
    }
    this.updateMissiles(t, dt, heat);
    this.updateTorpedo(t, t0);
    this.updateBridge(t, dt);
    // capital ships trade fire
    for (const c of this.caps) {
      if (heat <= 0 || !c.turrets.length || (c.group === this.dauntless && this.broke)) continue;
      if ((c.next -= dt * heat) > 0) continue;
      c.next = 0.35 + rand() * 0.7;
      const enemies = this.caps.filter(o => o.faction !== c.faction && o.len > 0); const e = enemies[Math.floor(rand() * enemies.length)];
      const from = c.turrets[Math.floor(rand() * c.turrets.length)].clone().applyMatrix4(c.group.matrixWorld);
      const to = this.hullPoint(e, new THREE.Vector3()), hit = rand() < 0.55;
      if (!hit) to.add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(500));
      this.bolts[c.faction].fire(from, to, 3000, 120 + rand() * 80, 4, hit ? 1 : 1.6, hit ? () => this.blast(to, 45 + rand() * 65) : undefined);
      this.blasts.flash(from, FACTIONS[c.faction].laser, 36, 0.15);
    }
    // the Dauntless takes a pounding, then breaks in two
    if (!this.broke && t > this.fx.nextChain && t < T_BREAK) {
      this.fx.nextChain = t + 0.12 + rand() * 0.2;
      this.blast(_v.set((rand() - 0.5) * 900, (rand() - 0.2) * 150, (rand() - 0.5) * 200).add(this.dauntless.position), 70 + rand() * 80);
    }
    if (!this.broke && t >= T_BREAK) {
      this.broke = true;
      const seam = this.dauntless.position;
      this.detonate(seam);
      this.blast(seam, 600); this.blasts.flash(seam, 0xffffff, 900, 0.35);
      for (let i = 0; i < 6; i++) this.blast(_v.set((rand() - 0.5) * 200, (rand() - 0.5) * 200, (rand() - 0.5) * 300).add(seam), 160 + rand() * 160);
      this.throwPieces(seam, this.perLook * 4, [60, 220], [14, 46]);
    }
    if (this.broke) {
      const k = bt - battleClock(T_BREAK); // the halves part on the battle's clock: today finds them where they came to rest
      this.bow.position.x = k * 55 + k * k * 4; this.bow.position.y = -k * 8; this.bow.rotation.z = k * 0.05; this.bow.rotation.x = k * 0.02;
      this.stern.position.x = -(k * 40 + k * k * 3); this.stern.position.y = k * 5; this.stern.rotation.z = k * 0.04; this.stern.rotation.x = -k * 0.015;
      this.dauntless.updateMatrixWorld(true);
      // fire and smoke pouring from both broken ends
      if ((this.fx.smokeT -= dt) <= 0) {
        this.fx.smokeT = 0.05;
        for (const half of [this.bow, this.stern]) {
          _v.set((half === this.bow ? 1 : -1) * (4 + rand() * 20), (rand() - 0.5) * 150, (rand() - 0.5) * 240).applyMatrix4(half.matrixWorld); // the broken ends meet at local x = 0
          this.smoke.emit(_v, 16 + rand() * 18, SMOKE, t, 2.5 + rand() * 2.5);
          if (rand() < 0.6) this.fire.emit(_v, 11 + rand() * 13, FIRE, t, 0.5 + rand() * 0.4);
        }
      }
    }
    this.updatePieces(dt);
    this.updateCrafts(t, t0, dt, heat);
    this.updateNyla(t, dt);
    for (const b of [...this.bolts, ...this.small]) b.update(dt);
    this.blasts.update(dt);
    this.updateNuke(t);
    this.smoke.update(t, viewH); this.fire.update(t, viewH); this.flak.update(t, viewH);
    this.updateCamera(t, dt);
    this.breakup.update(t, dt, viewH, this.camera);
    this.banks.update(this.camera);
  }

  private updatePieces(dt: number) {
    const counts = [0, 0, 0, 0];
    for (const c of this.pieces) {
      c.p.addScaledVector(c.v, dt); c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
      this.debris[c.look].setMatrixAt(counts[c.look]++, _m.compose(c.p, _q.setFromEuler(c.rot), _s.setScalar(c.s)));
    }
    this.debris.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
  }

  /**
   * The flag bridge: a blast at the island's base, in the thick of the first exchange, and the bridge lifts off whole,
   * trailing smoke, tumbling slowly away up and out. The Dauntless's damage shows from here. The story says the bridge
   * was torn off in the first minute and nothing more, so the shot shows it go and not what did it (no shot traced to
   * it from either line).
   */
  private updateBridge(t: number, dt: number) {
    const g = this.bridge.group;
    if (!this.torn && t >= T_TEAR) {
      this.torn = true;
      const at = g.getWorldPosition(new THREE.Vector3());
      this.scene.attach(g);
      this.blast(at, 120); this.blasts.flash(at, 0xffe0c0, 170, 0.3);
      for (let i = 0; i < 4; i++) this.blast(_v.set((this.rand() - 0.5) * 160, (this.rand() - 0.3) * 40, (this.rand() - 0.5) * 60).add(at), 40 + this.rand() * 40);
      this.throwPieces(at, 6, [40, 110], [8, 18], 0.8);
      for (const h of this.daunt) h.showDamage(true);
    }
    if (!this.torn) return;
    const k = t - T_TEAR;
    // blown up off its seat, slowing to a drift; tumbling hard at first
    const kick = Math.exp(-1.2 * k), spin = 1 + 3 * kick;
    g.position.addScaledVector(this.bridgeV, dt).addScaledVector(this.bridgeKick, kick * dt);
    g.rotation.x += this.bridgeSpin.x * spin * dt; g.rotation.y += this.bridgeSpin.y * spin * dt; g.rotation.z += this.bridgeSpin.z * spin * dt;
    // power going: its mast light dies within a second
    if (k > 0.8) for (const l of this.bridge.lights) l.sp.visible = false;
    // smoke trailing off the torn underside, fire for the first few seconds
    if ((this.fx.bridgeT -= dt) <= 0) {
      this.fx.bridgeT = 0.06;
      const rand = this.rand;
      g.localToWorld(_v.set((rand() - 0.5) * 160, -10 - rand() * 14, (rand() - 0.5) * 40));
      this.smoke.emit(_v, 14 + rand() * 12, SMOKE, t, 2.4 + rand() * 1.5);
      if (k < 5 && rand() < 0.7) this.fire.emit(_v, 7 + rand() * 7, FIRE, t, 0.35 + rand() * 0.3);
    }
  }

  /** one flak burst: a bright pop and a dark puff out in front of a point-defence turret, sometimes with its tracer */
  private flakBurst(t: number) {
    const rand = this.rand, src = this.flakSrc[Math.floor(rand() * this.flakSrc.length)];
    if (!src || (src.faction === 1 && rand() < 0.6)) return; // the Coalition line throws up most of the flak
    const from = src.p.clone().applyMatrix4(src.obj.matrixWorld), out = src.faction ? -1 : 1;
    const p = _w.set(from.x + (rand() - 0.5) * 600, from.y + (rand() - 0.2) * 450, from.z + out * (160 + rand() * 700));
    // point defence trying for the torpedo: the bursts lag behind it, never quite catching it
    if (this.torp.launched && rand() < 0.4) p.copy(this.torp.pos).addScaledVector(this.torpDir, -90 - rand() * 520).add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(90 + rand() * 260));
    this.flak.emit(p, 26 + rand() * 29, src.faction ? FLAK_RED : FLAK, t, 0.22 + rand() * 0.2);
    this.flak.emit(p, 10 + rand() * 6, FLAK_CORE, t, 0.1);
    this.smoke.emit(p, 10 + rand() * 8, FLAK_SMOKE, t, 1.3 + rand() * 1.1);
    if (rand() < 0.3) this.small[src.faction].fire(from, p.clone(), 2600, 12, 0.6, 1);
  }

  /** Thrask missile salvos on smoke trails; the flak screen kills some of them short of their target */
  private updateMissiles(t: number, dt: number, heat: number) {
    const rand = this.rand;
    if (heat > 0.5) for (const c of this.caps) {
      if (c.faction !== 1 || (c.salvo -= dt) > 0) continue;
      c.salvo = 2.2 + rand() * 2.5;
      const targets = this.caps.filter(o => o.faction === 0 && o.len > 0 && !(o.group === this.dauntless && this.broke));
      for (let i = 0, n = 3 + Math.floor(rand() * 3); i < n; i++) {
        const e = targets[Math.floor(rand() * targets.length)]; if (!e) break;
        const p0 = c.turrets[Math.floor(rand() * c.turrets.length)].clone().applyMatrix4(c.group.matrixWorld), p2 = this.hullPoint(e, new THREE.Vector3());
        const p1 = p0.clone().lerp(p2, 0.5).add(_a.set((rand() - 0.5) * 900, 250 + rand() * 500, (rand() - 0.5) * 400));
        this.missiles.push({ p0, p1, p2, k: -i * 0.06, dur: 1.8 + rand() * 0.9, cut: rand() < 0.4 ? 0.5 + rand() * 0.35 : 2, faction: 1 });
      }
    }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]; m.k += dt / m.dur;
      if (m.k < 0) continue;
      const k = Math.min(1, m.k), u = 1 - k;
      _v.set(0, 0, 0).addScaledVector(m.p0, u * u).addScaledVector(m.p1, 2 * u * k).addScaledVector(m.p2, k * k);
      this.smoke.emit(_v, 4 + rand() * 3, TRAIL, t, 1.4 + rand());
      this.fire.emit(_v, 5, FIRE, t, 0.08);
      if (m.k >= m.cut) { this.blasts.boom(_v.clone(), 30); this.flak.emit(_v, 22, FLAK, t, 0.25); this.missiles.splice(i, 1); }
      else if (m.k >= 1) { this.blast(m.p2, 50 + rand() * 50); this.missiles.splice(i, 1); }
    }
  }

  /** the bomb: a heavy torpedo off the Thrask flagship, arcing over the Dauntless and diving into its spine */
  private updateTorpedo(t: number, t0: number) {
    const T = this.torp, rand = this.rand;
    if (t0 < T_TORP && t >= T_TORP) {
      const flag = this.caps.filter(c => c.faction === 1).sort((a, b) => Math.abs(a.group.position.x) - Math.abs(b.group.position.x))[0];
      flag.group.localToWorld(T.p0.set(flag.len * 0.5, 0, 0));
      T.p2.copy(this.dauntless.position).add(_a.set(40, 60, 120));
      T.p1.copy(T.p0).lerp(T.p2, 0.45).add(_a.set(700, 1100, -300));
      T.launched = true; this.torpedo.group.visible = true; this.blasts.flash(T.p0, 0xffd8a0, 60, 0.3);
      this.pickTorpCam();
    }
    if (!T.launched) return;
    // along its curve, nose on the tangent, rolling slowly on its fins
    const d = this.torpDir;
    this.torpAt(Math.min(1, (t - T_TORP) / (T_BREAK - T_TORP)), T.pos, d);
    const g = this.torpedo.group, len = this.torpedo.length;
    g.position.copy(T.pos); g.quaternion.setFromUnitVectors(_v.set(1, 0, 0), d).multiply(_q.setFromAxisAngle(_v, (t - T_TORP) * 0.9));
    this.torpedo.update(t, T.pos.distanceTo(this.camera.position));
    // its smoke trail and engine fire, from the stern
    const stern = _w.copy(T.pos).addScaledVector(d, -0.55 * len);
    for (let i = 0; i < 3; i++) this.smoke.emit(_v.copy(stern).addScaledVector(d, -rand() * 40).add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(14)), 20 + rand() * 14, TRAIL, t, 2.8 + rand());
    this.fire.emit(stern, 9, TORP, t, 0.1);
    if (t >= T_BREAK) { T.launched = false; g.visible = false; }
  }

  /** the torpedo at fraction k of its flight (0 at launch, 1 at the hit): position and heading */
  private torpAt(k: number, pos: THREE.Vector3, dir: THREE.Vector3) {
    const T = this.torp, e = k * k * (0.4 + 0.6 * k), u = 1 - e;
    pos.set(0, 0, 0).addScaledVector(T.p0, u * u).addScaledVector(T.p1, 2 * u * e).addScaledVector(T.p2, e * e);
    dir.copy(T.p1).sub(T.p0).multiplyScalar(2 * u).addScaledVector(_t.copy(T.p2).sub(T.p1), 2 * e);
    if (dir.lengthSq() > 1e-6) dir.normalize(); else dir.set(1, 0, 0);
  }

  /**
   * The torpedo shot's camera: out ahead of it in the open space between the lines, to one side (side ±1) and above or
   * below (up), looking back at it with the Oath behind; as s goes 0 -> 1 the torpedo overtakes it into profile.
   */
  private torpCamAt(pos: THREE.Vector3, dir: THREE.Vector3, s: number, out: THREE.Vector3, side = this.torpCam.side, up = this.torpCam.up) {
    const len = this.torpedo.length;
    _t.crossVectors(dir, UP).normalize();
    return out.copy(pos).addScaledVector(dir, (1.9 - 2.3 * s) * len).addScaledVector(_t, side * (1.5 - 0.25 * s) * len).addScaledVector(UP, up * (0.5 - 0.15 * s) * len);
  }

  /**
   * The fleets are laid out at random, so a fixed camera can end up inside the next ship in the line. At launch, try
   * each side of the torpedo over the whole shot and keep the first that stays well clear of every hull (or the
   * clearest, if none does). Each hull is taken as a box round its length.
   */
  private pickTorpCam() {
    const p = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), l = new THREE.Vector3();
    let best = -Infinity;
    for (const [side, up] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 2.5], [-1, 2.5]]) {
      let clear = Infinity;
      for (let i = 0; i <= 10; i++) {
        const s = i / 10, t = T_TORP + s * (T_TORP_SHOT - T_TORP);
        this.torpAt((t - T_TORP) / (T_BREAK - T_TORP), p, d);
        this.torpCamAt(p, d, smooth(s), c, side, up);
        for (const cap of this.caps) {
          if (!cap.len) continue;
          cap.group.worldToLocal(l.copy(c));
          clear = Math.min(clear, Math.max(Math.abs(l.x) - cap.len * 0.56, Math.abs(l.y) - cap.len * 0.14, Math.abs(l.z) - cap.len * 0.15));
        }
      }
      const score = Math.min(clear, 150); // anything this clear will do: keep the earlier (preferred) framing
      if (score > best) { best = score; this.torpCam = { side, up }; }
    }
  }

  /** nuclear detonation against the Dauntless: a hard white core, a plasma bubble, shockwave rings, a light over the fleets */
  private detonate(at: THREE.Vector3) {
    const N = this.nuke;
    for (const o of [N.core, N.bubble, N.ring, N.wave]) { o.visible = true; o.position.copy(at); }
    N.light.position.copy(at).add(_a.set(0, 120, -200));
    this.shake = 0.9;
  }

  private updateNuke(t: number) {
    const N = this.nuke, k = t - T_BREAK;
    if (k > 4) { // the bomb gone, its light is the fire in the bow's broken end: the warm side of the close shots
      if (N.core.visible) { for (const o of [N.core, N.bubble, N.ring, N.wave]) o.visible = false; N.light.color.setHex(0xff7a38); N.light.distance = 1500; }
      this.bow.localToWorld(N.light.position.set(-90, 10, 60));
      N.light.intensity = FIRE_LIGHT * (0.82 + 0.1 * Math.sin(t * 13.7) + 0.08 * Math.sin(t * 29.3 + 1.3));
      return;
    }
    if (k < 0 || !N.core.visible) return;
    const fade = (x: number) => Math.max(0, Math.min(1, x));
    N.core.scale.setScalar(520 * fade(k / 0.12) + 120); N.core.material.opacity = Math.pow(fade(1 - k / 0.4), 1.5) * comfort.flash; // a hard flash, gone fast: no lingering white disc
    const rb = 60 + 700 * (1 - Math.exp(-k * 2.4));
    N.bubble.scale.setScalar(2.4 * rb);
    // a flat glow at the centre would be half hidden by the hull it is tearing through: bring the glows out toward the
    // lens by the fireball's radius (never past halfway to the camera), as the front of the fireball would be
    _a.subVectors(this.camera.position, N.ring.position); const toCam = _a.length();
    _a.multiplyScalar(Math.min(rb * 0.9, toCam * 0.5) / Math.max(1, toCam));
    N.bubble.position.copy(N.ring.position).add(_a); N.core.position.copy(N.ring.position).addScaledVector(_a, 0.6);
    N.bubble.material.opacity = 0.5 * Math.pow(fade(1 - k / 1.8), 1.8);
    N.bubble.material.color.setRGB(1, 0.92 - k * 0.2, 0.8 - k * 0.32);
    const rr = 80 + 4600 * (1 - Math.exp(-k * 1.05)); N.ring.scale.setScalar(rr);
    // gone before its band can sweep through the lens (seen edge on, close, it is a flat slab across the shot)
    (N.ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade(1 - k / 3.4) * fade((toCam - rr) / (0.3 * toCam));
    N.wave.quaternion.copy(this.camera.quaternion);
    N.wave.scale.setScalar(50 + 2800 * (1 - Math.exp(-k * 1.7)));
    (N.wave.material as THREE.MeshBasicMaterial).opacity = 0.5 * Math.pow(fade(1 - k / 1.4), 1.4);
    N.light.intensity = k < 0.08 ? (k / 0.08) * 6000 : 6000 * Math.exp(-(k - 0.08) * 2.6);
  }

  /**
   * The fighters. Before the volley both sides hold formation, steaming with their lines; the wing turns onto the
   * Thrask line as one at T_TURN and every interceptor fires at T_VOLLEY. Then a dogfight between the lines: each
   * leader on its own loops, its wingmen holding station on it; one flight skims the Dauntless's deck instead.
   */
  private updateCrafts(t: number, t0: number, dt: number, heat: number) {
    const rand = this.rand, mix = smooth((t - T_VOLLEY - 0.4) / 2.2), turn = smooth((t - T_TURN) / 1.3), bt = battleClock(t);
    const counts = [0, 0], eye = this.eyes.geometry.attributes.position as THREE.BufferAttribute;
    const eng = this.engines.map(p => p.geometry.attributes.position as THREE.BufferAttribute);
    const thraskFoes = this.crafts.filter(o => o.faction === 1), wingFoes = this.crafts.filter(o => o.faction === 0);
    for (const f of this.crafts) {
      f.prev.copy(f.pos);
      if (f.lead >= 0) { // a wingman: station on its leader
        const L = this.crafts[f.lead];
        f.q.copy(L.q); f.pos.copy(f.off).applyQuaternion(L.q).add(L.pos);
      } else {
        // formation: drifting with the line, the wing swinging onto the Thrask line together
        const wing = f.faction === 0, onPath = !!f.path && t >= f.path.t0;
        this.formation(f.slot, t, wing, _v);
        const pre = _r.setFromAxisAngle(UP, Math.PI / 2 - (wing ? turn * 1.2 : 0));
        if (onPath) f.pos.copy(f.path!.from).addScaledVector(f.path!.dir, f.path!.speed * (t - f.path!.t0));
        else {
          _w.set(f.c.x + bt * 60 + Math.sin(f.w.x * t + f.ph.x) * f.r.x, f.c.y + Math.sin(f.w.y * t + f.ph.y) * f.r.y, f.c.z + Math.cos(f.w.z * t + f.ph.z) * f.r.z);
          f.pos.copy(_v).lerp(_w, mix);
        }
        // heading: the formation's until the break, then along the flight path, banking into its turns
        _a.copy(f.pos).sub(f.prev);
        if (_a.lengthSq() > 1e-6 && (mix > 0 || onPath)) {
          const yaw = Math.atan2(_a.x, _a.z); let dy = yaw - f.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; f.yaw = yaw;
          f.roll += (Math.max(-1.1, Math.min(1.1, -dy / Math.max(dt, 1e-3) * 0.6)) - f.roll) * Math.min(1, dt * 4);
          _m.lookAt(_s.set(0, 0, 0), _t.copy(_a).negate(), UP);
          _q.setFromRotationMatrix(_m).multiply(_r2.setFromAxisAngle(FWD, f.roll));
          f.q.copy(pre).slerp(_q, onPath ? 1 : mix);
        } else f.q.copy(pre);
      }
      // the volley: every interceptor in the wing fires at the same instant
      if (f.faction === 0 && t0 < T_VOLLEY && t >= T_VOLLEY) {
        const e = this.caps.filter(c => c.faction === 1)[Math.floor(rand() * 5)];
        const to = this.hullPoint(e, new THREE.Vector3());
        this.small[0].fire(f.pos.clone(), to, 2600, 60, 2.2, 1, rand() < 0.4 ? () => this.blast(to, 50 + rand() * 40) : undefined);
        this.blasts.flash(_v.copy(FWD).applyQuaternion(f.q).multiplyScalar(9).add(f.pos), 0xbff4ff, 12, 0.2);
      }
      if (heat > 0.5 && (f.next -= dt) <= 0) {
        f.next = 0.25 + rand() * 0.6;
        const foes = f.faction ? wingFoes : thraskFoes, o = foes[Math.floor(rand() * foes.length)];
        this.small[f.faction].fire(f.pos.clone(), o.pos.clone().add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(60)), 1800, 22, 1, 1.4);
      }
      const n = counts[f.faction]++;
      this.craftMeshes[f.faction].setMatrixAt(n, _m.compose(f.pos, f.q, _s.set(1, 1, 1))); this.craftGlows[f.faction].setMatrixAt(n, _m);
      if (f.faction === 0) {
        _v.set(0, 0, -9).applyQuaternion(f.q).add(f.pos); eng[0].setXYZ(n, _v.x, _v.y, _v.z);
        _v.set(-EYE_AT.x, EYE_AT.y, -EYE_AT.z).multiplyScalar(0.5).applyQuaternion(f.q).add(f.pos); eye.setXYZ(n, _v.x, _v.y, _v.z);
      } else for (const s of [-1, 1]) { _v.set(s * 7, 0, -10.6).applyQuaternion(f.q).add(f.pos); eng[1].setXYZ(n * 2 + (s > 0 ? 1 : 0), _v.x, _v.y, _v.z); }
    }
    for (const m of [...this.craftMeshes, ...this.craftGlows]) m.instanceMatrix.needsUpdate = true;
    for (const a of [...eng, eye]) a.needsUpdate = true;
  }

  /** STARBREAK-2: weaving through fire, hit, the canopy blows and the pod goes up; the interceptor tumbles away. */
  private updateNyla(t: number, dt: number) {
    const g = this.nyla.group, rand = this.rand;
    g.visible = t > NYLA_T0 && t < T_TORP + 1.2;
    if (!g.visible) return;
    const u = Math.min(t, T_EJECT) - NYLA_T0;
    this.nylaPos.set(-1180 + u * 140, 380 + Math.sin(u * 1.7) * 6, -300 + Math.sin(u * 1.1) * 10);
    if (t > T_EJECT) { const k = t - T_EJECT; this.nylaPos.x += k * 120; this.nylaPos.y -= k * k * 6; this.nylaPos.z += k * 18; }
    g.position.copy(this.nylaPos);
    // nose along +X (the model's nose is -Z), banking through the weave; a tumble after the hit
    const bank = Math.cos(u * 1.7) * 0.5, tumble = t > T_HIT ? (t - T_HIT) : 0;
    g.quaternion.setFromEuler(_e.set(tumble * 0.9, -Math.PI / 2 + tumble * 0.4, bank + tumble * 2.2));
    const thrust = t > T_HIT ? 0.2 : 1;
    this.nyla.flames.forEach((f, i) => { const b = this.nyla.baseFlame[i]; f.scale.set(b, b, b * (2 + thrust * 6) * (0.9 + rand() * 0.2)); });
    // Thrask fire streaking past her, then the hit
    if (t < T_HIT && rand() < dt * 9) {
      const from = _a.set(this.nylaPos.x + 200 + rand() * 300, this.nylaPos.y + (rand() - 0.5) * 80, this.nylaPos.z + 400 + rand() * 200).clone();
      this.small[1].fire(from, this.nylaPos.clone().add(_v.set(rand() * 40, (rand() - 0.5) * 30, (rand() - 0.5) * 30)), 900, 18, 0.9, 1.5);
    }
    if (!this.hit && t >= T_HIT) {
      this.hit = true; this.blasts.flash(this.nylaPos, 0xffffff, 20, 0.22); this.blasts.boom(this.nylaPos.clone().add(V(-3, 1, 2)), 12);
      this.onBlast?.(0.5, false); this.shake = Math.min(0.9, this.shake + 0.35);
    }
    if (t > T_HIT) {
      if (rand() < 0.5) this.smoke.emit(_v.copy(this.nylaPos).add(V(-6, 0, 0)), 1.6 + rand() * 1.4, SMOKE, t, 1.4);
      if (rand() < 0.4) this.fire.emit(_v.copy(this.nylaPos), 1.2 + rand(), FIRE, t, 0.25);
    }
    // the pod: its motor fires it up and away, nose first, rolling slowly; then the beacon and the thrusters
    this.pod.group.visible = t >= T_EJECT;
    if (t >= T_EJECT) {
      const k = t - T_EJECT, vx = Math.max(25, 70 - k * 30);
      if (k < dt * 1.5) { this.podPos.copy(this.nylaPos).add(V(0, 2, 0)); this.blasts.flash(this.podPos, 0xffffff, 10, 0.2); }
      this.podPos.x += dt * vx; this.podPos.y += dt * 16; this.podPos.z -= dt * 6;
      const g = this.pod.group, wob = Math.exp(-k * 1.5) * 0.25;
      g.position.copy(this.podPos);
      g.quaternion.setFromUnitVectors(_v.set(1, 0, 0), _a.set(vx, 16, -6).normalize())
        .multiply(_q.setFromEuler(_e.set(k * 0.7, Math.sin(k * 5) * wob, Math.cos(k * 4) * wob)));
      this.pod.update(k);
    }
  }

  /** a flight's leader (flights counted in WING_ROWS order) */
  private flightLeader(flight: number) {
    let seen = -1;
    for (const c of this.crafts) if (c.faction === 0 && c.lead < 0 && ++seen === flight) return c;
    return this.crafts[0];
  }

  /** Shot list: each shot eases the camera slowly between poses (see the list at the top). */
  private updateCamera(t: number, dt: number) {
    const cam = this.camera, look = _a, D = this.dauntless.position;
    let fov = 50, roll = 0;
    if (t < S_DAUNT) { // 1. looking up into the gas; the camera tilts down and drifts in on both fleets across the gap
      const k = ease(t / S_DAUNT), tilt = smooth((t - 0.6) / 4.4);
      lerpV(_v.set(-6300, 2250, -8100), _w.set(-4250, 1180, -5800), k, cam.position);
      look.set(150 + k * 250, 2900 * (1 - tilt) - 40, -300); fov = 40 + k * 3; roll = 0.05 * (1 - k);
    } else if (t < S_WING) { // 2. under the Dauntless's prow, rising along her flank: her name, her island, the wing beyond
      const k = ease((t - S_DAUNT) / (S_WING - S_DAUNT));
      lerpV(_v.set(1700, -250, 470), _w.set(240, 80, 600), k, cam.position).add(D);
      // the aim sweeps from the prow through her painted name (on the bow's flank, at k 0.62 once the camera has risen
      // clear of the flight deck's lip) to the island: a quadratic curve through the name, so the pan never jerks
      const u = 1 - k;
      look.set(u * u * 820 + 2 * k * u * 1592 - k * k * 600, u * u * 10 - 2 * k * u * 61 + k * k * 110, u * u * 40 + 2 * k * u * 229 - k * k * 10).add(D);
      fov = 46 - k * 6; roll = -0.07 * (1 - k);
    } else if (t < S_SCALE) { // 3. close beside an interceptor, pulling back through the wing to the Thrask line; the turn, the volley
      const L = this.flightLeader(CAM_FLIGHT), F = this.formation(L.slot, t, true, _t), k = ease((t - S_WING) / 3.8), k2 = smooth((t - T_TURN + 0.6) / 3);
      // (the wing steams along +X with the line, the Thrask across the gap at +Z: open ahead of the leader, on the far side)
      lerpV(_v.set(30, 6, -30), _w.set(-115, 38, -235), k, cam.position).add(F);
      const oath = this.caps.find(c => c.faction === 1 && c.len === 1500)!.group.position;
      _w.set(oath.x * 0.6 + F.x * 0.4, oath.y * 0.5 + 40, oath.z);
      // turn the aim from the fighter to the flagship (blending the two points would swing it off a fighter this close)
      _v.copy(F).add(_s.set(4, 0, 6)).sub(cam.position).normalize(); _w.sub(cam.position).normalize();
      look.copy(_v.lerp(_w, Math.min(1, k * 0.85 + k2 * 0.15)).normalize()).multiplyScalar(400).add(cam.position); fov = 42 - k * 8; roll = 0.1 * k2 * (1 - k2); // a touch of bank as the wing turns
    } else if (t < S_ERUPT) { // 4. scale: a flight skims the deck past the hangars; the island, and the flag bridge torn away
      const k = ease((t - S_SCALE) / (S_ERUPT - S_SCALE));
      lerpV(_v.set(-1520, 235, -800), _w.set(-1230, 330, -700), k, cam.position);
      this.stern.localToWorld(look.copy(ISLAND).add(_v.set(0, 70, 0)));
      if (this.torn) look.lerp(this.bridge.group.position, smooth((t - T_TEAR) / 2) * 0.6);
      fov = 40 + k * 5;
    } else if (t < S_NYLA) { // 5. wide between the lines as it all erupts, circling slowly
      const k = ease((t - S_ERUPT) / (S_NYLA - S_ERUPT)), a = -2.5 + k * 0.55;
      cam.position.set(Math.cos(a) * 2600, 640 - k * 100, Math.sin(a) * 900); look.set(0, 0, -100); fov = 52;
    } else if (t < T_TORP) { // 6. STARBREAK-2: alongside her, round behind her; the hit; then the pod, and K-7 tumbling away below
      const N = this.nylaPos;
      if (t < T_EJECT) {
        const k = ease((t - S_NYLA) / (T_HIT - 0.6 - S_NYLA));
        lerpV(_v.set(22, 9, -58), _w.set(-34, 9, -20), k, cam.position).add(N);
        look.copy(N).add(_v.set(20 * k, 0, 0)); fov = 46 + k * 12;
      } else {
        const k = smooth((t - T_EJECT) / 1.6), k2 = ease((t - T_EJECT - 1.2) / (T_TORP - T_EJECT - 1.2));
        const chase = _w.copy(N).add(_v.set(-34, 9, -20));
        cam.position.copy(chase).lerp(_v.copy(this.podPos).add(_t.set(-16, 10, -26)), k).lerp(_v.copy(this.podPos).add(_t.set(-70, 44, -170)), k2);
        look.copy(N).add(_v.set(20, 0, 0)).lerp(this.podPos, smooth((t - T_EJECT) / 1.0) * 0.8).lerp(_v.copy(this.podPos).lerp(N, 0.5), k2);
        fov = 58 - k2 * 10;
      }
    } else if (t < T_TORP_SHOT) { // 7. the bomb: alongside the Thrask torpedo as it leaves the Oath's bow and turns for the Dauntless
      this.torpCamAt(this.torp.pos, this.torpDir, smooth((t - T_TORP) / (T_TORP_SHOT - T_TORP)), cam.position);
      look.copy(this.torp.pos).addScaledVector(this.torpDir, 0.15 * this.torpedo.length); fov = 46;
    } else if (t < S_BOW) { // the Dauntless breaks: wide, pushing in slowly as the halves part and her air blows out
      // (the push as it was laid out over 6.4 s, cut at S_BOW for the close shots)
      const k = ease((t - T_TORP_SHOT) / 6.4);
      lerpV(_v.set(-1600, 660, -3350), _w.set(-820, 360, -2860), k, cam.position); look.set(0, -60, -1050); fov = 48 - k * 3;
    } else if (t < S_DEAD) { // 8. pushing in on the bow half's broken end as her cargo and her crew pour out of it
      this.bow.localToWorld(bowCam(t, cam.position)); this.bow.localToWorld(look.copy(BOW_LOOK));
      fov = 46 - 4 * ease((t - S_BOW) / (S_DEAD - S_BOW));
    } else fov = this.deadCam(t, cam.position, look); // 9-10. close on one of her dead, then back to show them all
    this.wobble(t, dt);
    cam.up.set(0, 1, 0); cam.lookAt(look); if (roll) cam.rotateZ(roll);
    cam.fov = fov; cam.updateProjectionMatrix();
  }

  /**
   * Shots 9 and 10, in the bow's frame: close beside the suited body the close-up finds, on the side away from her
   * broken end (so the burning end is behind it), sliding across it as it turns; then pulling back and up from it
   * until her dead and her cargo fill the dark between the camera and the fire. Returns the field of view.
   */
  private deadCam(t: number, pos: THREE.Vector3, look: THREE.Vector3) {
    const H = this.breakup.heroLocal(t, _t), d = _v.copy(H).sub(BOW_FACE).normalize();
    const side = _w.crossVectors(d, UP).normalize(), up = _s.crossVectors(side, d);
    let D: number, S: number, U: number, L: number, toFace: number, fov: number;
    if (t < S_PULL) { const k = (t - S_DEAD) / (S_PULL - S_DEAD), e = ease(k); D = 9.5 - 2 * e; S = 3 - 5 * k; U = 1.4 - 0.6 * k; L = 0.4 - 0.6 * k; toFace = 0; fov = 34; }
    else { const k = ease((t - S_PULL) / (T_NOW - S_PULL)); D = 7.5 + 95 * k; S = -2 - 30 * k; U = 0.8 + 32 * k; L = -0.2; toFace = 0.5 * k; fov = 34 + 14 * k; }
    pos.copy(H).addScaledVector(d, D).addScaledVector(side, S).addScaledVector(up, U);
    look.copy(H).addScaledVector(side, L).addScaledVector(up, 0.15).lerp(BOW_FACE, toFace);
    this.bow.localToWorld(pos); this.bow.localToWorld(look);
    return fov;
  }

  /** a blast's shake: a small smooth wobble that dies away, not a jitter */
  private wobble(t: number, dt: number) {
    if (this.shake > 0.01) {
      const s = this.shake * 7, p = this.camera.position;
      p.x += (Math.sin(t * 21.7) * 0.6 + Math.sin(t * 34.3 + 1.3) * 0.4) * s;
      p.y += (Math.sin(t * 25.1 + 2.1) * 0.6 + Math.sin(t * 39.7) * 0.4) * s;
    }
    this.shake *= Math.exp(-3 * dt);
  }

  /**
   * The cut to today, under the dip to black: the battle and the fleets are gone, and in their place the same two
   * halves wrecked and cold where they came to rest, claim beacons blinking on them, the racers diving for the gap.
   */
  private goNow() {
    if (!this.wreck) this.buildToday();
    this.now = true;
    for (const c of this.caps) c.group.visible = false;
    for (const o of [...this.craftMeshes, ...this.craftGlows, ...this.engines, this.eyes, ...this.bolts.map(b => b.mesh), ...this.small.map(b => b.mesh), this.blasts.group,
      this.smoke.points, this.fire.points, this.flak.points, this.nuke.core, this.nuke.bubble, this.nuke.ring, this.nuke.wave, this.torpedo.group, this.nyla.group, this.pod.group]) o.visible = false;
    this.nuke.light.intensity = 0;
    this.breakup.hide();
    this.dauntless.updateMatrixWorld(true);
    const place = (w: BuiltCapital, from: THREE.Group) => { from.matrixWorld.decompose(w.group.position, w.group.quaternion, w.group.scale); w.group.visible = true; w.group.updateMatrixWorld(true); };
    place(this.wreck.bow, this.bow); place(this.wreck.stern, this.stern);
    // twelve years on, the debris has all but stopped
    for (const p of this.pieces) { p.v.multiplyScalar(0.04); p.spin.multiplyScalar(0.25); }
    // the colder light of today
    this.lights.key.intensity = 2.0; this.lights.hemi.intensity = 0.9;
    // the shots and the racers' lines, in the wreck's own frame
    const B = (x: number, y: number, z: number) => this.wreck.bow.group.localToWorld(V(x, y, z));
    const S = (x: number, y: number, z: number) => this.wreck.stern.group.localToWorld(V(x, y, z));
    const N = this.nowCam;
    N.a.copy(S(-150, 230, 380)); N.look.copy(B(0, 80, 0));
    const back = N.a.clone().sub(N.look).normalize(), side = new THREE.Vector3().crossVectors(back, UP).normalize();
    const gap = S(0, 140, 60).lerp(B(0, 140, 60), 0.5);
    this.racers.forEach((r, j) => {
      const sgn = j % 2 ? -1 : 1;
      r.pts = [N.a.clone().addScaledVector(back, 170 + j * 50).addScaledVector(side, sgn * (24 + j * 12)).addScaledVector(UP, -16 + j * 6),
        gap.clone().add(_w.set(0, j * 10, sgn * 25)), B(140, 176, 190 + j * 25), B(950, 182, 212 + j * 20), B(1750, 330, 320 + j * 30),
        B(2700, 470, 430 + j * 30), B(4400, 720, 580 + j * 40)];
      // the wreck alone for a few seconds first (the narration reads over it), then they come past the camera
      r.t0 = T_NOW + 3.4 + j * 0.42; r.speed = 330 - j * 12;
    });
  }

  private updateNow(t: number, dt: number) {
    for (const b of this.wreck.beacons) b.sp.material.opacity = Math.sin(t * 3.1 + b.ph) > 0.72 ? 1 : 0.08;
    for (const h of [this.wreck.bow, this.wreck.stern]) h.update(t);
    this.updatePieces(dt);
    for (const r of this.racers) {
      // along the waypoints at speed (parked behind the camera until its start)
      let d = Math.max(0, t - r.t0) * r.speed, i = 0;
      for (; i < r.pts.length - 2; i++) { const l = r.pts[i].distanceTo(r.pts[i + 1]); if (d <= l) break; d -= l; }
      const a = r.pts[i], b = r.pts[i + 1], l = a.distanceTo(b);
      r.pos.copy(a).lerp(b, Math.min(1.2, d / l));
      // the heading eases round each corner
      const ahead = r.pts[Math.min(r.pts.length - 1, i + 2)];
      _w.copy(b).sub(a).normalize().lerp(_t.copy(ahead).sub(b).normalize(), smooth((d / l - 0.75) / 0.5) * 0.5).normalize();
      r.dir.copy(_w);
      const g = r.m.group; g.position.copy(r.pos);
      g.quaternion.setFromUnitVectors(_v.set(0, 0, -1), r.dir).multiply(_q.setFromAxisAngle(_v, Math.sin(t * 1.7 + r.speed) * 0.25));
      g.visible = t >= r.t0 - 0.05;
      r.m.flames.forEach((f, k) => { const base = r.m.baseFlame[k]; f.scale.set(base, base, base * 7 * (0.9 + this.rand() * 0.2)); });
    }
    const cam = this.camera, N = this.nowCam, lead = this.racers[0];
    let fov = 50;
    if (t < N_CHASE) { // the wreck alone, cold, its claim beacons blinking; then the racers come past the camera and dive for the gap
      const k = ease((t - T_NOW) / (N_CHASE - T_NOW)), back = _v.copy(N.a).sub(N.look).normalize();
      _s.crossVectors(back, UP).normalize();
      cam.position.copy(N.a).addScaledVector(back, 150 * (1 - k)).addScaledVector(UP, 60 * (1 - k)).addScaledVector(_s, -40 * (1 - k)).lerp(N.look, k * 0.05);
      cam.lookAt(N.look); fov = 48 + k * 4;
    } else if (t < N_WIDE) { // chasing the leader along the bow half's torn flank: first ship to the wreck owns it
      _s.crossVectors(lead.dir, UP).normalize();
      N.chase.copy(lead.pos).addScaledVector(lead.dir, -46).addScaledVector(UP, 15).addScaledVector(_s, 10);
      N.chaseLook.copy(lead.pos).addScaledVector(lead.dir, 80).addScaledVector(UP, -6);
      cam.position.copy(N.chase); cam.lookAt(N.chaseLook); fov = 58;
    } else { // pull away wide: the whole wreck in the nebula, the racers' streaks on it
      const k = ease((t - N_WIDE) / (CUTSCENE_LENGTH - N_WIDE)), wide = _w.copy(this.dauntless.position).add(_v.set(-700, 950, 2500));
      cam.position.copy(N.chase).lerp(wide, k);
      cam.lookAt(_t.copy(N.chaseLook).lerp(_v.copy(this.dauntless.position).add(_s.set(250, -40, 0)), k)); fov = 58 - k * 12;
    }
    cam.fov = fov; cam.updateProjectionMatrix();
  }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  /** Free the scene (the shared glow sprite, sky, environment map and nebula clouds belong to the page and are kept). */
  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env, ...nebulaTextures()]); }
}

const SMOKE = new THREE.Color(0.4, 0.38, 0.4), FIRE = new THREE.Color(1, 0.55, 0.22);
const FLAK_CORE = new THREE.Color(1, 1, 0.95), FLAK = new THREE.Color(1, 0.74, 0.42), FLAK_RED = new THREE.Color(1, 0.5, 0.34), FLAK_SMOKE = new THREE.Color(0.16, 0.14, 0.16);
const TRAIL = new THREE.Color(0.62, 0.6, 0.64), TORP = new THREE.Color(1, 0.72, 0.4);
