/**
 * Words for the campaign opener (the visuals are render/cutscene.ts). Each faction tells parts of it its own way:
 * see `captions` in data/factions.ts, which override lines of this script by index.
 */
export interface Caption { t0: number; t1: number; text: string; big?: boolean }

export const CUTSCENE_LENGTH = 36.5;
export const CUTSCENE_CAPTIONS: Caption[] = [
  { t0: 0.8, t1: 4.8, text: 'TWELVE YEARS AGO · THE LYRA NEBULA', big: true },
  { t0: 5.2, t1: 9.0, text: 'The Coalition 7th Fleet met the Thrask Hegemony at Lyra\'s Veil. They came to talk.' },
  { t0: 9.6, t1: 13.8, text: 'Nobody agrees on who fired first.' },
  { t0: 15.0, t1: 19.4, text: 'Lt. Nyla Vos ejected. Her targeting AI, K-7, could not.' },
  { t0: 22.6, t1: 25.4, text: 'One torpedo found the flagship Dauntless. She broke in two.' },
  { t0: 25.7, t1: 28.1, text: 'Both fleets limped home. Neither came back for its dead.' },
  { t0: 28.4, t1: 31.0, text: 'Salvagers raced for the wreckage. The fleets called them wasters.' },
  { t0: 31.2, t1: 33.4, text: 'FIRST SHIP TO THE WRECK OWNS IT', big: true },
  { t0: 33.6, t1: 36.5, text: 'THE VEIL CHAMPIONSHIP', big: true },
];
