import type { AbilityId, RacerDef } from '../data/racers';
import { SALVAGE_VALUE } from '../data/prizes';
import { CHOIR, DIVE, FLARE, FORK, HEART, IRIS, LAUNCH, LOCK, PLASMA, RELIC, Track, WELL, gustScale, type Anchor, type Fork, type LockGun, type Obstacle, type Pickup, type Route } from './track';
import { suitsAbility, type SectionKind } from '../data/trackTypes';
import type { ShipStats } from './stats';
import { clamp } from '../core/rng';

export interface Controls { steerX: number; steerY: number; throttle: number; brake: number; boost: boolean; perk: boolean;
  /** burn the Reserves (they take over from the boost while it's held) */
  reserve: boolean }
export const idleControls = (): Controls => ({ steerX: 0, steerY: 0, throttle: 0, brake: 0, boost: false, perk: false, reserve: false });

export const SHIP_RADIUS = 5;

/**
 * Feel tuning for flying through debris. The aim is "arcade flow": crashes should feel like your mistake,
 * glancing blows should not ruin a lap, and threading debris should be rewarded.
 */
export const FLIGHT = {
  /** collision sizes are a bit smaller than the visuals, so "that looked like a miss" is a miss */
  obstacleHitScale: 0.8, shipHitRadius: 3.8,
  /** hits off-centre by more than this fraction of the contact distance are scrapes, not crashes */
  scrapeFraction: 0.55,
  /** after any hit the ship can't be hit again for this long (no chain crashes) */
  graceSeconds: 0.8,
  /** knock-back from a crash and a scrape (the speed kept depends on the hull's armour: ShipStats.crashKeep, scrapeKeep) */
  crashKnock: 32,
  scrapeKnock: 22, scrapeDamage: 0.3,
  /** passing this close (beyond contact distance) without touching counts as a near miss */
  nearMissMargin: 6, nearMissBoost: 0.07,
  /**
   * A near miss is a burst of speed: a kick, and a raised top speed that holds while the combo is alive and fades once it
   * ends, so threading debris one piece after another keeps you fast. Each one adds this share of the ship's top speed
   * (more up the combo), up to `burstCap` of it. Before 1.26.0 it was a flat 10 units/s that faded within a second
   * (about 0.03 s gained per near miss; one is worth about 0.55 s since 1.31.0, most of it from `rush`). Slower ships get more of it, so a skilled pilot can race a slow ship: x1 at
   * the Pink Phantom's stock top speed (`burstRefSpeed`), and `burstSlow` more for each share of speed below that
   * (the Iron Hauler, 14 % slower, x1.43). The cap is a tenth: at 15 %, on top of a full salvage stack, the simulated
   * average pilot crashed twice as often in Track 07's dense debris, for no quicker laps than at 10 %. (`rush` goes over
   * it for a second at a time.)
   */
  burstKick: 0.04, burstKickCombo: 0.015, burstCap: 0.1, burstRefSpeed: 304, burstSlow: 3, burstSlowMax: 1.6,
  /** how quickly the burst fades (1/s): slowly while the combo is alive, quickly once it has ended */
  burstHold: 0.15, burstFade: 1.2,
  /**
   * The rush: for `rushTime` seconds after a near miss the ship flies this share of its stock top speed faster, and
   * `rushCombo` more for each step up the combo; the speed comes at once. Then the burst above takes over
   * (1.31.0; in 1.29.0 the burst was half as strong again for that second, and one near miss peaked at 8 % over top speed).
   */
  rush: 0.25, rushCombo: 0.02, rushTime: 1,
  /** and this much more for each point of handling (1.37.0): 28 % in an Iron Hauler, 35 % in an Echo Drone */
  rushHandling: 0.01,
  /** near misses within `comboWindow` seconds of each other chain into a combo; each one pays credits x combo */
  comboWindow: 2.5, nearMissCredits: 10, maxCombo: 6,
  /** flying through the middle of a gate (within this share of its radius) is a perfect gate */
  perfectGate: 0.3, perfectGateCredits: 15,
  /** boost bar: the charge needed to start a boost (no flicker on an empty bar), and how fast a boost drains it: `boostBurn`
   *  of the bar over ShipStats.boostSeconds (1 before 1.31.0, 0.75 until 1.33.0: 10 % slower again) */
  boostMinStart: 0.12, boostBurn: 0.675,
  /** it refills by itself, per second, once the boost has been off for `boostWait` seconds (1.31.0; at once before). 0.045 before 1.33.0 */
  boostRecharge: 0.08, boostWait: 3,

  // ---- free flight. The ship flies where its nose points; the nose is steered, not the position.
  /** how quickly the turn rate follows the stick (1/s) */
  turnResponse: 8,
  /** furthest the nose may point away from the track direction, rad (no flying backwards) */
  maxYaw: 1.05, maxPitch: 0.8,
  /** climbing / diving turns a little slower than turning left / right */
  pitchRate: 0.85,
  /** with the stick centred the nose swings back to the track direction (1/s); holding the stick weakens that */
  alignFree: 3, alignHeld: 1.5,
  /** share of the track's own bends that the ship follows by itself; the rest you steer (more with assist on) */
  curveCarry: 0.55, curveCarryAssist: 0.75,
  /** cap on the bend left for you to steer, rad per unit travelled (hairpins stay flyable) */
  maxCurveDrift: 0.0028,
  /** knock-backs and bumps push the ship sideways; that slide fades at this rate (1/s) */
  slideDamping: 3.5,
  /** soft edge of the flight zone: over this band the nose is turned back toward the middle */
  edgeBand: 16, edgeTurn: 2.6, edgeDamp: 10,

  /** steering assist: look-ahead time, sideways push and strength of the nudge away from debris about to be clipped */
  assistLookahead: 0.5, assistAccel: 1.3, assistStrength: 0.6,
};

/**
 * Salvage pods (the gold ones): besides their credits, each one carried makes the ship `per` faster at the top end, up
 * to `max` of them (20 since 1.29.0; 10 before). They come back every lap. A crash spills the share `spill` of them, rounded
 * down (1.30.0; all of them in 1.29.0), and at most `droneSpill` from an Echo Drone. A crash is any hit on debris that isn't
 * a scrape, unless a Shield Mk II takes it, or a hull breach; one that breaches the hull too counts once.
 * A scrape spills the share `scrape` (1.37.0; none before). Both are for a ship with `evenArmor` points of armour: each
 * point above it takes `perArmor` off the share, and each point below adds it (Race.spillShare). Bumping another ship or
 * the wall costs none: rivals do most of the bumping.
 */
export const SALVAGE_SPEED = { per: 0.01, max: 20, spill: 0.5, scrape: 0.1, evenArmor: 5, perArmor: 0.05, droneSpill: 5 };

/**
 * The Ghost Line perk (K-7's): its pilots see the ideal line (Track.lineAt), and holding it makes the ship `speed` times as
 * fast at the top end (1.30.0). It takes effect within `on` units of the line, about a ship's length, and lasts until the
 * ship is `off` away, so it doesn't flicker at the edge. A simulated person is within 6 units about half the time.
 */
export const GHOST_LINE = { speed: 1.07, on: 6, off: 9 };

/**
 * Gate rings charge the boost bar, by the share `base` (and `perfect` more through the middle). The further back you
 * are, the more (1.27.0): the whole charge is multiplied by 1 for the leader and up to `last` for last place, in even
 * steps by place (Race.ringMul). Every racer gets it, rivals and online players too. Alone on the track (a Time Trial)
 * you lead. Halved twice, from 0.07 and 0.03: in 1.31.0 and in 1.32.0.
 */
export const RING_BOOST = { base: 0.0175, perfect: 0.0075, last: 4 };

/**
 * A hand up for whoever is last (1.36.0), until they aren't: a boost adds `power` more of the ship's top speed (10 points
 * on top of its own 43 to 52 %), and burns the bar at `burn` times the usual rate. Every racer gets it, rivals and online
 * players too; with nobody else on the track (a Time Trial) there is no last place.
 */
export const LAST_PLACE = { power: 0.1, burn: 0.9 };

/**
 * Ring Rush, the Boost Junky's perk (1.35.0; stronger since 1.36.0: 1.5, 1.5 and the usual wait before). What a ring
 * charges and how fast the bar refills by itself, times these; and the refill starts after `wait` seconds off the boost,
 * not FLIGHT.boostWait.
 */
export const RING_RUSH = { ring: 1.75, refill: 1.75, wait: 2 };
/**
 * Daredevil, the Asteroid Bomber's perk (1.35.0). Near misses count from `margin` units past contact (FLIGHT.nearMissMargin,
 * 6, for everyone else), and the speed they give is bigger: `rush` times the rush (+40 % for that first second, not
 * +25 %, before what handling adds; 2 times, +50 %, before 1.37.0), `burst` times the burst that follows, and its cap.
 */
export const DAREDEVIL = { margin: 9, rush: 1.6, burst: 1.6 };

/**
 * Reserves (1.43.0): a second boost bar, full on the grid, that nothing refills: not time, rings, pads, near misses or a
 * bottle. What is burnt is gone for the race. A full one lasts exactly as long as a full boost bar, and the ship flies
 * faster on it than on its boost: ShipStats.reservePower more of its top speed (12 %, and 1.5 % for each point of boost).
 * Never both at once: while the Reserves burn the boost is off, and its bar can refill as it does whenever it is off. They
 * burn as long as the button is held; a tap costs as little as it lasts (so any drop left can be used, unlike the boost's).
 *
 * Tricks (1.43.0): switch to the Reserves while the rush of a near miss lasts (FLIGHT.rushTime) and the ship spins once
 * round its nose. For `time` seconds it flies `speed` faster (a share of its stock top speed, on top of the Reserves and the
 * rush), and `boost` of a full bar goes into the boost. The Reserves burn for all of the spin, button held or not, so a
 * trick costs a tenth of them or so. One trick for each near miss; a press that was already down doesn't count.
 */
export const TRICK = { time: 0.5, speed: 0.07, boost: 0.05 };

/** Boost pads (the arrows): charge for the bar (halved twice, from 0.3: in 1.31.0 and in 1.32.0), and a shove up to `cap` x top speed */
export const BOOST_PAD = { boost: 0.075, shove: 70, cap: 1.45 };
/** a kick of speed (units/s), up to `cap` x top speed. A ship already faster (boosting, since 1.33.0 a stock one too) keeps
 *  its speed: before, a pad or a slingshot pulled it back to the cap */
const shove = (sh: Ship, by: number, cap: number) => { sh.v = Math.max(sh.v, Math.min(sh.v + by, sh.st.maxSpeed * cap)); };

/**
 * Signature abilities run on charges (1.43.0; before, two charges a lap, spent when you liked, and three on a track that
 * suits the ability). Every ship starts with `most`, a use takes one, and they come back two ways: one each time the
 * cooldown has run, and `lap` for every lap completed. The cooldown never holds up a use: with a charge left, the ability
 * is ready as soon as the last one is over (1.43.1; in 1.43.0 it had to run between any two uses, and gave nothing back).
 *
 * Each ability has a cooldown of its own (`cooldown` in ABILITY, seconds): that is what last place waits. Every place above
 * last adds the share `place` of it, up to `most` times the whole, so the leader waits twice as long as last place from six
 * ships up (without the limit, the leader of nine would wait 2.6 times as long). It goes by the place you hold at the
 * time, not the one you fired in: drop back, and the rest of it runs faster. It runs whenever a charge is missing, but not
 * while the effect lasts (a shield in last place would hardly ever come down), and keeps running through a wreck. On a
 * track that suits the ability it is `suited` times as long. Alone on the track (a Time Trial) it is last place's.
 */
export const CHARGES = { most: 3, lap: 1 };
export const COOLDOWN = { place: 0.2, most: 2, suited: 0.75 };
/** an ability's cooldown in last place, s: shorter where the track suits it */
export const cooldownOf = (a: AbilityId, suited = false) => ABILITY[a].cooldown * (suited ? COOLDOWN.suited : 1);
/** how the menus say it: '3 charges. +1 every 10s in last place, up to 20s in the lead, and +1 every lap' */
export const chargesText = (a: AbilityId, suited = false, alone = false) => {
  const s = (t: number) => `${Math.round(t * 10) / 10}s`, c = cooldownOf(a, suited);
  return `${CHARGES.most} charges. +1 every ${s(c)}${alone ? '' : ` in last place, up to ${s(c * COOLDOWN.most)} in the lead`}, and +${CHARGES.lap} every lap`;
};
/** what a track that suits an ability gives it, in the menus' words */
export const SHORTER = `${Math.round((1 - COOLDOWN.suited) * 100)}% shorter cooldown`;
/** Signature abilities, ready whenever there is a charge (CHARGES, COOLDOWN, Race.useAbility). */
export const ABILITY = {
  /** Vex: harpoon the nearest rival ahead within range, get reeled in fast, slingshot off the cable */
  towHook: { cooldown: 15, range: 420, minRange: 15, time: 2.2, topMul: 1.45, accelMul: 3, pull: 2.6, catchGap: 18, sling: 75, sparPull: 2.6 },
  /**
   * Nyla: out of phase: faster, and nothing (debris, beams, ships) can touch you, but the ship barely steers (1.29.0), so
   * it's one for the straights. `turnMul` multiplies its turn rate, the share of a bend it follows by itself, and how well
   * it turns back from the wall. The turn rate alone did next to nothing: ships follow about half of every bend unasked,
   * and a dash in a hard bend still gained 284 units to a straight's 305. As it is, a pilot a quarter of a second late
   * runs 85 % of the way out to the wall there and mostly misses the gate; on a straight, 17 %.
   */
  phaseDash: { cooldown: 23, time: 1.2, topMul: 1.5, accelMul: 3.5, turnMul: 0.2 },
  /** Grokk: shields up: smashes any debris, shrugs off beams and barrels, shoves rivals off their line. It's up long
   *  enough to forget (10 s; 3 before 1.28.0), so the last `warn` seconds are shown and heard. With the cooldown at 5 s,
   *  as in 1.43.1, the shield was up for most of a race, and the Hauler won 30% of them */
  ramCharge: { cooldown: 8, time: 10, topMul: 1.12, accelMul: 1.6, reach: 15, shoveSpeed: 0.78, shoveKnock: 70, warn: 2 },
  /** K-7: rivals within range lose half their boost, can't boost and lose top speed for a moment; for `shrug` seconds
   *  after a jam wears off no EMP takes hold (on a grid full of drones, one ship was jammed again and again) */
  empPulse: { cooldown: 20, range: 280, jam: 1.3, slow: 0.84, boostKeep: 0.5, shrug: 8 },
  /**
   * The Asteroid Bomber (1.35.0): a mining charge rolls out of the tail and hangs where it was dropped. It goes off when a
   * racer comes within `touch` of it, or after `fuse` seconds, and hits every racer within `blast` but the one who dropped
   * it: all of `damage` (hull) and `knock` (a shove), and `keep` of its speed left, right on top of it, down to the share
   * `edge` of that at the rim. Out of phase or shields up, nothing happens to you. Dropping it, the ship is `topMul`
   * times as fast at the top end for `time` seconds.
   */
  bombDrop: { cooldown: 17, time: 3, topMul: 1.1, accelMul: 2.5, fuse: 3, behind: 14, touch: 12, blast: 42, damage: 24, keep: 0.5, knock: 80, edge: 0.35 },
  /** The Boost Junky (1.35.0): this share of a full bar back at once (a full bar takes no more: it stays ready), and for
   *  `time` seconds a faster top end, boosting or not, that wears off: `topMul` times at first, evenly down to `endMul`
   *  (1.53.0; before, 75% of the bar and 5% for 4 s). A trick meanwhile is faster by as much again as the bottle gives
   *  when the spin starts. `accelMul` gets the ship up to speed while the bottle is still strong */
  juiceUp: { cooldown: 7, boost: 0.5, time: 5, topMul: 1.2, endMul: 1.05, accelMul: 2.5 },
};
export const RESPAWN_TIME = 3;
/** ship-to-ship bumps: sideways knock per unit of the other ship's mass (1 + armour x 0.08: a Hauler is about 1.8) */
export const BUMP = 18;
/** what an EMP does to a ship it takes hold of */
export function jam(s: Ship) {
  const E = ABILITY.empPulse;
  s.jammed = E.jam; s.jamGuard = E.jam + s.jamShrug; s.boost *= E.boostKeep; s.boosting = false;
}
const mass = (s: Ship) => 1 + s.st.stats.armor * 0.08;
/** a missed gate costs you on the spot: the share of its speed a ship keeps (the finishing order is the order ships cross
 *  the line). The boost bar is left alone since 1.33.0; before, a miss took a fifth of it */
export const GATE_MISS = { speed: 0.8 };

/** Slipstream (Nyla; in the campaign, the Coalition): the share of the bar a second it fills while drafting: `near` to `far`
 *  units behind another ship and within `side` of its line, boosting or not. 0.14 before 1.33.0 */
export const SLIPSTREAM = { boost: 0.07, near: 8, far: 150, side: 20 };

export class Ship {
  readonly id: number;
  readonly racer: RacerDef;
  readonly st: ShipStats;
  readonly isPlayer: boolean;
  /** unwrapped distance travelled since the start line (negative on the grid) */
  progress: number;
  /** position in the cross-section (track-local) and forward speed along the nose */
  x = 0; y = 0; v = 0;
  /** sideways slide from knocks and bumps (fades out) */
  vx = 0; vy = 0;
  /** free flight: where the nose points relative to the track direction (rad, + = right / up) and how fast it turns */
  yaw = 0; pitch = 0; yawRate = 0; pitchRate = 0;
  /** 0..1: how deep the ship is in the soft edge of the flight zone */
  edge = 0;
  hull: number;
  boost = 1;
  boosting = false;
  lap = 0;
  nextGate = 0;
  /** lap that the next gate belongs to */
  gateLap = 0;
  lastGateProgress: number;
  lastGateX = 0; lastGateY = 0;
  finished = false;
  finishTime = 0;
  lapStart = 0;
  lapTimes: number[] = [];
  respawn = 0;
  shield: number;
  salvage = 0;
  credits = 0;
  hits = 0;
  missedGates = 0;
  blackBoxes: string[] = [];
  shortcuts = 0;
  drafting = false;
  /** AI: speed multiplier from skill and rubber-banding */
  aiSpeed = 1;
  /** near-miss burst: units/s added to the top speed (see FLIGHT.burstKick) */
  burst = 0;
  /** salvage pods carried this race, each worth SALVAGE_SPEED.per more top speed, up to SALVAGE_SPEED.max; a crash or
   *  a hull breach spills some (Race.spill) */
  podStack = 0; spillTime = -1;
  /** on the ideal line, with the perk that shows it: GHOST_LINE.speed faster */
  onLine = false;
  private shortcutDist = 0;
  private inReactor = false;
  /** the fork the ship is in and the route it is on (Thrask Minor), and every route it has flown (`fork:route`) */
  fork: Fork | null = null; route: Route | null = null;
  readonly routesTaken = new Set<string>();
  /** Cinder Crown Forge: Crown Ring irises threaded, flares that caught you out of the shade, and whether one is burning you now */
  irises = 0; flareBurns = 0; flareHot = false;
  /** The Silent Choir: gun shots taken, locks dodged (a gun locked on you fired and missed), guns jammed with an EMP,
   *  clean rides down the carrier channel and pulses that caught you in it */
  lockHits = 0; locksDodged = 0; gunsJammed = 0; choirRides = 0; choirHits = 0;
  /** carrier-channel bookkeeping: in the Choir Rings' section, track covered in the channel, no pulse hit, the last pulse that hit */
  inChoir = false; choirDist = 0; choirClean = true; choirWave = -1;
  /** Halcyon Yards: dives under crane loads, exhaust rides along a plasma lane's edge, plasma burns, launches beaten
   *  (crossed the final checkpoint before the corridor closed), and the works bonus those paid (credits) */
  dives = 0; plasmaRides = 0; plasmaBurns = 0; launchBeats = 0; worksCredits = 0;
  /** plasma bookkeeping: seconds riding the edge now, the firing last ridden / last burned by, and whether the launch belly is on you */
  plasmaT = 0; plasmaRideKey = -1; plasmaBurnKey = -1; crushing = false;
  /** The Veil Heart: Heart pulses that caught you, pulses phased through in the Pulse Corridor, gravity slings round the
   *  Heart Orbit, spar slingshots, championship salvage (relics) collected, and whether the Heart has woken for you */
  pulseHits = 0; pulsesPhased = 0; gravitySlings = 0; anchorSlings = 0; relics = 0; awake = false;
  /** Heart bookkeeping: the last pulse that hit (or was phased), distance flown in the orbit's inner lane, no pulse hit there */
  heartKey = -1; wellDist = 0; wellClean = true; inWell = false;
  /** the wreck spar the Tow Hook caught (no rival in range) */
  hookAnchor: Anchor | null = null;
  readonly collected = new Set<string>();
  readonly hitCooldown = new Map<number, number>();
  wallTime = 0;
  /** steering assist (player setting; AI flies without it) */
  assist = false;
  /** how far outside a gate still counts as through it, units (flight help on a touch screen, copilot.ts; 0 for everyone else) */
  gateSlack = 0;
  /** seconds of post-hit invulnerability left */
  grace = 0;
  nearMisses = 0;
  /** boost pads collected this race (accomplishments) */
  pads = 0;
  /** hits taken in each kind of section (accomplishments and campaign missions: a clean Gun Deck, Crossfire, ...) */
  readonly sectionHits: Partial<Record<SectionKind, number>> = {};
  get gunDeckHits() { return this.sectionHits.gunDeck ?? 0; }
  get crossfireHits() { return this.sectionHits.crossfire ?? 0; }
  get crusherHits() { return this.sectionHits.crusher ?? 0; }
  get stormHits() { return this.sectionHits.storm ?? 0; }
  get doorsHits() { return this.sectionHits.doors ?? 0; }
  get tractorHits() { return this.sectionHits.tractor ?? 0; }
  get heartHits() { return this.sectionHits.heart ?? 0; }
  get galleryHits() { return this.sectionHits.gallery ?? 0; }
  get volleyHits() { return this.sectionHits.volley ?? 0; }
  get gantryHits() { return this.sectionHits.gantry ?? 0; }
  get weldHits() { return this.sectionHits.weld ?? 0; }
  get launchHits() { return this.sectionHits.launch ?? 0; }
  get engineHits() { return this.sectionHits.engines ?? 0; }
  get wreckHits() { return this.sectionHits.wreckfield ?? 0; }
  get defenseHits() { return this.sectionHits.defense ?? 0; }
  get wellHits() { return this.sectionHits.well ?? 0; }
  get firstShotHits() { return this.sectionHits.firstShot ?? 0; }
  /** the Ash Storm's push on this ship right now (units/s^2, after armour), for the HUD */
  gustX = 0; gustY = 0;
  /** Tractor Field: the pull this step (after armour), for the HUD */
  pullX = 0; pullY = 0;
  readonly nearSeen = new Map<number, number>();
  /** near-miss chain: current and best combo, time of the last near miss; credits earned by flying well */
  combo = 0; bestCombo = 0; comboTime = -10; styleCredits = 0; perfectGates = 0;
  /** Reserves: what is left of the bar (it starts full and never refills), whether they are what is burning now, the button */
  reserve = 1; onReserves = false; reserveHeld = false;
  /** tricks: seconds of the spin left, how many this race, which way round the last one went, and the near miss it was for */
  trickT = 0; tricks = 0; trickDir = 1; private trickFor = -10;
  /** the speed the last trick is worth (a share of the stock top speed): TRICK.speed, and what a Juice Up gave as it started */
  trickSpeed = TRICK.speed;
  /** (flown elsewhere: the spin we were told about has been started here) */
  spun = false;
  /** a near miss just now, its rush still on, and no trick done for it yet: press Reserves */
  trickOpen(time: number) { return this.reserve > 0.005 && this.jammed <= 0 && this.respawn <= 0 && !this.phasing && time - this.comboTime < FLIGHT.rushTime && this.trickFor !== this.comboTime; }
  startTrick(dir: number) { this.trickFor = this.comboTime; this.trickT = TRICK.time; this.trickSpeed = TRICK.speed + this.juice; this.tricks++; this.trickDir = dir; }
  /** the extra top speed a Juice Up gives right now (a share): less and less until it is over, then 0 */
  get juice() { const J = ABILITY.juiceUp; return this.ability === 'juiceUp' && this.abilityT > 0 ? J.endMul - 1 + (J.topMul - J.endMul) * Math.min(1, this.abilityT / J.time) : 0; }
  /** ability: seconds of effect left, uses this race */
  abilityT = 0; abilityUses = 0;
  /** what is left of the cooldown that brings the next charge, s as last place counts them (0 with all of them), and the whole of it on this track (set by Race.addShip) */
  cooldown = 0; cooldownFull = 0;
  /** uses left (CHARGES) */
  charges = CHARGES.most;
  /** a use: a charge gone, and the cooldown running to bring it back (one that runs already goes on) */
  spendCharge() { this.charges = Math.max(0, this.charges - 1); if (this.cooldown <= 0) this.cooldown = this.cooldownFull; }
  /** a charge back; false if there was no room for it */
  gainCharge(n = 1) { const was = this.charges; this.charges = Math.min(CHARGES.most, was + n); if (this.charges >= CHARGES.most) this.cooldown = 0; return this.charges > was; }
  /** how many times as long it takes in the place the ship holds now (Race.cooldownMul) */
  cooldownMul = 1;
  /** times the ability did its job (mastery trials): slingshots, rivals jammed, debris smashed or rivals shoved, obstacles phased through */
  abilityHits = 0;
  /** debris smashed (ram charge or ram plow), rivals shoved with a ram charge */
  smashCount = 0; shoves = 0;
  readonly phasedSeen = new Set<number>();
  hookTarget: Ship | null = null;
  /** seconds left of being jammed by an EMP pulse */
  jammed = 0;
  /** seconds until an EMP can jam this ship again (the jam itself, then jamShrug) */
  jamGuard = 0;
  /** how long it shrugs EMPs off after a jam on this track (TrackDef.jamGuard); set by Race.addShip */
  jamShrug: number = ABILITY.empPulse.shrug;
  /** knocked by a ram charge recently (one shove per contact) */
  rammedUntil = 0;
  /** who last knocked this ship about, and until when a wreck is their doing (WRECKER) */
  hitBy: Ship | null = null; hitUntil = 0;
  private perkHeld = false;
  /** boost button held last step (to report a press on an empty bar once) */
  boostHeld = false;
  /** how long the boost must be off before the bar refills by itself, in seconds: less for a Boost Junky */
  get boostWait() { return this.st.perk === 'ringRush' ? RING_RUSH.wait : FLIGHT.boostWait; }
  /** seconds since the ship last boosted (the bar refills by itself after `boostWait`) */
  boostIdle = FLIGHT.boostWait;
  /** multiplayer: another player's ship, flown on their machine and drawn from their snapshots (no physics here) */
  remote = false;
  /** multiplayer: that player left the race (hidden, last in the order) */
  gone = false;

  constructor(id: number, racer: RacerDef, st: ShipStats, isPlayer: boolean, gridProgress: number, gridX: number) {
    this.id = id; this.racer = racer; this.st = st; this.isPlayer = isPlayer;
    this.progress = gridProgress; this.lastGateProgress = gridProgress; this.x = gridX; this.lastGateX = gridX;
    this.hull = st.maxHull; this.shield = st.shieldHits;
  }
  get hullFrac() { return this.hull / this.st.maxHull; }
  /** race time at the line (missed gates cost speed during the race, not time after it) */
  get totalTime() { return this.finishTime; }

  /** called by Race; separate method so the reactor bookkeeping stays private */
  trackReactor(inside: boolean, inLane: boolean, ds: number, sectionLen: number): boolean {
    let counted = false;
    if (inside) { this.inReactor = true; if (inLane) this.shortcutDist += ds; }
    else if (this.inReactor) {
      this.inReactor = false;
      if (this.shortcutDist > sectionLen * 0.55) { this.shortcuts++; counted = true; }
      this.shortcutDist = 0;
    }
    return counted;
  }
  /** called by Race each step with the fork and route the ship is in; true when it leaves a fork by a short route */
  trackFork(f: Fork | null, rt: Route | null): boolean {
    if (f) { this.fork = f; this.route = rt; return false; }
    const was = this.route, wf = this.fork; this.fork = this.route = null;
    if (!was || !wf) return false;
    this.routesTaken.add(`${wf.id}:${was.index}`);
    if (was.mult > 1) { this.shortcuts++; return true; }
    return false;
  }
  get ability(): AbilityId { return this.racer.ability; }
  /** the ability can be fired: a charge is left, and the last use has run out */
  get abilityReady() { return this.charges > 0 && this.abilityT <= 0 && !this.finished && this.respawn <= 0; }
  /** seconds until the cooldown brings the next charge, if the ship keeps its place (while the effect lasts, counted from its end) */
  get cooldownLeft() { return this.cooldown * this.cooldownMul; }
  get phasing() { return this.abilityT > 0 && this.racer.ability === 'phaseDash'; }
  /** how well the ship steers now: heavy while a Phase Dash runs */
  get steerMul() { return this.phasing ? ABILITY.phaseDash.turnMul : 1; }
  /** turn rate at full stick now, rad/s */
  get turn() { return this.st.turn * this.steerMul; }
  get ramming() { return this.abilityT > 0 && this.racer.ability === 'ramCharge'; }
  /** sideways speed in the cross-section: where the nose points plus any slide */
  get latVx() { return this.v * Math.sin(this.yaw) * Math.cos(this.pitch) + this.vx; }
  get latVy() { return this.v * Math.sin(this.pitch) + this.vy; }
  /** true on the step the ability button goes down */
  pressed(button: boolean) { const p = button && !this.perkHeld; this.perkHeld = button; return p; }
  /** forget any steering / heading (respawn, teleports in tests) */
  resetHeading() { this.yaw = this.pitch = this.yawRate = this.pitchRate = 0; this.vx = this.vy = 0; }
}

/** an overtake (a Grand Prix pays for them): this far behind, then this far ahead, once the start has settled (seconds) */
export const OVERTAKE = { gap: 4, settle: 5 };
/** a wreck is a rival's doing for this long (seconds) after their bump, or their ram charge or bomb */
export const WRECKER = { bump: 2, weapon: 4 };

export type RaceEvent =
  | { type: 'hit'; ship: Ship; strength: number; smashed: boolean; obstacle: Obstacle; scrape?: boolean; spilled?: number }
  | { type: 'shipBump'; a: Ship; b: Ship }
  | { type: 'wall'; ship: Ship }
  | { type: 'nearMiss'; ship: Ship; obstacle: Obstacle; combo: number; credits: number; kick: number }
  /** `mul`: what the ship's place makes of the ring; `gain`: the share of the bar it gave, perk and all */
  | { type: 'gate'; ship: Ship; index: number; perfect: boolean; credits: number; mul: number; gain: number }
  | { type: 'missGate'; ship: Ship; index: number }
  | { type: 'pickup'; ship: Ship; pickup: Pickup; value: number; faster?: boolean }
  /** `charge`: it gave a use of the ability back */
  | { type: 'lap'; ship: Ship; lap: number; time: number; charge: boolean }
  | { type: 'finish'; ship: Ship; place: number }
  /** `by`: the racer who caused it */
  | { type: 'destroyed'; ship: Ship; spilled?: number; by?: Ship }
  /** passed a rival (only while Race.countPasses) */
  | { type: 'overtake'; ship: Ship; rival: Ship }
  | { type: 'respawned'; ship: Ship }
  | { type: 'shortcut'; ship: Ship }
  /** threaded a Crown Ring's iris (Cinder Crown Forge) */
  | { type: 'iris'; ship: Ship }
  /** a solar flare caught the ship out of the shade */
  | { type: 'flareBurn'; ship: Ship }
  /** The Silent Choir: a gun locked on (its aim froze on the ship), fired and hit it, or fired and missed it */
  | { type: 'lockOn'; ship: Ship; gun: LockGun }
  | { type: 'lockHit'; ship: Ship; gun: LockGun }
  | { type: 'lockDodge'; ship: Ship; gun: LockGun }
  /** an EMP jammed guns as well as racers */
  | { type: 'gunsJammed'; ship: Ship; count: number }
  /** a pulse caught the ship in the carrier channel; a clean ride down it (a shortcut) */
  | { type: 'choirHit'; ship: Ship }
  | { type: 'choirRide'; ship: Ship }
  /** Halcyon Yards: dived under a crane load; rode a plasma lane's edge; burned in its core; beat the launch; the warship's belly came down on you */
  | { type: 'dive'; ship: Ship; credits: number }
  | { type: 'plasmaRide'; ship: Ship; credits: number }
  | { type: 'plasmaBurn'; ship: Ship }
  | { type: 'launchBeat'; ship: Ship; credits: number }
  | { type: 'launchCrush'; ship: Ship }
  /** The Veil Heart: a pulse caught the ship (in the Pulse Corridor or the orbit's inner lane); it phased through one;
   *  a gravity sling round the Heart Orbit; a slingshot off a wreck spar; the Heart woke for this ship (final lap) */
  | { type: 'heartHit'; ship: Ship }
  | { type: 'pulsePhased'; ship: Ship }
  | { type: 'gravitySling'; ship: Ship }
  | { type: 'anchorSling'; ship: Ship; anchor: Anchor }
  | { type: 'heartWake'; ship: Ship }
  | { type: 'ability'; ship: Ship; ability: AbilityId; target?: Ship; victims?: Ship[]; bomb?: Bomb }
  | { type: 'abilityFail'; ship: Ship }
  /** a spin on the Reserves in the rush of a near miss; `boost`: the share of the bar it gave */
  | { type: 'trick'; ship: Ship; boost: number; /** the speed it is worth: a share of the stock top speed */ speed: number }
  /** the Reserves button with nothing left in them */
  | { type: 'reserveEmpty'; ship: Ship }
  /** the cooldown has brought a charge back, or a lap has given one to a ship that had none; `empty`: it had none */
  | { type: 'abilityReady'; ship: Ship; empty: boolean }
  /** boost pressed with too little charge to fire */
  | { type: 'boostEmpty'; ship: Ship }
  | { type: 'hookSling'; ship: Ship; target: Ship }
  /** a dropped bomb went off: who ran into it (null: its fuse ran out), and who was hurt */
  | { type: 'bomb'; bomb: Bomb; by: Ship | null; victims: Ship[] }
  | { type: 'rammed'; ship: Ship; victim: Ship }
  | { type: 'go' };

/** a mining charge hanging on the track (ABILITY.bombDrop): where, whose, and the seconds until its fuse runs out */
export interface Bomb { id: number; owner: Ship; progress: number; x: number; y: number; fuse: number }

export type RacePhase = 'countdown' | 'racing' | 'done';

/**
 * A lock gun's state in a race: who it is tracking, where it aims (radians in the cross-section, from its mount), whether
 * the aim has frozen for the coming shot (`cycle`: the firing cycle it locked for), and how long it is jammed by an EMP.
 */
export interface GunLock { target: Ship | null; aim: number; locked: boolean; cycle: number; jammedUntil: number }

export class Race {
  readonly track: Track;
  readonly ships: Ship[] = [];
  readonly laps: number;
  phase: RacePhase = 'countdown';
  countdown = 3.5;
  time = 0;
  order: Ship[] = [];
  private finishedCount = 0;
  private events: RaceEvent[] = [];
  private near: Obstacle[] = [];
  /** obstacles smashed by a ram plow stay gone for the rest of the race */
  readonly smashed = new Set<number>();
  /** bombs dropped and not yet gone off */
  readonly bombs: Bomb[] = [];
  private bombsDropped = 0;
  private doneTimer = -1;
  /** multiplayer: the server ends the race (see main.ts), not the last finisher or the player's finish timer */
  net = false;

  /** The Silent Choir: one per lock gun (Track.guns) */
  readonly gunLocks: GunLock[];

  constructor(track: Track, laps = track.def.laps) {
    this.track = track; this.laps = laps;
    this.gunLocks = track.guns.map(g => ({ target: null, aim: g.angle + Math.PI, locked: false, cycle: -1, jammedUntil: -1 }));
  }

  addShip(racer: RacerDef, st: ShipStats, isPlayer: boolean): Ship {
    const i = this.ships.length;
    const row = Math.floor(i / 2), col = i % 2;
    const s = new Ship(i, racer, st, isPlayer, -40 - row * 34, col ? 14 : -14);
    s.cooldownFull = cooldownOf(racer.ability, suitsAbility(this.track.def, racer.ability));
    s.jamShrug = this.track.def.jamGuard ?? ABILITY.empPulse.shrug;
    this.ships.push(s); this.order.push(s);
    return s;
  }

  drainEvents(): RaceEvent[] { const e = this.events; this.events = []; return e; }

  placeOf(ship: Ship): number { return this.order.indexOf(ship) + 1; }

  /** in last place, with someone to catch */
  isLast(ship: Ship): boolean {
    let n = 0; for (const s of this.ships) if (!s.gone) n++;
    return n > 1 && !ship.finished && !ship.gone && this.placeOf(ship) === n;
  }

  /** how fast a boost drains its bar, the boost's or the Reserves', in bars a second */
  private burnRate(sh: Ship) { return FLIGHT.boostBurn * (this.isLast(sh) ? LAST_PLACE.burn : 1) / sh.st.boostSeconds; }

  /** what a ring's boost is multiplied by for this ship now: 1 in the lead, RING_BOOST.last in last place */
  ringMul(ship: Ship): number {
    let n = 0; for (const s of this.ships) if (!s.gone) n++;
    return n < 2 ? 1 : 1 + (RING_BOOST.last - 1) * clamp((this.placeOf(ship) - 1) / (n - 1), 0, 1);
  }

  /** how many times last place's cooldown this ship waits now: 1 in last place, and COOLDOWN.place more for every place above it */
  cooldownMul(ship: Ship): number {
    let n = 0; for (const s of this.ships) if (!s.gone) n++;
    return Math.min(COOLDOWN.most, 1 + COOLDOWN.place * Math.max(0, n - this.placeOf(ship)));
  }

  /** the cooldown runs while a charge is missing and no effect is on, at the pace of the place the ship holds now, and brings one back */
  private cool(sh: Ship, dt: number) {
    sh.cooldownMul = this.cooldownMul(sh);
    if (sh.cooldown <= 0 || sh.abilityT > 0 || sh.finished) return;
    sh.cooldown -= dt / sh.cooldownMul;
    if (sh.cooldown > 0) return;
    sh.cooldown += sh.cooldownFull; // on to the next one, unless that was the last (gainCharge)
    const empty = sh.charges <= 0; sh.gainCharge();
    this.events.push({ type: 'abilityReady', ship: sh, empty });
  }

  /** Advance the simulation by dt seconds. controls[i] belongs to ships[i]. */
  step(dt: number, controls: Controls[]) {
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (this.countdown <= 0) { this.phase = 'racing'; this.events.push({ type: 'go' }); }
      else if (Math.ceil(this.countdown) !== before) { /* tick handled by UI from countdown value */ }
      return;
    }
    this.time += dt;
    const tr = this.track, L = tr.length, R = tr.def.radius;
    if (tr.guns.length) this.updateGuns(dt);
    for (const sh of this.ships) {
      if (sh.jamGuard > 0) sh.jamGuard -= dt; // ours to count for remote ships too
      if (sh.trickT > 0) sh.trickT = Math.max(0, sh.trickT - dt); // (theirs too: how far round the spin is)
      this.cool(sh, dt); // (theirs too, from what we see them do: the ⚡ in the standings)
      if (sh.remote) { // flown elsewhere: its state comes from the network (all but how much of its Reserves is left, should we have to fly it)
        if (sh.onReserves) sh.reserve = Math.max(0, sh.reserve - this.burnRate(sh) * dt);
        continue;
      }
      const c = sh.finished && sh.isPlayer ? autoPilot(tr, sh) : controls[sh.id] ?? idleControls();
      if (sh.grace > 0) sh.grace -= dt;
      if (sh.jammed > 0) sh.jammed -= dt;
      if (sh.respawn > 0) {
        sh.respawn -= dt; sh.abilityT = 0; sh.trickT = 0; sh.onReserves = false; sh.onLine = false; sh.hookTarget = null; sh.hookAnchor = null;
        if (sh.respawn <= 0) {
          sh.progress = sh.lastGateProgress; sh.x = sh.lastGateX; sh.y = sh.lastGateY; sh.resetHeading();
          sh.v = sh.st.maxSpeed * 0.35; sh.hull = sh.st.maxHull; sh.boost = Math.max(sh.boost, 0.3);
          this.events.push({ type: 'respawned', ship: sh });
        }
        continue;
      }
      if (sh.pressed(c.perk)) this.useAbility(sh);
      this.updateAbility(sh, dt);
      // boost (an EMP jam shuts it off)
      // a boost needs a little charge to start, then runs until the bar is empty or the button is let go
      const charge = sh.boosting && !sh.onReserves ? sh.boost > 0.005 : sh.boost >= FLIGHT.boostMinStart;
      if (c.boost && !sh.boostHeld && !charge && sh.jammed <= 0) this.events.push({ type: 'boostEmpty', ship: sh });
      sh.boostHeld = c.boost;
      // the Reserves take over while their button is held, or for the length of a trick's spin
      if (c.reserve && !sh.reserveHeld) {
        if (sh.trickOpen(this.time) && c.throttle > 0.1) this.trick(sh, c.steerX);
        else if (sh.reserve <= 0.005 && sh.jammed <= 0) this.events.push({ type: 'reserveEmpty', ship: sh });
      }
      sh.reserveHeld = c.reserve;
      sh.onReserves = (c.reserve || sh.trickT > 0) && sh.jammed <= 0 && sh.reserve > 0.005 && c.throttle > 0.1;
      sh.boosting = sh.onReserves || (c.boost && sh.jammed <= 0 && charge && c.throttle > 0.1);
      const burn = sh.boosting ? dt * this.burnRate(sh) : 0;
      if (sh.onReserves) sh.reserve = Math.max(0, sh.reserve - burn);
      if (sh.boosting && !sh.onReserves) { sh.boost = Math.max(0, sh.boost - burn); sh.boostIdle = 0; }
      else { sh.boostIdle += dt; if (sh.boostIdle > sh.boostWait) sh.boost = Math.min(1, sh.boost + dt * FLIGHT.boostRecharge * (sh.st.perk === 'ringRush' ? RING_RUSH.refill : 1)); }
      // speed along the nose
      const accelMul = this.abilityDrive(sh)[1];
      // near-miss burst: holds while the combo is alive, fades once it ends
      sh.burst = Math.max(0, sh.burst - sh.burst * (this.time - sh.comboTime < FLIGHT.comboWindow ? FLIGHT.burstHold : FLIGHT.burstFade) * dt);
      if (sh.st.perk === 'ghostLine') { const [lx, ly] = tr.lineAt(sh.progress); sh.onLine = Math.hypot(sh.x - lx, sh.y - ly) <= (sh.onLine ? GHOST_LINE.off : GHOST_LINE.on); }
      const top = this.topSpeed(sh) + (sh.combo > 0 && this.time - sh.comboTime < FLIGHT.rushTime ? Math.max(sh.burst, Race.rush(sh, sh.combo)) : sh.burst) + Race.trickSpeed(sh);
      if (sh.v < top) sh.v += sh.st.accel * c.throttle * (sh.boosting ? 1.8 : 1) * accelMul * (1 - 0.6 * sh.v / top) * dt;
      else sh.v -= (sh.v - top) * 1.2 * dt;
      sh.v -= sh.v * 0.12 * (1 - c.throttle) * dt + 160 * c.brake * dt;
      if (sh.v < 0) sh.v = 0;
      // steering, sideways motion and the edge of the flight zone
      this.fly(sh, c, dt);
      // forward motion: the part of the speed that points down the track (+ reactor shortcut bonus)
      const fwd = sh.v * Math.cos(sh.yaw) * Math.cos(sh.pitch) * dt;
      let ds = fwd;
      const sec = tr.sectionAt(sh.progress);
      const inReactor = sec?.kind === 'reactor';
      let inLane = false;
      if (inReactor) {
        inLane = sh.x * tr.innerSign(sh.progress) > R * 0.42;
        if (inLane) { ds *= 1.45; sh.hull -= sh.st.reactorDrain * dt; }
      }
      if (sh.trackReactor(inReactor, inLane, fwd, sec ? sec.s1 - sec.s0 : 1)) this.events.push({ type: 'shortcut', ship: sh });
      // forks: the route you are on sets how far you get (a short route counts for more), and thick air drags
      const fk = tr.forkAt(sh.progress), rt = fk ? Track.routeAt(fk, sh.x, sh.y) : null;
      if (rt) {
        ds *= rt.mult;
        if (rt.style === 'heavy') { sh.v -= sh.v * FORK.heavyDrag * dt; sh.hull -= FORK.heavyDrain * sh.st.damageMult * dt; }
      }
      if (sh.trackFork(fk, rt)) this.events.push({ type: 'shortcut', ship: sh });
      // the Choir Rings: the carrier channel carries you (a shortcut) while you're in it
      if (tr.choirs.length) ds = this.carrier(sh, ds);
      // Engine Test Row: a lane's edge carries you, its core burns
      if (tr.engines.length) ds = this.plasma(sh, ds, dt);
      // the Veil Heart: its pulses, the gravity well and the inner lane's sling
      if (tr.def.heart) ds = this.heart(sh, ds, dt);
      const prev = sh.progress;
      sh.progress += ds;
      if (tr.wakeS >= 0 && !sh.awake && sh.lap === this.laps - 1 && tr.delta(prev, tr.wakeS) > 0 && tr.delta(prev, tr.wakeS) <= ds + 1e-6) this.wake(sh);
      if (tr.doors.length) this.ringPass(sh, prev, ds);
      if (tr.flares.length) this.flareHeat(sh, dt);
      if (tr.guns.length) this.gunFire(sh, prev);
      if (tr.choirs.length) this.choirPulse(sh);
      if (tr.gantries.length) this.gantryDive(sh, prev);
      if (tr.launches.length) this.launchLine(sh, prev);
      // gates: each ring charges the boost bar, more the further back you are; through the middle is a perfect gate
      while (!sh.finished) {
        const g = tr.gates[sh.nextGate];
        const gp = sh.gateLap * L + g.s;
        if (sh.progress < gp) break;
        const off = Math.hypot(sh.x - g.cx, sh.y - g.cy);
        if (off <= tr.def.gateRadius + sh.gateSlack) {
          const perfect = off <= tr.def.gateRadius * FLIGHT.perfectGate;
          const credits = perfect ? FLIGHT.perfectGateCredits : 0;
          if (perfect) { sh.perfectGates++; sh.credits += credits; sh.styleCredits += credits; }
          const mul = this.ringMul(sh);
          const gain = (RING_BOOST.base + (perfect ? RING_BOOST.perfect : 0)) * mul * (sh.st.perk === 'ringRush' ? RING_RUSH.ring : 1);
          sh.boost = Math.min(1, sh.boost + gain);
          this.events.push({ type: 'gate', ship: sh, index: g.index, perfect, credits, mul, gain });
        } else { sh.v *= GATE_MISS.speed; sh.missedGates++; this.events.push({ type: 'missGate', ship: sh, index: g.index }); }
        sh.lastGateProgress = gp; sh.lastGateX = g.cx; sh.lastGateY = g.cy;
        sh.nextGate++;
        if (sh.nextGate >= tr.gates.length) { sh.nextGate = 0; sh.gateLap++; }
      }
      // laps
      if (!sh.finished && sh.progress >= (sh.lap + 1) * L) {
        sh.lap++;
        const lt = this.time - sh.lapStart; sh.lapTimes.push(lt); sh.lapStart = this.time;
        const empty = sh.charges <= 0, charge = sh.lap < this.laps && sh.gainCharge(CHARGES.lap);
        this.events.push({ type: 'lap', ship: sh, lap: sh.lap, time: lt, charge });
        if (empty && charge) this.events.push({ type: 'abilityReady', ship: sh, empty });
        if (sh.lap >= this.laps) {
          sh.finished = true; sh.finishTime = this.time; this.finishedCount++; sh.abilityT = 0; sh.hookTarget = null; sh.hookAnchor = null;
          this.updateOrder();
          this.events.push({ type: 'finish', ship: sh, place: this.placeOf(sh) });
        }
      }
      // debris
      this.collideDebris(sh, dt);
      this.collectPickups(sh);
      // perks + nanites
      if (sh.st.regen > 0) sh.hull = Math.min(sh.st.maxHull, sh.hull + sh.st.regen * dt);
      sh.drafting = false;
      if (sh.st.perk === 'slipstream') for (const o of this.ships) {
        if (o === sh) continue; const d = o.progress - sh.progress;
        if (d > SLIPSTREAM.near && d < SLIPSTREAM.far && Math.hypot(o.x - sh.x, o.y - sh.y) < SLIPSTREAM.side) { sh.drafting = true; sh.boost = Math.min(1, sh.boost + SLIPSTREAM.boost * dt); break; }
      }
      if (sh.hull <= 0 && sh.respawn <= 0) {
        sh.hull = 0; sh.respawn = RESPAWN_TIME; sh.v = 0; sh.burst = 0;
        this.events.push({ type: 'destroyed', ship: sh, spilled: this.spill(sh), ...(sh.hitBy && sh.hitUntil > this.time ? { by: sh.hitBy } : {}) });
        sh.hitBy = null;
      }
    }
    this.shipContacts();
    if (this.bombs.length) this.tickBombs(dt);
    this.updateOrder();
    if (this.countPasses && this.phase === 'racing') this.watchPasses();
    if (this.phase === 'racing' && !this.net) {
      const player = this.ships.find(s => s.isPlayer);
      if (this.finishedCount === this.ships.length) this.phase = 'done';
      else if (player?.finished) {
        if (this.doneTimer < 0) this.doneTimer = 12;
        this.doneTimer -= dt;
        if (this.doneTimer <= 0) this.finishStragglers();
      }
    }
  }

  /**
   * Free flight. The stick turns the nose (yaw / pitch relative to the track); the ship moves where the nose points.
   * The track bending under the ship swings the nose relative to it, so bends must be steered through (partly
   * carried by the ship itself, see FLIGHT.curveCarry). Centring the stick lets the nose settle back along the track.
   */
  private fly(sh: Ship, c: Controls, dt: number) {
    const F = FLIGHT, sx = clamp(c.steerX, -1, 1), sy = clamp(c.steerY, -1, 1);
    const resp = 1 - Math.exp(-F.turnResponse * dt);
    sh.yawRate += (sx * sh.turn - sh.yawRate) * resp;
    sh.pitchRate += (sy * sh.turn * F.pitchRate - sh.pitchRate) * resp;
    const alignY = F.alignHeld + (F.alignFree - F.alignHeld) * (1 - Math.abs(sx));
    const alignP = F.alignHeld + (F.alignFree - F.alignHeld) * (1 - Math.abs(sy));
    const [dX, dY] = curveDrift(this.track, sh);
    sh.yaw = clamp(sh.yaw + (sh.yawRate - alignY * sh.yaw - dX) * dt, -F.maxYaw, F.maxYaw);
    sh.pitch = clamp(sh.pitch + (sh.pitchRate - alignP * sh.pitch - dY) * dt, -F.maxPitch, F.maxPitch);
    if (sh.assist) this.steerAssist(sh, dt);
    // Ash Storm: the wind shoves the ship sideways (heavy hulls less)
    const [gx, gy] = this.track.gust(sh.progress, this.time), gk = gustScale(sh.st.stats.armor);
    sh.gustX = gx * gk; sh.gustY = gy * gk; sh.vx += sh.gustX * dt; sh.vy += sh.gustY * dt;
    // Tractor Field: locked-on emitters drag the ship toward the wall (out of phase, nothing can grab you)
    const [px, py] = sh.phasing ? [0, 0] : this.track.pull(sh.progress, sh.x, sh.y, this.time);
    sh.pullX = px * gk; sh.pullY = py * gk; sh.vx += sh.pullX * dt; sh.vy += sh.pullY * dt;
    sh.x += (sh.v * Math.sin(sh.yaw) * Math.cos(sh.pitch) + sh.vx) * dt;
    sh.y += (sh.v * Math.sin(sh.pitch) + sh.vy) * dt;
    const damp = Math.exp(-F.slideDamping * dt); sh.vx *= damp; sh.vy *= damp;
    this.flightEdge(sh, dt);
    this.forkWalls(sh);
    this.plateWalls(sh);
    if (this.track.launches.length) this.launchWalls(sh, dt);
  }

  /** a bonus paid by the yard for a stunt (Halcyon Yards' works bonus): credits, a kick of speed up to `cap` x top speed, boost */
  private works(sh: Ship, credits: number, kick: number, cap: number, boost: number) {
    sh.credits += credits; sh.worksCredits += credits;
    const top = sh.st.maxSpeed * sh.aiSpeed * cap; if (sh.v < top) sh.v = Math.min(top, sh.v + kick);
    sh.boost = Math.min(1, sh.boost + boost);
  }

  /** The Gantry Gauntlet: passing a crane load just underneath it (within its width, less than DIVE.depth below) is a DIVE. */
  private gantryDive(sh: Ship, prev: number) {
    const tr = this.track, ds = sh.progress - prev;
    for (const g of tr.gantries) {
      const d0 = tr.delta(prev, g.s); if (d0 <= 0 || d0 > ds) continue;
      if ((sh.hitCooldown.get(1000000 + g.id) ?? -1) > this.time) continue; // it just hit you: no bonus for that
      const gx = Track.gantryX(g, this.time), bottom = g.y - g.h;
      if (Math.abs(sh.x - gx) > g.w + 2 || sh.y > bottom || sh.y < bottom - DIVE.depth) continue;
      sh.dives++; this.works(sh, DIVE.credits, DIVE.kick, DIVE.cap, DIVE.boost);
      this.events.push({ type: 'dive', ship: sh, credits: DIVE.credits });
    }
  }

  /**
   * Engine Test Row: in a lit lane's core the plasma burns (hull, speed) and throws you out; along its edge it carries you
   * (a shortcut) and riding it long enough is an EXHAUST RIDE. Shields-up and out-of-phase ships don't burn.
   */
  private plasma(sh: Ship, ds: number, dt: number): number {
    if (sh.finished || sh.respawn > 0) return ds;
    const p = this.track.plasmaAt(sh.progress, sh.x, sh.y, this.time);
    if (!p) { sh.plasmaT = 0; return ds; }
    const e = p.e, key = e.id * 100000 + Math.floor((this.time + e.pulse.phase) / e.pulse.period);
    if (p.zone === 'core') {
      sh.plasmaT = 0;
      if (sh.phasing || sh.ramming) return ds;
      sh.hull -= PLASMA.heat * sh.st.damageMult * dt; sh.v -= sh.v * PLASMA.slow * dt;
      const dx = sh.x - e.x, dy = sh.y - e.y, d = Math.hypot(dx, dy);
      const ux = d > 0.3 ? dx / d : 0, uy = d > 0.3 ? dy / d : 1;
      sh.vx += ux * PLASMA.push * dt; sh.vy += uy * PLASMA.push * dt;
      if (sh.plasmaBurnKey !== key) {
        sh.plasmaBurnKey = key; sh.plasmaBurns++; sh.combo = 0;
        sh.sectionHits.engines = (sh.sectionHits.engines ?? 0) + 1;
        this.events.push({ type: 'plasmaBurn', ship: sh });
      }
      return ds;
    }
    sh.plasmaT += dt;
    if (sh.plasmaT >= PLASMA.ride && sh.plasmaRideKey !== key && sh.plasmaBurnKey !== key) {
      sh.plasmaRideKey = key; sh.plasmaRides++; sh.shortcuts++;
      this.works(sh, PLASMA.credits, PLASMA.kick, PLASMA.cap, PLASMA.boost);
      this.events.push({ type: 'plasmaRide', ship: sh, credits: PLASMA.credits });
    }
    return ds * PLASMA.mult;
  }

  /**
   * The Launch Corridor: the warship's belly is a ceiling and its clamps are walls (they come in over the first stretch
   * of the corridor, so you are pressed down rather than hitting a wall). While they close on you they crush: hull and
   * speed. A Phase Dash slips through them.
   */
  private launchWalls(sh: Ship, dt: number) {
    const tr = this.track, l = tr.launchAt(sh.progress);
    const was = sh.crushing; sh.crushing = false;
    if (!l || sh.phasing || sh.finished) return;
    const R = tr.def.radius, st = Track.launchState(l, this.time), k = Math.min(1, tr.delta(l.s0, sh.progress) / 140);
    const top = (1.3 + (st.ceil - 1.3) * k) * R - SHIP_RADIUS, half = (1.3 + (st.half - 1.3) * k) * R - SHIP_RADIUS;
    const closing = st.stage === 'closing';
    if (sh.y > top) { sh.y = top; this.wallContact(sh, 0, 1); if (closing) sh.crushing = true; }
    if (Math.abs(sh.x) > half) { const side = sh.x > 0 ? 1 : -1; sh.x = side * half; this.wallContact(sh, side, 0); if (closing) sh.crushing = true; }
    if (sh.crushing && !sh.ramming) { sh.hull -= LAUNCH.crush * sh.st.damageMult * dt; sh.v -= sh.v * 0.35 * dt; }
    if (sh.crushing && !was) { sh.sectionHits.launch = (sh.sectionHits.launch ?? 0) + 1; sh.combo = 0; this.events.push({ type: 'launchCrush', ship: sh }); }
  }

  /** The final checkpoint under the warship: cross it before the corridor closes (the belly still high) and you BEAT THE LAUNCH. */
  private launchLine(sh: Ship, prev: number) {
    const tr = this.track, ds = sh.progress - prev;
    for (const l of tr.launches) {
      const d0 = tr.delta(prev, l.s1); if (d0 <= 0 || d0 > ds) continue;
      const st = Track.launchState(l, this.time);
      if (st.stage === 'lift' || st.ceil < LAUNCH.beat) continue;
      sh.launchBeats++; this.works(sh, LAUNCH.credits, LAUNCH.kick, LAUNCH.cap, LAUNCH.boost);
      this.events.push({ type: 'launchBeat', ship: sh, credits: LAUNCH.credits });
    }
  }

  /**
   * The Veil Heart. In the Heart Orbit the well pulls toward the Heart (harder as a pulse charges, harder still once the
   * Heart has woken), and the inner lane on the Heart's side is a gravity sling (a shortcut). When the Heart pulses it
   * slams the inner lane and the whole Pulse Corridor: anyone there takes it, unless out of phase (a Ram Charge's shields
   * soak the damage but not the shove); everyone else in the well is shoved outward.
   */
  private heart(sh: Ship, ds: number, dt: number): number {
    if (sh.finished || sh.respawn > 0) return ds;
    const tr = this.track, R = tr.def.radius, sec = tr.sectionAt(sh.progress), hs = Track.heartState(sh.lap, this.time);
    const mul = sh.awake ? HEART.wakeMul : 1;
    const inWell = sec?.kind === 'well', fk = tr.forkAt(sh.progress), inPulse = !!fk && Track.routeAt(fk, sh.x, sh.y).style === 'pulse';
    let lane = false;
    if (inWell) {
      const [hx, hy] = tr.heartDir(sh.progress), toward = sh.x * hx + sh.y * hy, armor = Math.max(0.6, 1.15 - sh.st.stats.armor * 0.05);
      const g = WELL.pull * (0.6 + hs.charge * 0.9) * mul * armor;
      sh.vx += hx * g * dt; sh.vy += hy * g * dt;
      lane = toward > R * WELL.lane;
      if (lane) ds *= WELL.mult;
    }
    if (hs.on && (inPulse || inWell) && sh.heartKey !== hs.cycle) {
      sh.heartKey = hs.cycle;
      const [hx, hy] = inWell ? tr.heartDir(sh.progress) : [0, 0];
      if (inPulse || lane) {
        if (sh.phasing) { sh.pulsesPhased++; sh.abilityHits++; this.events.push({ type: 'pulsePhased', ship: sh }); }
        else {
          if (!sh.ramming) { sh.hull -= HEART.damage * mul * sh.st.damageMult; sh.v *= HEART.speedKeep; }
          sh.vx -= hx * HEART.knock; sh.vy -= hy * HEART.knock; sh.combo = 0; sh.pulseHits++;
          const k = inPulse ? 'fork' : 'well'; sh.sectionHits[k] = (sh.sectionHits[k] ?? 0) + 1;
          if (inWell) sh.wellClean = false;
          this.events.push({ type: 'heartHit', ship: sh });
        }
      } else if (inWell && !sh.phasing) { sh.vx -= hx * WELL.shove * mul; sh.vy -= hy * WELL.shove * mul; }
    }
    // a sling: most of the orbit flown in the inner lane, without a pulse catching you
    if (inWell) { if (!sh.inWell) { sh.inWell = true; sh.wellDist = 0; sh.wellClean = true; } if (lane) sh.wellDist += ds; }
    else if (sh.inWell) {
      sh.inWell = false;
      const w = tr.sections.find(x => x.kind === 'well')!;
      if (sh.wellClean && sh.wellDist > (w.s1 - w.s0) * WELL.sling) { sh.gravitySlings++; sh.shortcuts++; sh.boost = Math.min(1, sh.boost + 0.3); this.events.push({ type: 'gravitySling', ship: sh }); }
    }
    return ds;
  }

  /** The final lap, past the Battle Line: the Heart wakes for this racer. A surge of speed and boost, and from here on it hits harder. */
  private wake(sh: Ship) {
    sh.awake = true; sh.boost = 1;
    const cap = sh.st.maxSpeed * sh.aiSpeed * HEART.surgeCap; if (sh.v < cap) sh.v = Math.min(cap, sh.v + HEART.surge);
    this.events.push({ type: 'heartWake', ship: sh });
  }

  /** Solar Flare Alley's armour plates are walls: a ship can't fly through one, only round its edges. */
  private plateWalls(sh: Ship) {
    const P = this.track.plates; if (!P.length) return;
    const w = this.track.wrap(sh.progress);
    for (const p of P) {
      if (w < p.s0 || w > p.s1) continue;
      const c = Math.cos(p.angle), sn = Math.sin(p.angle), along = sh.x * c + sh.y * sn, perp = -sh.x * sn + sh.y * c;
      if (Math.abs(perp) > p.half + 3) continue;
      const off = along - p.d, W = FLARE.plateThick + 4; if (Math.abs(off) >= W) continue;
      const side = off >= 0 ? 1 : -1, shift = side * W - off;
      sh.x += c * shift; sh.y += sn * shift;
      this.wallContact(sh, -c * side, -sn * side);
    }
  }

  /** Crown Rings: crossing a ring's plane through its open iris is the INNER RING shortcut (a kick of speed and boost). */
  private ringPass(sh: Ship, prev: number, ds: number) {
    const nd = this.track.nextDoor(prev, ds + 2), d = nd?.door;
    if (!nd || !d?.iris || nd.dist < 0 || nd.dist > ds || Math.hypot(sh.x, sh.y) >= d.iris) return;
    if (d.irisPulse && Track.pulseState(d.irisPulse, this.time).on) return;
    sh.irises++; sh.shortcuts++;
    const cap = sh.st.maxSpeed * sh.aiSpeed * IRIS.cap; if (sh.v < cap) sh.v = Math.min(cap, sh.v + IRIS.kick);
    sh.boost = Math.min(1, sh.boost + IRIS.boost);
    this.events.push({ type: 'iris', ship: sh });
  }

  /** Solar Flare Alley: caught by the heat wave out of the shade, the hull burns and the ship slows (Scrap Comets take half). */
  private flareHeat(sh: Ship, dt: number) {
    const tr = this.track, fl = tr.flareAt(sh.progress, this.time);
    const burning = !!fl?.hot && !sh.phasing && !sh.ramming && !sh.finished && !tr.shaded(sh.progress, sh.x, sh.y);
    if (burning) {
      const k = sh.racer.ship === 'scrap' ? FLARE.scrapShield : 1;
      sh.hull -= FLARE.heat * k * sh.st.damageMult * dt; sh.v -= sh.v * FLARE.slow * k * dt;
      if (!sh.flareHot) { sh.flareBurns++; sh.combo = 0; this.events.push({ type: 'flareBurn', ship: sh }); }
    }
    sh.flareHot = burning;
  }

  /** a lock gun's firing cycle at `time`: the cycle it is firing in, or (while it warns) the one about to start */
  private gunCycle(g: LockGun) {
    const st = Track.pulseState(g.pulse, this.time);
    return Math.floor((this.time + g.pulse.phase) / g.pulse.period) + (st.on ? 0 : 1);
  }
  /** Is a lock gun firing a locked shot right now? */
  gunLive(g: LockGun): boolean {
    const L = this.gunLocks[g.id];
    return L.locked && L.jammedUntil <= this.time && Track.pulseState(g.pulse, this.time).on && L.cycle === this.gunCycle(g);
  }

  /**
   * The Silent Choir's guns. While a gun warns for its next shot it picks a racer that will reach it while it fires
   * (Echo Drones first: it hears their harmony band) and swings its targeting line onto them; part way through the
   * warning the aim freezes (the lock) and the shot goes down that line. Between shots it watches whoever is coming.
   */
  private updateGuns(dt: number) {
    const tr = this.track;
    for (const g of tr.guns) {
      const L = this.gunLocks[g.id], st = Track.pulseState(g.pulse, this.time);
      if (L.jammedUntil > this.time) { L.locked = false; L.target = null; continue; }
      if (st.on) continue; // firing: the aim holds
      const cycle = this.gunCycle(g);
      if (st.charge > 0) {
        if (L.cycle !== cycle) { L.cycle = cycle; L.locked = false; L.target = this.pickTarget(g, (1 - st.charge) * g.pulse.warn); }
        if (!L.locked && st.charge >= LOCK.freeze) {
          L.locked = true;
          if (L.target) this.events.push({ type: 'lockOn', ship: L.target, gun: g });
        }
      } else { L.locked = false; L.target = this.pickTarget(g, -1); }
      if (L.locked || !L.target) continue;
      const [ox, oy] = tr.gunMount(g), want = Math.atan2(L.target.y - oy, L.target.x - ox);
      let d = want - L.aim; d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = LOCK.turn * (st.charge > 0 ? 1 : 0.5) * dt;
      L.aim += Math.max(-turn, Math.min(turn, d));
    }
  }

  /**
   * Who a gun aims at: `tOn` seconds before it fires, a racer that will reach it while it is firing (Echo Drones first,
   * then whoever arrives nearest mid-shot); otherwise (or with tOn < 0, between shots) the nearest racer coming.
   */
  private pickTarget(g: LockGun, tOn: number): Ship | null {
    const tr = this.track; let best: Ship | null = null, bestScore = Infinity, near: Ship | null = null, nearD = 900;
    for (const sh of this.ships) {
      if (sh.respawn > 0 || sh.finished || sh.phasing || sh.remote) continue;
      const d = tr.delta(sh.progress, g.s); if (d <= 0) continue;
      if (d < nearD) { nearD = d; near = sh; }
      if (tOn < 0) continue;
      const eta = d / Math.max(60, sh.v * Math.cos(sh.yaw) * Math.cos(sh.pitch));
      if (eta < tOn - 0.15 || eta > tOn + g.pulse.on + 0.15) continue;
      const score = Math.abs(eta - (tOn + g.pulse.on / 2)) - (sh.racer.ship === 'drone' ? 10 : 0);
      if (score < bestScore) { bestScore = score; best = sh; }
    }
    return best ?? near;
  }

  /** a hazard's hit (a gun's shot, a choir pulse): hull, speed, a knock, grace. Shields-up and out-of-phase ships shrug it off. */
  private zap(sh: Ship, dmg: number, keep: number, knock: number, kx: number, ky: number): boolean {
    if (sh.grace > 0 || sh.ramming || sh.phasing || sh.finished) return false;
    const kind = this.track.sectionAt(sh.progress)?.kind;
    if (kind) sh.sectionHits[kind] = (sh.sectionHits[kind] ?? 0) + 1;
    if (sh.shield > 0) { sh.shield--; dmg = 0; }
    sh.hull -= dmg * sh.st.damageMult; sh.hits++; sh.combo = 0;
    sh.v *= keep; sh.vx += kx * knock; sh.vy += ky * knock;
    sh.grace = FLIGHT.graceSeconds;
    return true;
  }

  /** Crossing a lock gun while it fires a locked shot: down its line is a hit (worse on an Echo Drone); a lock on you that misses is a dodge. */
  private gunFire(sh: Ship, prev: number) {
    const tr = this.track, ds = sh.progress - prev;
    for (const g of tr.guns) {
      const d0 = tr.delta(prev, g.s); if (d0 <= 0 || d0 > ds) continue;
      if (!this.gunLive(g)) continue;
      const L = this.gunLocks[g.id], miss = tr.gunMiss(g, L.aim, sh.x, sh.y);
      if (miss < LOCK.width + FLIGHT.shipHitRadius) {
        const nx = -Math.sin(L.aim), ny = Math.cos(L.aim), side = nx * sh.x + ny * sh.y >= nx * tr.gunMount(g)[0] + ny * tr.gunMount(g)[1] ? 1 : -1;
        if (this.zap(sh, LOCK.damage * (sh.racer.ship === 'drone' ? LOCK.drone : 1), LOCK.speedKeep, LOCK.knock, nx * side, ny * side)) {
          sh.lockHits++; this.events.push({ type: 'lockHit', ship: sh, gun: g });
        }
      } else if (L.target === sh) {
        sh.locksDodged++; sh.boost = Math.min(1, sh.boost + 0.08);
        this.events.push({ type: 'lockDodge', ship: sh, gun: g });
      }
    }
  }

  /** The Choir Rings: in the channel the carrier wave carries you; leave the section after riding most of it clean and it's a CARRIER RIDE. */
  private carrier(sh: Ship, ds: number): number {
    const tr = this.track, cz = tr.choirAt(sh.progress, this.time), w = tr.wrap(sh.progress);
    const inSec = !!cz && w >= cz.ch.s0 && w <= cz.ch.s1, inChan = inSec && Math.hypot(sh.x, sh.y) < cz!.ch.r;
    if (inChan) ds *= CHOIR.mult;
    if (inSec) { if (!sh.inChoir) { sh.inChoir = true; sh.choirDist = 0; sh.choirClean = true; } if (inChan) sh.choirDist += ds; }
    else if (sh.inChoir) {
      sh.inChoir = false;
      const len = tr.choirs[0].s1 - tr.choirs[0].s0;
      if (sh.choirClean && sh.choirDist > len * CHOIR.ride) { sh.choirRides++; sh.shortcuts++; this.events.push({ type: 'choirRide', ship: sh }); }
    }
    return ds;
  }

  /** A choir pulse running down the channel: caught in the channel inside its band, it's a hit (once per pulse; worse on an Echo Drone). */
  private choirPulse(sh: Ship) {
    const tr = this.track, cz = tr.choirAt(sh.progress, this.time); if (!cz?.on) return;
    const w = tr.wrap(sh.progress), r = Math.hypot(sh.x, sh.y);
    if (w < cz.ch.s0 || w > cz.ch.s1 || r >= cz.ch.r || w < cz.hot0 || w > cz.hot1) return;
    const wave = Math.floor((this.time + cz.ch.pulse.phase) / cz.ch.pulse.period); if (sh.choirWave === wave) return;
    sh.choirWave = wave;
    const k = r > 0.5 ? 1 / r : 0;
    if (this.zap(sh, CHOIR.damage * (sh.racer.ship === 'drone' ? LOCK.drone : 1), CHOIR.speedKeep, 40, sh.x * k, sh.y * k)) {
      sh.choirHits++; sh.choirClean = false; this.events.push({ type: 'choirHit', ship: sh });
    }
  }

  /**
   * Forks: the divider walls and the central column keep a ship in its route. Flying into one turns the nose back
   * along it and scrubs speed, like the tube wall (the noses where the walls start are solid: see Track.generateForks).
   */
  private forkWalls(sh: Ship) {
    const f = this.track.forkAt(sh.progress); if (!f) return;
    const W = FORK.wall + 4, H = FORK.hub + 4, r = Math.hypot(sh.x, sh.y);
    if (r < H) {
      const a = r > 0.1 ? Math.atan2(sh.y, sh.x) : (sh.route ?? Track.routeAt(f, sh.x, sh.y)).mid;
      sh.x = Math.cos(a) * H; sh.y = Math.sin(a) * H;
      this.wallContact(sh, -Math.cos(a), -Math.sin(a));
    }
    for (const d of f.dividers) {
      const ux = Math.cos(d), uy = Math.sin(d);
      if (sh.x * ux + sh.y * uy <= 0) continue;
      const lat = -sh.x * uy + sh.y * ux; if (Math.abs(lat) >= W) continue;
      const side = lat >= 0 ? 1 : -1, shift = side * W - lat;
      sh.x -= uy * shift; sh.y += ux * shift;
      this.wallContact(sh, uy * side, -ux * side);
    }
  }

  /** a ship against a wall whose normal (into the wall) is (nx, ny): turn the nose off it, stop the slide into it */
  private wallContact(sh: Ship, nx: number, ny: number) {
    const out = sh.yaw * nx + sh.pitch * ny;
    if (out > 0) {
      sh.yaw -= nx * out; sh.pitch -= ny * out;
      sh.v *= 1 - Math.min(0.25, out * 0.3);
      if (out > 0.15) sh.hull -= (1 + out * 6) * sh.st.damageMult;
    }
    const vr = sh.vx * nx + sh.vy * ny; if (vr > 0) { sh.vx -= vr * nx; sh.vy -= vr * ny; }
    if (this.time - sh.wallTime > 0.5) { sh.wallTime = this.time; this.events.push({ type: 'wall', ship: sh }); }
  }

  /** Soft edge of the flight zone: the nose is turned back toward the middle; flying into the hard edge scrubs speed. */
  private flightEdge(sh: Ship, dt: number) {
    const F = FLIGHT, R = this.track.def.radius, rr = Math.hypot(sh.x, sh.y), soft = R - F.edgeBand, hard = R - SHIP_RADIUS;
    sh.edge = 0;
    if (rr <= soft) return;
    const nx = sh.x / rr, ny = sh.y / rr, pen = Math.min(1, (rr - soft) / (hard - soft));
    sh.edge = pen;
    let out = sh.yaw * nx + sh.pitch * ny; // outward part of the nose direction (rad)
    const turn = F.edgeTurn * sh.steerMul * pen * pen * dt + Math.max(0, out) * Math.min(1, F.edgeDamp * pen * dt);
    sh.yaw -= nx * turn; sh.pitch -= ny * turn;
    let vr = sh.vx * nx + sh.vy * ny;
    if (vr > 0) { const k = Math.min(1, 8 * pen * dt); sh.vx -= vr * nx * k; sh.vy -= vr * ny * k; }
    if (rr < hard) return;
    sh.x = nx * hard; sh.y = ny * hard;
    out = sh.yaw * nx + sh.pitch * ny;
    if (out > 0) {
      sh.yaw -= nx * out; sh.pitch -= ny * out;
      sh.v *= 1 - Math.min(0.3, out * 0.35);
      if (out > 0.12) sh.hull -= (1 + out * 8) * sh.st.damageMult;
    }
    vr = sh.vx * nx + sh.vy * ny; if (vr > 0) { sh.vx -= vr * nx; sh.vy -= vr * ny; }
    sh.v -= 15 * dt;
    if (this.time - sh.wallTime > 0.5) { sh.wallTime = this.time; this.events.push({ type: 'wall', ship: sh }); }
  }

  /** Fire a ship's ability. Tow Hook and EMP need a rival in range, and Juice Up some room in the bar: without, it stays ready. */
  useAbility(sh: Ship): boolean {
    if (!sh.abilityReady || this.phase !== 'racing') return false;
    const rivals = this.ships.filter(o => o !== sh && o.respawn <= 0 && !o.finished && !o.gone);
    let target: Ship | undefined, victims: Ship[] | undefined, bomb: Bomb | undefined;
    switch (sh.ability) {
      case 'towHook': {
        const H = ABILITY.towHook;
        let best = Infinity;
        for (const o of rivals) { const d = o.progress - sh.progress; if (d > H.minRange && d < H.range && d < best) { best = d; target = o; } }
        // no rival to hook: the Veil Heart's wreck spars will hold a cable
        const an = target ? null : this.track.nextAnchor(sh.progress, H.minRange + 40, H.range);
        if (!target && !an) { this.events.push({ type: 'abilityFail', ship: sh }); return false; }
        if (target) sh.hookTarget = target; else sh.hookAnchor = an!.a;
        sh.abilityT = H.time;
        break;
      }
      case 'empPulse': {
        const E = ABILITY.empPulse;
        victims = rivals.filter(o => Math.abs(o.progress - sh.progress) < E.range && o.jamGuard <= 0);
        // the Silent Choir: an EMP jams the guns in range too (they drop their locks)
        const guns = sh.racer.kin ? [] : this.track.guns.filter(g => Math.abs(this.track.delta(sh.progress, g.s)) < LOCK.jamRange && this.gunLocks[g.id].jammedUntil <= this.time); // (not those down already) a sister won't jam her own wing
        if (!victims.length && !guns.length) { this.events.push({ type: 'abilityFail', ship: sh }); return false; }
        if (guns.length) {
          for (const g of guns) { const L = this.gunLocks[g.id]; L.jammedUntil = this.time + LOCK.jamTime; L.locked = false; L.target = null; }
          sh.gunsJammed += guns.length; sh.abilityHits += guns.length;
          this.events.push({ type: 'gunsJammed', ship: sh, count: guns.length });
        }
        for (const o of victims) {
          if (o.phasing || o.ramming) continue; // out of phase / shields up: immune
          jam(o); sh.abilityHits++;
        }
        break;
      }
      case 'phaseDash': sh.abilityT = ABILITY.phaseDash.time; break;
      case 'ramCharge': sh.abilityT = ABILITY.ramCharge.time; sh.grace = 0; break;
      case 'bombDrop': {
        const B = ABILITY.bombDrop;
        bomb = this.dropBomb(sh, sh.progress - B.behind, sh.x, sh.y);
        sh.abilityT = B.time;
        break;
      }
      case 'juiceUp':
        if (sh.boost >= 0.995) { this.events.push({ type: 'abilityFail', ship: sh }); return false; }
        sh.boost = Math.min(1, sh.boost + ABILITY.juiceUp.boost); sh.abilityT = ABILITY.juiceUp.time; sh.abilityHits++;
        break;
    }
    sh.abilityUses++; sh.spendCharge();
    this.events.push({ type: 'ability', ship: sh, ability: sh.ability, target, victims, bomb });
    return true;
  }

  /** a bomb on the track, its fuse lit (online, also one dropped by a ship flown elsewhere: its game says where) */
  dropBomb(owner: Ship, progress: number, x: number, y: number): Bomb {
    const b: Bomb = { id: ++this.bombsDropped, owner, progress, x, y, fuse: ABILITY.bombDrop.fuse };
    this.bombs.push(b);
    return b;
  }

  /** `sh` was knocked about by `by`: if it breaks up within `t` seconds, that was their doing */
  private blame(sh: Ship, by: Ship, t: number) { if (!sh.remote) { sh.hitBy = by; sh.hitUntil = this.time + t; } }

  /** count overtakes (a Grand Prix pays for them): off everywhere else */
  countPasses = false;
  /** by pair (`a.id * 64 + b.id`): whether a was last clearly behind b, and the last lap a pass of b counted in */
  private wasBehind = new Map<number, boolean>(); private passLap = new Map<number, number>();
  /** each ship we fly against every other: clearly behind, then clearly ahead, is a pass; each rival counts once a lap, and one who is wrecked or home doesn't */
  private watchPasses() {
    if (this.time < OVERTAKE.settle) return;
    for (const a of this.ships) {
      if (a.remote || a.finished || a.respawn > 0) continue;
      for (const b of this.ships) {
        if (a === b) continue;
        const k = a.id * 64 + b.id, d = a.progress - b.progress;
        if (d < -OVERTAKE.gap) this.wasBehind.set(k, true);
        else if (d > OVERTAKE.gap && this.wasBehind.get(k)) {
          this.wasBehind.set(k, false);
          if (b.gone || b.finished || b.respawn > 0 || this.passLap.get(k) === a.lap) continue;
          this.passLap.set(k, a.lap);
          this.events.push({ type: 'overtake', ship: a, rival: b });
        }
      }
    }
  }

  /** how far a ship is from a bomb, in every direction */
  private bombDistance(b: Bomb, sh: Ship) { return Math.hypot(sh.progress - b.progress, sh.x - b.x, sh.y - b.y); }

  /** bombs: the fuse burns down, a racer runs into one, it goes off (ABILITY.bombDrop) */
  private tickBombs(dt: number) {
    const B = ABILITY.bombDrop;
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]; b.fuse -= dt;
      let by: Ship | null = null;
      for (const s of this.ships) {
        if (s === b.owner || s.respawn > 0 || s.gone || s.finished || s.phasing || this.bombDistance(b, s) > B.touch) continue;
        by = s; break;
      }
      if (!by && b.fuse > 0) continue;
      this.bombs.splice(i, 1);
      const victims: Ship[] = [];
      for (const s of this.ships) {
        if (s === b.owner || s.respawn > 0 || s.gone || s.finished || s.remote || s.phasing || s.ramming) continue;
        const d = this.bombDistance(b, s); if (d > B.blast) continue;
        const k = 1 - (1 - B.edge) * clamp((d - B.touch) / (B.blast - B.touch), 0, 1);
        if (s.shield > 0) s.shield--; else s.hull -= B.damage * k * s.st.damageMult;
        // thrown off its line, away from the charge (straight out from the middle if it flew right through it)
        let dx = s.x - b.x, dy = s.y - b.y, l = Math.hypot(dx, dy);
        if (l < 0.5) { dx = s.x || 1; dy = s.y; l = Math.hypot(dx, dy); }
        s.v *= 1 - (1 - B.keep) * k; s.vx += dx / l * B.knock * k; s.vy += dy / l * B.knock * k;
        s.combo = 0; s.burst = 0; s.hits++; s.grace = Math.max(s.grace, FLIGHT.graceSeconds);
        this.blame(s, b.owner, WRECKER.weapon); victims.push(s);
      }
      b.owner.abilityHits += victims.length;
      this.events.push({ type: 'bomb', bomb: b, by, victims });
    }
  }

  private updateAbility(sh: Ship, dt: number) {
    if (sh.abilityT <= 0) return;
    sh.abilityT -= dt;
    const t = sh.hookTarget, an = sh.hookAnchor;
    if (an) {
      // reeled in toward the spar, then let go past it: slung down the line it marks (through the relics)
      const H = ABILITY.towHook, gap = this.track.delta(sh.progress, an.s);
      if (gap < H.catchGap || sh.abilityT <= 0) {
        if (gap < H.catchGap && gap > -40) {
          shove(sh, H.sling, 1.5); sh.abilityHits++; sh.anchorSlings++;
          this.events.push({ type: 'anchorSling', ship: sh, anchor: an });
        }
        sh.hookAnchor = null; sh.abilityT = 0;
      } else { sh.vx += (an.x - sh.x) * H.pull * H.sparPull * dt; sh.vy += (an.y - sh.y) * H.pull * H.sparPull * dt; }
    }
    if (t) {
      const H = ABILITY.towHook, gap = t.progress - sh.progress;
      if (t.respawn > 0 || t.finished || gap < H.catchGap || sh.abilityT <= 0) {
        // caught up: slingshot off the cable and pass (off to one side so the ships don't collide)
        if (gap < H.catchGap && gap > -10 && t.respawn <= 0) {
          shove(sh, H.sling, 1.5); sh.abilityHits++;
          this.events.push({ type: 'hookSling', ship: sh, target: t });
        }
        sh.hookTarget = null; sh.abilityT = 0;
      } else {
        const side = sh.x >= t.x ? 1 : -1;
        sh.vx += (t.x + side * 13 - sh.x) * H.pull * dt; sh.vy += (t.y - sh.y) * H.pull * dt;
        t.v -= t.v * 0.06 * dt; // towing a passenger costs a little speed
      }
    }
    if (sh.abilityT < 0) sh.abilityT = 0;
  }

  /** top-speed and acceleration multipliers from abilities (and from being jammed) */
  private abilityDrive(sh: Ship): [number, number] {
    let top = 1, acc = 1;
    if (sh.abilityT > 0) {
      if (sh.ability === 'towHook' && (sh.hookTarget || sh.hookAnchor)) { top = ABILITY.towHook.topMul; acc = ABILITY.towHook.accelMul; }
      else if (sh.ability === 'phaseDash') { top = ABILITY.phaseDash.topMul; acc = ABILITY.phaseDash.accelMul; }
      else if (sh.ability === 'ramCharge') { top = ABILITY.ramCharge.topMul; acc = ABILITY.ramCharge.accelMul; }
      else if (sh.ability === 'bombDrop') { top = ABILITY.bombDrop.topMul; acc = ABILITY.bombDrop.accelMul; }
      else if (sh.ability === 'juiceUp') { top = 1 + sh.juice; acc = ABILITY.juiceUp.accelMul; }
    }
    if (sh.jammed > 0) top *= ABILITY.empPulse.slow;
    return [top, acc];
  }

  /** contact distance between a ship and an obstacle */
  static reach(o: Obstacle) { return o.r * FLIGHT.obstacleHitScale + FLIGHT.shipHitRadius; }

  /** what a near miss at `combo` adds to the burst (units/s): a share of the ship's top speed, more for a slower ship (FLIGHT.burstKick) */
  static burstKick(sh: Ship, combo: number) {
    const top = sh.st.maxSpeed * sh.aiSpeed;
    const slow = clamp(1 + FLIGHT.burstSlow * (1 - sh.st.maxSpeed / FLIGHT.burstRefSpeed), 1, FLIGHT.burstSlowMax);
    return top * (FLIGHT.burstKick + FLIGHT.burstKickCombo * (Math.min(FLIGHT.maxCombo, combo) - 1)) * slow * (sh.st.perk === 'daredevil' ? DAREDEVIL.burst : 1);
  }

  /** the share of its top speed a near miss at `combo` adds for its first second: FLIGHT.rush (more for a Daredevil), and more the better the ship handles */
  static rushShare(sh: Ship, combo: number) { return (FLIGHT.rush + FLIGHT.rushCombo * (clamp(combo, 1, FLIGHT.maxCombo) - 1)) * (sh.st.perk === 'daredevil' ? DAREDEVIL.rush : 1) + FLIGHT.rushHandling * sh.st.stats.handling; }
  /** ... in units/s */
  static rush(sh: Ship, combo: number) { return sh.st.maxSpeed * sh.aiSpeed * Race.rushShare(sh, combo); }

  /** what the ship can hold right now: salvage, the Ghost Line, boost and ability, all but the speed from near misses */
  private topSpeed(sh: Ship) {
    return sh.st.maxSpeed * sh.aiSpeed * (1 + SALVAGE_SPEED.per * sh.podStack) * (sh.onLine ? GHOST_LINE.speed : 1) * (sh.boosting ? 1 + sh.st.boostPower + (sh.onReserves ? sh.st.reservePower : 0) + (this.isLast(sh) ? LAST_PLACE.power : 0) : 1) * this.abilityDrive(sh)[0];
  }

  /** a trick's extra speed while the ship spins, units/s */
  private static trickSpeed(sh: Ship) { return sh.trickT > 0 ? sh.st.maxSpeed * sh.aiSpeed * sh.trickSpeed : 0; }

  /** spin: once round, the way the stick leans (or the other way from last time), with a kick of speed and a drop of boost */
  private trick(sh: Ship, steer: number) {
    const boost = Math.min(TRICK.boost, 1 - sh.boost);
    sh.startTrick(Math.abs(steer) > 0.25 ? Math.sign(steer) : -sh.trickDir);
    sh.boost += boost; sh.v += Race.trickSpeed(sh);
    this.events.push({ type: 'trick', ship: sh, boost, speed: sh.trickSpeed });
  }

  /** the share of its salvage a ship spills in a crash or a breach, or in a scrape: less the better its armour */
  static spillShare(sh: Ship, scrape = false) {
    const S = SALVAGE_SPEED; return clamp((scrape ? S.scrape : S.spill) - S.perArmor * (sh.st.stats.armor - S.evenArmor), 0, 1);
  }

  /** a crash (or a breach, or a scrape) spills some of the salvage carried, and the top speed it was worth; returns how many pods */
  private spill(sh: Ship, scrape = false) {
    if (sh.spillTime === this.time) return 0; // the crash that breached the hull: once is enough
    const n = Math.min(Math.floor(sh.podStack * Race.spillShare(sh, scrape) + 1e-6), sh.racer.ship === 'drone' ? SALVAGE_SPEED.droneSpill : Infinity);
    sh.podStack -= n; sh.spillTime = this.time; return n;
  }

  private collideDebris(sh: Ship, dt = 0) {
    if (sh.phasing) { this.phaseThrough(sh); return; } // out of phase: nothing to hit
    const tr = this.track, near = tr.obstaclesNear(sh.progress, 14, this.near);
    const sw = tr.wrap(sh.progress), dare = sh.st.perk === 'daredevil', margin = dare ? DAREDEVIL.margin : FLIGHT.nearMissMargin;
    for (const o of near) {
      if (this.smashed.has(o.id) || !(o.echo !== undefined ? Track.echoLive(o, sh.lap, this.time) : Track.solid(o, this.time))) continue;
      const key = o.group ?? o.id; // pieces of one shape (a cannon barrel) count once
      const until = sh.hitCooldown.get(key); if (until !== undefined && until > this.time) continue;
      const [ox, oy] = tr.obstaclePos(o, this.time);
      const dz = tr.delta(o.s, sw), dx = sh.x - ox, dy = sh.y - oy;
      const reach = Race.reach(o);
      const dl = Math.hypot(dx, dy);
      // near miss: the obstacle passes alongside, inside the margin, without contact (above 360 units/s a ship covers more
      // than 6 in a step: before 1.43.0 some went uncounted)
      if (Math.abs(dz) < Math.max(3, sh.v * dt / 2) && dl >= reach && dl < reach + margin && !sh.nearSeen.has(key)) {
        sh.nearSeen.set(key, this.time); sh.nearMisses++;
        // chain near misses into a combo: each one pays more credits and a little more boost
        sh.combo = this.time - sh.comboTime < FLIGHT.comboWindow ? Math.min(FLIGHT.maxCombo, sh.combo + 1) : 1;
        sh.comboTime = this.time; sh.bestCombo = Math.max(sh.bestCombo, sh.combo);
        const credits = FLIGHT.nearMissCredits * sh.combo;
        sh.credits += credits; sh.styleCredits += credits;
        sh.boost = Math.min(1, sh.boost + FLIGHT.nearMissBoost * (1 + 0.15 * (sh.combo - 1)));
        // and a burst of speed: threading debris is the fast way through it
        const was = sh.v, rush = Race.rush(sh, sh.combo);
        sh.burst = Math.min(sh.st.maxSpeed * sh.aiSpeed * FLIGHT.burstCap * (dare ? DAREDEVIL.burst : 1), sh.burst + Race.burstKick(sh, sh.combo));
        sh.v = Math.max(sh.v, Math.min(sh.v + rush, this.topSpeed(sh) + rush)); // a chain keeps the rush up; it doesn't pile up
        this.events.push({ type: 'nearMiss', ship: sh, obstacle: o, combo: sh.combo, credits, kick: sh.v - was });
      }
      if (dl * dl + dz * dz * 1.6 > reach * reach) continue;
      if (sh.ramming && !o.massive) { // shields up: smash debris, shrug off barrels and beams (not a hull too big to move)
        sh.hitCooldown.set(key, this.time + 1); sh.nearSeen.set(key, this.time);
        if (!o.hidden) { this.smashed.add(o.id); sh.smashCount++; sh.abilityHits++; sh.v *= 0.985; this.events.push({ type: 'hit', ship: sh, strength: 0.4, smashed: true, obstacle: o }); }
        continue;
      }
      if (sh.grace > 0) continue;
      sh.hitCooldown.set(key, this.time + 1);
      sh.nearSeen.set(key, this.time); // a hit is never also a near miss
      const kind = tr.sectionAt(sh.progress)?.kind;
      if (kind) sh.sectionHits[kind] = (sh.sectionHits[kind] ?? 0) + 1;
      const d = dl || 1;
      if (sh.st.perk === 'ramPlow' && o.small) {
        this.smashed.add(o.id); sh.v *= 0.96; sh.smashCount++;
        this.events.push({ type: 'hit', ship: sh, strength: 0.3, smashed: true, obstacle: o });
        continue;
      }
      // glancing blow (contact off to the side) = scrape: small damage, keep most speed
      const scrape = dl > reach * FLIGHT.scrapeFraction;
      const strength = clamp(sh.v / 260, 0.2, 1.4) * (o.r / 7) * (scrape ? 0.4 : 1);
      let dmg = (6 + sh.v * 0.075) * sh.st.damageMult * (0.55 + o.r / 12) * (scrape ? FLIGHT.scrapeDamage : 1);
      const shielded = sh.shield > 0 && !scrape;
      if (shielded) { sh.shield--; dmg = 0; }
      const spilled = shielded || (scrape && dmg >= sh.hull) ? 0 : this.spill(sh, scrape); // (a scrape that breaches the hull spills what a breach does)
      sh.hull -= dmg; sh.hits++; sh.combo = 0; sh.burst = 0;
      sh.v *= scrape ? sh.st.scrapeKeep : sh.st.crashKeep;
      const knock = scrape ? FLIGHT.scrapeKnock : FLIGHT.crashKnock;
      sh.vx += (dx / d) * knock; sh.vy += (dy / d) * knock;
      sh.grace = FLIGHT.graceSeconds;
      this.events.push({ type: 'hit', ship: sh, strength, smashed: false, obstacle: o, scrape, spilled });
    }
    // forget near-miss bookkeeping for obstacles well behind
    if (sh.nearSeen.size > 40) for (const [id, t] of sh.nearSeen) if (this.time - t > 3) sh.nearSeen.delete(id);
  }

  /** Out of phase: count the debris and beams the ship passes straight through (Phase Dash mastery). */
  private phaseThrough(sh: Ship) {
    const tr = this.track, sw = tr.wrap(sh.progress);
    for (const o of tr.obstaclesNear(sh.progress, 14, this.near)) {
      if (this.smashed.has(o.id) || !(o.echo !== undefined ? Track.echoLive(o, sh.lap, this.time) : Track.solid(o, this.time))) continue;
      const key = o.group ?? o.id; if (sh.phasedSeen.has(key)) continue;
      const [ox, oy] = tr.obstaclePos(o, this.time), dz = tr.delta(o.s, sw), reach = Race.reach(o);
      if (Math.hypot(sh.x - ox, sh.y - oy) ** 2 + dz * dz * 1.6 > reach * reach) continue;
      sh.phasedSeen.add(key); sh.abilityHits++;
    }
  }

  /** Steering assist: gently push the ship away from debris it is about to clip. Steering into a rock still hits it. */
  private steerAssist(sh: Ship, dt: number) {
    const lat = sh.st.lateral * FLIGHT.assistAccel;
    const tr = this.track, look = Math.max(40, sh.v * FLIGHT.assistLookahead), sw = tr.wrap(sh.progress);
    let ax = 0, ay = 0;
    for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, this.near)) {
      if (this.smashed.has(o.id) || (sh.st.perk === 'ramPlow' && o.small)) continue;
      const ahead = tr.delta(sw, o.s); if (ahead <= 0) continue;
      const t = ahead / Math.max(sh.v * Math.cos(sh.yaw), 60);
      if (!(o.echo !== undefined ? Track.echoLive(o, sh.lap, this.time + t) : Track.solid(o, this.time + t))) continue;
      const [ox, oy] = tr.obstaclePos(o, this.time + t);
      const px = sh.x + sh.latVx * t * 0.5, py = sh.y + sh.latVy * t * 0.5; // where we are heading
      const dx = px - ox, dy = py - oy, d = Math.hypot(dx, dy), zone = Race.reach(o) + 3;
      if (d >= zone) continue;
      const urgency = (1 - d / zone) * (1 - ahead / look * 0.5);
      const nx = d > 0.3 ? dx / d : (sh.x >= ox ? 1 : -1), ny = d > 0.3 ? dy / d : 0;
      ax += nx * urgency; ay += ny * urgency;
    }
    const m = Math.hypot(ax, ay);
    if (m > 1) { ax /= m; ay /= m; }
    sh.vx += ax * lat * FLIGHT.assistStrength * dt; sh.vy += ay * lat * FLIGHT.assistStrength * dt;
  }

  private collectPickups(sh: Ship) {
    const tr = this.track, sw = tr.wrap(sh.progress), P = tr.pickups;
    const reach = sh.st.perk === 'salvageMagnet' ? 15 : 9;
    let lo = 0, hi = P.length; while (lo < hi) { const m = (lo + hi) >> 1; if (P[m].s < sw - 12) lo = m + 1; else hi = m; }
    for (let i = lo; i < P.length && P[i].s <= sw + 12; i++) {
      const p = P[i];
      const key = p.kind === 'blackBox' ? p.tag! : `${sh.lap}:${p.id}`;
      if (sh.collected.has(key)) continue;
      const r = p.kind === 'boostPad' ? 15 : p.kind === 'blackBox' ? 10 : p.kind === 'relic' ? reach + 5 : reach;
      if (Math.hypot(sh.x - p.x, sh.y - p.y) > r || Math.abs(tr.delta(p.s, sw)) > 10) continue;
      if (p.kind === 'blackBox' && !sh.isPlayer) continue;
      sh.collected.add(key);
      let value = 0, faster = false;
      if (p.kind === 'salvage') {
        value = Math.round(SALVAGE_VALUE * (sh.st.perk === 'salvageMagnet' ? 1.25 : 1)); sh.credits += value; sh.salvage++;
        faster = sh.podStack < SALVAGE_SPEED.max; if (faster) sh.podStack++;
      }
      else if (p.kind === 'boostPad') { sh.pads++; sh.boost = Math.min(1, sh.boost + BOOST_PAD.boost); shove(sh, BOOST_PAD.shove, BOOST_PAD.cap); }
      else if (p.kind === 'blackBox') sh.blackBoxes.push(p.tag!);
      else if (p.kind === 'relic') { value = Math.round(RELIC.value * (sh.st.perk === 'salvageMagnet' ? RELIC.magnet : 1)); sh.credits += value; sh.relics++; }
      this.events.push({ type: 'pickup', ship: sh, pickup: p, value, faster });
    }
  }

  private shipContacts() {
    const S = this.ships, RAM = ABILITY.ramCharge;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j]; if (a.respawn > 0 || b.respawn > 0 || a.phasing || b.phasing) continue;
      // two other players' ships: their own games handle that bump
      if (a.remote && b.remote) continue;
      const reach = a.ramming || b.ramming ? RAM.reach : 11;
      const dz = b.progress - a.progress; if (Math.abs(dz) > reach - 1) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > reach || d === 0) continue;
      const push = (reach - d) * 0.5, nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      this.blame(a, b, WRECKER.bump); this.blame(b, a, WRECKER.bump);
      // a heavy hull shoves harder: an Iron Hauler leaning on you is felt
      const ka = BUMP * mass(b), kb = BUMP * mass(a);
      a.vx -= nx * ka; a.vy -= ny * ka; b.vx += nx * kb; b.vy += ny * kb;
      if (a.st.perk === 'ramPlow') b.v *= 0.92; if (b.st.perk === 'ramPlow') a.v *= 0.92;
      // a ram charge shoves the other ship off its line and takes its speed
      const shove = (r: Ship, v: Ship, sx: number, sy: number) => {
        if (!r.ramming || v.ramming || v.rammedUntil > this.time) return;
        v.rammedUntil = this.time + 1; r.abilityHits++; r.shoves++; v.v *= RAM.shoveSpeed; v.vx += sx * RAM.shoveKnock; v.vy += sy * RAM.shoveKnock; v.combo = 0;
        this.blame(v, r, WRECKER.weapon);
        this.events.push({ type: 'rammed', ship: r, victim: v });
      };
      shove(a, b, nx, ny); shove(b, a, -nx, -ny);
      this.events.push({ type: 'shipBump', a, b });
    }
  }

  /**
   * Multiplayer: fly here a ship that was flown elsewhere (a bot whose host left the race). It carries on from where it
   * was last drawn: lap and position came over the network; the gate it is due at next, and the last one it passed
   * (where a wreck respawns), are worked out from its progress.
   */
  adopt(sh: Ship) {
    if (!sh.remote) return;
    sh.remote = false;
    const L = this.track.length, gates = this.track.gates;
    sh.gateLap = Math.max(0, Math.floor(sh.progress / L));
    let i = gates.findIndex(g => g.s > sh.progress - sh.gateLap * L);
    if (i < 0) { i = 0; sh.gateLap++; }
    sh.nextGate = i;
    const pi = i > 0 ? i - 1 : gates.length - 1, plap = i > 0 ? sh.gateLap : sh.gateLap - 1;
    if (plap >= 0) { const g = gates[pi]; sh.lastGateProgress = plap * L + g.s; sh.lastGateX = g.cx; sh.lastGateY = g.cy; }
    sh.lapStart = this.time; sh.respawn = 0; sh.jammed = 0; sh.abilityT = 0; sh.vx = sh.vy = 0;
    sh.boost = Math.max(sh.boost, 0.3);
  }

  updateOrder() {
    this.order.sort((a, b) => {
      if (a.gone !== b.gone) return a.gone ? 1 : -1;
      if (a.finished && b.finished) return a.totalTime - b.totalTime;
      if (a.finished) return -1; if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  /** End the race for ships still flying: estimate their finish time from their current pace. */
  finishStragglers() {
    const L = this.track.length;
    for (const sh of this.ships) if (!sh.finished) {
      const remaining = this.laps * L - sh.progress;
      const pace = Math.max(120, sh.progress / Math.max(1, this.time));
      sh.finished = true; sh.finishTime = this.time + remaining / pace; this.finishedCount++;
    }
    this.updateOrder();
    this.phase = 'done';
  }
}

/** Gentle autopilot used for the player's ship after crossing the finish line. */
function autoPilot(tr: Track, sh: Ship): Controls {
  const [sx, sy] = steerToward(tr, sh, 0, 0, 0.9);
  return { steerX: sx, steerY: sy, throttle: 0.5, brake: 0, boost: false, perk: false, reserve: false };
}

/** How fast the track bending under a ship swings its nose (rad/s, yaw and pitch), after what the ship carries itself. */
export function curveDrift(tr: Track, sh: Ship): [number, number] {
  const F = FLIGHT, [kx, ky] = tr.curveAt(sh.progress);
  const keep = 1 - (sh.assist ? F.curveCarryAssist : F.curveCarry) * sh.steerMul, m = F.maxCurveDrift;
  const fwd = sh.v * Math.cos(sh.yaw) * Math.cos(sh.pitch);
  return [clamp(kx * keep, -m, m) * fwd, clamp(ky * keep, -m, m) * fwd];
}

/**
 * Stick input that flies a ship toward the point (tx, ty) of the cross-section under the free-flight model:
 * pick the nose angle that closes the gap in about `react` seconds, then steer the nose onto it.
 * `lead`: plan from where the ship will be that many seconds from now (a pilot whose inputs land late anticipates).
 * `gain`: how hard the nose angle is corrected on top of the hold input (lower is calmer with slow reactions).
 * Used by the AI pilots, the post-race autopilot and the test pilots.
 */
export function steerToward(tr: Track, sh: Ship, tx: number, ty: number, react = 0.5, lead = 0, gain = 2.5): [number, number] {
  const F = FLIGHT, v = Math.max(sh.v, 60);
  const px = sh.x + sh.latVx * lead, py = sh.y + sh.latVy * lead;
  const wx = (tx - px) / react - sh.vx, wy = (ty - py) / react - sh.vy;
  const yawT = Math.asin(clamp(wx / v, -0.82, 0.82)), pitchT = Math.asin(clamp(wy / v, -0.7, 0.7));
  const [dX, dY] = curveDrift(tr, sh);
  // stick that would hold the target angle against the nose settling back and the bend, plus a correction term
  const hold = (a: number, drift: number, turn: number) => (F.alignFree * a + drift) / (turn + (F.alignFree - F.alignHeld) * Math.abs(a));
  const sx = hold(yawT, dX, sh.turn) + (yawT - sh.yaw) * gain;
  const sy = hold(pitchT, dY, sh.turn * F.pitchRate) + (pitchT - sh.pitch) * gain;
  return [clamp(sx, -1, 1), clamp(sy, -1, 1)];
}
