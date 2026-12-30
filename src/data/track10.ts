import type { TrackDef } from './trackTypes';

// The Veil Heart: the centre of the battlefield at Lyra's Veil, where the first shot was fired twelve years ago. The
// two fleets died in a ring around it, and at the very centre a violet light has pulsed ever since: Node 0, still
// singing its one note from the Dauntless's broken bridge. The lap circles the battlefield: out along the Coalition's
// line of wrecks, through the guns of the Battle Line, in down the Pulse Corridor (a fork: the spoke that runs straight
// at the Heart is the short way), round the Heart in its gravity well, out along the Thrask line, through the
// Dauntless's bridge, and home down First Shot Straight. The longest race in the Championship.
// Points: [bearing (degrees round the Heart), distance from the Heart, height], turned into world [x, y, z].
const POLAR: [number, number, number][] = [
  [270, 3600, 0], [286, 3900, 50], [300, 3450, 120], [316, 3950, 170], [332, 3500, 160], [352, 3750, 90],
  [12, 3700, 20], [30, 3350, -40], [40, 2400, -80], [48, 1500, -90], [70, 1080, -60], [110, 1000, 0],
  [150, 1060, 70], [178, 1500, 110], [186, 2200, 120], [205, 2800, 90], [208, 3500, 40], [225, 3900, -20],
  [240, 4100, -50], [252, 3700, -40], [262, 3600, -20],
];
const D = Math.PI / 180, SCALE = 1.08;

export const TRACK10: TrackDef = {
  id: 'track10',
  label: 'Track 10',
  name: 'The Veil Heart',
  subtitle: 'Championship final · Lyra Nebula · the first shot',
  blurb: 'Twelve years ago, the first shot started the war. Tonight, the last race decides who owns the Veil. Round the graveyard of both fleets, through their guns, and into the pulsing light at the centre of the battlefield.',
  laps: 3,
  radius: 96,
  gateRadius: 36,
  gateSpacing: 520,
  points: POLAR.map(([a, r, h]) => [Math.cos(a * D) * r * SCALE, h, Math.sin(a * D) * r * SCALE]),
  heart: [0, 0, 0],
  everyAbility: true,
  lapNames: [
    ['THE GRAVEYARD', 'both fleets, where they fell · learn the Heart\'s beat'],
    ['THE ECHO', 'the battle replays · ghost fire a beat after every pulse'],
    ['THE FIRST SHOT', 'the Heart is waking'],
  ],
  affinityWhy: 'The Heart charges every ability: each gets three charges a lap here. Hook a wreck spar and slingshot through the salvage, phase the Pulse Corridor, ram the wreck fields, jam the Battle Line\'s guns, leave a bomb in a corridor, or drink the straights.',
  purse: 4,
  finishBonus: 5000,
  sections: [
    { kind: 'wreckfield', name: 'The Coalition Line', from: 0.7, to: 4.3, theme: 'coalitionLine' },
    { kind: 'defense', name: 'The Battle Line', from: 4.7, to: 6.6 },
    { kind: 'fork', name: 'The Pulse Corridor', from: 6.9, to: 9.6, split: Math.PI / 2 - Math.PI / 3, routes: [
      { name: 'Pulse Corridor', style: 'pulse', mult: 1.45, risk: 0.65 },
      { name: 'Wreck Run', style: 'scrap', mult: 1.2, risk: 0.4 },
      { name: 'Long Orbit', style: 'clear', mult: 1.0, risk: 0.1 },
    ] },
    { kind: 'well', name: 'The Heart Orbit', from: 9.9, to: 12.7 },
    { kind: 'wreckfield', name: 'The Thrask Line', from: 13.1, to: 15.8, theme: 'thraskLine' },
    { kind: 'tunnel', name: 'The Dauntless Bridge', from: 16.2, to: 17.9, theme: 'bridge' },
    { kind: 'firstShot', name: 'First Shot Straight', from: 18.3, to: 20.6 },
  ],
  seed: 10010,
  theme: 'veilHeart',
  recorderTag: 'order', recorderName: 'FIRE ORDER',
  music: [50, 46, 53, 48], // D Bb F C
  tempo: 128,
};

/**
 * The final lap's transmission: the Battle of Lyra's Veil, the last seventeen seconds before the war, as the Veil
 * remembers them (the same moments as the bridge recording and STARBREAK-2's recorder, see data/campaign.ts LOGS).
 * `at` is seconds from the start of the final lap; `sound` is how the radio plays it (see core/audio.ts transmission).
 */
export const VEIL_TRANSMISSION = {
  title: 'TRANSMISSION · LYRA\'S VEIL · TWELVE YEARS AGO',
  hold: 3.5,
  lines: [
    { at: 0.8, who: '06:10:40 · TUVAK', text: '"We are here to talk."', sound: { kind: 'voice', dur: 1.5, pitch: 92 } },
    { at: 3.0, who: '06:10:58 · COALITION', text: '"Agreed. Stand by for the Admiral."', sound: { kind: 'voice', dur: 1.9, pitch: 135 } },
    { at: 5.6, who: '06:11:00 · NODE 0', text: 'ORDER: FIRE · ALL UNITS · BOTH FLEETS · SIGNED: HDS FIELD SUPPORT', sound: { kind: 'node', dur: 2.8 } },
    { at: 8.6, who: '06:11:01 · BOTH LINES', text: 'THIRTY-NINE GUNS FIRE', sound: { kind: 'fire', dur: 2.2 } },
    { at: 9.8, who: 'CH-07', text: '"I have not fired."', sound: { kind: 'voice', dur: 1.0, pitch: 210 } },
    { at: 11.4, who: 'TUVAK', text: '"Who gave that order? WHO GAVE THAT ORDER?"', sound: { kind: 'voice', dur: 2.1, pitch: 104 } },
    { at: 14.4, who: '06:11:04 · TUVAK', text: '"Return fire."', sound: { kind: 'voice', dur: 0.9, pitch: 88 } },
  ] as { at: number; who: string; text: string; sound: { kind: 'voice' | 'node' | 'fire'; dur: number; pitch?: number } }[],
  /** the answering volley after the last line */
  volley: { at: 15.6, dur: 2.4 },
  /** the music once the Heart wakes: D F Bb C, faster */
  awake: { music: [50, 53, 46, 48], tempo: 138 },
};
