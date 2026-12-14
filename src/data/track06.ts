import type { TrackDef } from './trackTypes';

// Low orbit over Thrask Minor, 3.1 g. Out of the Clan Marr hauler yards, through the Yard Split, past the hull
// boneyard, down into the heavy air or over it, along the tow rail, round or through the Hall of Names, and home
// through the pod field. Four forks: every one has a short way and a safe way.
const MAP: [number, number, number][] = [
  [640, 840, 0], [880, 830, -10], [1080, 760, -30], [1180, 600, -50], [1100, 450, -40], [950, 400, -10],
  [900, 260, 20], [1020, 150, 40], [860, 90, 50], [640, 140, 40], [470, 250, 20], [330, 180, 0],
  [170, 260, -20], [120, 450, -30], [200, 640, -20], [400, 780, -10],
];
const SCALE = 4.4;
const PI = Math.PI;

export const TRACK06: TrackDef = {
  id: 'track06',
  label: 'Track 06',
  name: 'Thrask Minor',
  subtitle: 'Hegemony heavyworld · low orbit, 3.1 g',
  blurb: 'Grokk\'s homeworld. Iron Haulers only, and the locals lean on you. Four forks, each with a short way and a safe way.',
  laps: 3,
  radius: 84,
  gateRadius: 34,
  gateSpacing: 460,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.6, (y - 480) * SCALE]),
  affinity: 'ramCharge',
  affinityWhy: 'Ram Charge clears a scrap route and shoves a local into the wall: on Thrask Minor that is just good manners.',
  hull: 'hauler',
  brawl: true,
  purse: 2.5,
  sections: [
    { kind: 'fork', name: 'Yard Split', from: 1.4, to: 3.0, split: -PI / 2, routes: [
      { name: 'Slipway', style: 'scrap', mult: 1.3, risk: 0.6 },
      { name: 'Main Yard', style: 'clear', mult: 1.0, risk: 0.1 },
      { name: 'Crane Alley', style: 'crane', mult: 1.15, risk: 0.35 },
    ] },
    { kind: 'shards', name: 'Hull Boneyard', from: 3.6, to: 4.8, theme: 'boneyard' },
    { kind: 'fork', name: 'Heavy Air', from: 5.4, to: 7.0, split: 0, routes: [
      { name: 'High Road', style: 'clear', mult: 1.0, risk: 0.1 },
      { name: 'The Skim', style: 'heavy', mult: 1.4, risk: 0.55 },
    ] },
    { kind: 'ionRail', name: 'Tow Rail', from: 7.6, to: 8.8, theme: 'towRail' },
    { kind: 'fork', name: 'Clan Hall', from: 9.4, to: 10.8, split: PI / 2, routes: [
      { name: 'Hall of Names', style: 'hall', mult: 1.25, risk: 0.3 },
      { name: 'Outer Ring', style: 'clear', mult: 1.0, risk: 0.1 },
    ] },
    { kind: 'fork', name: 'Pod Field', from: 11.4, to: 13.0, split: PI / 2, routes: [
      { name: 'Pod Line', style: 'pods', mult: 1.2, risk: 0.4 },
      { name: 'Muster Lane', style: 'clear', mult: 1.0, risk: 0.1 },
      { name: 'Wreck Gap', style: 'scrap', mult: 1.35, risk: 0.7 },
    ] },
  ],
  yards: { at: 14.8, name: 'Clan Marr Yards' },
  seed: 6310,
  theme: 'thrask',
  recorderTag: 'tuvak', recorderName: 'FLEET RECORDER',
  music: [38, 34, 41, 36], // D Bb F C
  tempo: 116,
};
