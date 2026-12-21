import * as THREE from 'three';
import type { Quality } from '../core/save';
import { rng } from '../core/rng';
import { greeble } from './greeble';
import { HullKit, hullLettering, windowRowTexture, windowStrip, type HullMats } from './hullKit';
import { buildCoalition, buildFlagBridge } from './capitalCoalition';
import { buildThrask } from './capitalThrask';
import { buildChoir } from './capitalChoir';
import { buildBelt } from './capitalBelt';
import { damageHull, type BreachSite, type HullState } from './capitalDamage';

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
 * The Choir's drone carrier and the Ashfall Belt's salvage and mining ships are marked `historical: false`: at Lyra's
 * Veil the Choir was the 7th Fleet's interceptor wing and flew no capital ships, and the Belt came afterwards, to strip
 * the wrecks. Scenes set at the Veil build only historical hulls.
 */

export type CapitalFaction = 'coalition' | 'thrask' | 'choir' | 'belt';
export type CapitalClass = 'carrier' | 'cruiser' | 'dreadnought' | 'battleship' | 'frigate' | 'drone-carrier' | 'salvage' | 'mining';
export type DamageState = HullState;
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
  /** a named ship's own hull seed: she is the same ship in every scene that shows her, whatever the scene's stream */
  seed?: number;
  build(k: HullKit, L: number, detail: Detail): CapitalAttach;
}

const ALL: DamageState[] = ['intact', 'damaged', 'wrecked'];

export const CAPITALS: CapitalDef[] = [
  { id: 'coalition.dauntless', faction: 'coalition', cls: 'carrier', name: 'CSV Dauntless', length: 2200, states: ALL, historical: true, seed: 220707,
    note: 'Coalition 7th Fleet flagship. Layered flight decks, island to port, three big engines. Broke in two at Lyra\'s Veil.',
    build: (k, L, d) => buildCoalition(k, { L, kind: 'carrier', name: 'DAUNTLESS', detail: d }) },
  { id: 'coalition.battleship', faction: 'coalition', cls: 'battleship', name: 'Coalition titan', length: 1500, states: ALL, historical: true,
    note: 'The Coalition\'s titans (Sovereign, Cinder Crown, Aurelian, Last Light): no flight deck, an armoured citadel, a centre tower and gun galleries down both flanks.',
    build: (k, L, d) => buildCoalition(k, { L, kind: 'battleship', detail: d }) },
  { id: 'coalition.cruiser', faction: 'coalition', cls: 'cruiser', name: 'Coalition line cruiser', length: 1000, states: ALL, historical: true,
    note: 'The 7th Fleet\'s line: the Dauntless\'s spine, prow and engines with one flight deck and a low superstructure.',
    build: (k, L, d) => buildCoalition(k, { L, kind: 'cruiser', detail: d }) },
  { id: 'coalition.frigate', faction: 'coalition', cls: 'frigate', name: 'Coalition frigate', length: 500, states: ALL, historical: true,
    note: 'Escort and picket: the same spine and prow, short, one turret, four bells.',
    build: (k, L, d) => buildCoalition(k, { L, kind: 'frigate', detail: d }) },
  { id: 'thrask.unbroken-oath', faction: 'thrask', cls: 'dreadnought', name: 'TSV Unbroken Oath', length: 1600, states: ALL, historical: true, seed: 160313,
    note: 'Hegemony flagship, Admiral Tuvak\'s. A broad armoured bow, four segments, ribs, two great amber engines.',
    build: (k, L, d) => buildThrask(k, { L, kind: 'flagship', name: 'UNBROKEN OATH', detail: d }) },
  { id: 'thrask.dreadnought', faction: 'thrask', cls: 'dreadnought', name: 'Hegemony dreadnought', length: 1000, states: ALL, historical: true,
    note: 'The Hegemony\'s line: the same forge pattern as the Oath, smaller.',
    build: (k, L, d) => buildThrask(k, { L, kind: 'dreadnought', detail: d }) },
  { id: 'thrask.cruiser', faction: 'thrask', cls: 'cruiser', name: 'Hegemony battery cruiser', length: 1100, states: ALL, historical: true,
    note: 'The Iron Psalm\'s class: a narrower bow, three segments, one great engine and two small ones.',
    build: (k, L, d) => buildThrask(k, { L, kind: 'cruiser', detail: d }) },
  { id: 'choir.carrier', faction: 'choir', cls: 'drone-carrier', name: 'Choir drone carrier', length: 1400, states: ALL, historical: false,
    note: 'Built for minds, not crews: an obsidian triangular keel, an open lattice round a lit core, drone racks, many small engines, no bridge. The Choir flew no capital ships at the Veil.',
    build: (k, L, d) => buildChoir(k, { L, detail: d }) },
  { id: 'belt.salvage', faction: 'belt', cls: 'salvage', name: 'Belt salvage mothership', length: 900, states: ALL, historical: false,
    note: 'An old Coalition prow on an open truss, mismatched containers, cranes, grapples, a wreck in its cradle, three engines from three ships.',
    build: (k, L, d) => buildBelt(k, { L, kind: 'salvage', name: 'S-7 \u00b7 BELT UNION', detail: d }) },
  { id: 'belt.hauler', faction: 'belt', cls: 'mining', name: 'Belt mining hauler', length: 600, states: ALL, historical: false,
    note: 'A drill head, a row of open ore hoppers, a cab on top, two odd engines.',
    build: (k, L, d) => buildBelt(k, { L, kind: 'hauler', name: 'RING 9 ORE', detail: d }) },
];

export function capitalById(id: string): CapitalDef {
  const d = CAPITALS.find(c => c.id === id);
  if (!d) throw new Error(`unknown capital ship ${id}`);
  return d;
}

interface Palette {
  hull: number; panel: number; dark: number; trim: number; paint: number; glow: number; window: string[]; engine: number; panelSize: number;
  /** hull and panel roughness and metalness */ rough: number; metal: number;
  /** trim roughness and metalness (Thrask bronze, Belt copper) */ trimRough: number; trimMetal: number;
  /** painted names, when new and after twelve years */ ink: string; oldInk: string;
  /** small lights scattered over the greebles */ lamp: number; seed: number;
}
/** colours of each family; materials are shared by every ship of a faction in a scene */
const PALETTE: Record<CapitalFaction, Palette> = {
  coalition: { hull: 0x7c92a6, panel: 0x596c80, dark: 0x252b32, trim: 0xb8c4cf, paint: 0xe2e8ee, glow: 0xd6f0ff, window: ['#dff4ff', '#bfe6ff', '#fff2d8'], engine: 0xbfe2ff, panelSize: 16,
    rough: 0.5, metal: 0.38, trimRough: 0.38, trimMetal: 0.35, ink: '#eef3f8', oldInk: '#9a9690', lamp: 0xcfe8ff, seed: 17 },
  thrask: { hull: 0x6e5d55, panel: 0x54453f, dark: 0x221a18, trim: 0xa8632e, paint: 0x8e2a1e, glow: 0xffa53a, window: ['#ffc070', '#ffa040', '#ffd8a0'], engine: 0xffa040, panelSize: 20,
    rough: 0.5, metal: 0.38, trimRough: 0.5, trimMetal: 0.5, ink: '#e08a48', oldInk: '#8a5a3c', lamp: 0xffa040, seed: 61 },
  // obsidian: dark, glossy, metallic; cyan used sparingly, in channels
  choir: { hull: 0x1b1d24, panel: 0x262a34, dark: 0x0c0d11, trim: 0x4a5262, paint: 0x2a8e9a, glow: 0x6ff6ff, window: ['#bffcff', '#7ff4ff', '#e0ffff'], engine: 0x7ff4ff, panelSize: 14,
    rough: 0.28, metal: 0.75, trimRough: 0.3, trimMetal: 0.8, ink: '#7ff4ff', oldInk: '#4a6a70', lamp: 0x7ff4ff, seed: 29 },
  // weathered plate, copper, orange utility paint, warm work lights
  belt: { hull: 0x7a7368, panel: 0x5f5a52, dark: 0x26231f, trim: 0xb8743a, paint: 0xff8a2a, glow: 0xffd9a0, window: ['#ffe2b0', '#ffd090', '#fff0d0'], engine: 0xffb870, panelSize: 12,
    rough: 0.62, metal: 0.3, trimRough: 0.42, trimMetal: 0.7, ink: '#ffb060', oldInk: '#8a6a4a', lamp: 0xffc070, seed: 43 },
};

export interface CapitalMaterials { mats: HullMats; windows: THREE.Texture; engine: number; faction: CapitalFaction; state: DamageState }

/** twelve years of vacuum, heat and impact: colours scorched toward ash, paint faded, everything that glowed gone cold */
const ASH = new THREE.Color(0x2a2624);
function weather(c: number, k: number) { return new THREE.Color(c).lerp(ASH, k); }

/**
 * One faction's materials, shared by every ship of that faction in a scene.
 * `state` 'wrecked' gives the twelve-years-later set: scorched, faded, dark where it used to glow; the cut faces of a
 * broken hull are charred instead of burning. 'damaged' shares the intact set (the damage is local).
 */
/** a family's live glow (channels, engine throats), for a scene that relights a dead hull */
export const glowColor = (faction: CapitalFaction) => PALETTE[faction].glow;

export function familyMaterials(faction: CapitalFaction, state: DamageState = 'intact'): CapitalMaterials {
  const p = PALETTE[faction], old = state === 'wrecked';
  const std = (color: number, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: old ? weather(color, 0.42) : color, roughness: old ? Math.min(0.9, roughness + 0.2) : roughness, metalness: old ? metalness * 0.8 : metalness, ...extra });
    m.userData.panel = p.panelSize; return m;
  };
  const mats: HullMats = {
    hull: std(p.hull, p.rough, p.metal),
    panel: std(p.panel, p.rough - 0.05, p.metal + 0.07),
    dark: std(p.dark, p.rough, Math.max(0.6, p.metal)),
    trim: std(p.trim, p.trimRough, p.trimMetal),
    paint: std(old ? new THREE.Color(p.paint).lerp(new THREE.Color(p.hull), 0.45).getHex() : p.paint, 0.62, 0.08, { emissive: old ? 0x000000 : new THREE.Color(p.paint).multiplyScalar(0.06) }),
    glow: new THREE.MeshBasicMaterial({ color: old ? 0x0e0c0b : p.glow }),
    burn: old ? std(0x1c1411, 0.95, 0.2) : new THREE.MeshBasicMaterial({ color: 0xff6a24 }),
  };
  return { mats, windows: windowRowTexture(p.seed, p.window), engine: p.engine, faction, state };
}

export interface CapitalBuildOpts {
  glow: THREE.Texture;
  /** the scene's stream: a build takes exactly one draw from it, whatever the state, so a scene that rebuilds a fleet
   *  dead (the Veil, twelve years on) gets the same hulls in the same places from the same seed */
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
  /** drifting fragments round a damaged or wrecked hull (default on; off beside a racing tube) */
  fragments?: boolean;
  /** a wreck the Belt has already worked, with salvage cut-marks and beacons (default on) */
  salvaged?: boolean;
  /** off: a whole hull with nobody aboard (no lit windows, running lights or engines; its glows cold) */
  powered?: boolean;
  /** window strips even on a dead hull, for a scene that lights them itself (default: only when powered) */
  windows?: boolean;
  /**
   * the Dauntless's flag bridge on its island (default: only when intact; it was torn off in the war's first minute,
   * and drifted into the Heart). Every other hull ignores it.
   */
  bridge?: boolean;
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
  state: DamageState;
  /** hull breaches (damaged and wrecked): where fires burn and the camera finds the damage */
  breaches: BreachSite[];
  /** animate the damage (fires, venting, arcs, faltering engines, drifting plates); a no-op when intact */
  update(t: number): void;
  /**
   * Show or hide the damage (a damaged ship built before its first hit, as the opening's are): the breaches, fires and
   * loose plates, and the scorch painted on its plating. Hidden, the ship looks intact and its engines run steady.
   */
  showDamage(on: boolean): void;
}

function sprite(glow: THREE.Texture, color: number, size: number, p: THREE.Vector3, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity }));
  s.position.copy(p); s.scale.setScalar(size); return s;
}

/** Build a capital ship from the registry, in any of its states. */
export function buildCapital(id: string, o: CapitalBuildOpts): BuiltCapital {
  const def = capitalById(id), L = o.length ?? def.length, rand = o.rand ?? rng(7), q: Quality = o.quality ?? 'medium';
  const state = o.state ?? 'intact', wrecked = state === 'wrecked', dead = wrecked || o.powered === false;
  if (!def.states.includes(state)) throw new Error(`${def.name} has no ${state} state yet`);
  const M = o.materials ?? familyMaterials(def.faction, state);
  const x0 = o.half === 'bow' ? 0 : -Infinity, x1 = o.half === 'stern' ? 0 : Infinity;
  const drawn = Math.floor(rand() * 1e6), seed = def.seed ?? drawn;
  const lr = rng(seed + 5); // lights and cut fires: from the ship's own seed, never the scene's stream
  const kit = new HullKit(rng(seed), x0, x1), lost = !(o.bridge ?? state === 'intact');
  if (lost) kit.flags.add('bridge-lost');
  if (wrecked) { kit.drop = 0.3; kit.dropRand = rng(seed + 11); kit.dropThin = L * 0.006; } // armour lost over twelve years
  const attach = def.build(kit, L, q);
  const near = kit.build(M.mats, def.id);
  const inRange = (x: number) => x >= x0 && x < x1;
  // lit windows and names: strips cut to the half being built; a wreck's windows are dark, a damaged ship loses some
  const wr = rng(seed + 7);
  if (o.windows ?? !dead) for (const w of attach.windows) {
    const a = Math.max(w.x - w.len / 2, x0), b = Math.min(w.x + w.len / 2, x1); if (b - a < 1) continue;
    if (state === 'damaged' && wr() < 0.3) continue;
    const color = w.bright ? 0xffffff : 0xb8c8d8;
    for (const side of w.side ? [w.side] : [1, -1] as const) near.add(windowStrip(M.windows, color, b - a, w.h, (a + b) / 2, w.y, side * w.z, side));
  }
  const pal = PALETTE[def.faction], ink = wrecked ? pal.oldInk : pal.ink;
  for (const t of attach.letters) if (inRange(t.x)) for (const side of [1, -1] as const) {
    const m = near.add(hullLettering(t.text, ink, t.len, t.h, t.x, t.y, side * t.z, side, t.yaw)).children[near.children.length - 1] as THREE.Mesh;
    if (wrecked) (m.material as THREE.MeshBasicMaterial).opacity = 0.62;
  }
  if (q !== 'low') {
    const B = L * 0.12, lit = dead ? 0 : state === 'damaged' ? 0.03 : 0.05;
    near.add(greeble(near, { count: q === 'ultra' ? 720 : q === 'high' ? 520 : 300, size: B * 0.045, seed: seed % 9973, lights: lit, lightColors: [pal.lamp, 0xffffff] }));
  }
  const group = new THREE.Group(); group.name = def.id;
  if (o.lod ?? q !== 'low') {
    const farKit = new HullKit(rng(seed + 1), x0, x1);
    if (lost) farKit.flags.add('bridge-lost');
    def.build(farKit, L, 'low');
    const far = farKit.build(M.mats, def.id + '-far');
    const lod = new THREE.LOD(); lod.addLevel(near, 0); lod.addLevel(far, L * 3.2);
    group.add(lod);
  } else group.add(near);
  // engine glows (only the bigger bells get a sprite; a wreck's engines are cold), running lights
  const big = Math.max(...attach.engines.map(e => e.r), 1), engines: THREE.Sprite[] = [];
  if (!dead) for (const e of attach.engines) if (inRange(e.p.x) && e.r > big * 0.6) { const sp = sprite(o.glow, M.engine, e.r * 3, e.p, 0.9); group.add(sp); engines.push(sp); }
  const lights: BuiltCapital['lights'] = [];
  const addLight = (p: THREE.Vector3, color: number, size: number, rate = 1.1 + lr() * 1.4) => {
    const sp = sprite(o.glow, color, size, p); group.add(sp); lights.push({ sp, ph: lr() * 6, rate });
  };
  if (!dead) for (const l of attach.lights) if (inRange(l.p.x) && (state === 'intact' || lr() < 0.65)) addLight(l.p, l.color, l.size);
  // a broken half: fires at the cut (out once nobody is aboard; twelve years on, long out)
  if (o.half && !dead) for (let i = 0; i < 5; i++) {
    const p = new THREE.Vector3((o.half === 'bow' ? 1 : -1) * (6 + lr() * 30), (lr() - 0.5) * L * 0.05, (lr() - 0.5) * L * 0.1);
    group.add(sprite(o.glow, lr() < 0.5 ? 0xff6a20 : 0xffa040, L * (0.015 + lr() * 0.025), p, 0.5 + lr() * 0.35));
  }
  // battle damage, or twelve years of it
  const fx = damageHull({ state, hull: near, mats: M.mats, B: L * 0.12, glow: o.glow, rand: rng(seed + 3), quality: q, x0, x1, half: o.half, boxes: kit.boxes, fragments: o.fragments, engines, salvaged: o.salvaged, cold: dead });
  const scorched: [THREE.Mesh, THREE.Material, THREE.Material][] = [];
  if (state !== 'intact') {
    group.add(fx.group);
    // the hull wears its own damage: swap in the materials with this ship's scorch painted on
    const swap = new Map<THREE.Material, THREE.Material>();
    if (fx.mats) for (const key of Object.keys(M.mats) as (keyof HullMats)[]) swap.set(M.mats[key], fx.mats[key]);
    group.traverse(obj => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && swap.has(m.material as THREE.Material)) { scorched.push([m, m.material as THREE.Material, swap.get(m.material as THREE.Material)!]); m.material = swap.get(m.material as THREE.Material)!; }
    });
    for (const b of fx.beacons) addLight(b.p, b.color, b.size, 0.35 + lr() * 0.3);
    if (fx.sites.length) attach.fires = fx.sites.map(s => s.n.clone().multiplyScalar(s.r * 0.3).add(s.p));
  }
  // nobody aboard: the glows go cold (the engines' throats, the Choir's channels)
  if (dead && !wrecked) {
    const cold = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE[def.faction].dark).multiplyScalar(0.6) });
    group.traverse(obj => { const m = obj as THREE.Mesh; if (m.isMesh && m.material === M.mats.glow) m.material = cold; });
  }
  group.userData.engine = dead ? undefined : { kind: 'big', ref: L * 0.6 };
  const keep = (p: THREE.Vector3) => inRange(p.x);
  let shown = true;
  return {
    def, group, length: L, attach, turrets: wrecked ? [] : attach.guns.filter(keep), pd: wrecked ? [] : attach.flak.filter(keep), lights,
    collision: kit.boxes, state, breaches: fx.sites, update: t => { if (shown) fx.update(t); },
    showDamage: on => {
      shown = on; fx.group.visible = on;
      for (const [m, clean, burnt] of scorched) m.material = on ? burnt : clean;
      if (!on) for (const sp of engines) sp.material.opacity = 0.9;
    },
  };
}

export interface FlagBridge { group: THREE.Group; attach: CapitalAttach; lights: BuiltCapital['lights'] }

/**
 * The Dauntless's flag bridge on its own: torn off the island in the war's first minute (the opening shows it go), and
 * twelve years later turning slowly inside the Heart. Built from the same recipe as the bridge on the ship, at the
 * ship's scale, so it is recognisably the same structure. `state` 'wrecked' gives the weathered set; `windows` lights
 * its window band in a colour (the opening: the crew's own light; the Heart: its violet through the glass), or leaves
 * it dark (false).
 */
export function buildFlagBridgePiece(o: { glow: THREE.Texture; quality?: Quality; state?: DamageState; materials?: CapitalMaterials; windows?: number | false; L?: number }): FlagBridge {
  const state = o.state ?? 'intact', M = o.materials ?? familyMaterials('coalition', state), L = o.L ?? 2200, q = o.quality ?? 'medium';
  const kit = new HullKit(rng(220707 + 9));
  const attach = buildFlagBridge(kit, L);
  const group = kit.build(M.mats, 'flag-bridge');
  if (o.windows !== false) for (const w of attach.windows) group.add(windowStrip(M.windows, o.windows ?? 0xffffff, w.len, w.h, w.x, w.y, (w.side ?? 1) * w.z, w.side ?? 1));
  if (q !== 'low') group.add(greeble(group, { count: q === 'ultra' ? 130 : q === 'high' ? 90 : 50, size: L * 0.105 * 0.04, seed: 9, lights: 0, lightColors: [PALETTE.coalition.lamp] }));
  const lights: BuiltCapital['lights'] = [];
  if (state !== 'wrecked') for (const l of attach.lights) { const sp = sprite(o.glow, l.color, l.size, l.p); group.add(sp); lights.push({ sp, ph: 1.3, rate: 1.4 }); }
  return { group, attach, lights };
}
