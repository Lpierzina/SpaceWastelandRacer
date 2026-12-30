import * as THREE from 'three';
import { buildShip } from './shipMesh';
import type { ShipKind } from '../data/racers';
import { type Cues, Screen } from './sceneKit';
import type { Lamps } from './mentorRooms';

/** What the debrief places share (render/mentorScene.ts, render/deepPlaces.ts, render/proPlaces.ts). */

export const lerpA = (a: number, b: number, k: number) => a + (b - a) * k;

export interface Shot { a: THREE.Vector3; b: THREE.Vector3; /** a point, or how far below the mentor's eyes to aim */ look: THREE.Vector3 | number }
export interface Place {
  mentor: THREE.Group;
  /** what the mentor is looking at while busy */
  busy: THREE.Vector3;
  /** the place, the mentor, the mentor from another side, the logs, close */
  shots: [Shot, Shot, Shot, Shot, Shot];
  /** others in the place whose faces live */
  others: THREE.Group[];
  update(t: number, dt: number): void;
  /** the newest log arrives */
  reveal(): void;
  ambience: 'space' | 'interior';
}
export interface Ctx {
  scene: THREE.Scene; glow: THREE.Texture; sky: THREE.Texture | null; env: THREE.Texture; rand: () => number; low: boolean; lamps: Lamps;
  /** how many circuits are claimed, this one included */ n: number;
  /** log titles, c1 up to this one */ titles: string[];
  /** the scene: its clock and its sounds */ ms: { readonly time: number; onBlast: ((volume: number, big: boolean) => void) | null; onClang: ((volume: number) => void) | null; onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null };
}

/** a race ship parked: engines cold, `len` long, its belly on y = 0 */
export function parked(kind: ShipKind, glow: THREE.Texture, env: THREE.Texture, len: number, engines = false) {
  const m = buildShip(kind, glow, env);
  if (!engines) { for (const f of m.flames) f.visible = false; for (const s of m.glows) s.visible = false; }
  // nav lights sized for a ship at racing distance are blobs this close, and the lit trim blooms; a cold engine's throat is dark
  m.lit.color.multiplyScalar(engines ? 0.6 : 0.3);
  const box = new THREE.Box3().setFromObject(m.group), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const k = len / Math.max(sz.x, sz.z, 1e-3);
  m.group.traverse(o => {
    if (o instanceof THREE.Sprite && !m.glows.includes(o)) o.scale.setScalar(0.22 / k); // about a hand across
    const mat = (o as THREE.Mesh).material;
    if (!engines && mat instanceof THREE.MeshBasicMaterial && !mat.toneMapped && (o as THREE.Mesh).geometry?.type === 'CircleGeometry') mat.color.multiplyScalar(0.12);
    // a mirror-smooth canopy catches the hangar lights in a pinpoint the bloom turns into a flare; a little haze on it
    if (mat instanceof THREE.MeshStandardMaterial && mat.roughness < 0.2) { mat.roughness = 0.4; mat.envMapIntensity *= 0.5; }
  });
  m.group.position.set(-c.x, -box.min.y, -c.z);
  const holder = new THREE.Group(); holder.add(m.group); holder.scale.setScalar(k);
  return holder;
}

/** a log as each people keeps it: a card, a page, a tag; `n` its circuit, `title` the log's */
export function logCard(w: number, h: number, n: number, title: string, bg: string, ink: string, accent: string, px = 256) {
  const s = new Screen(w, h, bg, px);
  const [a, b] = title.split(' · ');
  s.lines([{ text: `C${String(n).padStart(2, '0')}`, size: Math.round(px * 0.17), color: accent, weight: 900 }, { text: a ?? '', size: Math.round(px * 0.1), color: ink, weight: 800 },
    { text: b ?? '', size: Math.round(px * 0.085), color: ink, weight: 600 }]);
  (s.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.62);
  return s;
}

// ---------------------------------------------------------------- who hears it (render/hearIt.ts)
export interface Vignette { update(t: number, dt: number): void; shot(t: number, cam: THREE.PerspectiveCamera, look: THREE.Vector3): number }
export interface HearCtx { scene: THREE.Scene; glow: THREE.Texture; env: THREE.Texture; rand: () => number; low: boolean; cues: Cues; hear: Ctx['ms'] }
/** the second line: the payoff (story time) */
export const HEAR_B = 6.2;
/** The log on a big screen, as every people's broadcast shows it. */
export function logScreen(w: number, h: number, accent: string) {
  const s = new Screen(w, h, '#03060a', 768);
  s.lines([{ text: 'OPEN CHANNEL · THE VEIL HEART', size: 34, color: accent }, { text: 'NODE 0 · LOG · 06:11:00', size: 46, color: '#ffffff' },
    { text: 'ORDER: FIRE · ALL UNITS', size: 52, color: '#ff5a6a' }, { text: 'SIGNED: HDS FIELD SUPPORT', size: 52, color: '#ff5a6a' },
    { text: 'HUMAN INPUT: NONE', size: 46, color: '#ffffff' }], accent);
  return s;
}
