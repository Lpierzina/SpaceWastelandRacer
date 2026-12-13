import type { TrackTheme } from '../data/trackTypes';

/** Colours and lighting for a track's backdrop. Gameplay colours (gates, boost pads, hazards) stay the same everywhere. */
export interface ThemePalette {
  sky: 0 | 1;
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  key: number; keyIntensity: number; rim: number; rimIntensity: number;
  fog: number;
  railA: number; railB: number; ring: number; ringOpacity: number; beacon: number;
  debris: number[];
  windows: 'warm' | 'cool';
  comets: boolean; dust: boolean;
}

export const THEMES: Record<TrackTheme, ThemePalette> = {
  nebula: {
    sky: 0, hemiSky: 0xffa8e0, hemiGround: 0x1a0830, hemiIntensity: 1.1, key: 0xffd0f0, keyIntensity: 2.2, rim: 0x60e8ff, rimIntensity: 1.0,
    fog: 0x1a0828, railA: 0xff6fd0, railB: 0x5ff4ff, ring: 0x8a5aff, ringOpacity: 0.16, beacon: 0xff70d8,
    debris: [0x3a2a4a, 0x4a3050, 0x2c2236, 0x5a3a2a, 0x40404a, 0x332a40, 0x6a4030],
    windows: 'cool', comets: false, dust: false,
  },
  goldDust: {
    sky: 1, hemiSky: 0xffe2b0, hemiGround: 0x1a1208, hemiIntensity: 1.15, key: 0xfff0d8, keyIntensity: 2.5, rim: 0x86aaff, rimIntensity: 0.9,
    fog: 0x16100a, railA: 0xffc860, railB: 0xfff1c8, ring: 0xd0a050, ringOpacity: 0.13, beacon: 0xffc040,
    debris: [0x50555e, 0x5f584c, 0x3d4048, 0x6e5d40, 0x33363d, 0x7a6a4c, 0x484038],
    windows: 'warm', comets: true, dust: true,
  },
};
