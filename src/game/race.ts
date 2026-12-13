import type { RacerDef } from '../data/racers';
import { SALVAGE_VALUE } from '../data/missions';
import { Track, type Obstacle, type Pickup } from './track';
import type { ShipStats } from './stats';
import { clamp } from '../core/rng';

export interface Controls { steerX: number; steerY: number; throttle: number; brake: number; boost: boolean; perk: boolean }
export const idleControls = (): Controls => ({ steerX: 0, steerY: 0, throttle: 0, brake: 0, boost: false, perk: false });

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
  crashSpeedKeep: 0.72, crashKnock: 32,
  scrapeSpeedKeep: 0.94, scrapeKnock: 22, scrapeDamage: 0.3,
  /** passing this close (beyond contact distance) without touching counts as a near miss */
  nearMissMargin: 6, nearMissBoost: 0.07,
  /** steering: how fast lateral speed builds and settles (same top lateral speed, snappier response) */
  lateralAccelMul: 1.3, lateralDamping: 4.2,
  /** steering assist: look-ahead time and strength of the nudge away from debris about to be clipped */
  assistLookahead: 0.5, assistStrength: 0.6,
};
const RESPAWN_TIME = 3;
const GATE_PENALTY = 2;

export class Ship {
  readonly id: number;
  readonly racer: RacerDef;
  readonly st: ShipStats;
  readonly isPlayer: boolean;
  /** unwrapped distance travelled since the start line (negative on the grid) */
  progress: number;
  x = 0; y = 0; v = 0; vx = 0; vy = 0;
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
  penalty = 0;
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
  ghost = 0;
  private ghostLap = -1;
  drafting = false;
  /** AI: speed multiplier from skill and rubber-banding */
  aiSpeed = 1;
  private shortcutDist = 0;
  private inReactor = false;
  readonly collected = new Set<string>();
  readonly hitCooldown = new Map<number, number>();
  wallTime = 0;
  /** steering assist (player setting; AI flies without it) */
  assist = false;
  /** seconds of post-hit invulnerability left */
  grace = 0;
  nearMisses = 0;
  /** boost pads collected this race, hits taken on a Gun Deck (missions) */
  pads = 0; gunDeckHits = 0;
  /** hits taken in a Crossfire section (Track 03 mission) */
  crossfireHits = 0;
  readonly nearSeen = new Map<number, number>();

  constructor(id: number, racer: RacerDef, st: ShipStats, isPlayer: boolean, gridProgress: number, gridX: number) {
    this.id = id; this.racer = racer; this.st = st; this.isPlayer = isPlayer;
    this.progress = gridProgress; this.lastGateProgress = gridProgress; this.x = gridX; this.lastGateX = gridX;
    this.hull = st.maxHull; this.shield = st.shieldHits;
  }
  get hullFrac() { return this.hull / this.st.maxHull; }
  get totalTime() { return this.finishTime + this.penalty; }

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
  tryGhost(): boolean { if (this.ghostLap === this.lap) return false; this.ghostLap = this.lap; this.ghost = 5; return true; }
}

export type RaceEvent =
  | { type: 'hit'; ship: Ship; strength: number; smashed: boolean; obstacle: Obstacle; scrape?: boolean }
  | { type: 'shipBump'; a: Ship; b: Ship }
  | { type: 'wall'; ship: Ship }
  | { type: 'nearMiss'; ship: Ship; obstacle: Obstacle }
  | { type: 'gate'; ship: Ship; index: number }
  | { type: 'missGate'; ship: Ship; index: number }
  | { type: 'pickup'; ship: Ship; pickup: Pickup; value: number }
  | { type: 'lap'; ship: Ship; lap: number; time: number }
  | { type: 'finish'; ship: Ship; place: number }
  | { type: 'destroyed'; ship: Ship }
  | { type: 'respawned'; ship: Ship }
  | { type: 'shortcut'; ship: Ship }
  | { type: 'ghost'; ship: Ship }
  | { type: 'go' };

export type RacePhase = 'countdown' | 'racing' | 'done';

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
  private doneTimer = -1;

  constructor(track: Track, laps = track.def.laps) { this.track = track; this.laps = laps; }

  addShip(racer: RacerDef, st: ShipStats, isPlayer: boolean): Ship {
    const i = this.ships.length;
    const row = Math.floor(i / 2), col = i % 2;
    const s = new Ship(i, racer, st, isPlayer, -40 - row * 34, col ? 14 : -14);
    this.ships.push(s); this.order.push(s);
    return s;
  }

  drainEvents(): RaceEvent[] { const e = this.events; this.events = []; return e; }

  placeOf(ship: Ship): number { return this.order.indexOf(ship) + 1; }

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
    for (const sh of this.ships) {
      const c = sh.finished && sh.isPlayer ? autoPilot(sh) : controls[sh.id] ?? idleControls();
      if (sh.ghost > 0) sh.ghost -= dt;
      if (sh.grace > 0) sh.grace -= dt;
      if (sh.respawn > 0) {
        sh.respawn -= dt;
        if (sh.respawn <= 0) {
          sh.progress = sh.lastGateProgress; sh.x = sh.lastGateX; sh.y = sh.lastGateY; sh.vx = sh.vy = 0;
          sh.v = sh.st.maxSpeed * 0.35; sh.hull = sh.st.maxHull; sh.boost = Math.max(sh.boost, 0.3);
          this.events.push({ type: 'respawned', ship: sh });
        }
        continue;
      }
      if (c.perk && sh.st.perk === 'ghostLine' && sh.tryGhost()) this.events.push({ type: 'ghost', ship: sh });
      // boost
      sh.boosting = c.boost && sh.boost > 0.01 && c.throttle > 0.1;
      if (sh.boosting) sh.boost = Math.max(0, sh.boost - dt / sh.st.boostSeconds);
      else sh.boost = Math.min(1, sh.boost + dt * 0.025);
      // longitudinal
      const top = sh.st.maxSpeed * sh.aiSpeed * (sh.boosting ? 1 + sh.st.boostPower : 1);
      if (sh.v < top) sh.v += sh.st.accel * c.throttle * (sh.boosting ? 1.8 : 1) * (1 - 0.6 * sh.v / top) * dt;
      else sh.v -= (sh.v - top) * 1.2 * dt;
      sh.v -= sh.v * 0.12 * (1 - c.throttle) * dt + 160 * c.brake * dt;
      if (sh.v < 0) sh.v = 0;
      // lateral
      const lat = sh.st.lateral * FLIGHT.lateralAccelMul * (0.75 + 0.25 * Math.min(1, sh.v / 120));
      sh.vx += c.steerX * lat * dt; sh.vy += c.steerY * lat * dt;
      if (sh.assist) this.steerAssist(sh, lat, dt);
      const damp = Math.exp(-FLIGHT.lateralDamping * dt); sh.vx *= damp; sh.vy *= damp;
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      // tube wall
      const rr = Math.hypot(sh.x, sh.y), maxR = R - SHIP_RADIUS;
      if (rr > maxR) {
        const nx = sh.x / rr, ny = sh.y / rr; sh.x = nx * maxR; sh.y = ny * maxR;
        const vr = sh.vx * nx + sh.vy * ny; if (vr > 0) { sh.vx -= vr * nx * 1.4; sh.vy -= vr * ny * 1.4; }
        sh.v -= 30 * dt; sh.hull -= 3 * dt * sh.st.damageMult;
        if (this.time - sh.wallTime > 0.4) { sh.wallTime = this.time; this.events.push({ type: 'wall', ship: sh }); }
      }
      // forward motion (+ reactor shortcut bonus)
      let ds = sh.v * dt;
      const sec = tr.sectionAt(sh.progress);
      const inReactor = sec?.kind === 'reactor';
      let inLane = false;
      if (inReactor) {
        inLane = sh.x * tr.innerSign(sh.progress) > R * 0.42;
        if (inLane) { ds *= 1.45; sh.hull -= sh.st.reactorDrain * dt; }
      }
      if (sh.trackReactor(inReactor, inLane, sh.v * dt, sec ? sec.s1 - sec.s0 : 1)) this.events.push({ type: 'shortcut', ship: sh });
      sh.progress += ds;
      // gates
      while (!sh.finished) {
        const g = tr.gates[sh.nextGate];
        const gp = sh.gateLap * L + g.s;
        if (sh.progress < gp) break;
        if (Math.hypot(sh.x - g.cx, sh.y - g.cy) <= tr.def.gateRadius) {
          sh.boost = Math.min(1, sh.boost + 0.07); this.events.push({ type: 'gate', ship: sh, index: g.index });
        } else { sh.penalty += GATE_PENALTY; sh.missedGates++; this.events.push({ type: 'missGate', ship: sh, index: g.index }); }
        sh.lastGateProgress = gp; sh.lastGateX = g.cx; sh.lastGateY = g.cy;
        sh.nextGate++;
        if (sh.nextGate >= tr.gates.length) { sh.nextGate = 0; sh.gateLap++; }
      }
      // laps
      if (!sh.finished && sh.progress >= (sh.lap + 1) * L) {
        sh.lap++;
        const lt = this.time - sh.lapStart; sh.lapTimes.push(lt); sh.lapStart = this.time;
        this.events.push({ type: 'lap', ship: sh, lap: sh.lap, time: lt });
        if (sh.lap >= this.laps) {
          sh.finished = true; sh.finishTime = this.time; this.finishedCount++;
          this.updateOrder();
          this.events.push({ type: 'finish', ship: sh, place: this.placeOf(sh) });
        }
      }
      // debris
      this.collideDebris(sh);
      this.collectPickups(sh);
      // perks + nanites
      if (sh.st.regen > 0) sh.hull = Math.min(sh.st.maxHull, sh.hull + sh.st.regen * dt);
      sh.drafting = false;
      if (sh.st.perk === 'slipstream') for (const o of this.ships) {
        if (o === sh) continue; const d = o.progress - sh.progress;
        if (d > 8 && d < 150 && Math.hypot(o.x - sh.x, o.y - sh.y) < 20) { sh.drafting = true; sh.boost = Math.min(1, sh.boost + 0.14 * dt); break; }
      }
      if (sh.hull <= 0 && sh.respawn <= 0) { sh.hull = 0; sh.respawn = RESPAWN_TIME; sh.v = 0; this.events.push({ type: 'destroyed', ship: sh }); }
    }
    this.shipContacts();
    this.updateOrder();
    if (this.phase === 'racing') {
      const player = this.ships.find(s => s.isPlayer);
      if (this.finishedCount === this.ships.length) this.phase = 'done';
      else if (player?.finished) {
        if (this.doneTimer < 0) this.doneTimer = 12;
        this.doneTimer -= dt;
        if (this.doneTimer <= 0) this.finishStragglers();
      }
    }
  }

  /** contact distance between a ship and an obstacle */
  static reach(o: Obstacle) { return o.r * FLIGHT.obstacleHitScale + FLIGHT.shipHitRadius; }

  private collideDebris(sh: Ship) {
    const tr = this.track, near = tr.obstaclesNear(sh.progress, 14, this.near);
    const sw = tr.wrap(sh.progress);
    for (const o of near) {
      if (this.smashed.has(o.id) || !Track.solid(o, this.time)) continue;
      const key = o.group ?? o.id; // pieces of one shape (a cannon barrel) count once
      const until = sh.hitCooldown.get(key); if (until !== undefined && until > this.time) continue;
      const [ox, oy] = tr.obstaclePos(o, this.time);
      const dz = tr.delta(o.s, sw), dx = sh.x - ox, dy = sh.y - oy;
      const reach = Race.reach(o);
      const dl = Math.hypot(dx, dy);
      // near miss: the obstacle passes alongside, inside the margin, without contact
      if (Math.abs(dz) < 3 && dl >= reach && dl < reach + FLIGHT.nearMissMargin && !sh.nearSeen.has(key)) {
        sh.nearSeen.set(key, this.time); sh.nearMisses++;
        sh.boost = Math.min(1, sh.boost + FLIGHT.nearMissBoost);
        this.events.push({ type: 'nearMiss', ship: sh, obstacle: o });
      }
      if (dl * dl + dz * dz * 1.6 > reach * reach) continue;
      if (sh.grace > 0) continue;
      sh.hitCooldown.set(key, this.time + 1);
      sh.nearSeen.set(key, this.time); // a hit is never also a near miss
      const kind = tr.sectionAt(sh.progress)?.kind;
      if (kind === 'gunDeck') sh.gunDeckHits++;
      if (kind === 'crossfire') sh.crossfireHits++;
      const d = dl || 1;
      if (sh.st.perk === 'ramPlow' && o.small) {
        this.smashed.add(o.id); sh.v *= 0.96;
        this.events.push({ type: 'hit', ship: sh, strength: 0.3, smashed: true, obstacle: o });
        continue;
      }
      // glancing blow (contact off to the side) = scrape: small damage, keep most speed
      const scrape = dl > reach * FLIGHT.scrapeFraction;
      const strength = clamp(sh.v / 260, 0.2, 1.4) * (o.r / 7) * (scrape ? 0.4 : 1);
      let dmg = (6 + sh.v * 0.075) * sh.st.damageMult * (0.55 + o.r / 12) * (scrape ? FLIGHT.scrapeDamage : 1);
      if (sh.shield > 0 && !scrape) { sh.shield--; dmg = 0; }
      sh.hull -= dmg; sh.hits++;
      sh.v *= scrape ? FLIGHT.scrapeSpeedKeep : FLIGHT.crashSpeedKeep;
      const knock = scrape ? FLIGHT.scrapeKnock : FLIGHT.crashKnock;
      sh.vx += (dx / d) * knock; sh.vy += (dy / d) * knock;
      sh.grace = FLIGHT.graceSeconds;
      this.events.push({ type: 'hit', ship: sh, strength, smashed: false, obstacle: o, scrape });
    }
    // forget near-miss bookkeeping for obstacles well behind
    if (sh.nearSeen.size > 40) for (const [id, t] of sh.nearSeen) if (this.time - t > 3) sh.nearSeen.delete(id);
  }

  /** Steering assist: gently push the ship away from debris it is about to clip. Steering into a rock still hits it. */
  private steerAssist(sh: Ship, lat: number, dt: number) {
    const tr = this.track, look = Math.max(40, sh.v * FLIGHT.assistLookahead), sw = tr.wrap(sh.progress);
    let ax = 0, ay = 0;
    for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, this.near)) {
      if (this.smashed.has(o.id) || (sh.st.perk === 'ramPlow' && o.small)) continue;
      const ahead = tr.delta(sw, o.s); if (ahead <= 0) continue;
      const t = ahead / Math.max(sh.v, 60);
      if (!Track.solid(o, this.time + t)) continue;
      const [ox, oy] = tr.obstaclePos(o, this.time + t);
      const px = sh.x + sh.vx * t * 0.5, py = sh.y + sh.vy * t * 0.5; // where we are heading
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
      const r = p.kind === 'boostPad' ? 15 : p.kind === 'blackBox' ? 10 : reach;
      if (Math.hypot(sh.x - p.x, sh.y - p.y) > r || Math.abs(tr.delta(p.s, sw)) > 10) continue;
      if (p.kind === 'blackBox' && !sh.isPlayer) continue;
      sh.collected.add(key);
      let value = 0;
      if (p.kind === 'salvage') { value = Math.round(SALVAGE_VALUE * (sh.st.perk === 'salvageMagnet' ? 1.25 : 1)); sh.credits += value; sh.salvage++; }
      else if (p.kind === 'boostPad') { sh.pads++; sh.boost = Math.min(1, sh.boost + 0.3); sh.v = Math.min(sh.v + 70, sh.st.maxSpeed * 1.45); }
      else if (p.kind === 'blackBox') sh.blackBoxes.push(p.tag!);
      this.events.push({ type: 'pickup', ship: sh, pickup: p, value });
    }
  }

  private shipContacts() {
    const S = this.ships;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j]; if (a.respawn > 0 || b.respawn > 0) continue;
      const dz = b.progress - a.progress; if (Math.abs(dz) > 10) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 11 || d === 0) continue;
      const push = (11 - d) * 0.5, nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      a.vx -= nx * 25; a.vy -= ny * 25; b.vx += nx * 25; b.vy += ny * 25;
      if (a.racer.perk === 'ramPlow') b.v *= 0.92; if (b.racer.perk === 'ramPlow') a.v *= 0.92;
      this.events.push({ type: 'shipBump', a, b });
    }
  }

  updateOrder() {
    this.order.sort((a, b) => {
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
function autoPilot(sh: Ship): Controls {
  return { steerX: clamp(-sh.x * 0.04, -1, 1), steerY: clamp(-sh.y * 0.04, -1, 1), throttle: 0.5, brake: 0, boost: false, perk: false };
}
