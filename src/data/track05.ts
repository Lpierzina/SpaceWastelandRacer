import type { TrackDef } from './trackTypes';

// Out of Corvane's launch ring, down the docking spines past the moored fleet, through the hangar run's blast doors,
// across the tractor field, into the Admiralty archive, under the picket line's guns and home on the launch catapult.
const MAP: [number, number, number][] = [
  [640, 830, 0], [860, 810, 10], [1050, 730, 30], [1160, 570, 60], [1120, 400, 80], [970, 310, 60],
  [820, 350, 30], [700, 450, 10], [560, 420, -10], [450, 300, -30], [310, 220, -40], [160, 290, -30],
  [100, 450, -10], [140, 610, 0], [270, 740, 0], [450, 820, 0],
];
const SCALE = 4.4;

export const TRACK05: TrackDef = {
  id: 'track05',
  label: 'Track 05',
  name: 'Corvane Station',
  subtitle: 'Coalition naval anchorage · home port of the 7th Fleet',
  blurb: 'A working navy base. Thread the docking spines, pick your moment through the spinning blast doors and fight the tractor beams that drag you to the wall.',
  laps: 3,
  radius: 70,
  gateRadius: 32,
  gateSpacing: 460,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.6, (y - 480) * SCALE]),
  affinity: 'phaseDash',
  affinityWhy: 'Phase Dash slips through blast doors, tractor locks and picket guns: this is where the Phantom was built to fly.',
  sections: [
    { kind: 'shards', name: 'Docking Spines', from: 1.2, to: 2.6, theme: 'spines' },
    { kind: 'doors', name: 'Hangar Run', from: 3.2, to: 4.8 },
    { kind: 'tractor', name: 'Tractor Field', from: 5.4, to: 7.2 },
    { kind: 'tunnel', name: 'Admiralty Archive', from: 7.8, to: 9.0, theme: 'archive' },
    { kind: 'gunDeck', name: 'Picket Line', from: 9.6, to: 11.0, theme: 'picket' },
    { kind: 'ionRail', name: 'Launch Catapult', from: 11.6, to: 13.0, theme: 'catapult' },
  ],
  anchorage: { at: 14.6, name: 'Corvane Station' },
  seed: 5150,
  theme: 'corvane',
  recorderTag: 'annex', recorderName: 'ARCHIVE DRIVE',
  music: [40, 36, 43, 38], // E C G D
  tempo: 124,
};
