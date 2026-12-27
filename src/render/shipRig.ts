import * as THREE from 'three';
import type { ShipKind } from '../data/racers';
import type { ShipModel } from './shipMesh';

/**
 * A racing ship's moving parts, driven each frame from what it is doing (visual only: nothing here reaches the race).
 *
 * - Control surfaces turn on their hinges toward the stick: ailerons and elevons with the bank and the pitch, rudders
 *   and the Drone's vectoring vanes with the turn, the Phantom's canards with the pitch. Eased, never snapping.
 * - The engine bells glow with the throttle and flare on boost; the throats burn brighter.
 * - The hull shakes with its engines, each kind its own way (the Scrap Comet rattles, the Hauler thrums slow and heavy,
 *   the Phantom barely hums, the Drone floats still, the Bomber shudders like a rock drill, the Boost Junky buzzes).
 * - Damage shows on the hull as it is lost (a panel sprung loose, then a breach), and goes again when it is mended.
 * - The white tail light blinks; the Drone's sensor ring turns.
 */
export interface RigInput {
  /** the bank, -1..1 (+ banking to port, as the hull is drawn) */ roll: number;
  /** -1..1 (+ nose up) */ pitch: number;
  /** -1..1 (+ turning to starboard) */ yaw: number;
  /** 0..1 how hard the engines burn; 0..1 boost */ thrust: number; boost: number;
  /** 0..1 of the hull lost */ damage: number;
  dt: number; t: number;
}

/** hull shake per kind: amplitude (world units), frequency (Hz), how much of it is a slow heave */
const SHAKE: Record<ShipKind, [number, number, number]> = {
  scrap: [0.014, 23, 0.2],
  phantom: [0.003, 41, 0],
  hauler: [0.022, 9, 0.5],
  drone: [0, 0, 0],
  bomber: [0.02, 13, 0.4],
  junky: [0.012, 34, 0.05],
};

const _q = new THREE.Quaternion();
const clamp = (v: number, a = -1, b = 1) => (v < a ? a : v > b ? b : v);

export function rigShip(m: ShipModel, i: RigInput) {
  const k = 1 - Math.exp(-9 * i.dt);
  for (const s of m.surfaces) {
    const want = clamp(s.gain[0] * i.roll + s.gain[1] * i.pitch + s.gain[2] * i.yaw) * s.max;
    s.cur += (want - s.cur) * k;
    s.pivot.quaternion.setFromAxisAngle(s.axis, s.cur);
  }
  for (const sp of m.spinners) sp.obj.quaternion.copy(_q.setFromAxisAngle(sp.axis, i.t * sp.rate));
  // the engines' heat: the bells glow with the throttle, flare on boost
  const heat = 0.12 + i.thrust * 0.45 + i.boost * 0.55;
  m.heat.emissiveIntensity += (heat - m.heat.emissiveIntensity) * (1 - Math.exp(-4 * i.dt));
  m.throat.color.copy(m.throatBase).multiplyScalar(0.55 + i.thrust * 0.5 + i.boost * 0.6);
  // the hull shakes with its engines (the group keeps the flight path; only the hull inside it moves)
  const [amp, f, heave] = SHAKE[m.kind];
  if (amp) {
    const a = amp * (0.35 + i.thrust * 0.65) * (1 + i.boost * 0.8), w = i.t * f * Math.PI * 2;
    m.hull.position.set(
      a * 0.5 * Math.sin(w * 1.31 + 1.7),
      a * ((1 - heave) * Math.sin(w) * Math.sin(w * 0.37 + 0.4) + heave * Math.sin(w * 0.13)),
      a * 0.3 * Math.sin(w * 0.71 + 0.9),
    );
  }
  for (const d of m.damage) d.obj.visible = i.damage >= d.at;
  if (m.strobe) m.strobe.opacity = (i.t % 1.4) < 0.09 ? 1 : 0.18;
}

/** an idle pose for previews (garage, menus): a slow lazy roll and pitch, the engines ticking over */
export function idleRig(m: ShipModel, t: number, dt: number) {
  rigShip(m, { roll: Math.sin(t * 0.9) * 0.6, pitch: Math.sin(t * 0.6 + 1) * 0.35, yaw: Math.sin(t * 0.45 + 2) * 0.5, thrust: 0.35, boost: 0, damage: 0, dt, t });
}
