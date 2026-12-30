import * as THREE from 'three';
import { Particles } from './battle';
import { box, glowSprite } from './ashfall';
import { familyMaterials, type BuiltCapital } from './capitalRegistry';
import { brokenHalf, namedRand, hullTop, nameOnFlank } from './capitalScene';
import { Screen } from './sceneKit';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { Pack, V, along, label, paintedName, showLabel, smooth, win } from './openerKit';

/**
 * Circuit 02's opener, "Names on the Hulls", in about 67 seconds (shot in 38 seconds of story time, slowed so each line
 * can be read). Titan's Fall in the gold dust of the Aurum Drift: the Sovereign and the Unbroken Oath, broken, their
 * names still on their sides. Glints run along the turrets of both, one after another, and close in on one of them,
 * Turret 14: the Halcyon maintenance plate. Last serviced the night before the battle. Then the racers, under the
 * Sovereign's gun deck and away past the Oath. Captions are DOM (ui/cutsceneUi.ts). Racing runs +Z along x = y = 0.
 */

const LENGTH = CIRCUIT_SCENES.c2.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c2.beats), STORY_END = CLOCK(LENGTH);
const SHOT = { drift: 4.8, names: 9.4, turrets: 14.0, plate: 18.6, last: 23.4, race: 28.2, end: 33.8 };
const BEAM = 300, H = BEAM * 0.62;
/** the Sovereign lies along +Z on the right of the line, the Unbroken Oath on the left and further on */
const SOV = V(330, -40, -300), SOV_LEN = 1600, OATH = V(-430, 20, 700), OATH_LEN = 1400;
const TURRET_Z = [0, 260, 540, 820, 1100];
const LEAD = along([[28.2, -700], [33.8, 1400], [38.4, 3200]]);
const RACE = [
  { kind: 'phantom' as const, livery: '#ffc860', x: 0, y: -6, lag: 0 }, { kind: 'scrap' as const, x: -26, y: 8, lag: 80 },
  { kind: 'hauler' as const, livery: '#d8b060', x: 30, y: -14, lag: 160 }, { kind: 'drone' as const, livery: '#3ff0ff', x: 6, y: 16, lag: 240 },
];
const GOLD = new THREE.Color(0xffd890);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class TitansCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 40000);
  readonly length = LENGTH;
  readonly look = 'dim' as const;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(2002);
  private dust: THREE.Points;
  private glints: { sp: THREE.Sprite; at: number }[] = [];
  private pack: Pack; private trails: Particles;
  private labels: Record<string, THREE.Mesh> = {};
  private fired = new Set<string>();
  private hulls: BuiltCapital[] = [];
  /** the gun deck's height, and the point just proud of the brass plate on Turret 14's face (both from the hull) */
  private deckY = 0; private plateP = new THREE.Vector3();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x2a1e08, 0.00006);
    scene.add(new THREE.HemisphereLight(0xfff0c8, 0x2a1a08, 1.0));
    const key = new THREE.DirectionalLight(0xffe0a0, 2.6); key.position.set(-0.4, 0.7, -0.5).multiplyScalar(1000); scene.add(key);
    const fill = new THREE.DirectionalLight(0x8090ff, 0.5); fill.position.set(0.6, -0.3, 0.6).multiplyScalar(1000); scene.add(fill);
    this.trails = new Particles(low ? 700 : 1400, glow, true, 0.6); scene.add(this.trails.points);

    // the Sovereign (a Coalition titan) and the Unbroken Oath (Thrask), from the capital-ship registry: broken, twelve
    // years cold, their names on their sides. Nobody has cut either (no salvage marks): "Nobody would cut these two."
    const cf = familyMaterials('coalition', 'wrecked'), tf = familyMaterials('thrask', 'wrecked');
    // (each named titan is the same hull as on the track: namedRand)
    const half = (name: string, id: string, end: 'bow' | 'engines', length: number, materials: typeof cf, salvaged = false) => {
      const h = brokenHalf(id, end, { glow, rand: namedRand(name), quality, length, state: 'wrecked', materials, fragments: false, salvaged }); this.hulls.push(h); return h.group;
    };
    const sov = half('Sovereign', 'coalition.battleship', 'bow', SOV_LEN * 2, cf);
    nameOnFlank(sov, paintedName('SOVEREIGN', '#b8c4d0', 620), 1060, -10, 620, 78, 1); // the side facing the line
    sov.rotation.set(0, -Math.PI / 2, 0.03); sov.position.copy(SOV); scene.add(sov);
    const oath = half('Unbroken Oath', 'thrask.unbroken-oath', 'engines', OATH_LEN * 2, tf);
    nameOnFlank(oath, paintedName('UNBROKEN OATH', '#e0946a', 680), OATH_LEN * 0.4, -10, 680, 85, -1);
    oath.rotation.set(0, -Math.PI / 2 + 0.12, -0.05); oath.position.copy(OATH); scene.add(oath);
    // their other halves, further off, and the Aurelian beyond them (the Belt has been at that one)
    const sov2 = half('Sovereign', 'coalition.battleship', 'engines', SOV_LEN * 2, cf); sov2.position.set(1400, -300, -1600); sov2.rotation.set(0.2, 0.7, 0.3); scene.add(sov2);
    const oath2 = half('Unbroken Oath', 'thrask.unbroken-oath', 'bow', OATH_LEN * 2, tf); oath2.position.set(-1600, 400, 2900); oath2.rotation.set(-0.2, -2.2, 0.25); scene.add(oath2);
    const far = half('Aurelian', 'coalition.battleship', 'bow', 5200, cf, true); far.position.set(3200, 900, 5200); far.rotation.set(0.1, 2.4, -0.2); scene.add(far);

    // turrets: the Sovereign's gun deck reaches across the line; the Oath's guns point where they last fired. Each sits
    // on the hull where it stands (inboard of the titans' own centre-line batteries)
    const dark = cf.mats.dark, tdark = tf.mats.dark;
    const barrelGeo = new THREE.CylinderGeometry(4, 5, 1, 10); barrelGeo.rotateZ(Math.PI / 2); barrelGeo.translate(-0.5, 0, 0);
    const turret = (p: THREE.Vector3, yaw: number, reach: number, mat: THREE.Material) => {
      const g = new THREE.Group(); g.position.copy(p); g.rotation.y = yaw; scene.add(g);
      g.add(box(52, 30, 52, mat, 0, 0, 0), box(40, 16, 40, mat, 0, 22, 0));
      for (const s of [-1, 1]) { const b = new THREE.Mesh(barrelGeo, mat); b.scale.x = reach; b.position.set(-20, 22, s * 9); g.add(b); }
      return g;
    };
    const deckX = SOV.x - 120;
    for (const z of TURRET_Z) {
      const y = hullTop(sov, deckX, z, SOV.y + H / 2) + 14;
      if (z === TURRET_Z[2]) { this.deckY = y; this.plateP.set(deckX - 26.95, y, z); }
      const g = turret(V(deckX, y, z), 0, 380, dark);
      const pl = box(0.6, 20, 30, new THREE.MeshStandardMaterial({ color: 0x8a8070, metalness: 0.8, roughness: 0.35 }), -26.4, 0, 0); g.add(pl);
      const sp = glowSprite(glow, 0xffe8b0, 22, 0); sp.position.set(-30, 0, 0); g.add(sp); this.glints.push({ sp, at: 0 });
    }
    for (let i = 0; i < 5; i++) {
      const z = OATH.z + 120 + i * 260, x = OATH.x + 30, g = turret(V(x, hullTop(oath, x, z, OATH.y + H / 2) + 14, z), Math.PI + 0.4 * Math.sin(i * 2.3), 220, tdark);
      const sp = glowSprite(glow, 0xffe8b0, 22, 0); sp.position.set(-30, 0, 0); g.add(sp); this.glints.push({ sp, at: 0 });
    }
    // the glints run along both hulls in turn: the same plate on every one
    this.glints.forEach((g, i) => { g.at = SHOT.turrets + 0.4 + (i % 5) * 0.55 + (i >= 5 ? 0.28 : 0); });

    // Turret 14's plate, close up
    const plate = new Screen(26, 19, '#1a1712', 640);
    plate.lines([
      { text: 'TURRET 14', size: 40, color: '#e8dcc0' },
      { text: 'TRAVERSE DRIVE AND FIRE-CONTROL LINK', size: 24, color: '#c8bca0' },
      { text: 'INSTALLED AND SERVICED BY', size: 24, color: '#c8bca0' },
      { text: 'HALCYON DRIVE SYSTEMS', size: 42, color: '#ffd890' },
      { text: 'LINK: HARMONY · SERVICE INTERVAL 90 DAYS', size: 22, color: '#b0a488' },
      { text: 'LAST SERVICED: THE NIGHT BEFORE THE BATTLE', size: 26, color: '#ffb060' },
      { text: 'if the Choir sings, we all dance', size: 24, color: '#9a9488', weight: 400 },
    ], '#6a5a40');
    plate.mesh.position.copy(this.plateP); plate.mesh.rotation.y = -Math.PI / 2; scene.add(plate.mesh);
    const lamp = new THREE.PointLight(0xffe0b0, 2, 120, 1.5); lamp.position.copy(this.plateP).add(V(-40, 20, 0)); scene.add(lamp);

    this.pack = new Pack(scene, glow, env, RACE, rand);
    const lab = (id: string, text: string, color: string, w: number) => { const m = label(text, color, w); scene.add(m); this.labels[id] = m; };
    lab('both', 'BOTH SIDES · THE SAME PLATE', '#ffd890', 520);
    lab('deck', 'GUN DECK', '#ffc860', 200);

    // gold dust, everywhere
    const n = low ? 3000 : 7000, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(rand() - 0.5) * 7000, (rand() - 0.5) * 3000, (rand() - 0.35) * 9000], i * 3);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: GOLD, size: 3.2, map: glow, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(this.dust);
    this.update(0, 800);
  }

  get done() { return this.time >= LENGTH; }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.dust.position.set(Math.sin(t * 0.05) * 40, -t * 3, t * 6);
    for (const h of this.hulls) { h.update(t); for (const l of h.lights) l.sp.material.opacity = Math.sin(t * l.rate * 6.283 + l.ph) > 0.7 ? 0.9 : 0.05; }
    for (const g of this.glints) {
      const u = t - g.at, k = u < 0 ? 0 : u < 0.25 ? u / 0.25 : Math.max(0.25, 1 - (u - 0.25) / 1.2);
      g.sp.material.opacity = t > SHOT.race ? 0.15 : k; g.sp.scale.setScalar(22 + (u > 0 && u < 0.6 ? (1 - u / 0.6) * 50 : 0));
      if (u > 0 && !this.fired.has(`g${g.at}`)) { this.fired.add(`g${g.at}`); this.onClang?.(0.08); }
    }
    const show = t > SHOT.race - 0.2;
    this.pack.update(t, show, LEAD(t), this.trails, (_i, z, d) => { if (z > -100 && z < 1300) d.y -= 10 * Math.sin(Math.min(1, (z + 100) / 1400) * Math.PI); });
    if (show && !this.fired.has('go')) { this.fired.add('go'); this.onBlast?.(0.15, false); }
    const cam = this.camera.position;
    showLabel(this.labels.both, V(0, 260, 600), cam, win(t, SHOT.turrets + 1.2, SHOT.plate));
    showLabel(this.labels.deck, V(80, this.deckY + 70, 500), cam, win(t, SHOT.race + 0.6, SHOT.end - 1.6));
    this.trails.update(t, viewH);
    this.shoot(t);
  }

  private shoot(t: number) {
    const cam = this.camera; let k: number;
    const lead = this.pack.lead;
    if (t < SHOT.drift) {
      // high over the two wrecks in the dust
      k = smooth(t / SHOT.drift); _v.set(-900 + k * 300, 900 - k * 200, -1700 + k * 400); _w.set(0, 0, 500);
    } else if (t < SHOT.names) {
      // along the Sovereign's side: her name
      k = smooth((t - SHOT.drift) / (SHOT.names - SHOT.drift)); _v.set(-260, -40 + k * 20, 250 + k * 450); _w.set(SOV.x, SOV.y - 10, 700 + k * 300);
    } else if (t < SHOT.turrets) {
      // across to the Unbroken Oath: hers
      k = smooth((t - SHOT.names) / (SHOT.turrets - SHOT.names)); _v.set(240 - k * 40, 30, 900 + k * 450); _w.set(OATH.x, OATH.y - 10, 1150 + k * 350);
    } else if (t < SHOT.plate) {
      // down between them, pushing in: the glints running down both hulls
      k = smooth((t - SHOT.turrets) / (SHOT.plate - SHOT.turrets)); _v.set(-40, 560 - k * 300, -760 + k * 620); _w.set(-40, 20 - k * 20, 600 + k * 300);
    } else if (t < SHOT.last) {
      // in on Turret 14 and its plate
      k = smooth((t - SHOT.plate) / (SHOT.last - SHOT.plate)); _v.copy(this.plateP).add(V(-130 + k * 98, -28 + k * 30, 40 - k * 40)); _w.copy(this.plateP).add(V(0, 3 - k * 0.5, 0)); // from below the barrels
    } else if (t < SHOT.race) {
      // down the plate: last serviced, and the gunner's scratch under it
      k = smooth((t - SHOT.last) / 2.6); _v.copy(this.plateP).add(V(-24 + k * 3, 2.5 - k * 7, 0)); _w.copy(this.plateP).add(V(0, 2.5 - k * 7, 0));
    } else if (t < SHOT.end) {
      // chasing the pack under the gun deck's barrels
      k = smooth((t - SHOT.race) / (SHOT.end - SHOT.race)); _v.copy(lead).add(V(-30 + k * 20, 18, -170)); _w.copy(lead).add(V(0, 20, 400));
    } else {
      // wide: out past the Oath's name into the gold
      k = smooth((t - SHOT.end) / (STORY_END - SHOT.end)); _v.set(260 + k * 80, 120 + k * 60, 2700 + k * 300); _w.copy(lead).lerp(V(OATH.x, 0, 1500), 0.4);
    }
    cam.position.copy(_v); cam.lookAt(_w);
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
