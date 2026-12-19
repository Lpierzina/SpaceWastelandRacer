import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { animateCharacter, character, VEX, NYLA, GROKK, K7, type Look } from './characters';
import { buildShip, type Finale, type ShipLook, type ShipModel } from './shipMesh';
import { idleRig } from './shipRig';
import { glowTexture } from './textures';
import type { ShipKind } from '../data/racers';

export type PilotId = 'vex' | 'nyla' | 'grokk' | 'k7';
/** what to put on the stage: a pilot with their ship behind them, or (no pilot) a ship alone, to turn and look over */
export interface StageSpec { pilot?: PilotId; ship: ShipKind; color: string; livery?: string; finale?: Finale; look?: ShipLook }
const lookKey = (s: StageSpec) => (s.look ? `${s.look.faction ?? '-'}#${s.look.seed ?? 0}` : '');

const LOOKS: Record<PilotId, Look> = { vex: VEX, nyla: NYLA, grokk: GROKK, k7: K7 };
const isPilot = (s: string): s is PilotId => s in LOOKS;
/** a speaker or racer id as a pilot on the stage, if they are one of the four */
export const pilotOf = (id: string): PilotId | undefined => (isPilot(id) ? id : undefined);

interface Built { holder: THREE.Group; pilot?: THREE.Group; ship: ShipModel; spin: THREE.Group }

/**
 * The menus' 3D stage: a pilot standing on a lit pad with their ship turning behind them (Choose Your People, Choose
 * Your Racer), or a ship alone, turning, that you can drag round (the Garage, the Hangar). One small WebGL canvas of
 * its own, moved into whichever card has focus; the other cards get stills rendered from the same stage, so a card
 * looks the same focused or not.
 */
export class Showcase {
  readonly canvas: HTMLCanvasElement;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private glow = glowTexture();
  private rim: THREE.DirectionalLight;
  private pad = new THREE.Group(); private ring: THREE.MeshBasicMaterial; private under: THREE.Sprite;
  private built = new Map<string, Built>();
  private stills = new Map<string, string>();
  private host: HTMLElement | null = null;
  private cur: { spec: StageSpec; b: Built } | null = null;
  private t = 0; private yaw = 0; private idle = 0;
  private drag: { x: number; yaw: number } | null = null;

  /** null where WebGL is not available: the menus then show the flat ship art */
  static create(live: boolean): Showcase | null { try { return new Showcase(live); } catch { return null; } }

  /** `live`: animate the focused card (off on the Low quality setting: stills only) */
  private constructor(private live: boolean) {
    this.canvas = document.createElement('canvas'); this.canvas.className = 'stagegl';
    this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05; this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.setClearColor(0x000000, 0);
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.45; pm.dispose();
    this.scene.add(new THREE.HemisphereLight(0xd8d0ff, 0x2a1a3a, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 6, -7); this.scene.add(key);
    this.rim = new THREE.DirectionalLight(0xffffff, 3); this.rim.position.set(5, 3.5, 6); this.scene.add(this.rim);
    // the pad: a dark disc with a lit ring, in the pilot's colour
    this.ring = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.pad.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.07, 40), new THREE.MeshStandardMaterial({ color: 0x1a1622, roughness: 0.5, metalness: 0.7 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.012, 6, 64).rotateX(Math.PI / 2), this.ring); ring.position.y = 0.04; this.pad.add(ring);
    this.under = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
    this.under.scale.set(2.2, 0.5, 1); this.under.position.y = -0.02; this.pad.add(this.under);
    this.scene.add(this.pad);
    // drag to turn a ship round (a pilot's card is only to pick)
    this.canvas.addEventListener('pointerdown', e => { if (!this.cur || this.cur.spec.pilot) return; this.drag = { x: e.clientX, yaw: this.yaw }; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', e => { if (this.drag) { this.yaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012; this.idle = 2.5; } });
    const up = () => { this.drag = null; };
    this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);
  }

  private stage(spec: StageSpec): Built {
    const k = `${spec.pilot ?? '-'}|${spec.ship}|${spec.livery ?? ''}|${spec.finale ? `${spec.finale.color}#${spec.finale.number}` : ''}|${lookKey(spec)}`;
    let b = this.built.get(k); if (b) return b;
    const holder = new THREE.Group(), spin = new THREE.Group(); holder.add(spin);
    const ship = buildShip(spec.ship, this.glow, null, spec.livery, spec.finale, spec.look);
    // every ship the same size on the stage, centred on the turntable (the Hauler is far bulkier than the Phantom)
    const box = new THREE.Box3().setFromObject(ship.group), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    ship.group.position.set(-c.x, -c.y, -c.z); const fit = 1 / Math.max(sz.x, sz.z, 1e-3);
    const tilt = new THREE.Group(); tilt.add(ship.group); spin.add(tilt);
    let pilot: THREE.Group | undefined;
    if (spec.pilot) {
      pilot = character(LOOKS[spec.pilot]); pilot.position.set(-0.42, 0.035, 0); pilot.rotation.y = 0.22; holder.add(pilot);
      spin.position.set(0.9, 1.45, 2.4); spin.scale.setScalar(2.1 * fit); tilt.rotation.x = 0.18;
    } else spin.scale.setScalar(3.6 * fit);
    b = { holder, pilot, ship, spin }; this.built.set(k, b);
    return b;
  }

  /** frame the stage for its spec at this aspect, and pose it at time t */
  private compose(spec: StageSpec, b: Built, aspect: number, t: number, yaw: number) {
    for (const o of this.built.values()) o.holder.visible = false;
    if (!b.holder.parent) this.scene.add(b.holder);
    b.holder.visible = true;
    const c = new THREE.Color(spec.color);
    this.rim.color.copy(c); this.ring.color.copy(c).multiplyScalar(1.5); this.under.material.color.copy(c);
    this.pad.visible = !!spec.pilot;
    this.cam.aspect = aspect; this.cam.fov = spec.pilot ? 30 : 32;
    if (spec.pilot) {
      // the pilot full height on the left, the ship turning over their shoulder
      const tall = spec.pilot === 'grokk' ? 1.12 : 1;
      this.cam.position.set(0.05, 1.25 * tall, -4.85 * tall * Math.max(1, 1.25 / aspect)); this.cam.lookAt(0.26, 1.02 * tall, 0.5);
      b.spin.rotation.y = Math.PI * 0.8 + yaw;
      b.spin.position.y = 1.45 * tall + Math.sin(t * 1.3) * 0.04;
      animateCharacter(b.pilot!, t, { look: [Math.sin(t * 0.45) * 0.22, 0] }); // breathing, weight shifting, glancing about
    } else {
      this.cam.position.set(0, 3.3, -6.6 * Math.max(1, 1.3 / aspect)); this.cam.lookAt(0, -0.15, 0);
      b.spin.rotation.y = Math.PI * 0.78 + yaw;
      b.spin.position.y = Math.sin(t * 1.2) * 0.05;
    }
    this.cam.updateProjectionMatrix();
    // engines idling, flickering; the control surfaces working lazily, the hull humming (render/shipRig.ts)
    idleRig(b.ship, t, 1 / 60);
    b.ship.flames.forEach((f, i) => { const s = b.ship.baseFlame[i]; f.scale.set(s, s, s * (3.2 + Math.sin(t * 23 + i * 2) * 0.25)); });
    b.ship.glows.forEach((g, i) => g.scale.setScalar(b.ship.baseFlame[i] * 3.6));
  }

  /** a still of a stage, as an image URL (rendered once, then cached) */
  still(spec: StageSpec, w = 360, h = 270): string {
    const k = `${spec.pilot ?? '-'}|${spec.ship}|${spec.livery ?? ''}|${spec.finale ? `${spec.finale.color}#${spec.finale.number}` : ''}|${lookKey(spec)}|${spec.color}|${w}x${h}`;
    const hit = this.stills.get(k); if (hit) return hit;
    const b = this.stage(spec);
    this.r.setSize(w, h, false);
    this.compose(spec, b, w / h, 0.6, 0);
    this.r.render(this.scene, this.cam);
    const url = this.canvas.toDataURL('image/webp', 0.9);
    this.stills.set(k, url);
    if (this.cur) this.size(); // back to the live card's size
    return url;
  }

  /** move the live view into `host` (a .stage element), showing `spec`; null takes it away */
  attach(host: HTMLElement | null, spec?: StageSpec) {
    const prev = this.cur;
    this.host?.classList.remove('live');
    this.host = host; this.cur = null;
    if (!host || !spec || !this.live) { this.canvas.remove(); return; } // (Low quality: stills only)
    if (this.canvas.parentElement !== host) host.append(this.canvas);
    host.classList.add('live');
    const b = this.stage(spec);
    if (prev?.b !== b) { this.yaw = 0; this.idle = 0; }
    this.cur = { spec, b };
    this.size();
  }

  private size() {
    const host = this.host; if (!host) return;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    const pr = this.r.getPixelRatio();
    if (this.canvas.width !== Math.round(w * pr) || this.canvas.height !== Math.round(h * pr)) this.r.setSize(w, h, false);
  }

  /** each frame in the menus: turn and draw the live stage, if it is on screen */
  update(dt: number) {
    const host = this.host, cur = this.cur;
    if (!cur || !host || !host.isConnected || host.clientWidth < 8 || host.clientHeight < 8) return;
    this.t += dt;
    if (this.idle > 0) this.idle -= dt; else if (!this.drag) this.yaw += dt * 0.35;
    this.size();
    this.compose(cur.spec, cur.b, host.clientWidth / host.clientHeight, this.t, this.yaw);
    this.r.render(this.scene, this.cam);
  }
}
