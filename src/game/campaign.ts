import { CIRCUITS, MISSIONS, circuitById, logById, missionsIn, type CircuitDef, type LogDef, type MissionDef, type Objective } from '../data/campaign';
import { RACERS } from '../data/racers';
import { partLine } from '../data/parts';
import type { SaveData } from '../core/save';

/** Everything the campaign needs to know about one finished race. */
export interface RunSummary {
  place: number;
  finished: boolean;
  hullFrac: number;
  hits: number;
  salvage: number;
  nearMisses: number;
  bestCombo: number;
  perfectGates: number;
  pads: number;
  abilityUses: number;
  /** racer ids in finishing order */
  order: string[];
  /** the racer the player flew */
  racerId: string;
}

export type CircuitState = 'claimed' | 'entered' | 'forSale' | 'locked' | 'planned';

const nick = (id: string) => RACERS.find(r => r.id === id)?.nick ?? id.toUpperCase();
const pct = (f: number) => `${Math.round(f * 100)}%`;

export function objectiveText(o: Objective): string {
  switch (o.kind) {
    case 'place': return o.max === 1 ? 'Win the race' : `Finish in the top ${o.max}`;
    case 'salvage': return `Collect ${o.min} salvage pods`;
    case 'nearMisses': return `Score ${o.min} near misses`;
    case 'perfectGates': return `Fly through ${o.min} gates dead centre`;
    case 'pads': return `Hit ${o.min} boost pads`;
    case 'combo': return `Reach a ×${o.min} near-miss combo`;
    case 'maxHits': return o.max === 0 ? 'Take no debris hits' : `Take ${o.max} debris hits or fewer`;
    case 'hull': return `Finish with your hull above ${pct(o.min)}`;
    case 'beat': return `Finish ahead of ${nick(o.racer)}`;
    case 'noAbility': return 'Don\'t use your ability';
  }
}

export interface Check { text: string; ok: boolean; got: string }

/** How one race did against each goal of a mission. A mission needs every goal met, in a finished race. */
export function checkMission(m: MissionDef, r: RunSummary): { met: boolean; checks: Check[] } {
  const checks = m.goals.map((o): Check => {
    const text = objectiveText(o);
    switch (o.kind) {
      case 'place': return { text, ok: r.place <= o.max, got: `finished ${r.place}` };
      case 'salvage': return { text, ok: r.salvage >= o.min, got: `${r.salvage}` };
      case 'nearMisses': return { text, ok: r.nearMisses >= o.min, got: `${r.nearMisses}` };
      case 'perfectGates': return { text, ok: r.perfectGates >= o.min, got: `${r.perfectGates}` };
      case 'pads': return { text, ok: r.pads >= o.min, got: `${r.pads}` };
      case 'combo': return { text, ok: r.bestCombo >= o.min, got: `×${r.bestCombo}` };
      case 'maxHits': return { text, ok: r.hits <= o.max, got: `${r.hits} hits` };
      case 'hull': return { text, ok: r.hullFrac > o.min, got: pct(Math.max(0, r.hullFrac)) };
      case 'beat': {
        const me = r.order.indexOf(r.racerId), them = r.order.indexOf(o.racer);
        return { text, ok: them >= 0 && me >= 0 && me < them, got: them < 0 ? 'not racing' : me < them ? 'ahead' : 'behind' };
      }
      case 'noAbility': return { text, ok: r.abilityUses === 0, got: `used ${r.abilityUses}×` };
    }
  });
  return { met: r.finished && checks.every(c => c.ok), checks };
}

/** Where a circuit stands: claimed (its claim race is won), entered (fee paid), for sale, locked behind the previous one, or planned. */
export function circuitState(save: SaveData, c: CircuitDef): CircuitState {
  const claimId = MISSIONS.find(m => m.circuit === c.id && m.claim)?.id;
  if (claimId && save.campaign.done.includes(claimId)) return 'claimed';
  if (save.campaign.entered.includes(c.id) || (c.fee === 0 && c.track)) return 'entered';
  const prev = CIRCUITS.find(p => p.n === c.n - 1);
  if (prev && circuitState(save, prev) !== 'claimed') return 'locked';
  return c.track ? 'forSale' : 'planned';
}

/** Furthest circuit the player has reached (entered or claimed), 1-based; 1 at the start. */
export function campaignReach(save: SaveData): number {
  let n = 1;
  for (const c of CIRCUITS) { const s = circuitState(save, c); if (s === 'entered' || s === 'claimed') n = c.n; }
  return n;
}

export type EnterResult = { ok: true; save: SaveData } | { ok: false; reason: 'locked' | 'planned' | 'credits' | 'entered' };

/** Pay a circuit's entry fee. Pure: returns a new save. */
export function enterCircuit(save: SaveData, id: string): EnterResult {
  const c = circuitById(id); if (!c) return { ok: false, reason: 'locked' };
  const st = circuitState(save, c);
  if (st === 'entered' || st === 'claimed') return { ok: false, reason: 'entered' };
  if (st === 'locked') return { ok: false, reason: 'locked' };
  if (st === 'planned') return { ok: false, reason: 'planned' };
  if (save.credits < c.fee) return { ok: false, reason: 'credits' };
  return { ok: true, save: { ...save, credits: save.credits - c.fee, campaign: { ...save.campaign, entered: [...save.campaign.entered, c.id] } } };
}

/** A mission can be flown once its circuit has been entered (claimed circuits stay open for the rest). */
export function missionOpen(save: SaveData, m: MissionDef): boolean {
  const c = circuitById(m.circuit); if (!c?.track) return false;
  const st = circuitState(save, c);
  return st === 'entered' || st === 'claimed';
}

/** Cash paid instead of a free part install when that part line is already maxed out. */
export const MAXED_PART_CREDITS = 2500;

export function rewardText(m: MissionDef): string {
  const parts = [`₡${m.reward.credits.toLocaleString()}`];
  if (m.reward.part) parts.push(`free ${partLine(m.reward.part).label} upgrade`);
  return parts.join(' + ');
}

export interface MissionOutcome {
  save: SaveData;
  met: boolean;
  checks: Check[];
  /** first completion: the reward was paid and the log unlocked */
  first: boolean;
  /** the part installed for free, if any (name of the tier) */
  partName?: string;
  log?: LogDef;
  /** this run claimed the circuit; `next` is the circuit that is now for sale (or planned) */
  claimed?: CircuitDef;
  next?: CircuitDef;
}

/** Apply a finished race to a mission. Rewards are paid once, the first time it is completed. Pure. */
export function applyMission(save: SaveData, m: MissionDef, r: RunSummary): MissionOutcome {
  const { met, checks } = checkMission(m, r);
  if (!met || save.campaign.done.includes(m.id)) return { save, met, checks, first: false };
  let credits = save.credits + m.reward.credits;
  const owned = { ...save.owned };
  let partName: string | undefined;
  if (m.reward.part) {
    const line = partLine(m.reward.part), t = line.tiers[owned[m.reward.part] ?? 0];
    if (t) { owned[m.reward.part] = t.tier; partName = t.name; } else credits += MAXED_PART_CREDITS;
  }
  const log = logById(m.log);
  const campaign = {
    ...save.campaign,
    done: [...save.campaign.done, m.id],
    logs: log && !save.campaign.logs.includes(log.id) ? [...save.campaign.logs, log.id] : save.campaign.logs,
    unread: log && !save.campaign.logs.includes(log.id) ? [...save.campaign.unread, log.id] : save.campaign.unread,
  };
  const out: MissionOutcome = { save: { ...save, credits, owned, campaign }, met, checks, first: true, partName, log };
  if (m.claim) {
    const c = circuitById(m.circuit)!;
    out.claimed = c; out.next = CIRCUITS.find(n => n.n === c.n + 1);
  }
  return out;
}

/** Missions done / total in a circuit. */
export function circuitProgress(save: SaveData, circuit: string): [number, number] {
  const ms = missionsIn(circuit);
  return [ms.filter(m => save.campaign.done.includes(m.id)).length, ms.length];
}
