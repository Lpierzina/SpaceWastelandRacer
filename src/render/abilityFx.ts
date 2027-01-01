import * as THREE from 'three';
import type { Bomb, Ship } from '../game/race';
import { ABILITY } from '../game/race';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { comfort } from './comfort';
import { lensFade } from './lens';

/** glowing beads along a tow cable */
const BEADS = 28;
interface Per { ship: Ship; color: THREE.Color; aura: THREE.Sprite; shield: THREE.Mesh; cable: THREE.Line; beads: THREE.Points; hookHead: THREE.Sprite; /** seconds left of a Juice Up's glow */ juice: number }
/** a mining charge on the track: its body, the lamp on it, the red light it throws, and the shell that shows how far it reaches */
interface Mine { root: THREE.Group; body: THREE.Mesh; lamp: THREE.Sprite; halo: THREE.Sprite; reach: THREE.Mesh; id: number; phase: number }
interface Blast { ball: THREE.Mesh; core: THREE.Sprite; shell: THREE.Mesh; t: number }

/** how many bombs (and blasts) can be on the screen at once: one lasts three seconds, and its ship's next is at least nine away */
const MINES = 4, JUICE = 0.9;
/** how often a bomb's lamp blinks (a second), with `fuse` seconds to go */
export const blinkRate = (fuse: number) => 2 + 7 * (1 - Math.min(1, Math.max(0, fuse / ABILITY.bombDrop.fuse))) ** 1.5;

/** how solid the ram shield looks with `left` seconds to go */
export function shieldOpacity(left: number, calm: boolean) {
  const R = ABILITY.ramCharge, up = Math.min(1, Math.max(0, 1 - (R.time - left) / 0.7));
  if (left >= R.warn) return 0.26 + 0.22 * up;
  return calm ? 0.08 + 0.18 * (left / R.warn) : Math.floor(left * 5) % 2 ? 0.3 : 0.07;
}

/**
 * Visuals for the racers' abilities: the Tow Hook cable, the Phase Dash aura, the Ram Charge shield bubble,
 * the EMP shockwave and the static crackle on jammed ships, the Bomber's charges and their blasts, the Junky's Juice Up.
 */
export class AbilityFx {
  readonly group = new THREE.Group();
  private per: Per[] = [];
  private waves: { mesh: THREE.Mesh; t: number }[] = [];
  private shieldGeo = new THREE.IcosahedronGeometry(1, 1);
  private waveGeo = new THREE.IcosahedronGeometry(1, 2);

  private mines: Mine[] = [];
  private blasts: Blast[] = [];
  private bombGeo: THREE.BufferGeometry | null = null;
  private ballGeo = new THREE.IcosahedronGeometry(1, 3);

  constructor(private glow: THREE.Texture) {}

  /**
   * The bombs and blasts, made when the grid has a Bomber on it (hidden, so their shaders are ready before the first drop).
   * A bomb: an iron ball in a yellow band, studded, a cap with a red lamp on it.
   */
  private makeMines() {
    if (this.mines.length) return;
    const paint = (g: THREE.BufferGeometry, hex: number) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
    const parts = [paint(new THREE.SphereGeometry(2.7, 24, 16), 0x3a3d46), paint(new THREE.TorusGeometry(2.7, 0.34, 8, 28).rotateX(Math.PI / 2), 0xffb82a), paint(new THREE.CylinderGeometry(0.95, 1.15, 0.9, 12).translate(0, 2.95, 0), 0xb8bec8), paint(new THREE.CylinderGeometry(0.95, 1.15, 0.7, 12).translate(0, -2.85, 0), 0xb8bec8)];
    for (let i = 0; i < 12; i++) { const up = i < 6 ? 1 : -1, a = ((i % 6) / 6) * Math.PI * 2, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * 0.8, up * 0.6, Math.sin(a) * 0.8)); parts.push(paint(new THREE.ConeGeometry(0.42, 1.0, 8).translate(0, 3.0, 0).applyQuaternion(q), 0xffb82a)); }
    this.bombGeo = mergeGeometries(parts)!; for (const p of parts) p.dispose();
    const bodyM = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.45, emissive: 0xff2a10, emissiveIntensity: 0 });
    const spr = (c: number) => { const s = new THREE.Sprite(lensFade(new THREE.SpriteMaterial({ map: this.glow, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))); return s; };
    const shell = (geo: THREE.BufferGeometry, c: number, wire: boolean) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, wireframe: wire, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    for (let i = 0; i < MINES; i++) {
      const root = new THREE.Group(), body = new THREE.Mesh(this.bombGeo, bodyM.clone()), lamp = spr(0xffb0a0), halo = spr(0xff3018), reach = shell(this.waveGeo, 0xff5a30, true);
      body.scale.setScalar(1.35); lamp.position.y = 5; root.add(body, lamp, halo, reach); root.visible = false; this.group.add(root);
      this.mines.push({ root, body, lamp, halo, reach, id: 0, phase: 0 });
      const ball = shell(this.ballGeo, 0xff7a28, false), core = spr(0xffd8a0), wave = shell(this.waveGeo, 0xffb070, true);
      ball.visible = core.visible = wave.visible = false; this.group.add(ball, core, wave); this.blasts.push({ ball, core, shell: wave, t: 9 });
    }
    bodyM.dispose();
  }

  /** every bomb out there: turning slowly, its lamp blinking faster as the fuse burns down (brightening instead, with Reduce flashing) */
  drawBombs(bombs: readonly Bomb[], dt: number, place: (b: Bomb, at: THREE.Vector3) => void) {
    if (bombs.length && !this.mines.length) this.makeMines();
    for (let i = 0; i < this.mines.length; i++) {
      const m = this.mines[i], b = bombs[i]; m.root.visible = !!b; if (!b) continue;
      if (m.id !== b.id) { m.id = b.id; m.phase = 0; }
      place(b, m.root.position); m.body.rotation.set(0.35, m.body.rotation.y + dt * 1.6, 0.2);
      m.phase += dt * blinkRate(b.fuse);
      const u = m.phase % 1, near = 1 - b.fuse / ABILITY.bombDrop.fuse, on = comfort.calm ? 0.45 + 0.55 * near : u < 0.5 ? 1 - u * 0.6 : 0.12;
      (m.body.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.1 + 0.55 * on;
      m.lamp.scale.setScalar(4 + 5 * on); m.lamp.material.opacity = 0.35 + 0.65 * on;
      m.halo.scale.setScalar(16 + 12 * on); m.halo.material.opacity = 0.12 + 0.42 * on;
      // a faint shell runs out to the rim of the blast with every blink: this far, and no nearer
      const w = comfort.calm ? 1 : Math.min(1, u * 1.5); m.reach.scale.setScalar(4 + (ABILITY.bombDrop.blast - 4) * w); m.reach.rotation.y += dt * 0.3;
      (m.reach.material as THREE.MeshBasicMaterial).opacity = comfort.calm ? 0.035 + 0.04 * near : 0.16 * (1 - w) ** 0.7;
    }
  }

  /** a bomb goes off: a ball of fire, a white-hot middle, a shell of rock dust out past its reach */
  blast(at: THREE.Vector3) {
    this.makeMines();
    const b = this.blasts.reduce((a, q) => (q.t > a.t ? q : a)); b.t = 0;
    for (const o of [b.ball, b.core, b.shell]) { o.position.copy(at); o.visible = true; }
  }

  /** the Boost Junky's bar filling: a lime glow that swells and drains away */
  juice(ship: Ship) { const p = this.per.find(q => q.ship === ship); if (p) p.juice = JUICE; }

  setShips(ships: Ship[]) {
    this.clearShips();
    for (const ship of ships) {
      const color = new THREE.Color(ship.racer.color);
      const sprite = (c: THREE.Color, size: number) => {
        const s = new THREE.Sprite(lensFade(new THREE.SpriteMaterial({ map: this.glow, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
        s.scale.setScalar(size); s.visible = false; this.group.add(s); return s;
      };
      const aura = sprite(color, 22);
      const shield = new THREE.Mesh(this.shieldGeo, new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.35), wireframe: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
      shield.visible = false; this.group.add(shield);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
      const cable = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffc080, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      cable.frustumCulled = false; cable.visible = false; this.group.add(cable);
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(BEADS * 3), 3));
      const beads = new THREE.Points(bg, lensFade(new THREE.PointsMaterial({ color: 0xffb060, size: 2.6, map: this.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      beads.frustumCulled = false; beads.visible = false; this.group.add(beads);
      const hookHead = sprite(new THREE.Color(0xffb060), 12);
      this.per.push({ ship, color, aura, shield, cable, beads, hookHead, juice: 0 });
    }
    if (ships.some(s => s.ability === 'bombDrop')) this.makeMines();
    for (const m of this.mines) { m.root.visible = false; m.id = 0; } for (const b of this.blasts) b.t = 9;
  }

  /** EMP pulse: a shockwave sphere growing out to the pulse's range */
  emp(at: THREE.Vector3) {
    const m = new THREE.Mesh(this.waveGeo, new THREE.MeshBasicMaterial({ color: 0x5ff6ff, wireframe: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(at); m.scale.setScalar(4); this.group.add(m); this.waves.push({ mesh: m, t: 0 });
  }

  /** `posOf` gives a ship's rendered (interpolated) world position */
  update(dt: number, time: number, posOf: (s: Ship) => THREE.Vector3 | null) {
    for (const p of this.per) {
      const sh = p.ship, pos = posOf(sh);
      const alive = !!pos && sh.respawn <= 0;
      const phasing = alive && sh.phasing, ramming = alive && sh.ramming, jammed = alive && sh.jammed > 0;
      // phase dash: a pulsing aura in the racer's colour; jammed: flickering blue static
      p.juice = Math.max(0, p.juice - dt);
      const left = alive ? sh.juice / (ABILITY.juiceUp.topMul - 1) : 0; // a Juice Up still at work: a green glow that goes as it wears off
      p.aura.visible = phasing || jammed || (alive && p.juice > 0) || left > 0;
      if (p.aura.visible && pos) {
        p.aura.position.copy(pos);
        const m = p.aura.material;
        if (phasing) { m.color.copy(p.color); m.opacity = 0.55 + Math.sin(time * 30) * 0.25; p.aura.scale.setScalar(20 + Math.sin(time * 12) * 3); }
        else if (!jammed) { const u = 1 - p.juice / JUICE, up = Math.min(1, u * 6); m.color.setHex(0xb4ff3c); m.opacity = Math.max((comfort.calm ? 0.35 : 0.8) * up * (1 - u), 0.35 * left); p.aura.scale.setScalar(12 + 22 * up - 19 * u); }
        else { m.color.setHex(0x6ad8ff); m.opacity = comfort.calm ? 0.4 : Math.random() < 0.45 ? 0.8 : 0.1; p.aura.scale.setScalar(12 + Math.random() * 8); }
      }
      // ram charge: a spinning shield bubble, bright as it goes up, then see-through enough to fly behind for 10 s; in its last
      // seconds it flickers (fades, with Reduce flashing), so it doesn't drop with debris in front of you unseen
      p.shield.visible = ramming;
      if (ramming && pos) {
        p.shield.position.copy(pos); p.shield.scale.setScalar(ABILITY.ramCharge.reach * 0.62 + Math.sin(time * 18) * 0.4);
        p.shield.rotation.set(time * 1.3, time * 2.1, 0);
        (p.shield.material as THREE.MeshBasicMaterial).opacity = shieldOpacity(sh.remote ? Infinity : sh.abilityT, comfort.calm); // (another player's time left isn't sent)
      }
      // tow hook: a taut cable to the target
      const t = alive ? sh.hookTarget : null, tp = t ? posOf(t) : null;
      p.cable.visible = p.beads.visible = p.hookHead.visible = !!(t && tp && pos);
      if (t && tp && pos) {
        const a = p.cable.geometry.attributes.position as THREE.BufferAttribute;
        a.setXYZ(0, pos.x, pos.y, pos.z); a.setXYZ(1, tp.x, tp.y, tp.z); a.needsUpdate = true;
        // beads stream along the cable toward the target
        const b = p.beads.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < BEADS; i++) { const f = ((i + time * 6) % BEADS) / BEADS; b.setXYZ(i, pos.x + (tp.x - pos.x) * f, pos.y + (tp.y - pos.y) * f, pos.z + (tp.z - pos.z) * f); }
        b.needsUpdate = true;
        (p.cable.material as THREE.LineBasicMaterial).opacity = 0.75 + Math.sin(time * 40) * 0.25;
        p.hookHead.position.copy(tp); p.hookHead.material.opacity = 0.9;
      }
    }
    if (this.blasts.length) this.stepBlasts(dt);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt;
      const f = w.t / 0.7;
      if (f >= 1) { this.group.remove(w.mesh); (w.mesh.material as THREE.Material).dispose(); this.waves.splice(i, 1); continue; }
      w.mesh.scale.setScalar(4 + (ABILITY.empPulse.range - 4) * (1 - (1 - f) * (1 - f)));
      w.mesh.rotation.y += dt * 0.8;
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - f) * (comfort.calm ? 0.55 : 1);
    }
  }

  private stepBlasts(dt: number) {
    const calm = comfort.calm ? 0.45 : 1, R = ABILITY.bombDrop.blast;
    for (const b of this.blasts) {
      if (b.t > 1) { if (b.ball.visible) b.ball.visible = b.core.visible = b.shell.visible = false; continue; }
      b.t += dt;
      const f = Math.min(1, b.t / 0.55), g = Math.min(1, b.t / 0.85), out = 1 - (1 - f) ** 3;
      b.ball.scale.setScalar(3 + R * 0.34 * out); (b.ball.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - f) ** 3 * calm; // (seen for the first moments; then the fire and smoke are its own: exhaust.ts)
      b.core.scale.setScalar(16 + R * 0.9 * out); b.core.material.opacity = 0.8 * (1 - f) ** 3 * calm;
      b.shell.scale.setScalar(4 + (R * 1.15 - 4) * (1 - (1 - g) ** 2)); b.shell.rotation.y += dt; (b.shell.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - g) ** 1.4 * calm;
    }
  }

  private clearShips() {
    for (const p of this.per) {
      for (const o of [p.aura, p.shield, p.cable, p.beads, p.hookHead]) {
        this.group.remove(o);
        ((o as THREE.Mesh).material as THREE.Material).dispose();
      }
      p.cable.geometry.dispose(); p.beads.geometry.dispose();
    }
    this.per = [];
  }

  dispose() {
    this.clearShips();
    for (const w of this.waves) { this.group.remove(w.mesh); (w.mesh.material as THREE.Material).dispose(); }
    this.waves = [];
    for (const m of this.mines) for (const o of [m.body, m.lamp, m.halo, m.reach]) (o.material as THREE.Material).dispose();
    for (const b of this.blasts) for (const o of [b.ball, b.core, b.shell]) (o.material as THREE.Material).dispose();
    this.mines = []; this.blasts = []; this.bombGeo?.dispose(); this.ballGeo.dispose();
    this.shieldGeo.dispose(); this.waveGeo.dispose();
  }
}
