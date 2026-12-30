import type { TrackDef } from './trackTypes';

// Out of Mining Ring 9's docking ring, across the tailings, down into the ore lines, through the crusher gates,
// blind across the ash storm front, up the mass driver and home past the smelter.
const MAP: [number, number, number][] = [
  [180, 700, 0], [380, 790, 10], [620, 810, 20], [860, 770, 40], [1060, 660, 70], [1170, 500, 90],
  [1130, 330, 60], [990, 230, 20], [800, 190, -20], [620, 240, -50], [480, 340, -70], [350, 270, -40],
  [220, 190, 0], [100, 290, 30], [80, 470, 30], [110, 600, 10],
];
const SCALE = 4.5;

export const TRACK04: TrackDef = {
  id: 'track04',
  label: 'Track 04',
  name: 'Ashfall Belt',
  subtitle: 'Mining Ring 9 · where the Veil\'s wrecks are broken up',
  blurb: 'An ash-choked mining belt. Dodge ore buckets in the conveyor tunnels, time the crusher jaws and fly blind through the ash storm.',
  laps: 3,
  radius: 70,
  gateRadius: 32,
  gateSpacing: 460,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.6, (y - 480) * SCALE]),
  affinity: 'ramCharge',
  affinityWhy: 'Ram Charge bursts through ore buckets and crusher jaws, and a heavy hull shrugs off the storm.',
  alsoSuits: { ability: 'bombDrop', why: 'Ore lines and crusher gates squeeze the pack into one lane behind you, right where a bomb goes off.' },
  sections: [
    { kind: 'shards', name: 'Tailings Field', from: 1.3, to: 2.6, theme: 'tailings' },
    { kind: 'tunnel', name: 'Ore Line', from: 3.2, to: 4.5, theme: 'conveyor' },
    { kind: 'crusher', name: 'Crusher Gates', from: 5.0, to: 6.75 },
    { kind: 'storm', name: 'Ash Storm', from: 7.2, to: 9.3 },
    { kind: 'ionRail', name: 'Mass Driver', from: 10.0, to: 11.4, theme: 'massDriver' },
    { kind: 'reactor', name: 'Smelter Run', from: 12.3, to: 13.7, theme: 'smelter' },
  ],
  station: { at: 15.2, name: 'Mining Ring 9' },
  seed: 7373,
  theme: 'ashfall',
  recorderTag: 'core', recorderName: 'CORE CRATE',
  music: [45, 41, 43, 40], // A F G E
  tempo: 118,
};
