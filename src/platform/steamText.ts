import type { LeaderboardStanding, Presence } from './types';

/** What the game is doing, for Steam Rich Presence. */
export type PresenceState =
  | { kind: 'menu' }
  | { kind: 'story' }
  | { kind: 'lobby' }
  | { kind: 'race'; track: string; lap: number; laps: number; place: number; online: boolean; circuit: number | null }
  | { kind: 'results'; track: string; place: number };

/**
 * The Rich Presence for a state. `display` is a token from steam/rich_presence_english.vdf (upload that file in
 * Steamworks › Community › Rich Presence); the params fill in its %placeholders%. `text` is the same line in plain
 * English, for anywhere Steam shows the raw status.
 */
export function presenceFor(s: PresenceState): Presence {
  switch (s.kind) {
    case 'menu': return { display: '#Status_Menu', params: {}, text: 'In the menus' };
    case 'story': return { display: '#Status_Story', params: {}, text: 'Watching the story' };
    case 'lobby': return { display: '#Status_Lobby', params: {}, text: 'In an online lobby' };
    case 'results': return { display: '#Status_Results', params: { track: s.track, place: String(s.place) }, text: `Finished P${s.place} at ${s.track}` };
    case 'race': {
      const lap = String(Math.min(Math.max(s.lap, 1), s.laps)), laps = String(s.laps), place = String(s.place);
      if (s.online) return { display: '#Status_Online', params: { track: s.track, lap, laps, place }, text: `Online race: ${s.track} · Lap ${lap}/${laps} · P${place}` };
      if (s.circuit) return { display: '#Status_Campaign', params: { circuit: String(s.circuit), track: s.track, lap, laps, place }, text: `Veil Championship, circuit ${s.circuit}: ${s.track} · Lap ${lap}/${laps} · P${place}` };
      return { display: '#Status_Race', params: { track: s.track, lap, laps, place }, text: `Racing ${s.track} · Lap ${lap}/${laps} · P${place}` };
    }
  }
}

/** every token presenceFor can send (test/steam.test.ts checks the .vdf file has them all) */
export const PRESENCE_TOKENS = ['#Status_Menu', '#Status_Story', '#Status_Lobby', '#Status_Results', '#Status_Race', '#Status_Online', '#Status_Campaign'];

/**
 * A track's two Steam leaderboards (best race time, best lap), one pair per race speed setting so times are only
 * ever compared with times flown at the same speed. Created on Steam the first time anyone posts to them.
 */
export function leaderboardNames(trackId: string, raceSpeed: number) {
  const pct = Math.round(raceSpeed * 100);
  return { race: `${trackId}_race_${pct}`, lap: `${trackId}_lap_${pct}` };
}

/** seconds to whole milliseconds, for a leaderboard */
export const toMs = (seconds: number) => (Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : 0);

/** the results screen's line about the Steam leaderboards, or '' if neither time got through */
export function standingText(speed: string, race: LeaderboardStanding | null, lap: LeaderboardStanding | null): string {
  const one = (what: string, s: LeaderboardStanding | null) => (s && s.rank > 0 ? `${what} <b>#${s.rank.toLocaleString()}</b> of ${Math.max(s.total, s.rank).toLocaleString()}${s.improved ? ' <b class="pb">NEW BEST</b>' : ''}` : '');
  const parts = [one('Race', race), one('Best lap', lap)].filter(Boolean);
  return parts.length ? `Steam leaderboards (${speed.toLowerCase()} speed): ${parts.join(' · ')}` : '';
}
