import type { TrackDef } from './trackTypes';

// A long start straight, a climbing right-hand sweep to the Gun Deck hairpin, the carrier hangar,
// a dive through the comet tail and a wide left loop home past the broken drive core.
const MAP: [number, number, number][] = [
  [200, 760, 0], [450, 800, 10], [720, 790, 30], [960, 720, 80], [1120, 590, 140], [1160, 420, 160],
  [1060, 300, 120], [880, 280, 60], [740, 360, 10], [600, 430, -30], [460, 380, -60], [380, 240, -40],
  [240, 160, 10], [110, 260, 50], [90, 440, 40], [130, 620, 15],
];
const SCALE = 4.5;

export const TRACK02: TrackDef = {
  id: 'track02',
  label: 'Track 02',
  name: 'Titan\'s Fall',
  subtitle: 'Aurum Drift · where the dreadnought fleets fell',
  blurb: 'Gold-dust starfield and passing comets. Fly between broken dreadnoughts, under a gun deck and through a carrier\'s hangar.',
  laps: 3,
  radius: 70,
  gateRadius: 32,
  gateSpacing: 460,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.6, (y - 480) * SCALE]),
  affinity: 'towHook',
  affinityWhy: 'The Comet Tail\'s long straights string the pack out nose to tail: there\'s always someone to hook.',
  sections: [
    { kind: 'shards', name: 'Hull Shatter', from: 1.7, to: 3.0, theme: 'plating' },
    { kind: 'gunDeck', name: 'Gun Deck', from: 4.0, to: 5.6 },
    { kind: 'tunnel', name: 'Hangar Bay', from: 6.5, to: 7.6, theme: 'hangar' },
    { kind: 'ionRail', name: 'Comet Tail', from: 9.4, to: 10.6, theme: 'comet' },
    { kind: 'reactor', name: 'Drive Core', from: 12.2, to: 13.4, theme: 'driveCore' },
  ],
  titans: [
    // "Nobody would cut these two": the Sovereign and the Unbroken Oath carry no salvage marks
    { at: 0.75, kind: 'split', name: 'Sovereign', length: 1500, hull: 'coalition.battleship', salvaged: false },
    { at: 8.55, kind: 'split', name: 'Unbroken Oath', length: 1300, hull: 'thrask.unbroken-oath', salvaged: false },
    { at: 3.2, kind: 'distant', name: 'Aurelian', length: 2600, offset: 900, side: -1, hull: 'coalition.battleship' },
    { at: 11.3, kind: 'distant', name: 'Last Light', length: 3000, offset: 1200, side: 1, hull: 'coalition.battleship' },
    { at: 14.6, kind: 'distant', name: 'Resolute', length: 2200, offset: 800, side: -1, hull: 'coalition.battleship' }, // not the Cinder Crown: she was towed into Lyra B's corona (Track 07)
  ],
  seed: 4242,
  theme: 'goldDust',
  recorderTag: 'log', recorderName: 'CAPTAIN\'S LOG',
  music: [50, 46, 53, 48], // D Bb F C
};
