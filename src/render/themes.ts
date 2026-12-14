import type { TrackTheme } from '../data/trackTypes';
import type { SkyId } from './sky';

/** Colours and lighting for a track's backdrop. Gameplay colours (gates, boost pads, hazards) stay the same everywhere. */
export interface ThemePalette {
  sky: SkyId;
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  key: number; keyIntensity: number; rim: number; rimIntensity: number;
  fog: number; fogDensity: number;
  /** fog colour inside 'veil' sections */
  veil: number;
  /** direction the rim light comes from (default: opposite the sun) */
  rimDir?: [number, number, number];
  railA: number; railB: number; ring: number; ringOpacity: number; beacon: number;
  debris: number[];
  windows: 'warm' | 'cool';
  comets: boolean; dust: boolean;
  /** colour of the drifting motes when `dust` is on (default gold) */
  dustColor?: number;
  /** a live space battle in the background (Track 03) */
  battle?: boolean;
}

export const THEMES: Record<TrackTheme, ThemePalette> = {
  nebula: {
    sky: 0, hemiSky: 0xffa8e0, hemiGround: 0x1a0830, hemiIntensity: 1.1, key: 0xffd0f0, keyIntensity: 2.2, rim: 0x60e8ff, rimIntensity: 1.0,
    fog: 0x1a0828, fogDensity: 0.00045, veil: 0x731c5c, railA: 0xff6fd0, railB: 0x5ff4ff, ring: 0x8a5aff, ringOpacity: 0.16, beacon: 0xff70d8,
    debris: [0x3a2a4a, 0x4a3050, 0x2c2236, 0x5a3a2a, 0x40404a, 0x332a40, 0x6a4030],
    windows: 'cool', comets: false, dust: false,
  },
  goldDust: {
    sky: 1, hemiSky: 0xffe2b0, hemiGround: 0x1a1208, hemiIntensity: 1.15, key: 0xfff0d8, keyIntensity: 2.5, rim: 0x86aaff, rimIntensity: 0.9,
    fog: 0x16100a, fogDensity: 0.00045, veil: 0x5a4020, railA: 0xffc860, railB: 0xfff1c8, ring: 0xd0a050, ringOpacity: 0.13, beacon: 0xffc040,
    debris: [0x50555e, 0x5f584c, 0x3d4048, 0x6e5d40, 0x33363d, 0x7a6a4c, 0x484038],
    windows: 'warm', comets: true, dust: true,
  },
  gasGiant: {
    sky: 2, hemiSky: 0xc0ffe0, hemiGround: 0x061a10, hemiIntensity: 1.05, key: 0xfff2e2, keyIntensity: 2.4, rim: 0x7dffb0, rimIntensity: 1.25,
    fog: 0x07140f, fogDensity: 0.00024, veil: 0x0f3a26, rimDir: [-0.2, 0.08, -0.98],
    railA: 0x6dff9a, railB: 0xd0fff0, ring: 0x40c080, ringOpacity: 0.14, beacon: 0x7dffb0,
    debris: [0x5a6068, 0x3c4248, 0x6a4a40, 0x40505a, 0x2c3034, 0x585048, 0x4a5a50],
    windows: 'cool', comets: false, dust: false, battle: true,
  },
  ashfall: {
    sky: 3, hemiSky: 0xffc89a, hemiGround: 0x1c0f08, hemiIntensity: 1.1, key: 0xffcf9a, keyIntensity: 2.4, rim: 0x8fd4ff, rimIntensity: 1.05,
    fog: 0x24170f, fogDensity: 0.0005, veil: 0x6e5646, rimDir: [-0.5, 0.2, 0.84],
    railA: 0xff9a3a, railB: 0xffe6c0, ring: 0xd08040, ringOpacity: 0.14, beacon: 0xffa040,
    debris: [0x5a4434, 0x6e4a30, 0x4a3a30, 0x7a5a3a, 0x3c3430, 0x604a3e, 0x8a6040],
    windows: 'warm', comets: false, dust: true, dustColor: 0xc8b4a0,
  },
  corvane: {
    sky: 4, hemiSky: 0xcfe0ff, hemiGround: 0x081428, hemiIntensity: 1.1, key: 0xf2f6ff, keyIntensity: 2.6, rim: 0xff8fd0, rimIntensity: 1.0,
    fog: 0x0a1226, fogDensity: 0.00032, veil: 0x2a3a6a, rimDir: [-0.75, 0.32, 0.58],
    railA: 0xff6fb8, railB: 0x9fd8ff, ring: 0x6a9aff, ringOpacity: 0.15, beacon: 0xff7fc8,
    debris: [0x6a7488, 0x4a5468, 0x8a94a8, 0x3a4458, 0x5a6478, 0x707a8e, 0x4e3a52],
    windows: 'cool', comets: false, dust: false,
  },
  thrask: {
    sky: 5, hemiSky: 0xffd8a8, hemiGround: 0x2a1406, hemiIntensity: 1.15, key: 0xffe0b0, keyIntensity: 2.5, rim: 0x9fd0ff, rimIntensity: 0.9,
    fog: 0x2a1a0e, fogDensity: 0.00042, veil: 0x7a4a24, rimDir: [-0.4, 0.3, 0.86],
    railA: 0xb5d45a, railB: 0xffd08a, ring: 0xd09040, ringOpacity: 0.14, beacon: 0xffb040,
    debris: [0x6a5a48, 0x7a4a2a, 0x5a5048, 0x8a6a40, 0x4a4038, 0x6e6252, 0x9a5a30],
    windows: 'warm', comets: false, dust: true, dustColor: 0xd8a870,
  },
  cinder: {
    sky: 6, hemiSky: 0xffc89a, hemiGround: 0x1a0604, hemiIntensity: 1.1, key: 0xffd0a0, keyIntensity: 2.8, rim: 0xff6a3a, rimIntensity: 1.3,
    fog: 0x1e0a06, fogDensity: 0.00026, veil: 0x7a2a10, rimDir: [-0.3, 0.2, 0.93],
    railA: 0xff6a3a, railB: 0xffd890, ring: 0xff8040, ringOpacity: 0.15, beacon: 0xffa040,
    debris: [0x4a3a34, 0x5a3426, 0x3a3030, 0x6e4a32, 0x2e2826, 0x5e4a40, 0x7a4026],
    windows: 'warm', comets: false, dust: true, dustColor: 0xffb070,
  },
  choir: {
    sky: 7, hemiSky: 0xa8c8ff, hemiGround: 0x060a14, hemiIntensity: 0.95, key: 0xd8e6ff, keyIntensity: 2.2, rim: 0x7cc4ff, rimIntensity: 1.2,
    fog: 0x070c18, fogDensity: 0.00036, veil: 0x1a2a4a, rimDir: [0.6, 0.25, 0.76],
    railA: 0x7cc4ff, railB: 0xe0f0ff, ring: 0x5a8aff, ringOpacity: 0.14, beacon: 0xff4050,
    debris: [0x3a4250, 0x2a3240, 0x4a5262, 0x30384a, 0x22283a, 0x50586a, 0x3a3a48],
    windows: 'cool', comets: false, dust: true, dustColor: 0x9ab8e8,
  },
  halcyon: {
    sky: 8, hemiSky: 0xbcd8ff, hemiGround: 0x0a1418, hemiIntensity: 1.0, key: 0xfff0d8, keyIntensity: 2.6, rim: 0x6ad0ff, rimIntensity: 1.3,
    fog: 0x081420, fogDensity: 0.00028, veil: 0x1a3040, rimDir: [-0.5, 0.3, 0.8],
    railA: 0xffc860, railB: 0x6ad0ff, ring: 0x4ab0ff, ringOpacity: 0.12, beacon: 0xffb040,
    debris: [0x4a4e58, 0x5a5e66, 0x3a3e48, 0x6a6a70, 0x4e5260, 0x7a6a50, 0x3e4450],
    windows: 'warm', comets: false, dust: true, dustColor: 0xffd890,
  },
  // the Veil Heart: the Lyra Nebula where the war began, lit violet from the centre of the battlefield
  veilHeart: {
    sky: 9, hemiSky: 0xc8a8ff, hemiGround: 0x120818, hemiIntensity: 0.95, key: 0xe8d0ff, keyIntensity: 2.3, rim: 0xb070ff, rimIntensity: 1.6,
    fog: 0x120824, fogDensity: 0.00024, veil: 0x2a1040, rimDir: [0, 0.4, 1],
    railA: 0xc080ff, railB: 0xff7fd0, ring: 0xa060ff, ringOpacity: 0.12, beacon: 0xd090ff,
    debris: [0x4a4658, 0x585466, 0x3c3848, 0x6a6474, 0x4e4a60, 0x5a4a56, 0x3e3a50],
    windows: 'cool', comets: false, dust: true, dustColor: 0xd8b0ff,
  },
};
