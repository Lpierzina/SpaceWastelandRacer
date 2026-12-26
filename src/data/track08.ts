import type { TrackDef } from './trackTypes';

// The interceptor graveyard where the 7th Fleet's fire-control wing was left to drift: forty interceptors, thirty-nine
// of them still networked to Node 0 aboard the dead flagship. In past the parked ranks of the Final Formation, down the
// Killing Gallery where their guns lock on, through the flagship's hollow nave, along the choir's carrier wave, and
// home down the Dead Command Straight, where Node 0 wakes and every gun fires at once.
const MAP: [number, number, number][] = [
  [640, 860, 0], [880, 850, 10], [1080, 780, 20], [1190, 640, 30], [1170, 470, 40], [1040, 380, 30],
  [880, 420, 10], [760, 330, -10], [700, 180, -20], [540, 120, -30], [380, 190, -30], [300, 340, -20],
  [180, 430, -10], [130, 600, 0], [220, 740, 0], [420, 830, 0],
];
const SCALE = 4.6;

export const TRACK08: TrackDef = {
  id: 'track08',
  label: 'Track 08',
  name: 'The Silent Choir',
  subtitle: 'Interceptor graveyard · 39 guns, one dead command node',
  blurb: 'Thirty-nine dead interceptors still networked to a command ship that died at the Veil. Their crews are gone. Their targeting is not. The moment you enter, the lights turn toward you.',
  laps: 3,
  radius: 76,
  gateRadius: 32,
  gateSpacing: 470,
  points: MAP.map(([x, y, h]) => [(x - 640) * SCALE, h * 1.7, (y - 480) * SCALE]),
  affinity: 'empPulse',
  jamGuard: 20, // seven drones with three EMPs a lap each: jammed about once a lap, not once every 20 seconds
  affinityWhy: 'An EMP jams every gun in range as well as the racers: the turrets drop their locks. The Echo Drone hears the choir, and the choir hears it back.',
  sections: [
    { kind: 'formation', name: 'The Final Formation', from: 1.0, to: 2.6 },
    { kind: 'gallery', name: 'The Killing Gallery', from: 3.2, to: 5.4 },
    { kind: 'cathedral', name: 'The Hollow Cathedral', from: 6.0, to: 7.8 },
    { kind: 'choir', name: 'The Choir Rings', from: 8.4, to: 9.7 },
    { kind: 'volley', name: 'Dead Command Straight', from: 10.4, to: 15.4 },
  ],
  seed: 8390,
  theme: 'choir',
  recorderTag: 'sister', recorderName: 'SISTER CORE',
  music: [38, 34, 41, 36], // D Bb F C
  tempo: 118,
};
