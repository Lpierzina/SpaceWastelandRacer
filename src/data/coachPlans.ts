import plans from './coachPlans.json';

/** the habits a plan puts a worth on */
export type Habit = 'pods' | 'near' | 'ability' | 'lanes' | 'line' | 'reserves' | 'spins' | 'patience';
/**
 * What the coach found out about a track in a ship, by flying it as a person would some hundreds of times (tools/coach).
 * All times are in s, over a race of three laps, at FULL race speed.
 */
export interface CoachPlan {
  /** the time to aim for, its best lap, and when it passes each mark of the first lap and of a later one (`perLap` of them) */
  time: number; lap: number; perLap: number; first: number[]; later: number[];
  /** each way through each fork: what it costs over the quickest (0) */
  forks: number[][];
  /** what each habit saves */
  worth: Partial<Record<Habit, number>>;
  /** salvage carried at the end of each lap; near misses, ability uses and spins in a race; the share of it with the boost on */
  pods: number[]; near: number; uses: number; spins: number; boosted: number;
  /** where: sections by name index, the best for near misses, for the ability, and the one most ships hit something in (-1: none stands out) */
  nearAt: number; useAt: number[]; trouble: number;
}
const DATA = plans as unknown as { cost: { crash: number; knock: number; ring: number }; slow: Record<string, number>; plans: Record<string, CoachPlan> };
/** what a hard crash, a scrape and a missed ring cost, s */
export const COACH_COST = DATA.cost;

/** the plan for a track in a racer's ship (a track with a hull rule puts everyone in the same one) */
export const coachPlan = (track: string, racer: string): CoachPlan | null => DATA.plans[`${track}:${racer}`] ?? DATA.plans[track] ?? null;
/** a hull so thin that skimming debris costs more in crashes than it gives in speed: this one is better off flying wide */
export const wide = (p: CoachPlan) => (p.worth.near ?? 0) <= -1;
/** how much longer everything takes at a race speed below FULL */
export const slower = (pace: number) => DATA.slow[String(pace)] ?? 1;
/** the coach's time `laps` laps into the race */
export function planAt(p: CoachPlan, laps: number, pace = 1): number {
  const n = Math.floor(laps), whole = n < 1 ? 0 : p.first[p.perLap - 1] + (n - 1) * p.later[p.perLap - 1], marks = n < 1 ? p.first : p.later;
  const u = (laps - n) * p.perLap, i = Math.min(p.perLap - 1, Math.floor(u)), a = i ? marks[i - 1] : 0;
  return (whole + a + (marks[i] - a) * (u - i)) * slower(pace);
}
