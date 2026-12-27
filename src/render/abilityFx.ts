import * as THREE from 'three';
import type { Ship } from '../game/race';
import { ABILITY } from '../game/race';
import { comfort } from './comfort';
import { lensFade } from './lens';

/** glowing beads along a tow cable */
const BEADS = 28;
interface Per { ship: Ship; color: THREE.Color; aura: THREE.Sprite; shield: THREE.Mesh; cable: THREE.Line; beads: THREE.Points; hookHead: THREE.Sprite }

/** how solid the ram shield looks with `left` seconds to go */
export function shieldOpacity(left: number, calm: boolean) {
  const R = ABILITY.ramCharge, up = Math.min(1, Math.max(0, 1 - (R.time - left) / 0.7));
  if (left >= R.warn) return 0.26 + 0.22 * up;
  return calm ? 0.08 + 0.18 * (left / R.warn) : Math.floor(left * 5) % 2 ? 0.3 : 0.07;
}

/**
 * Visuals for the racers' abilities: the Tow Hook cable, the Phase Dash aura, the Ram Charge shield bubble,
 * the EMP shockwave and the static crackle on jammed ships.
 */
export class AbilityFx {
  readonly group = new THREE.Group();
  private per: Per[] = [];
  private waves: { mesh: THREE.Mesh; t: number }[] = [];
  private shieldGeo = new THREE.IcosahedronGeometry(1, 1);
  private waveGeo = new THREE.IcosahedronGeometry(1, 2);

  constructor(private glow: THREE.Texture) {}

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
      this.per.push({ ship, color, aura, shield, cable, beads, hookHead });
    }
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
      p.aura.visible = phasing || jammed;
      if (p.aura.visible && pos) {
        p.aura.position.copy(pos);
        const m = p.aura.material;
        if (phasing) { m.color.copy(p.color); m.opacity = 0.55 + Math.sin(time * 30) * 0.25; p.aura.scale.setScalar(20 + Math.sin(time * 12) * 3); }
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
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt;
      const f = w.t / 0.7;
      if (f >= 1) { this.group.remove(w.mesh); (w.mesh.material as THREE.Material).dispose(); this.waves.splice(i, 1); continue; }
      w.mesh.scale.setScalar(4 + (ABILITY.empPulse.range - 4) * (1 - (1 - f) * (1 - f)));
      w.mesh.rotation.y += dt * 0.8;
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - f) * (comfort.calm ? 0.55 : 1);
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
    this.shieldGeo.dispose(); this.waveGeo.dispose();
  }
}
