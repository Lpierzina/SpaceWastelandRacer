import type { Caption } from './cutsceneScript';
import type { FactionId } from './factions';
import type { StoryScene } from './storyScenes';
import { CIRCUITS } from './campaign';
import { NARRATION } from './narration';

/**
 * The debriefs: after you claim each of circuits 1 to 9, your mentor talks you through what you brought back, in their
 * own place (render/mentorScene.ts builds it). Four lines in the mentor's voice (data/narration.ts): how the race went,
 * what your people's log for that circuit says and what it means to them, then where you go next.
 *
 * Each plays once, the first time you open the circuit after claiming it, and can be replayed from its circuit screen.
 */

export const MENTOR_PLACES: Record<FactionId, { place: string; title: string }> = {
  belt: { place: 'Ring 9 · the union hall', title: 'UNION HALL' },
  coalition: { place: 'Corvane Station · Hangar 3', title: 'HANGAR 3' },
  thrask: { place: 'Thrask Minor · the Marr yards', title: 'MARR YARDS' },
  choir: { place: 'The harmony band', title: 'HARMONY BAND' },
};

/** the last circuit with a debrief (the final has the ending instead) */
export const DEBRIEF_LAST = 9;
export const debriefId = (f: FactionId, circuit: string) => `debrief-${f}-${circuit}`;

/** how long a line stays up: long enough to read it at an easy pace */
export const lineSeconds = (text: string) => Math.min(7.2, Math.max(4.2, 1.6 + text.length / 17));

/** The debrief your people's mentor gives after `circuit` is claimed; undefined when there is none. */
export function debriefFor(f: FactionId, circuit: string): StoryScene | undefined {
  const lines = NARRATION[f]?.debriefs[circuit], c = CIRCUITS.find(x => x.id === circuit);
  if (!lines || !c) return undefined;
  const captions: Caption[] = [{ t0: 0.8, t1: 4.2, text: `${MENTOR_PLACES[f].title} · AFTER ${c.name.toUpperCase()}`, big: true }];
  let t = 4.6;
  for (const text of lines) { const d = lineSeconds(text); captions.push({ t0: t, t1: +(t + d).toFixed(2), text }); t = +(t + d + 0.35).toFixed(2); }
  return { id: debriefId(f, circuit), title: `${MENTOR_PLACES[f].place}, after ${c.name}`, length: +(t + 0.9).toFixed(2), captions };
}
