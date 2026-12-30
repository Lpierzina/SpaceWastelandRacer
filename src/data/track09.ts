import type { TrackDef } from './trackTypes';

// Halcyon Drive Systems' yards, in orbit over an ocean world: alive, enormous, and still building warships for
// whoever pays most. Off the line between two unfinished battleships (the Assembly Canyon: three ways through their
// frames and scaffolds), under the gantries swinging engine blocks across the course, through a warship being welded
// shut round the racers, down the Engine Test Row as new engines fire in sequence, out of a construction tunnel and
// into the launch corridor, under a warship that is leaving its dock. The longest lap in the Championship.
const MAP: [number, number, number][] = [
  [640, 900, 0], [800, 905, 10], [960, 885, 20], [1180, 840, 30], [1250, 640, 40], [1262, 450, 45],
  [1250, 250, 35], [1060, 215, 20], [900, 215, 10], [740, 110, 0], [560, 125, -10], [390, 140, -25],
  [230, 165, -35], [195, 380, -35], [160, 600, -25], [130, 860, -15], [240, 885, -5], [350, 893, 0],
  [460, 898, 0], [550, 900, 0],
];
const SCALE = 5.5;
const PI = Math.PI;

export const TRACK09: TrackDef = {
  id: 'track09',
  label: 'Track 09',
  name: 'Halcyon Yards',
  subtitle: 'Halcyon Drive Systems shipyard · the factory never stops',
  blurb: 'They built the weapons that destroyed the galaxy. Now race through the factory that\'s still making them: swinging engine blocks, welding storms, engines on test, and a warship leaving its dock over the finish.',
  laps: 3,
  radius: 100,
  gateRadius: 36,
  gateSpacing: 520,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.8, (y - 480) * SCALE]),
  affinity: 'phaseDash',
  affinityWhy: 'Halcyon builds the Pink Phantom here, and the yard\'s machines were made to let their own ships through: phase a welding beam, a crane load or a closing clamp.',
  alsoSuits: { ability: 'juiceUp', why: 'The longest lap in the Championship: a bottle for the dive, one for the exhaust row, one to beat the launch.' },
  purse: 3,
  finishBonus: 3000,
  sections: [
    { kind: 'fork', name: 'The Assembly Canyon', from: 1.0, to: 3.0, split: -PI / 2, routes: [
      { name: 'Frame Gap', style: 'ribs', mult: 1.3, risk: 0.5 },
      { name: 'Scaffold Run', style: 'crane', mult: 1.2, risk: 0.45 },
      { name: 'Canyon Floor', style: 'clear', mult: 1.0, risk: 0.1 },
    ] },
    { kind: 'gantry', name: 'The Gantry Gauntlet', from: 3.6, to: 6.2 },
    { kind: 'weld', name: 'The Welding Storm', from: 6.8, to: 9.0 },
    { kind: 'engines', name: 'Engine Test Row', from: 9.6, to: 12.0 },
    { kind: 'tunnel', name: 'Construction Tunnel', from: 12.6, to: 14.4, theme: 'yardTunnel' },
    { kind: 'launch', name: 'The Launch Corridor', from: 15.4, to: 19.7 },
  ],
  seed: 9120,
  theme: 'halcyon',
  recorderTag: 'ledger', recorderName: 'SALES LEDGER',
  music: [43, 39, 46, 41], // G Eb Bb F
  tempo: 132,
};
