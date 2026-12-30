import type { AbilityId, ShipKind } from './racers';
/** Gameplay kind of a track section. Each kind has its own rules; how it looks comes from the section/track theme. */
export type SectionKind = 'start' | 'shards' | 'tunnel' | 'veil' | 'ionRail' | 'reactor' | 'gunDeck' | 'crossfire' | 'crusher' | 'storm' | 'doors' | 'tractor' | 'fork'
  /** Cinder Crown Forge: turning forge rings with an iris at the centre, a solar-flare alley with cover plates, the titan's molten heart */
  | 'rings' | 'flare' | 'heart'
  /** The Silent Choir: ranks of parked interceptors, a gallery of guns that lock on, the command ship's hollow nave,
   *  the choir's carrier-wave channel, and the final straight where every gun fires in concert */
  | 'formation' | 'gallery' | 'cathedral' | 'choir' | 'volley'
  /** Halcyon Yards: crane loads swinging across the tube, welding arms sweeping their beams, test-fired engines'
   *  plasma lanes, and the launch corridor under a warship that is leaving its dock */
  | 'gantry' | 'weld' | 'engines' | 'launch'
  /** The Veil Heart: fields of both fleets' wreckage (dense debris, hulls too big to ram, spars to hook), the Battle Line's
   *  point-defence guns, the Heart's gravity well, and the final straight where the battle's echoes fire again */
  | 'wreckfield' | 'defense' | 'well' | 'firstShot';

/** Visual style of a section (defaults to the classic look for its kind). */
export type SectionTheme = 'hangar' | 'comet' | 'plating' | 'driveCore' | 'flak' | 'cloud' | 'frigate' | 'ring'
  | 'tailings' | 'conveyor' | 'massDriver' | 'smelter' | 'spines' | 'archive' | 'picket' | 'catapult'
  | 'boneyard' | 'towRail' | 'corona' | 'yardTunnel' | 'coalitionLine' | 'thraskLine' | 'bridge';

/**
 * How a route through a fork flies (Thrask Minor): 'scrap' a tight debris run, 'clear' the long way round with boost
 * pads, 'heavy' a dive into thick air (drag, hull squeeze), 'crane' swinging crane loads, 'pods' drifting pods and
 * salvage, 'hall' statues to weave between, 'ribs' bulkhead frames with one hole each to thread (Cinder Crown's spine).
 */
export type RouteStyle = 'scrap' | 'clear' | 'heavy' | 'crane' | 'pods' | 'hall' | 'ribs' | 'pulse';
/* ('pulse': the Veil Heart's Pulse Corridor, the spoke that runs straight at the Heart: every Heart pulse sweeps down it) */
/* (Halcyon Yards' Assembly Canyon reuses them: 'ribs' are the hull frames of an unfinished battleship, 'crane' the scaffold's hanging cargo) */
/** One way through a fork. `mult`: how far each unit flown counts along the track (above 1 = a shortcut). `risk` 0..1, for the AI. */
export interface RouteDef { name: string; style: RouteStyle; mult: number; risk: number }

export interface SectionDef {
  kind: SectionKind;
  name: string;
  /** start/end measured in control-point index space (0..points.length) */
  from: number;
  to: number;
  theme?: SectionTheme;
  /** fork sections: divider walls split the tube into these routes (in order round the tube from `split`) */
  routes?: RouteDef[];
  /** fork sections: the angle of the first divider wall (radians in the cross-section, 0 = right, PI/2 = up) */
  split?: number;
}

/** Backdrop and lighting for a whole track. */
export type TrackTheme = 'nebula' | 'goldDust' | 'gasGiant' | 'ashfall' | 'corvane' | 'thrask' | 'cinder' | 'choir' | 'halcyon' | 'veilHeart';

/** A colossal wreck placed beside the track. `split`: the track flies through the gap between its two broken halves. */
export interface TitanDef {
  /** where along the track, in control-point index space */
  at: number;
  kind: 'split' | 'distant';
  name: string;
  /** hull length in world units */
  length: number;
  /** distant only: sideways distance from the track and side (+1 right, -1 left) */
  offset?: number; side?: number;
  /** the hull, a capital-ship registry id (render/capitalRegistry.ts); a Coalition titan by default */
  hull?: string;
  /** off for a wreck nobody has cut (no salvage marks or beacons) */
  salvaged?: boolean;
}

export interface TrackDef {
  id: string;
  /** short label, e.g. "Track 01" */
  label: string;
  name: string;
  subtitle: string;
  blurb: string;
  laps: number;
  /** tube radius in world units: ships may fly anywhere inside it */
  radius: number;
  gateRadius: number;
  gateSpacing: number;
  /** control points [x, y(height), z], closed loop */
  points: [number, number, number][];
  sections: SectionDef[];
  seed: number;
  theme: TrackTheme;
  /** tag prefix of the collectible recorders hidden in this track's tunnel (tied to a mission) */
  recorderTag: string;
  recorderName: string;
  /** music chord roots (MIDI notes), one per bar */
  music: number[];
  /** music tempo (beats per minute), default 112 */
  tempo?: number;
  titans?: TitanDef[];
  /** a mining station whose ring the track threads (Track 04): where along the track, in control-point index space */
  station?: { at: number; name: string };
  /** a naval anchorage the track flies through (Track 05): its hub sits beside the track at `at` (control-point index space) */
  anchorage?: { at: number; name: string };
  /** the hauler yards the track starts in (Track 06): where along the track, in control-point index space */
  yards?: { at: number; name: string };
  /** every racer on the grid flies this hull (Thrask Minor: Iron Haulers only) */
  hull?: ShipKind;
  /** prize money multiplier for racing here (Thrask Minor: the clans put up the richest purse in the Championship) */
  purse?: number;
  /** paid to every racer who finishes, on top of the prize (Halcyon Yards: the works bonus) */
  finishBonus?: number;
  /** prize paid in parts as well (Cinder Crown Forge: the scrappers have no money, so a podium also installs a part) */
  partsPurse?: boolean;
  /** local rules: contact allowed. Every AI leans on rivals alongside and tries to put them into the debris */
  brawl?: boolean;
  /** where the Veil Heart sits, in world space (the gravity well pulls toward it, its pulses come from it) */
  heart?: [number, number, number];
  /** every ability charges three times a lap here, not two (the Veil Heart: the championship final favours no ship) */
  everyAbility?: boolean;
  /** seconds a ship can't be jammed again after an EMP's jam wears off here, if not ABILITY.empPulse.shrug: longer
   *  where the whole grid flies Echo Drones */
  jamGuard?: number;
  /** a name and a line for each lap, shown on the lap banner (the Veil Heart's three laps escalate) */
  lapNames?: [string, string][];
  /** the ability this track suits: it charges three times per lap here, not two, for anyone flying it */
  affinity?: AbilityId;
  /** why, in one line */
  affinityWhy?: string;
  /** a second ability it suits just as well, and why */
  alsoSuits?: { ability: AbilityId; why: string };
}

/** the abilities a track suits (three charges a lap there), each with its reason; none where every ability gets three */
export const suitedTo = (t: TrackDef): { ability: AbilityId; why: string }[] =>
  [...(t.affinity ? [{ ability: t.affinity, why: t.affinityWhy ?? '' }] : []), ...(t.alsoSuits ? [t.alsoSuits] : [])];
/** true where this ability charges three times a lap on this track, not twice */
export const suitsAbility = (t: TrackDef, a: AbilityId | undefined): boolean => !!t.everyAbility || suitedTo(t).some(s => s.ability === a);
