/**
 * Words for the campaign opener (the visuals are render/cutscene.ts). Each faction tells parts of it its own way:
 * see `captions` in data/factions.ts, which override lines of this script by index.
 */
export interface Caption { t0: number; t1: number; text: string; big?: boolean }

/**
 * Each line stays up long enough to read while the scene plays under it: about 13 characters a second plus a second
 * to find it, for the longest way any people tells that line (test/campaign.test.ts checks every people's).
 */
export const CUTSCENE_LENGTH = 76.6;
export const CUTSCENE_CAPTIONS: Caption[] = [
  { t0: 1.0, t1: 6.6, text: 'TWELVE YEARS AGO · THE LYRA NEBULA', big: true },
  { t0: 7.5, t1: 15.8, text: 'The Coalition 7th Fleet met the Thrask Hegemony at Lyra\'s Veil. They came to talk.' },
  { t0: 16.2, t1: 24.5, text: 'Nobody agrees on who fired first.' },
  { t0: 33.2, t1: 41.2, text: 'Lt. Nyla Vos ejected. Her targeting AI, K-7, could not.' },
  { t0: 46.6, t1: 53.4, text: 'One torpedo found the flagship Dauntless. She broke in two.' },
  // over the close-up of one of her crew adrift, and the pull back to the rest of them
  { t0: 54.4, t1: 61.0, text: 'Both fleets limped home. Neither came back for its dead.' },
  { t0: 61.8, t1: 67.8, text: 'Salvagers did. The fleets called them wasters.' },
  { t0: 68.0, t1: 71.6, text: 'FIRST SHIP TO THE WRECK OWNS IT', big: true },
  { t0: 72.0, t1: 76.6, text: 'THE VEIL CHAMPIONSHIP', big: true },
];
