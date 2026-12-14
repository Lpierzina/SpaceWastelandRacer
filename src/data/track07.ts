import type { TrackDef } from './trackTypes';

// The corona of Lyra B, where the titan Cinder Crown was towed to burn. Out of the forge's mouth into the titan's
// ribcage (three ways through: its spine, its ribs, its marrow ducts), through the turning Crown Rings, down the
// solar-flare alley behind the armour plates, into the molten heart, across the clinker field, and out through the
// corona to the line. Built big: the widest tube in the Championship, and the longest lap.
const MAP: [number, number, number][] = [
  [640, 900, 0], [900, 880, 10], [1120, 820, 30], [1260, 680, 50], [1290, 500, 60], [1190, 350, 50],
  [1060, 360, 30], [900, 230, 10], [700, 120, 0], [520, 160, -20], [440, 300, -40], [270, 380, -50],
  [250, 540, -40], [130, 680, -20], [230, 780, 0], [330, 900, 10], [480, 930, 10],
];
const SCALE = 5.2;
const PI = Math.PI;

export const TRACK07: TrackDef = {
  id: 'track07',
  label: 'Track 07',
  name: 'Cinder Crown Forge',
  subtitle: 'Corona of Lyra B · a burning titan',
  blurb: 'A titan towed into a star and still burning. Thread its ribcage, its turning forge rings and its molten heart, and hide from the flares.',
  laps: 3,
  radius: 100,
  gateRadius: 38,
  gateSpacing: 500,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.8, (y - 480) * SCALE]),
  affinity: 'towHook',
  affinityWhy: 'Long straights full of light hulls to hook, and the Scrap Comet\'s patched plating takes half the flare heat. Scrapper country.',
  purse: 0.4,
  partsPurse: true,
  sections: [
    { kind: 'fork', name: 'Titan\'s Ribcage', from: 1.2, to: 3.0, split: -PI / 2, routes: [
      { name: 'Spine Run', style: 'ribs', mult: 1.3, risk: 0.5 },
      { name: 'The Ribcage', style: 'clear', mult: 1.0, risk: 0.1 },
      { name: 'Marrow Duct', style: 'scrap', mult: 1.35, risk: 0.7 },
    ] },
    { kind: 'rings', name: 'Crown Rings', from: 3.6, to: 5.6 },
    { kind: 'flare', name: 'Solar Flare Alley', from: 6.2, to: 8.6 },
    { kind: 'heart', name: 'The Molten Heart', from: 9.2, to: 11.2 },
    { kind: 'shards', name: 'Clinker Field', from: 11.8, to: 12.9, theme: 'tailings' },
    { kind: 'ionRail', name: 'Corona Escape', from: 13.5, to: 16.2, theme: 'corona' },
  ],
  seed: 7210,
  theme: 'cinder',
  recorderTag: 'crown', recorderName: 'SALVAGE TAG',
  music: [40, 36, 43, 38], // E C G D
  tempo: 124,
};
