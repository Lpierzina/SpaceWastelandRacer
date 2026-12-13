import type { TrackDef } from './trackTypes';
export type { SectionKind, SectionDef, TrackDef } from './trackTypes';

// Map coordinates from docs/concept/images/trackmap.png, scaled and centered, with heights added.
const MAP: [number, number, number][] = [
  [420, 770, 0], [220, 700, 20], [170, 520, 60], [230, 330, 110], [380, 210, 90], [560, 190, 40],
  [700, 270, 0], [800, 400, -40], [930, 380, -30], [1020, 250, 30], [1120, 190, 90], [1150, 330, 70],
  [1110, 500, 20], [1000, 610, -20], [840, 700, -20], [640, 790, 0],
];
const SCALE = 4.5;

export const TRACK01: TrackDef = {
  id: 'track01',
  label: 'Track 01',
  name: 'The Veil Graveyard',
  subtitle: 'Lyra Nebula · site of the Battle of Lyra\'s Veil',
  blurb: 'Purple-and-pink nebula, shard fields, a burning dreadnought tunnel and a live reactor shortcut.',
  laps: 3,
  radius: 70,
  gateRadius: 32,
  gateSpacing: 460,
  points: MAP.map(([x, y, h]) => [(x - 660) * SCALE, h * 1.6, (y - 490) * SCALE]),
  affinity: 'empPulse',
  affinityWhy: 'The pack bunches up in the Dauntless Tunnel: one EMP Pulse catches the lot.',
  sections: [
    { kind: 'shards', name: 'Shard Rapids', from: 1.6, to: 3.3 },
    { kind: 'tunnel', name: 'Dauntless Tunnel', from: 6.3, to: 7.5 },
    { kind: 'veil', name: 'Pink Veil', from: 9.3, to: 11.3 },
    { kind: 'ionRail', name: 'Ion Rail', from: 12.5, to: 13.6 },
    { kind: 'reactor', name: 'Live Reactor', from: 14.2, to: 15.5 },
  ],
  seed: 1977,
  theme: 'nebula',
  recorderTag: 'bb', recorderName: 'BLACK BOX',
  music: [57, 53, 48, 55], // A F C G
};
