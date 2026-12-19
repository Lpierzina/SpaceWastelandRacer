import type { TrackDef } from './trackTypes';

// Launch toward the gas giant, climb through the flak, run the Crossfire along the top of the loop, dive into
// the cloud tops, cut through a frigate under fire, skim the planet's rings and pass a freshly split cruiser home.
const MAP: [number, number, number][] = [
  [170, 560, 0], [260, 330, 30], [430, 190, 80], [660, 150, 120], [900, 170, 130], [1090, 260, 100], [1160, 420, 40],
  [1090, 570, -60], [930, 610, -150], [780, 580, -190], [660, 640, -160], [600, 780, -90], [470, 860, -30], [300, 830, 10], [190, 720, 10],
];
const SCALE = 4.5;

export const TRACK03: TrackDef = {
  id: 'track03',
  label: 'Track 03',
  name: 'Jadeheart Siege',
  subtitle: 'Orbit of Jadeheart · the battle is still raging',
  blurb: 'A green gas giant fills the sky while two fleets fight overhead. Dodge turbolaser crossfire, skim the cloud tops and race through the planet\'s rings.',
  laps: 3,
  radius: 70,
  gateRadius: 32,
  gateSpacing: 450,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.6, (y - 480) * SCALE]),
  affinity: 'phaseDash',
  affinityWhy: 'Phase Dash slips straight through the Crossfire\'s beams.',
  sections: [
    { kind: 'shards', name: 'Flak Field', from: 1.5, to: 2.8, theme: 'flak' },
    { kind: 'crossfire', name: 'Crossfire', from: 3.2, to: 5.0 },
    { kind: 'veil', name: 'Cloud Skim', from: 6.6, to: 8.6, theme: 'cloud' },
    { kind: 'tunnel', name: 'Frigate Breach', from: 9.2, to: 10.2, theme: 'frigate' },
    { kind: 'ionRail', name: 'Ring Run', from: 10.8, to: 12.0, theme: 'ring' },
  ],
  titans: [
    { at: 12.6, kind: 'split', name: 'Iron Psalm', length: 1300, hull: 'thrask.cruiser' },
  ],
  seed: 9090,
  theme: 'gasGiant',
  recorderTag: 'sos', recorderName: 'DISTRESS BEACON',
  music: [52, 48, 55, 50], // E C G D
  tempo: 124,
};
