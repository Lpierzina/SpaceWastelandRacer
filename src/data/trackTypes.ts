import type { AbilityId } from './racers';
/** Gameplay kind of a track section. Each kind has its own rules; how it looks comes from the section/track theme. */
export type SectionKind = 'start' | 'shards' | 'tunnel' | 'veil' | 'ionRail' | 'reactor' | 'gunDeck' | 'crossfire' | 'crusher' | 'storm' | 'doors' | 'tractor';

/** Visual style of a section (defaults to the classic look for its kind). */
export type SectionTheme = 'hangar' | 'comet' | 'plating' | 'driveCore' | 'flak' | 'cloud' | 'frigate' | 'ring'
  | 'tailings' | 'conveyor' | 'massDriver' | 'smelter' | 'spines' | 'archive' | 'picket' | 'catapult';

export interface SectionDef {
  kind: SectionKind;
  name: string;
  /** start/end measured in control-point index space (0..points.length) */
  from: number;
  to: number;
  theme?: SectionTheme;
}

/** Backdrop and lighting for a whole track. */
export type TrackTheme = 'nebula' | 'goldDust' | 'gasGiant' | 'ashfall' | 'corvane';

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
  /** the ability this track suits: it charges twice per lap here, for anyone flying it */
  affinity?: AbilityId;
  /** why, in one line */
  affinityWhy?: string;
}
