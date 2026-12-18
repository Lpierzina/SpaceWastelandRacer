import * as THREE from 'three';
import type { Quality } from '../core/save';
import { rng } from '../core/rng';
import { greeble } from './greeble';
import { HullKit, hullLettering, windowRowTexture, windowStrip, type HullMats } from './hullKit';
import { buildCoalition } from './capitalCoalition';
import { buildThrask } from './capitalThrask';

/**
 * The capital-ship registry: every big warship family in one place, so the opening battle, the story scenes and (in
 * time) the wrecks on the tracks all build the same ships from the same recipes.
 *
 * A definition says who flew it (faction), what it is (class), what it is called, how long it is, which damage states
 * it can be built in today, and whether it fought at Lyra's Veil. `buildCapital` turns one into a scene object with:
 * - attachment points: engines (for glows and trails), guns, flak, fire points, running lights, camera poses;
 * - simplified collision: a few boxes in the ship's frame (the hulls' main sections), for scenes and tracks that
 *   need them; nothing here touches the race simulation;
 * - quality levels: low builds fewer small parts and no greebles; medium and high add greebles and a far LOD.
 *
 * Ashfall Belt hulls (the salvage carriers) and the Choir's black ships will join the registry in a later stage.
 * Ashfall hulls are marked `historical: false`: the Belt was never in the battle.
 */

export type CapitalFaction = 'coalition' | 'thrask' | 'choir' | 'belt';
export type CapitalClass = 'carrier' | 'cruiser' | 'dreadnought';
export type DamageState = 'intact' | 'damaged' | 'wrecked';
export type Detail = Quality;

export interface CameraPose { pos: THREE.Vector3; look: THREE.Vector3 }
export interface CapitalAttach {
  /** engine mouths: position just behind the bell, and its radius */
  engines: { p: THREE.Vector3; r: number }[];
  /** main battery muzzles */
  guns: THREE.Vector3[];
  /** point-defence (flak) mounts */
  flak: THREE.Vector3[];
  /** where fires burn when the hull is hit */
  fires: THREE.Vector3[];
  /** running lights */
  lights: { p: THREE.Vector3; color: number; size: number }[];
  /** lit window strips on the +Z flank (mirrored to -Z unless `side` is given) */
  windows: { x: number; y: number; z: number; len: number; h: number; bright?: boolean; amber?: boolean; side?: 1 | -1 }[];
  /** painted names, on both flanks; `yaw` turns the +Z plate to follow a tapering flank */
  letters: { text: string; x: number; y: number; z: number; len: number; h: number; yaw?: number }[];
  cameras: Record<'hero' | 'broadside' | 'stern' | 'bridge', CameraPose>;
}

export interface CapitalDef {
  id: string;
  faction: CapitalFaction;
  cls: CapitalClass;
  /** display name */
  name: string;
  /** one line for tools and docs */
  note: string;
  /** default overall length, world units */
  length: number;
  /** states this hull can be built in today */
  states: DamageState[];
  /** fought at Lyra's Veil, twelve years ago */
  historical: boolean;
  build(k: HullKit, L: number, detail: Detail): CapitalAttach;
}

export const CAPITALS: CapitalDef[] = [
  { id: 'coalition.dauntless', faction: 'coalition', cls: 'carrier', name: 'CSV Dauntless', length: 2200, states: ['intact', 'wrecked'], historical: true,
    note: 'Coalition 7th Fleet flagship. Layered flight decks, island to port, three big engines. Broke in two at Lyra\'s Veil.',
    build: (k, L, d) => buildCoalition(k, { L, carrier: true, name: 'DAUNTLESS', detail: d }) },
  { id: 'coalition.cruiser', faction: 'coalition', cls: 'cruiser', name: 'Coalition line cruiser', length: 1000, states: ['intact'], historical: true,
    note: 'The 7th Fleet\'s line: the Dauntless\'s spine, prow and engines with one flight deck and a low superstructure.',
    build: (k, L, d) => buildCoalition(k, { L, carrier: false, detail: d }) },
  { id: 'thrask.unbroken-oath', faction: 'thrask', cls: 'dreadnought', name: 'TSV Unbroken Oath', length: 1600, states: ['intact'], historical: true,
    note: 'Hegemony flagship, Admiral Tuvak\'s. A broad armoured bow, four segments, ribs, two great amber engines.',
    build: (k, L, d) => buildThrask(k, { L, flagship: true, name: 'UNBROKEN OATH', detail: d }) },
  { id: 'thrask.dreadnought', faction: 'thrask', cls: 'dreadnought', name: 'Hegemony dreadnought', length: 1000, states: ['intact'], historical: true,
    note: 'The Hegemony\'s line: the same forge pattern as the Oath, smaller.',
    build: (k, L, d) => buildThrask(k, { L, flagship: false, detail: d }) },
];

export function capitalById(id: string): CapitalDef {
  const d = CAPITALS.find(c => c.id === id);
  if (!d) throw new Error(`unknown capital ship ${id}`);
  return d;
}

/** colours of each family; materials are shared by every ship of a faction in a scene */
const PALETTE: Record<'coalition' | 'thrask', { hull: number; panel: number; dark: number; trim: number; paint: number; glow: number; window: string[]; engine: number; panelSize: number }> = {
  coalition: { hull: 0x7c92a6, panel: 0x596c80, dark: 0x252b32, trim: 0xb8c4cf, paint: 0xe2e8ee, glow: 0xd6f0ff, window: ['#dff4ff', '#bfe6ff', '#fff2d8'], engine: 0xbfe2ff, panelSize: 16 },
  thrask: { hull: 0x6e5d55, panel: 0x54453f, dark: 0x221a18, trim: 0xa8632e, paint: 0x8e2a1e, glow: 0xffa53a, window: ['#ffc070', '#ffa040', '#ffd8a0'], engine: 0xffa040, panelSize: 20 },
};

export interface CapitalMaterials { mats: HullMats; windows: THREE.Texture; engine: number; faction: CapitalFaction }

export function familyMaterials(faction: CapitalFaction): CapitalMaterials {
  const p = PALETTE[faction === 'thrask' ? 'thrask' : 'coalition'];
  const std = (color: number, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }); m.userData.panel = p.panelSize; return m;
  };
  const mats: HullMats = {
    hull: std(p.hull, 0.5, 0.38),
    panel: std(p.panel, 0.45, 0.45),
    dark: std(p.dark, 0.5, 0.6),
    trim: std(p.trim, faction === 'thrask' ? 0.5 : 0.38, faction === 'thrask' ? 0.5 : 0.35),
    paint: std(p.paint, 0.62, 0.08, { emissive: new THREE.Color(p.paint).multiplyScalar(0.06) }),
    glow: new THREE.MeshBasicMaterial({ color: p.glow }),
    burn: new THREE.MeshBasicMaterial({ color: 0xff6a24 }),
  };
  return { mats, windows: windowRowTexture(faction === 'thrask' ? 61 : 17, p.window), engine: p.engine, faction };
}

export interface CapitalBuildOpts {
  glow: THREE.Texture;
  rand?: () => number;
  quality?: Quality;
  /** overall length; the definition's own by default */
  length?: number;
  state?: DamageState;
  /** build only one half of a ship broken in two (the cut is at x = 0; the bow half is x > 0) */
  half?: 'bow' | 'stern';
  /** shared materials (one set per faction per scene) */
  materials?: CapitalMaterials;
  /** a lower-detail far level (default: on above low quality) */
  lod?: boolean;
}

export interface BuiltCapital {
  def: CapitalDef;
  group: THREE.Group;
  length: number;
  attach: CapitalAttach;
  /** main gun muzzles and flak mounts, local (the cut-scenes fire from these) */
  turrets: THREE.Vector3[]; pd: THREE.Vector3[];
  /** blinking running lights */
  lights: { sp: THREE.Sprite; ph: number; rate: number }[];
  /** simplified collision: boxes (centre, size) in the ship's frame */
  collision: { c: THREE.Vector3; s: THREE.Vector3 }[];
}

function sprite(glow: THREE.Texture, color: number, size: number, p: THREE.Vector3, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity }));
  s.position.copy(p); s.scale.setScalar(size); return s;
}

/** Build a capital ship from the registry. */
export function buildCapital(id: string, o: CapitalBuildOpts): BuiltCapital {
  const def = capitalById(id), L = o.length ?? def.length, rand = o.rand ?? rng(7), q: Quality = o.quality ?? 'medium';
  const state = o.state ?? 'intact';
  if (!def.states.includes(state)) throw new Error(`${def.name} has no ${state} state yet`);
  const M = o.materials ?? familyMaterials(def.faction);
  const x0 = o.half === 'bow' ? 0 : -Infinity, x1 = o.half === 'stern' ? 0 : Infinity;
  const seed = Math.floor(rand() * 1e6);
  const kit = new HullKit(rng(seed), x0, x1);
  const attach = def.build(kit, L, q);
  const near = kit.build(M.mats, def.id);
  const inRange = (x: number) => x >= x0 && x < x1;
  // lit windows and names: strips cut to the half being built
  for (const w of attach.windows) {
    const a = Math.max(w.x - w.len / 2, x0), b = Math.min(w.x + w.len / 2, x1); if (b - a < 1) continue;
    const color = w.bright ? 0xffffff : 0xb8c8d8;
    for (const side of w.side ? [w.side] : [1, -1] as const) near.add(windowStrip(M.windows, color, b - a, w.h, (a + b) / 2, w.y, side * w.z, side));
  }
  const ink = def.faction === 'thrask' ? '#e08a48' : '#eef3f8';
  for (const t of attach.letters) if (inRange(t.x)) for (const side of [1, -1] as const) near.add(hullLettering(t.text, ink, t.len, t.h, t.x, t.y, side * t.z, side, t.yaw));
  if (q !== 'low') {
    const B = L * 0.12;
    near.add(greeble(near, { count: q === 'high' ? 520 : 300, size: B * 0.045, seed: seed % 9973, lights: 0.05, lightColors: [def.faction === 'thrask' ? 0xffa040 : 0xcfe8ff, 0xffffff] }));
  }
  const group = new THREE.Group(); group.name = def.id;
  if (o.lod ?? q !== 'low') {
    const farKit = new HullKit(rng(seed + 1), x0, x1);
    def.build(farKit, L, 'low');
    const far = farKit.build(M.mats, def.id + '-far');
    const lod = new THREE.LOD(); lod.addLevel(near, 0); lod.addLevel(far, L * 3.2);
    group.add(lod);
  } else group.add(near);
  // engine glows (only the bigger bells get a sprite), running lights
  const big = Math.max(...attach.engines.map(e => e.r), 1);
  for (const e of attach.engines) if (inRange(e.p.x) && e.r > big * 0.6) group.add(sprite(o.glow, M.engine, e.r * 3, e.p, 0.9));
  const lights: BuiltCapital['lights'] = [];
  for (const l of attach.lights) {
    if (!inRange(l.p.x)) continue;
    const sp = sprite(o.glow, l.color, l.size, l.p); group.add(sp); lights.push({ sp, ph: rand() * 6, rate: 1.1 + rand() * 1.4 });
  }
  // a broken half: fires at the cut
  if (o.half) for (let i = 0; i < 5; i++) {
    const p = new THREE.Vector3((o.half === 'bow' ? 1 : -1) * (6 + rand() * 30), (rand() - 0.5) * L * 0.05, (rand() - 0.5) * L * 0.1);
    group.add(sprite(o.glow, rand() < 0.5 ? 0xff6a20 : 0xffa040, L * (0.015 + rand() * 0.025), p, 0.5 + rand() * 0.35));
  }
  group.userData.engine = { kind: 'big', ref: L * 0.6 };
  const keep = (p: THREE.Vector3) => inRange(p.x);
  return { def, group, length: L, attach, turrets: attach.guns.filter(keep), pd: attach.flak.filter(keep), lights, collision: kit.boxes };
}
