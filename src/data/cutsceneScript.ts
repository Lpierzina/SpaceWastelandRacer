/**
 * Words for the campaign opener (the visuals are render/cutscene.ts). Each faction tells parts of it its own way:
 * see `captions` in data/factions.ts, which override lines of this script by index.
 */
export interface Caption { t0: number; t1: number; text: string; big?: boolean }

/**
 * Each line stays up long enough to read while the scene plays under it: about 13 characters a second plus a second
 * to find it, for the longest way any people tells that line (test/campaign.test.ts checks every people's).
 */
export const CUTSCENE_LENGTH = 74.2;
export const CUTSCENE_CAPTIONS: Caption[] = [
  { t0: 1.0, t1: 6.6, text: 'TWELVE YEARS AGO · THE LYRA NEBULA', big: true },
  { t0: 7.5, t1: 15.8, text: 'The Coalition 7th Fleet met the Thrask Hegemony at Lyra\'s Veil. They came to talk.' },
  { t0: 16.2, t1: 24.5, text: 'Nobody agrees on who fired first.' },
  { t0: 33.2, t1: 41.2, text: 'Lt. Nyla Vos ejected. Her targeting AI, K-7, could not.' },
  { t0: 46.6, t1: 53.0, text: 'One torpedo found the flagship Dauntless. She broke in two.' },
  { t0: 53.4, t1: 58.8, text: 'Both fleets limped home. Neither came back for its dead.' },
  { t0: 59.4, t1: 65.4, text: 'Salvagers raced for the wreckage. The fleets called them wasters.' },
  { t0: 65.6, t1: 69.2, text: 'FIRST SHIP TO THE WRECK OWNS IT', big: true },
  { t0: 69.6, t1: 74.2, text: 'THE VEIL CHAMPIONSHIP', big: true },
];
