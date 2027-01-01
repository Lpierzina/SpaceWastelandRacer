import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { animateCharacter, character, VEX, NYLA, GROKK, K7, OGGO, FIZZ, type Look } from './characters';
import { buildShip, type Finale, type ShipLook, type ShipModel } from './shipMesh';
import { disposeTree } from './dispose';
import { idleRig } from './shipRig';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from './textures';
import type { ShipKind } from '../data/racers';
import { marksFitted, type Marks } from '../data/parts';
import type { Fresh } from './shipUpgrades';
import type { Track } from '../game/track';
import { MapStage, type MapBuilt, type MapSpec } from './mapStage';

export type PilotId = 'vex' | 'nyla' | 'grokk' | 'k7' | 'bomber' | 'junky';
/** what to put on the stage: a pilot with their ship behind them, or (no pilot) a ship alone, to turn and look over */
export interface StageSpec { pilot?: PilotId; ship: ShipKind; color: string; livery?: string; finale?: Finale; look?: ShipLook;
  /** the parts on the ship; the one just bought, which is shown going on */
  marks?: Marks; fresh?: Fresh;
  /** a ship on its own seen closer, to look its parts over (the Garage) */
  close?: boolean }
export type { MapSpec } from './mapStage';
/** anything a card can show: a pilot and their ship, a ship, or a track's model */
export type ShowSpec = StageSpec | MapSpec;
const isMap = (s: ShowSpec): s is MapSpec => 'track' in s;
const lookKey = (s: StageSpec) => (s.look ? `${s.look.faction ?? '-'}#${s.look.seed ?? 0}` : '');
/** a stage but for the parts on its ship: only the last one of these is kept */
const baseKey = (s: StageSpec) => `${s.pilot ?? '-'}|${s.ship}|${s.livery ?? ''}|${s.finale ? `${s.finale.color}#${s.finale.number}` : ''}|${lookKey(s)}`;
const stageKey = (s: ShowSpec) => isMap(s) ? `map|${s.track}${s.flight ? '|flight' : ''}` : `${baseKey(s)}|${s.marks && marksFitted(s.marks) ? Object.values(s.marks).join('-') : ''}`;
const stillKey = (s: ShowSpec, w: number, h: number) => `${stageKey(s)}|${isMap(s) ? '' : s.color}|${w}x${h}${!isMap(s) && s.close ? 'c' : ''}`;
const frame = () => new Promise<void>(r => requestAnimationFrame(() => r()));

const LOOKS: Record<PilotId, Look> = { vex: VEX, nyla: NYLA, grokk: GROKK, k7: K7, bomber: OGGO, junky: FIZZ };
/** how much taller than the others a pilot's stage is framed (a goblin: closer in, and still small in it) */
const TALL: Partial<Record<PilotId, number>> = { grokk: 1.12, junky: 0.76 };
const isPilot = (s: string): s is PilotId => s in LOOKS;
/** a speaker or racer id as a pilot on the stage, if they are one of the cast */
export const pilotOf = (id: string): PilotId | undefined => (isPilot(id) ? id : undefined);

interface Built { base: string; holder: THREE.Group; pilot?: THREE.Group; ship: ShipModel; spin: THREE.Group; tilt: THREE.Group; floor: number;
  /** the part just fitted: a glow in its shape, which fades as it settles; and whether it's seen best from ahead */
  flash?: THREE.MeshBasicMaterial; ahead?: boolean }
/** what's on the stage, with how it was asked for */
type Shown = { spec: StageSpec; b: Built; map?: undefined } | { spec: MapSpec; b: MapBuilt; map: true };

/** a part just fitted: how long it takes to come down onto the hull, then to stop glowing (seconds); from how high */
const FIT = { drop: 0.65, glow: 1.1, from: 1.5 };

/** how far a ship-only stage lets you tip the ship (radians) and zoom in or out */
const PITCH: [number, number] = [-0.4, 0.55], ZOOM: [number, number] = [0.72, 1.55]; // (not under the turntable)

/**
 * The menus' 3D stage: a pilot standing on a lit pad with their ship turning behind them (Choose Your People, Choose
 * Your Racer), a ship alone, turning, that you can drag round (the Garage, the Hangar), or a model of a track, swaying
 * (Choose Your Track: render/mapStage.ts). One small WebGL canvas of
 * its own, moved into whichever card has focus; the other cards get stills rendered from the same stage, so a card
 * looks the same focused or not.
 */
export class Showcase {
  readonly canvas: HTMLCanvasElement;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private glow = glowTexture();
  private rim: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private pad = new THREE.Group(); private ring: THREE.MeshBasicMaterial; private under: THREE.Sprite;
  /** behind the pilot: a soft wash in their people's colour */
  private aura: THREE.Sprite;
  /** under a ship on its own: a slow turntable, its rim and ticks lit in the ship's colour */
  private table = new THREE.Group(); private tableRing: THREE.MeshBasicMaterial; private tableGlow: THREE.Sprite;
  private built = new Map<string, Built>();
  private stills = new Map<string, string>();
  private host: HTMLElement | null = null;
  private cur: Shown | null = null;
  private maps: MapStage;
  /** on a track's card: the name of the section the first light is flying through */
  private cap = document.createElement('b'); private capOf = '';
  /** seconds since the part just fitted began to go on; Infinity: nothing is going on */
  private fitT = Infinity; private turnTo = 0;
  private t = 0; private yaw = 0; private idle = 0; private pitch = 0; private zoom = 1;
  private drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  /** two fingers down: pinch to zoom */
  private touches = new Map<number, { x: number; y: number }>(); private pinch: { d: number; zoom: number } | null = null;
  /**
   * Made in the background, a step a frame: card stills, and the stage for a card waiting for the live view. Opening
   * Choose Your People built and drew every card's stage at once, which stopped the menus for a second or more.
   */
  private queue: { k: string; spec: StageSpec; w: number; h: number }[] = [];
  private waiting: { host: HTMLElement; spec: ShowSpec; prev: Shown['b'] | undefined } | null = null;
  private compiled = new WeakSet<Shown['b']>();
  private working = false;

  /** null where WebGL is not available: the menus then show the flat ship art */
  static create(live: boolean, trackOf: (id: string) => Track): Showcase | null { try { return new Showcase(live, trackOf); } catch { return null; } }

  /** `live`: animate the focused card (off on the Low quality setting: stills only) */
  private constructor(private live: boolean, trackOf: (id: string) => Track) {
    this.canvas = document.createElement('canvas'); this.canvas.className = 'stagegl';
    this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05; this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.setClearColor(0x000000, 0);
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.45; pm.dispose();
    this.maps = new MapStage(this.scene.environment, trackOf); this.cap.className = 'mapcap'; this.cap.ariaHidden = 'true';
    this.scene.add(new THREE.HemisphereLight(0xd8d0ff, 0x2a1a3a, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 6, -7); this.scene.add(key);
    this.rim = new THREE.DirectionalLight(0xffffff, 3); this.rim.position.set(5, 3.5, 6); this.scene.add(this.rim);
    // a cool fill from low on the camera side, so the near flank of a ship is not a black shape against the card
    this.fill = new THREE.DirectionalLight(0x9fb4ff, 0.75); this.fill.position.set(4, -1.5, -6); this.scene.add(this.fill);
    // the pad: a dark disc with a lit ring, in the pilot's colour
    this.ring = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.pad.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.07, 40), new THREE.MeshStandardMaterial({ color: 0x1a1622, roughness: 0.5, metalness: 0.7 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.012, 6, 64).rotateX(Math.PI / 2), this.ring); ring.position.y = 0.04; this.pad.add(ring);
    this.under = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
    this.under.scale.set(2.2, 0.5, 1); this.under.position.y = -0.02; this.pad.add(this.under);
    this.scene.add(this.pad);
    this.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.68, toneMapped: false }));
    this.aura.scale.set(2.3, 3.3, 1); this.aura.position.set(-0.45, 1.15, 0.9); this.aura.renderOrder = -1; this.scene.add(this.aura);
    // the turntable: a dark plate, a lit rim, tick marks round the edge (they turn with the ship), a glow beneath
    this.tableRing = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.85 });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.15, 0.08, 64), new THREE.MeshStandardMaterial({ color: 0x15121d, roughness: 0.62, metalness: 0.35, envMapIntensity: 0.3 }));
    plate.position.y = -0.04; // (rough and dull: a shiny plate catches the room light and goes white seen low) this.table.add(plate);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.016, 6, 96).rotateX(Math.PI / 2), this.tableRing); rimRing.position.y = 0.005; this.table.add(rimRing);
    const inner = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.22, 72).rotateX(-Math.PI / 2), this.tableRing); inner.position.y = 0.004; this.table.add(inner);
    const ticks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, long = i % 6 === 0;
      ticks.push(new THREE.PlaneGeometry(0.03, long ? 0.3 : 0.14).rotateX(-Math.PI / 2).translate(0, 0.004, -(1.95 - (long ? 0.15 : 0.07))).rotateY(a));
    }
    this.table.add(new THREE.Mesh(mergeGeometries(ticks), this.tableRing));
    this.tableGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 }));
    this.tableGlow.scale.set(6.2, 1.5, 1); this.tableGlow.position.y = -0.12; this.table.add(this.tableGlow);
    this.scene.add(this.table);
    // a ship on its own can be looked over: drag across to turn it, up and down to tip it, wheel or pinch to zoom,
    // double-click to put it back (a pilot's card is only to pick)
    const inspect = () => !!this.cur && !this.cur.map && !this.cur.spec.pilot;
    this.canvas.addEventListener('pointerdown', e => {
      if (!inspect()) return;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.canvas.setPointerCapture(e.pointerId);
      if (this.touches.size === 2) { this.drag = null; this.pinch = { d: this.spread(), zoom: this.zoom }; }
      else this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch };
    });
    this.canvas.addEventListener('pointermove', e => {
      const p = this.touches.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (this.pinch) { this.setZoom(this.pinch.zoom * (this.pinch.d / Math.max(8, this.spread()))); this.idle = 2.5; }
      else if (this.drag) {
        this.yaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012;
        this.pitch = THREE.MathUtils.clamp(this.drag.pitch + (e.clientY - this.drag.y) * 0.008, PITCH[0], PITCH[1]);
        this.idle = 2.5;
      }
    });
    const up = (e: PointerEvent) => { this.touches.delete(e.pointerId); this.drag = null; if (this.touches.size < 2) this.pinch = null; };
    this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);
    this.canvas.addEventListener('wheel', e => { if (!inspect()) return; e.preventDefault(); this.setZoom(this.zoom * Math.exp(e.deltaY * 0.0012)); this.idle = 2.5; }, { passive: false });
    this.canvas.addEventListener('dblclick', () => { if (inspect()) this.resetView(); });
  }

  private spread() { const [a, b] = [...this.touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 1; }
  private setZoom(z: number) { this.zoom = THREE.MathUtils.clamp(z, ZOOM[0], ZOOM[1]); }
  private resetView() { this.yaw = 0; this.pitch = 0; this.zoom = 1; this.idle = 0; }

  private stage(spec: ShowSpec): Shown {
    const steps = this.makeSteps(spec);
    for (;;) { const r = steps.next(); if (r.done) return r.value; }
  }
  /** what's made of it already, if it is */
  private ready(spec: ShowSpec): Shown | undefined {
    if (isMap(spec)) { const b = this.maps.get(spec); return b && { spec, b, map: true }; }
    const b = this.built.get(stageKey(spec)); return b && { spec, b };
  }
  private *makeSteps(spec: ShowSpec): Generator<void, Shown> {
    if (isMap(spec)) return { spec, b: yield* this.maps.steps(spec, () => this.cur?.b), map: true };
    return { spec, b: yield* this.stageSteps(spec) };
  }
  /** build a stage: the ship, then (next step) the pilot */
  private *stageSteps(spec: StageSpec): Generator<void, Built> {
    const k = stageKey(spec);
    let b = this.built.get(k); if (b) return b;
    const holder = new THREE.Group(), spin = new THREE.Group(); holder.add(spin);
    const ship = buildShip(spec.ship, this.glow, null, spec.livery, spec.finale, spec.look, spec.marks, spec.fresh);
    // every ship the same size on the stage, centred on the turntable (the Hauler is far bulkier than the Phantom)
    const box = new THREE.Box3().setFromObject(ship.group), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    ship.group.position.set(-c.x, -c.y, -c.z); const fit = 1 / Math.max(sz.x, sz.z, 1e-3);
    const tilt = new THREE.Group(); tilt.add(ship.group); spin.add(tilt);
    let pilot: THREE.Group | undefined, floor = 0;
    if (spec.pilot) {
      yield;
      b = this.built.get(k); if (b) return b; // built meanwhile (a still wanted at once): this one is let go unused
      pilot = character(LOOKS[spec.pilot]); pilot.position.set(-0.42, 0.035, 0); pilot.rotation.y = 0.22; holder.add(pilot);
      spin.position.set(0.9, 1.45, 2.4); spin.scale.setScalar(2.1 * fit); tilt.rotation.x = 0.18;
    } else { spin.scale.setScalar(3.6 * fit); floor = -sz.y * 0.5 * 3.6 * fit - 0.28; }
    b = { base: baseKey(spec), holder, pilot, ship, spin, tilt, floor }; this.built.set(k, b);
    if (ship.fresh) this.glowOn(b, ship.fresh, spec.color);
    return b;
  }

  /** the glow a part has as it goes on: its own shape again, lit */
  private glowOn(b: Built, part: THREE.Group, color: string) {
    const m = b.flash = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    b.ahead = new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3()).applyMatrix4(b.holder.matrixWorld.clone().invert()).z < -0.6;
    for (const c of [...part.children]) part.add(new THREE.Mesh((c as THREE.Mesh).geometry, m));
  }
  /** the part just fitted, `t` seconds after it was bought: down onto the hull, then its glow fades */
  private poseFresh(b: Built, t: number) {
    const part = b.ship.fresh; if (!part || !b.flash) return;
    const k = Math.min(1, t / FIT.drop), g = THREE.MathUtils.clamp((t - FIT.drop) / FIT.glow, 0, 1);
    part.position.y = FIT.from * (1 - k * k * (3 - 2 * k)); b.flash.opacity = 0.85 * (1 - g) * (1 - g); b.flash.visible = g < 1;
  }
  /** let go of the stages (and pictures) of this ship with other parts on: every upgrade makes new ones */
  private dropOld(b: Built, key: string) {
    for (const [k, o] of this.built) if (o !== b && o.base === b.base) { this.built.delete(k); o.holder.removeFromParent(); disposeTree(o.holder, [this.glow]); }
    for (const [k, u] of this.stills) if (k.startsWith(`${b.base}|`) && !k.startsWith(`${key}|`)) { this.stills.delete(k); if (u.startsWith('blob:')) URL.revokeObjectURL(u); }
  }

  /** pose what's shown at time t and draw it (`compile`: only its shaders) */
  private draw(s: Shown, aspect: number, t: number, yaw: number, pitch = 0, zoom = 1, o: { fresh?: number; compile?: boolean } = {}): Promise<unknown> | void {
    const scene = s.map ? this.maps.scene : this.scene;
    if (s.map) this.maps.compose(s.b, this.cam, aspect, t); else { this.compose(s.spec, s.b, aspect, t, yaw, pitch, zoom); if (o.fresh !== undefined) this.poseFresh(s.b, o.fresh); }
    if (o.compile) return this.r.compileAsync(scene, this.cam).catch(() => undefined);
    this.r.render(scene, this.cam);
  }
  /** the time a still is taken at */
  private stillAt = (s: Shown) => (s.map ? 0 : 0.6);

  /** frame the stage for its spec at this aspect, and pose it at time t */
  private compose(spec: StageSpec, b: Built, aspect: number, t: number, yaw: number, pitch = 0, zoom = 1) {
    for (const o of this.built.values()) o.holder.visible = false;
    if (!b.holder.parent) this.scene.add(b.holder);
    b.holder.visible = true; this.poseFresh(b, Infinity);
    const c = new THREE.Color(spec.color);
    this.rim.color.copy(c); this.ring.color.copy(c).multiplyScalar(1.5); this.under.material.color.copy(c);
    this.pad.visible = this.aura.visible = !!spec.pilot; this.table.visible = !spec.pilot;
    this.aura.material.color.copy(c); this.tableRing.color.copy(c).multiplyScalar(1.3); this.tableGlow.material.color.copy(c);
    this.cam.aspect = aspect; this.cam.fov = spec.pilot ? 30 : 32;
    if (spec.pilot) {
      // the pilot full height on the left, the ship turning over their shoulder
      const tall = TALL[spec.pilot] ?? 1;
      this.cam.position.set(0.05, 1.25 * tall, -4.85 * tall * Math.max(1, 1.25 / aspect)); this.cam.lookAt(0.26, 1.02 * tall, 0.5);
      b.spin.rotation.y = Math.PI * 0.8 + yaw;
      b.spin.position.y = 1.45 * tall + Math.sin(t * 1.3) * 0.04;
      animateCharacter(b.pilot!, t, { look: [Math.sin(t * 0.45) * 0.22, 0] }); // breathing, weight shifting, glancing about
    } else {
      // dragging up or down swings the camera over the top or under the keel; the wheel moves it in and out
      const d = (spec.close ? 5.9 : 7.4) * Math.max(1, 1.3 / aspect) * zoom, el = 0.48 + pitch;
      this.cam.position.set(0, Math.sin(el) * d, -Math.cos(el) * d); this.cam.lookAt(0, spec.close ? -0.4 : -0.15, 0);
      b.spin.rotation.y = Math.PI * 0.78 + yaw;
      b.spin.position.y = Math.sin(t * 1.2) * 0.05;
      this.table.position.y = b.floor; this.table.rotation.y = yaw * 0.5;
    }
    this.cam.updateProjectionMatrix();
    // engines idling, flickering; the control surfaces working lazily, the hull humming (render/shipRig.ts)
    idleRig(b.ship, t, 1 / 60);
    b.ship.flames.forEach((f, i) => { const s = b.ship.baseFlame[i]; f.scale.set(s, s, s * (3.2 + Math.sin(t * 23 + i * 2) * 0.25)); });
    b.ship.glows.forEach((g, i) => g.scale.setScalar(b.ship.baseFlame[i] * 3.6));
  }

  /** a still of a stage, as an image URL, made now (rendered once, then cached): the race intro's card */
  still(spec: ShowSpec, w = 360, h = 270): string {
    const k = stillKey(spec, w, h);
    const hit = this.stills.get(k); if (hit) return hit;
    const s = this.stage(spec);
    this.r.setSize(w, h, false);
    this.draw(s, w / h, this.stillAt(s), 0);
    const url = this.canvas.toDataURL('image/webp', 0.9);
    this.stills.set(k, url);
    if (this.cur) this.size(); // back to the live card's size
    return url;
  }

  /**
   * A card's still if it's made; if not, null, and it's made in the background: the card's <img data-still=key> gets
   * it when it's done (see ui/shipBits.ts stageHtml).
   */
  stillLater(spec: StageSpec, w = 360, h = 270): { url: string | null; key: string } {
    const k = stillKey(spec, w, h), url = this.stills.get(k);
    if (url) return { url, key: k };
    if (!this.queue.some(j => j.k === k)) this.queue.push({ k, spec, w, h });
    void this.work();
    return { url: null, key: k };
  }

  /**
   * Move the live view into `host` (a .stage element), showing `spec`; null takes it away. A stage not made yet is
   * made in the background first (the card shows its still meanwhile).
   */
  attach(host: HTMLElement | null, spec?: ShowSpec) {
    const prev = this.waiting ? this.waiting.prev : this.cur?.b, was = this.cur;
    this.host?.classList.remove('live');
    this.host = host; this.cur = null; this.waiting = null; this.cap.remove();
    if (spec && !isMap(spec)) this.maps.clear(); // (past the track cards)
    if (!host || !spec || !this.live) { this.canvas.remove(); return; } // (Low quality: stills only)
    const s = this.ready(spec);
    if (!s || !this.compiled.has(s.b)) {
      // the same ship with another part on: the one there stays in view until the new one is made
      if (was && !isMap(spec) && was.b.base === baseKey(spec)) this.goLive(host, was, was.b, false); else this.canvas.remove();
      this.waiting = { host, spec, prev }; void this.work(); return;
    }
    this.goLive(host, s, prev);
  }
  private goLive(host: HTMLElement, s: Shown, prev: Shown['b'] | undefined, settled = true) {
    this.host = host;
    if (this.canvas.parentElement !== host) host.append(this.canvas);
    host.classList.add('live');
    if (prev?.base !== s.b.base) this.resetView();
    this.cur = s; this.fitT = Infinity;
    if (s.map) { this.t = 0; this.capOf = ''; this.cap.textContent = ''; host.append(this.cap); }
    else if (settled) {
      const { spec, b } = s;
      this.dropOld(b, stageKey(spec));
      if (spec.fresh && b.ship.fresh) {
        // watch it go on: turned to the end of the ship it is on, the short way round
        const to = b.ahead ? Math.PI * 0.74 : 0, turn = Math.PI * 2;
        this.fitT = 0; this.turnTo = to + Math.round((this.yaw - to) / turn) * turn;
      }
    }
    this.size();
  }

  /** the background work: the waiting card's stage first, then the stills, a step a frame */
  private async work() {
    if (this.working) return;
    this.working = true;
    try {
      for (;;) {
        await frame();
        const w = this.waiting;
        if (w && !w.host.isConnected) { this.waiting = null; continue; }
        const job = w ? undefined : this.queue.shift();
        const spec = w?.spec ?? job?.spec; if (!spec) break;
        if (job && this.stills.has(job.k)) continue;
        let s = this.ready(spec);
        if (!s) {
          const steps = this.makeSteps(spec); let due = performance.now(), room = 4;
          // (a track's model is made of many small steps: as many a frame as fit in a few milliseconds, more where frames are long anyway)
          for (let r = steps.next(); ; r = steps.next()) {
            if (r.done) { s = r.value; break; }
            if (performance.now() - due > room) { const t = performance.now(); await frame(); if (w && isMap(w.spec) && this.waiting !== w) break; due = performance.now(); room = Math.min(40, Math.max(4, (due - t) * 0.3)); } // (another card has focus by now: leave it)
          }
          if (!s) continue;
        }
        if (!this.compiled.has(s.b)) {
          // its shaders, off the main thread where the browser can (KHR_parallel_shader_compile)
          await this.draw(s, 4 / 3, this.stillAt(s), 0, 0, 1, { compile: true });
          this.compiled.add(s.b);
          await frame();
        }
        if (w) { if (this.waiting === w) { this.waiting = null; this.goLive(w.host, s, w.prev); } continue; }
        if (job && !this.stills.has(job.k)) await this.paint(job, s);
      }
    } finally { this.working = false; }
  }
  /** draw a still and hand it to the cards waiting for it (encoded off the main thread) */
  private async paint(job: { k: string; w: number; h: number }, s: Shown) {
    this.r.setSize(job.w, job.h, false);
    this.draw(s, job.w / job.h, this.stillAt(s), 0);
    const blob = new Promise<Blob | null>(res => this.canvas.toBlob(res, 'image/webp', 0.9)); // (takes the picture now)
    this.redrawLive(); // the canvas is the live card's: put its view back this same frame
    const got = await blob;
    if (this.stills.has(job.k)) return;
    const url = got ? URL.createObjectURL(got) : null; if (!url) return;
    this.stills.set(job.k, url);
    for (const img of document.querySelectorAll<HTMLImageElement>('img[data-still]')) {
      if (img.dataset.still !== job.k) continue;
      img.src = url; void img.decode().catch(() => undefined).then(() => { delete img.dataset.still; });
    }
  }
  /** draw the live card again as it was (after a still was drawn on its canvas) */
  private redrawLive() {
    const host = this.host, cur = this.cur;
    if (!cur || !host || !host.isConnected || host.clientWidth < 8 || host.clientHeight < 8) return;
    this.size();
    this.draw(cur, host.clientWidth / host.clientHeight, this.t, this.yaw, this.pitch, this.zoom);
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
    this.fitT += dt;
    if (this.idle > 0) this.idle -= dt;
    else if (!this.drag) { if (this.fitT < FIT.drop + 0.35) this.yaw += (this.turnTo - this.yaw) * (1 - Math.exp(-dt * 7)); else this.yaw += dt * 0.35; }
    this.size();
    this.draw(cur, host.clientWidth / host.clientHeight, this.t, this.yaw, this.pitch, this.zoom, { fresh: this.fitT });
    if (cur.map) {
      const at = cur.b.model.where(this.t + 3), name = at?.name ?? '';
      if (name !== this.capOf) { this.capOf = name; this.cap.classList.toggle('on', !!at); if (at) { this.cap.textContent = name; this.cap.style.setProperty('--sec', at.color); } }
    }
  }
}
