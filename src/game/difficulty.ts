import type { RacerDef } from '../data/racers';
import type { ShipStats } from './stats';

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: { id: Difficulty; label: string; text: string }[] = [
  { id: 'easy', label: 'EASY', text: 'Rivals fly slower and make more mistakes' },
  { id: 'normal', label: 'NORMAL', text: 'The championship as designed' },
  { id: 'hard', label: 'HARD', text: 'Rivals fly faster, cleaner lines' },
];

/** how AI rivals change with difficulty: their top speed and acceleration, and their piloting skill (0..1) */
const TUNING: Record<Difficulty, { pace: number; skill: number }> = {
  easy: { pace: 0.94, skill: -0.18 },
  normal: { pace: 1, skill: 0 },
  hard: { pace: 1.04, skill: 0.08 },
};

/** an AI rival as flown at this difficulty (the player's own ship never changes) */
export function rivalAt(r: RacerDef, d: Difficulty): RacerDef {
  const t = TUNING[d] ?? TUNING.normal;
  return t.skill ? { ...r, aiSkill: Math.min(1, Math.max(0.2, r.aiSkill + t.skill)) } : r;
}
export function rivalStatsAt(st: ShipStats, d: Difficulty): ShipStats {
  const t = TUNING[d] ?? TUNING.normal;
  return t.pace === 1 ? st : { ...st, maxSpeed: st.maxSpeed * t.pace, accel: st.accel * t.pace };
}
