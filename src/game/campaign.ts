import { circuitInEdition, isFree } from '../edition';
import { CIRCUITS, LOGS, MISSIONS, circuitById, logById, missionById, missionsIn, type CircuitDef, type LogDef, type MissionDef, type Objective } from '../data/campaign';
import { NEWCOMERS, QUICK_RACERS, RACERS, type AbilityId, type RacerDef, type ShipKind, type Stats } from '../data/racers';
import { SHIPS, shipDef, shipOwner } from '../data/ships';
import { FACTIONS, FACTION_LOGS, factionById, type FactionId, type FactionLog } from '../data/factions';
import { partLine, type Marks, type PartCategory } from '../data/parts';
import { anyRacer } from '../data/rivals';
import type { SaveData } from '../core/save';
import { trackById } from '../data/tracks';
import { MAXED_PART_CREDITS, fitsTo, fitted, installParts, partStock } from './economy';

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
  /** times the ability did its job (mastery), debris smashed, hits in the Crossfire / Gun Deck */
  abilityHits: number;
  smashed: number;
  crossfireHits: number;
  gunDeckHits: number;
  /** hits in the Crusher Gates and the Ash Storm (Ashfall Belt) */
  crusherHits: number;
  stormHits: number;
  /** hits in the Hangar Run's blast doors and the Tractor Field (Corvane Station) */
  doorsHits: number;
  tractorHits: number;
  /** hits in the Molten Heart (Cinder Crown Forge); 0 if missing */
  heartHits?: number;
  /** shortcuts taken (fork short routes, reactor lanes) and different fork routes flown (Thrask Minor); 0 if missing */
  shortcuts?: number;
  routes?: number;
  /** Crown Ring irises threaded and solar flare burns taken (Cinder Crown Forge); 0 if missing */
  irises?: number;
  flareBurns?: number;
  /** the Silent Choir: hits in the Killing Gallery and on Dead Command Straight, locked shots taken, guns jammed with EMP, carrier waves ridden; 0 if missing */
  galleryHits?: number;
  volleyHits?: number;
  lockHits?: number;
  gunsJammed?: number;
  choirRides?: number;
  /** Halcyon Yards: hits under the gantries, in the Welding Storm, plasma burns on Engine Test Row, clamp crushes in the Launch Corridor; dives, exhaust rides, launches beaten; 0 if missing */
  gantryHits?: number;
  weldHits?: number;
  engineHits?: number;
  launchHits?: number;
  dives?: number;
  plasmaRides?: number;
  launchBeats?: number;
  /** the Veil Heart: hits on the Battle Line and First Shot Straight, championship salvage (relics), wreck-spar slingshots,
   *  Heart pulses phased through and taken, gravity slings round the Heart Orbit; 0 if missing */
  defenseHits?: number;
  firstShotHits?: number;
  relics?: number;
  anchorSlings?: number;
  pulsesPhased?: number;
  pulseHits?: number;
  gravitySlings?: number;
  /** the ship flown */
  ship: ShipKind;
  /** racer ids in finishing order */
  order: string[];
  /** the racer the player flew */
  racerId: string;
}

/** fullGame: past the free circuits, in the demo or before the phone app's unlock (src/edition.ts); the save keeps whatever it holds there */
export type CircuitState = 'claimed' | 'entered' | 'forSale' | 'locked' | 'planned' | 'fullGame';

const nick = (id: string) => anyRacer(id)?.nick ?? id.toUpperCase();
const pct = (f: number) => `${Math.round(f * 100)}%`;

/** What mastering an ability means, as a goal. */
export function masteryText(ability: AbilityId | undefined, n: number): string {
  switch (ability) {
    case 'towHook': return `Land ${n} Tow Hook slingshots`;
    case 'empPulse': return `Jam ${n} rivals with EMP Pulse`;
    case 'ramCharge': return `Smash or shove ${n} things with Ram Charge`;
    case 'phaseDash': return `Phase Dash through ${n} obstacles`;
    case 'bombDrop': return `Catch ${n} rivals with Bomb Drop`;
    case 'juiceUp': return `Use Juice Up ${n} times`;
    default: return `Make your ability count ${n} times`;
  }
}

/** the ability a mission's mastery goal is about (its ship's) */
export const missionAbility = (m: MissionDef): AbilityId | undefined => (m.ship ? shipOwner(m.ship).ability : undefined);

/** Every goal of a mission as text. */
export const goalTexts = (m: MissionDef): string[] => m.goals.map(o => objectiveText(o, missionAbility(m)));

export function objectiveText(o: Objective, ability?: AbilityId): string {
  switch (o.kind) {
    case 'mastery': return masteryText(ability, o.min);
    case 'smashed': return `Smash ${o.min} pieces of debris`;
    case 'sectionClean': return `Take no hits in the ${SECTION_NAMES[o.section]}`;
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
    case 'shortcuts': return `Take ${o.min} shortcuts`;
    case 'routes': return `Fly ${o.min} different routes through the forks`;
    case 'irises': return `Thread ${o.min} Crown Ring irises`;
    case 'flareBurns': return o.max === 0 ? 'Don\'t get burned by a solar flare' : `Take ${o.max} flare burns or fewer`;
    case 'gunsJammed': return `Jam ${o.min} Choir guns with EMP`;
    case 'choirRides': return `Ride the carrier wave through the Choir Rings ${o.min} times`;
    case 'lockHits': return o.max === 0 ? 'Don\'t get hit by a locked gun' : `Take ${o.max} locked-gun hits or fewer`;
    case 'dives': return `Dive under ${o.min} crane loads`;
    case 'plasmaRides': return `Ride the plasma exhaust ${o.min} times`;
    case 'launchBeats': return o.min === 1 ? 'Beat the launch' : `Beat the launch on ${o.min} laps`;
    case 'relics': return `Collect ${o.min} pieces of championship salvage`;
    case 'anchorSlings': return `Slingshot off ${o.min} wreck spars with the Tow Hook`;
    case 'pulsesPhased': return o.min === 1 ? 'Phase through a Heart pulse' : `Phase through ${o.min} Heart pulses`;
    case 'gravitySlings': return o.min === 1 ? 'Gravity-sling round the Heart Orbit' : `Gravity-sling round the Heart Orbit ${o.min} times`;
    case 'pulseHits': return o.max === 0 ? 'Don\'t get caught by a Heart pulse' : `Get caught by ${o.max} Heart pulses or fewer`;
  }
}

export interface Check { text: string; ok: boolean; got: string }

type CleanSection = Extract<Objective, { kind: 'sectionClean' }>['section'];
const SECTION_NAMES: Record<CleanSection, string> = { crossfire: 'Crossfire', gunDeck: 'Gun Deck', crusher: 'Crusher Gates', storm: 'Ash Storm', doors: 'Hangar Run', tractor: 'Tractor Field', heart: 'Molten Heart', gallery: 'Killing Gallery', volley: 'Dead Command Straight', gantry: 'Gantry Gauntlet', weld: 'Welding Storm', engines: 'Engine Test Row', launch: 'Launch Corridor', defense: 'Battle Line', firstShot: 'First Shot Straight' };
const sectionHits = (r: RunSummary, s: CleanSection) =>
  ({ crossfire: r.crossfireHits, gunDeck: r.gunDeckHits, crusher: r.crusherHits, storm: r.stormHits, doors: r.doorsHits, tractor: r.tractorHits, heart: r.heartHits, gallery: r.galleryHits, volley: r.volleyHits, gantry: r.gantryHits, weld: r.weldHits, engines: r.engineHits, launch: r.launchHits, defense: r.defenseHits, firstShot: r.firstShotHits })[s] ?? 0;

/** How one race did against each goal of a mission. A mission needs every goal met, in a finished race. */
export function checkMission(m: MissionDef, r: RunSummary): { met: boolean; checks: Check[] } {
  const checks = m.goals.map((o): Check => {
    const text = objectiveText(o, missionAbility(m));
    switch (o.kind) {
      case 'mastery': return { text, ok: r.abilityHits >= o.min, got: `${r.abilityHits}` };
      case 'smashed': return { text, ok: r.smashed >= o.min, got: `${r.smashed}` };
      case 'sectionClean': { const n = sectionHits(r, o.section); return { text, ok: n === 0, got: `${n} hits` }; }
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
      case 'shortcuts': return { text, ok: (r.shortcuts ?? 0) >= o.min, got: `${r.shortcuts ?? 0}` };
      case 'routes': return { text, ok: (r.routes ?? 0) >= o.min, got: `${r.routes ?? 0}` };
      case 'irises': return { text, ok: (r.irises ?? 0) >= o.min, got: `${r.irises ?? 0}` };
      case 'flareBurns': return { text, ok: (r.flareBurns ?? 0) <= o.max, got: `${r.flareBurns ?? 0} burns` };
      case 'gunsJammed': return { text, ok: (r.gunsJammed ?? 0) >= o.min, got: `${r.gunsJammed ?? 0}` };
      case 'choirRides': return { text, ok: (r.choirRides ?? 0) >= o.min, got: `${r.choirRides ?? 0}` };
      case 'lockHits': return { text, ok: (r.lockHits ?? 0) <= o.max, got: `${r.lockHits ?? 0} hits` };
      case 'dives': return { text, ok: (r.dives ?? 0) >= o.min, got: `${r.dives ?? 0}` };
      case 'plasmaRides': return { text, ok: (r.plasmaRides ?? 0) >= o.min, got: `${r.plasmaRides ?? 0}` };
      case 'launchBeats': return { text, ok: (r.launchBeats ?? 0) >= o.min, got: `${r.launchBeats ?? 0}` };
      case 'relics': return { text, ok: (r.relics ?? 0) >= o.min, got: `${r.relics ?? 0}` };
      case 'anchorSlings': return { text, ok: (r.anchorSlings ?? 0) >= o.min, got: `${r.anchorSlings ?? 0}` };
      case 'pulsesPhased': return { text, ok: (r.pulsesPhased ?? 0) >= o.min, got: `${r.pulsesPhased ?? 0}` };
      case 'gravitySlings': return { text, ok: (r.gravitySlings ?? 0) >= o.min, got: `${r.gravitySlings ?? 0}` };
      case 'pulseHits': return { text, ok: (r.pulseHits ?? 0) <= o.max, got: `${r.pulseHits ?? 0} hits` };
    }
  });
  if (m.ship) checks.unshift({ text: `Fly the ${shipOwner(m.ship).shipName}`, ok: r.ship === m.ship, got: shipOwner(r.ship).shipName });
  return { met: r.finished && checks.every(c => c.ok), checks };
}

/**
 * Where a circuit stands: claimed (its claim race is won), entered (fee paid), for sale, locked behind the previous one,
 * or planned; held to the free part (src/edition.ts), every circuit after its two is fullGame, whatever the save says.
 */
export function circuitState(save: SaveData, c: CircuitDef, demo = isFree()): CircuitState {
  if (!circuitInEdition(c.n, demo)) return 'fullGame';
  const claimId = MISSIONS.find(m => m.circuit === c.id && m.claim)?.id;
  if (claimId && save.campaign.done.includes(claimId)) return 'claimed';
  if (save.campaign.entered.includes(c.id) || (c.fee === 0 && c.track)) return 'entered';
  const prev = CIRCUITS.find(p => p.n === c.n - 1);
  if (prev && circuitState(save, prev, demo) !== 'claimed') return 'locked';
  return c.track ? 'forSale' : 'planned';
}

/** Furthest circuit the player has reached (entered or claimed), 1-based; 1 at the start. */
export function campaignReach(save: SaveData): number {
  let n = 1;
  for (const c of CIRCUITS) { const s = circuitState(save, c); if (s === 'entered' || s === 'claimed') n = c.n; }
  return n;
}

export type EnterResult = { ok: true; save: SaveData } | { ok: false; reason: 'locked' | 'planned' | 'credits' | 'entered' | 'fullGame' };

/** Pay a circuit's entry fee. Pure: returns a new save. */
export function enterCircuit(save: SaveData, id: string, demo = isFree()): EnterResult {
  const c = circuitById(id); if (!c) return { ok: false, reason: 'locked' };
  const st = circuitState(save, c, demo);
  if (st === 'fullGame') return { ok: false, reason: 'fullGame' };
  if (st === 'entered' || st === 'claimed') return { ok: false, reason: 'entered' };
  if (st === 'locked') return { ok: false, reason: 'locked' };
  if (st === 'planned') return { ok: false, reason: 'planned' };
  if (save.credits < c.fee) return { ok: false, reason: 'credits' };
  return { ok: true, save: { ...save, credits: save.credits - c.fee, campaign: { ...save.campaign, entered: [...save.campaign.entered, c.id] } } };
}

/** A mission can be flown once its circuit has been entered (claimed circuits stay open for the rest). */
export function missionOpen(save: SaveData, m: MissionDef, demo = isFree()): boolean {
  const c = circuitById(m.circuit); if (!c?.track) return false;
  const st = circuitState(save, c, demo);
  return st === 'entered' || st === 'claimed';
}

export { MAXED_PART_CREDITS };

/** every part a mission installs for free: `part`, then `parts` */
export const rewardParts = (m: MissionDef) => [...(m.reward.part ? [m.reward.part] : []), ...(m.reward.parts ?? [])];

export function rewardText(m: MissionDef): string {
  const parts = [`₡${m.reward.credits.toLocaleString()}`];
  const cats = rewardParts(m);
  if (cats.length === 1) parts.push(`free ${partLine(cats[0]).label} upgrade`);
  else if (cats.length > 1) parts.push(`free upgrades: ${cats.map(c => partLine(c).label).join(', ')}`);
  return parts.join(' + ');
}

export interface MissionOutcome {
  save: SaveData;
  met: boolean;
  checks: Check[];
  /** first completion: the reward was paid and the log unlocked */
  first: boolean;
  /** the part installed for free, if any (name of the tier); all of them in `partNames` */
  partName?: string;
  partNames?: string[];
  /** the ship they went on */
  partShip?: ShipKind;
  /** cash paid instead of parts that were not in stock yet (or lines already maxed) */
  partCredits?: number;
  log?: LogDef;
  /** this run claimed the circuit; `next` is the circuit that is now for sale (or planned) */
  claimed?: CircuitDef;
  next?: CircuitDef;
  /** claiming a circuit also recovers your people's log for it */
  factionLog?: FactionLog;
  /** a passed trial: this ship can now be bought in the Hangar */
  unlockedShip?: ShipKind;
  /** won outright: a race won at the ship's prize circuit puts it in your hangar, free (the Echo Drone at the Silent Choir) */
  wonShip?: ShipKind;
}

/**
 * A ship given to whoever wins a race at its prize circuit (ShipDef.prizeAt), whatever the mission: added to your
 * ships, free, once. Pure. Undefined if this race wins nothing.
 */
export function shipPrize(save: SaveData, m: MissionDef, r: RunSummary): ShipKind | undefined {
  if (!r.finished || r.place !== 1) return undefined;
  return SHIPS.find(sd => sd.prizeAt === m.circuit && !save.campaign.ships.includes(sd.kind))?.kind;
}
const giveShip = (save: SaveData, kind: ShipKind): SaveData => ({ ...save, campaign: { ...save.campaign, ships: [...save.campaign.ships, kind] } });

/** Apply a finished race to a mission. Rewards are paid once, the first time it is completed. Pure. */
export function applyMission(save0: SaveData, m: MissionDef, r: RunSummary): MissionOutcome {
  // a prize ship is won by the race, whatever the mission's goals: apply it first, then the mission
  const wonShip = shipPrize(save0, m, r), save = wonShip ? giveShip(save0, wonShip) : save0;
  const out = applyMissionGoals(save, m, r);
  return wonShip ? { ...out, wonShip, unlockedShip: out.unlockedShip === wonShip ? undefined : out.unlockedShip } : out;
}

function applyMissionGoals(save: SaveData, m: MissionDef, r: RunSummary): MissionOutcome {
  const { met, checks } = checkMission(m, r);
  if (!met) return { save, met, checks, first: false };
  // a claim race also recovers your people's log for the circuit (again after a change of people, if you win it again)
  const factionLog = m.claim ? factionById(save.campaign.faction)?.circuits[m.circuit]?.log : undefined;
  const newFactionLog = factionLog && !save.campaign.logs.includes(factionLog.id) ? factionLog : undefined;
  if (save.campaign.done.includes(m.id)) {
    if (!newFactionLog) return { save, met, checks, first: false };
    const campaign = { ...save.campaign, logs: [...save.campaign.logs, newFactionLog.id], unread: [...save.campaign.unread, newFactionLog.id] };
    return { save: { ...save, campaign }, met, checks, first: false, factionLog: newFactionLog };
  }
  const partShip = fitsTo(save, r.ship, true), inst = installParts(save.owned[partShip], rewardParts(m), partStock(save));
  const credits = save.credits + m.reward.credits + inst.credits;
  const partName = inst.names[0], partNames = inst.names;
  const log = logById(m.log);
  const logs = [...save.campaign.logs], unread = [...save.campaign.unread];
  for (const l of [log, newFactionLog]) if (l && !logs.includes(l.id)) { logs.push(l.id); unread.push(l.id); }
  const campaign = { ...save.campaign, done: [...save.campaign.done, m.id], logs, unread };
  const out: MissionOutcome = { save: fitted({ ...save, credits, campaign }, partShip, inst.owned), met, checks, first: true, partName, partNames, partShip, partCredits: inst.credits || undefined, log, factionLog: newFactionLog };
  if (m.claim) {
    const c = circuitById(m.circuit)!;
    out.claimed = c; out.next = CIRCUITS.find(n => n.n === c.n + 1);
  }
  const trialOf = SHIPS.find(sd => sd.trial === m.id);
  if (trialOf && !trialOf.sellsAt && !save.campaign.ships.includes(trialOf.kind)) out.unlockedShip = trialOf.kind;
  return out;
}

/**
 * Wreck Logs recovered / recoverable: the shared logs, your people's logs, and any other people's logs you already
 * hold (from before a change of people).
 */
export function logTotals(save: SaveData): [number, number] {
  const mine = factionById(save.campaign.faction), have = save.campaign.logs;
  const extra = FACTION_LOGS.filter(l => have.includes(l.id) || Object.values(mine?.circuits ?? {}).some(c => c.log.id === l.id));
  const all = [...LOGS.map(l => l.id), ...extra.map(l => l.id)];
  return [all.filter(id => have.includes(id)).length, all.length];
}

/** The faction a Wreck Log belongs to (undefined for the shared logs). */
export const logFaction = (id: string) => FACTIONS.find(f => Object.values(f.circuits).some(c => c.log.id === id));

/** Missions done / total in a circuit. */
export function circuitProgress(save: SaveData, circuit: string): [number, number] {
  const ms = missionsIn(circuit);
  return [ms.filter(m => save.campaign.done.includes(m.id)).length, ms.length];
}

// ---------------------------------------------------------------- factions and ships

export function setFaction(save: SaveData, id: FactionId): SaveData {
  return { ...save, campaign: { ...save.campaign, faction: id } };
}

/** owned; for sale (trial passed); trial open (its circuit entered); locked (its circuit not reached yet) */
export type ShipState = 'owned' | 'forSale' | 'trial' | 'locked';

export function shipState(save: SaveData, kind: ShipKind): ShipState {
  if (save.campaign.ships.includes(kind)) return 'owned';
  const d = shipDef(kind);
  const at = d.sellsAt ? circuitById(d.sellsAt) : undefined, cs = at && circuitState(save, at);
  if (cs === 'entered' || cs === 'claimed') return 'forSale';
  if (save.campaign.done.includes(d.trial) || (d.legacyTrial && save.campaign.done.includes(d.legacyTrial))) return 'forSale';
  const m = missionById(d.trial);
  return m && missionOpen(save, m) ? 'trial' : 'locked';
}

export type BuyShipResult = { ok: true; save: SaveData } | { ok: false; reason: 'owned' | 'trial' | 'credits' };

/** Buy a ship whose trial you have passed. Pure. The new ship becomes the one you fly. */
export function buyShip(save: SaveData, kind: ShipKind): BuyShipResult {
  const st = shipState(save, kind), price = shipDef(kind).price;
  if (st === 'owned') return { ok: false, reason: 'owned' };
  if (st !== 'forSale') return { ok: false, reason: 'trial' };
  if (save.credits < price) return { ok: false, reason: 'credits' };
  return { ok: true, save: { ...save, credits: save.credits - price, campaign: { ...save.campaign, ships: [...save.campaign.ships, kind], ship: kind } } };
}

/** Pick which owned ship to fly. */
export function selectShip(save: SaveData, kind: ShipKind): SaveData {
  return save.campaign.ships.includes(kind) ? { ...save, campaign: { ...save.campaign, ship: kind } } : save;
}

/** The ship a mission is flown in: its loaner or required ship, otherwise the one you picked. */
export const missionShip = (save: SaveData, m: MissionDef): ShipKind => m.ship ?? save.campaign.ship;
/**
 * What a ship on loan is tuned to on every part line (0: the mission lends no ship). Your own ships start from stock,
 * but whoever lends you one has raced it: Mk II on circuits 3 and 4, Mk III on 5 and 6, Mk IV on 7 and 8.
 */
export const loanMark = (m: MissionDef): number => (m.loaner ? Math.ceil((circuitById(m.circuit)?.n ?? 1) / 2) : 0);
/** the parts on the ship you fly a mission in: your own, and on a loan mission never less than the lender's */
export function missionMarks(save: SaveData, m: MissionDef): Marks {
  const own = save.owned[missionShip(save, m)], least = loanMark(m);
  return Object.fromEntries((Object.keys(own) as PartCategory[]).map(c => [c, Math.max(own[c], least)])) as Marks;
}

/** Why a mission can't be launched yet: its circuit isn't open, or it needs a ship you don't own. */
export function missionBlock(save: SaveData, m: MissionDef): null | 'closed' | 'needShip' {
  if (!missionOpen(save, m)) return 'closed';
  if (m.ship && !m.loaner && !save.campaign.ships.includes(m.ship)) return 'needShip';
  return null;
}

/** Flying your people's own ship: +1 to every stat. */
export const homeBond = (save: SaveData, kind: ShipKind): boolean => factionById(save.campaign.faction)?.homeShip === kind;

/**
 * You, as a racer in a campaign race: the ship's stats and ability (its legend's), your people's perk, your colours,
 * and the home-ship bond (+1 to every stat) when the ship is your people's own.
 */
export function campaignRacer(save: SaveData, kind: ShipKind): RacerDef {
  const owner = shipOwner(kind), f = factionById(save.campaign.faction) ?? FACTIONS[0];
  const perkOf = QUICK_RACERS.find(r => r.perk === f.perk) ?? owner;
  const bond = homeBond(save, kind);
  const stats = { ...owner.stats };
  if (bond) for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] += 1;
  return { ...owner, id: 'you', name: 'You', nick: f.title.toUpperCase(), role: f.people, color: f.color, stats,
    perk: f.perk, perkName: perkOf.perkName, perkText: perkOf.perkText, aiSkill: 0.9, aiAggro: 0.6, livery: true, faction: f.id };
}

/** The circuit racing on `trackId`, if any (its field, its colours). */
export const circuitForTrack = (trackId: string): CircuitDef | undefined => CIRCUITS.find(c => c.track === trackId);

/**
 * Who races `trackId` with you: the circuit's field (legends and the rivals who race there), or the four legends.
 * The racer you fly (by id) is left out, so a legend you picked in Quick Race isn't on the grid twice.
 */
export function gridFor(trackId: string, meId: string): RacerDef[] {
  const field = circuitForTrack(trackId)?.field, hull = trackById(trackId).hull;
  const list = field ? field.map(id => anyRacer(id)).filter((r): r is RacerDef => !!r) : RACERS;
  return list.filter(r => r.id !== meId).map(r => (hull ? inHull(r, hull) : r));
}

/**
 * The rivals for a Quick Race: the circuit's own field, with the Asteroid Bomber and the Boost Junky always in it. Where
 * the circuit doesn't grid them, they take the last seats that aren't a legend's, one of them yours if you fly one. The grid is as long as it always was. A track with a hull rule keeps its own field.
 */
export function quickGrid(trackId: string, meId: string): RacerDef[] {
  const field = gridFor(trackId, '');
  if (trackById(trackId).hull) return gridFor(trackId, meId);
  const out = NEWCOMERS.filter(r => !field.includes(r));
  const seats = field.map((r, i) => (QUICK_RACERS.includes(r) ? -1 : i)).filter(i => i >= 0).slice(-out.length);
  out.forEach((r, i) => { if (seats[i] !== undefined) field[seats[i]] = r; else field.push(r); });
  return field.filter(r => r.id !== meId);
}

/**
 * A pilot in another hull, for tracks with a hull rule (Thrask Minor: Iron Haulers only). The hull's own stats,
 * ability and perk, flown by the pilot in their colours. A pilot already in that hull is left as they are.
 */
export function inHull(r: RacerDef, kind: ShipKind): RacerDef {
  if (r.ship === kind) return r;
  const o = shipOwner(kind);
  return { ...r, ship: kind, shipName: o.shipName, shipClass: o.shipClass, stats: { ...o.stats }, perk: o.perk, perkName: o.perkName, perkText: o.perkText,
    ability: o.ability, abilityName: o.abilityName, abilityShort: o.abilityShort, abilityText: o.abilityText, livery: true };
}
