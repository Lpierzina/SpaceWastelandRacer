import type { Mood } from '../core/score';
/**
 * Which piece of music (core/score.ts) plays under each cut-scene, and from when: [seconds into the scene, mood]. The
 * times go with the captions (data/cutsceneScript.ts, circuitScenes.ts, storyScenes.ts): a change belongs on a change of
 * subject, just after the line before it has gone. Node 0's note stands the music back by itself (main.ts).
 */
export type Cue = [number, Mood];

export const SCORE_CUES: Record<string, Cue[]> = {
  // the talks; the volley; the Dauntless goes and the war stops being exciting; today, and the races
  intro: [[0, 'space'], [21, 'war'], [45.9, 'still'], [50, 'after'], [61.6, 'dim'], [67.6, 'home']],
  c1: [[0, 'after'], [32.8, 'space'], [51.4, 'home']],
  c2: [[0, 'after'], [23, 'dim'], [51.6, 'space']],
  c3: [[0, 'dim'], [22.9, 'war'], [31.4, 'dim'], [50.7, 'space']],
  c4: [[0, 'space'], [22.7, 'dim'], [50.5, 'space']],
  c5: [[0, 'space'], [14.2, 'dim'], [51.3, 'home']],
  c6: [[0, 'space'], [23.7, 'after'], [52.3, 'dim'], [71.6, 'space']],
  c7: [[0, 'dim'], [33.3, 'space'], [62.1, 'war'], [73.3, 'space']],
  c8: [[0, 'after'], [15.3, 'still'], [25.6, 'cold'], [35.2, 'war'], [54.1, 'after'], [63.7, 'dim']],
  c9: [[0, 'dim'], [33.8, 'space'], [42.6, 'war'], [62.9, 'dim']],
  c10: [[0, 'after'], [35.5, 'heart'], [64.5, 'home']],
  // the log; what it says; who hears it; and out
  ending: [[0, 'heart'], [20.7, 'still'], [30.7, 'after'], [51.2, 'heart'], [61.5, 'after'], [81.7, 'home']],
  field: [[0, 'dim'], [14.5, 'cold'], [33.9, 'dim'], [44, 'still']],
  'seat:coalition': [[0, 'cold'], [10.3, 'still'], [21.9, 'war'], [35.5, 'after']],
  'seat:thrask': [[0, 'space'], [17.8, 'still'], [24.8, 'war'], [44.6, 'after']],
  'seat:choir': [[0, 'heart'], [12.5, 'still'], [26.7, 'war'], [32.8, 'cold'], [42.6, 'after']],
  'seat:belt': [[0, 'warm'], [12.5, 'still'], [28.4, 'dim'], [43, 'after']],
  'seat:deep': [[0, 'dim'], [19.8, 'still'], [27.6, 'war'], [37.8, 'after']],
  'seat:pro': [[0, 'home'], [14.6, 'cold'], [21.2, 'still'], [29.8, 'war'], [46, 'home'], [57.2, 'still']],
  debrief: [[0, 'warm']],
};

/** the mood of a scene at `t` seconds (`seat:pro`, `debrief:deep:c3`...) */
export function moodAt(scene: string, t: number): Mood {
  const cues = SCORE_CUES[scene] ?? SCORE_CUES[scene.split(':')[0]] ?? [[0, 'space'] as Cue];
  let m = cues[0][1]; for (const [at, mood] of cues) if (t >= at) m = mood; return m;
}
