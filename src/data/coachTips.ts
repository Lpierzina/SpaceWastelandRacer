import { ABILITY, DAREDEVIL, FLIGHT, GHOST_LINE, RING_RUSH, SALVAGE_SPEED, TRICK } from '../game/race';
import type { Track } from '../game/track';
import type { Trainer } from '../game/trainer';
import { shipStats } from '../game/stats';
import { COACH_COST, planAt, slower, wide, type CoachPlan, type Habit } from './coachPlans';
import type { RacerDef } from './racers';
import type { SectionKind } from './trackTypes';

/**
 * Time Trial training, in words: the flight plan before the start (what is worth doing on this track in this ship, most
 * first, with the time it saves) and the debrief after (where the time went). The numbers come from the coach's flights
 * (data/coachPlans.ts); the words from here.
 */
export interface Tip { id: Habit | 'route' | 'trouble' | 'ability0'; title: string; text: string; /** s over a race; 0 for advice nobody can put a number on */ saves: number }

/** what each pilot says over the plan, and over the debrief: beat the coach, close to it, a way off */
export const COACH_LINES: Record<string, { plan: string; beat: string; close: string; off: string }> = {
  vex: { plan: 'Feed her scrap and she flies. Here\'s how I\'d take this one.', beat: 'Well, look at that. You just out-flew my own notes. Write me some new ones.', close: 'That\'s nearly it. Pick one thing off the list and fix only that.', off: 'Everybody starts somewhere. I started in a ditch. Top of the list first.' },
  nyla: { plan: 'She\'s fast and thin as paper. Fly it clean and nobody gets near your time.', beat: 'Faster than my line. Don\'t let it go to your head. Let it go to your throttle.', close: 'Good hands. What\'s left is one or two habits, not talent.', off: 'Slow is smooth, smooth is fast. Fix the list one line at a time, then push.' },
  grokk: { plan: 'Small rocks? Grokk goes through. Save the dodging for the big ones.', beat: 'HA! You beat Grokk\'s time. Grokk is proud. Grokk is also timing again.', close: 'Good. Strong. A little more push and you have it.', off: 'Heavy ship. Turn early, turn once. Then go THROUGH.' },
  k7: { plan: 'Optimal plan computed. Deviation is permitted. It is not advised.', beat: 'Result exceeds projection. Updating projection. Well flown.', close: 'Deviation from plan: small. Correct the first item and repeat.', off: 'Deviation from plan: notable. This is normal. Repeat with one correction.' },
  bomber: { plan: 'Rocks don\'t bite. Get close enough to wink at \'em, that\'s where the speed is.', beat: 'Ho! Quicker than old Oggo! My eye\'s watering. Must be the dust.', close: 'You could smell my tailpipe from there. Closer to the rocks next time.', off: 'Old Oggo was slower than that once. A long once ago, mind. Start at the top of the list.' },
  junky: { plan: 'Rule one, boost. Rule two, see rule one. Rule three, rings are free boost!', beat: 'You BEAT it?! Gimme that. What\'s in your tank? Can I have some?', close: 'Ooh, so close! More rings, more bottles, more everything!', off: 'More boost! Less not-boost! Look at the list. The list knows!' },
};

/** how to fly the sections where ships get hurt the most */
const CRAFT: Partial<Record<SectionKind, string>> = {
  shards: 'Pick your gap early and fly it in one line. It\'s the late correction that finds the next rock.',
  tunnel: 'Line up before the mouth, then keep your hands still. There is no room to swing inside.',
  veil: 'You see half as far in there. Stay on the ring line and keep your turns small.',
  ionRail: 'It carries you faster than you can react. Be lined up before it starts.',
  reactor: 'Keep to the middle unless your hull can pay for the hot lane.',
  gunDeck: 'The guns fire on a beat. Watch one warm up, and cross just after it fires.',
  crossfire: 'The beams come on a beat. Look two ahead, and go through each just after it goes out.',
  crusher: 'The jaws keep a beat. Get there as they open, not as they close.',
  storm: 'Aim upwind of the ring: the wind carries you the rest of the way.',
  doors: 'The opening keeps turning. Aim for where it will be, and go through the wide outer half, not beside the hub.',
  tractor: 'Steer against the pull as soon as you feel it. At the wall it\'s too late.',
  fork: 'Be in your lane before the walls start. Their noses are the crash.',
  rings: 'Turn with the ring and go through its opening, or straight through the middle while the iris is open.',
  flare: 'Be behind a plate when the countdown ends. In its shade you lose nothing.',
  heart: 'The pistons and the pours keep a beat. Cross just after one, never just before.',
  formation: 'Choose one lane between the parked ships and stay in it to the end.',
  gallery: 'The red line is where the gun will fire. Let it lock, then move aside.',
  cathedral: 'Go round the columns on the side you are already on. Crossing over is what hits them.',
  choir: 'Ride the middle, and step out of the channel when the pulse counts down.',
  volley: 'Every gun fires on the same count. Fly straight while they lock, then move once.',
  gantry: 'Drop under the crane loads early. Under one you get boost; into one you get stopped.',
  weld: 'A beam sweeps back and forth. Pass behind it, where it has just been.',
  engines: 'The blue edge of a plasma lane carries you. The white core burns.',
  launch: 'Get there before the count ends. If you can\'t, stay low and in the middle.',
  wreckfield: 'These hulls don\'t move for anybody, not even a ram. Look past the first one before you turn.',
  defense: 'Turrets lock on, then fire along the line. Move after the lock. From lap 2 the ghost fire joins in.',
  well: 'Take the inside between pulses, and slide out before the next one.',
  firstShot: 'From lap 2 there is ghost fire on the way home. Keep looking well ahead.',
};
/** SHORT CUT: what the lanes are, by the kind of section that has them */
const LANES: Partial<Record<SectionKind, (name: string) => string>> = {
  reactor: n => `The inside lane of ${n} is nearly half as quick again. It eats your hull, so go in with plenty and don't touch anything.`,
  choir: n => `The middle of ${n} carries you 40% faster. Step out when the pulse counts down.`,
  well: n => `The inside of ${n} carries you 30% faster. Slide out before each pulse.`,
  engines: n => `In ${n}, the blue edge of each plasma lane carries you 22% faster. Keep out of the white core.`,
};

const pct = (x: number) => `${Math.round(x * 100)}%`, per = (n: number, laps: number) => Math.max(1, Math.round(n / laps));
const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);

/** what using the ability alone on the track comes to */
function abilityTip(r: RacerDef, p: CoachPlan, tr: Track, laps: number): { title: string; text: string } {
  const where = p.useAt.map(i => tr.sections[i]?.name).filter(Boolean), at = where.length ? ` Good places: ${list(where)}.` : '', n = `About ${p.uses} times in the race.`;
  switch (r.ability) {
    case 'phaseDash': return { title: 'DASH ON THE STRAIGHTS', text: `The ship hardly steers in a Phase Dash, so wait until the next ring is dead ahead, then go. ${n}${at}` };
    case 'ramCharge': return { title: 'KEEP THE RAM UP', text: `Fire Ram Charge again as soon as you have one. It takes you straight through debris, so you can hold your line. ${n}` };
    case 'bombDrop': return { title: 'BOMBS ARE FOR SPEED', text: `Nobody is behind you, but every bomb you drop still gives you 10% speed for 3 s. Never sit on one. ${n}` };
    case 'juiceUp': return { title: 'DRINK AT HALF A BAR', text: `A bottle fills half the bar and gives ${pct(ABILITY.juiceUp.topMul - 1)} more speed, wearing off over ${ABILITY.juiceUp.time} s. Open one as soon as the bar is under half, about ${per(p.uses, laps)} a lap, and do your spins while it lasts.` };
    case 'towHook': return { title: 'SWING ON THE ANCHORS', text: `There is nobody to hook in a Time Trial, but this track has anchors. Fire as soon as one is in range and it slings you past.${at}` };
    case 'empPulse': return { title: 'JAM THE GUNS', text: `There is nobody to jam in a Time Trial, but the guns here count. Fire it when one locks on to you.${at}` };
  }
}

/** the flight plan: what to do on this track in this ship, most worthwhile first */
export function flightPlan(tr: Track, r: RacerDef, p: CoachPlan): Tip[] {
  const w = p.worth, laps = tr.def.laps, st = shipStats(r), tips: Tip[] = [], add = (id: Tip['id'], title: string, text: string, saves: number) => { if (saves >= 0.5) tips.push({ id, title, text, saves }); };
  const wait = st.perk === 'ringRush' ? RING_RUSH.wait : FLIGHT.boostWait, daring = st.perk === 'daredevil', rush = FLIGHT.rush * (daring ? DAREDEVIL.rush : 1) + FLIGHT.rushHandling * st.stats.handling;
  for (const f of tr.forks) {
    const cost = p.forks[f.id] ?? [], i = cost.indexOf(0), rt = f.routes[i]; if (!rt) continue;
    const next = Math.min(...cost.filter((_, k) => k !== i)), second = f.routes[cost.indexOf(next)], worst = Math.max(...cost), last = f.routes[cost.indexOf(worst)];
    const than = worst - next > 0.5 && last !== second ? ` It beats ${second.name} by ${next.toFixed(1)} s and ${last.name} by ${worst.toFixed(1)} s.` : next >= 0.5 ? '' : ` ${second.name} is just as good, if you like it better.`;
    tips.push({ id: 'route', title: `${f.name.toUpperCase()}: TAKE ${/^the /i.test(rt.name) ? '' : 'THE '}${rt.name.toUpperCase()}`, text: `Line up for it before the walls start.${than}`, saves: worst });
  }
  add('patience', 'HOLD THE BOOST', `Start when the bar is over half, and hold it until it is empty. Then leave it alone: after ${wait} s it starts to refill by itself. Little taps never let it.`, w.patience ?? 0);
  add('pods', 'SALVAGE EARLY', `Each gold pod is ${pct(SALVAGE_SPEED.per)} more top speed until the end, up to ${SALVAGE_SPEED.max}. Aim for ${p.pods[0]} after lap 1${p.pods[1] > p.pods[0] ? ` and ${p.pods[1]} after lap 2` : ', and keep them'}. ${r.ability === 'empPulse' ? `A crash only costs you ${SALVAGE_SPEED.droneSpill}.` : 'A crash spills a good part of them.'}`, w.pods ?? 0);
  const near = p.nearAt >= 0 ? ` Best place: ${tr.sections[p.nearAt].name}.` : '';
  add('near', daring ? 'SHAVE THE ROCKS' : 'SKIM THE DEBRIS', `Pass close without touching for ${pct(rush)} more speed, for a second. ${daring ? 'In this ship it counts from further out. ' : ''}About ${per(p.near, laps)} a lap.${near}`, w.near ?? 0);
  if (wide(p)) add('near', 'GIVE THE ROCKS ROOM', `This hull is too thin to skim debris: the crashes cost more than the near misses give. Go wide, and take the ones that come by themselves.`, -w.near!);
  if (r.ability === 'juiceUp') add('spins', 'SPIN ON A FRESH BOTTLE', `Right after a near miss, tap your Reserves for a spin: ${pct(TRICK.speed)} more speed, and as much again as the bottle gives at that moment. About ${p.spins} in the race.`, w.spins ?? 0);
  else add('spins', 'SPIN ON A NEAR MISS', `Right after a near miss, tap your Reserves: a spin, ${pct(TRICK.speed)} more speed and some boost back. About ${p.spins} in the race.`, w.spins ?? 0);
  add('reserves', 'LEAVE NOTHING IN RESERVE', 'The Reserves never refill, so use them all. Whatever is left on the last straight, burn it there.', (w.reserves ?? 0) - Math.max(0, w.spins ?? 0) * 0.5);
  if ((w.ability ?? 0) >= 0.5) { const a = abilityTip(r, p, tr, laps); add('ability', a.title, a.text, w.ability!); }
  if (w.line !== undefined) add('line', 'RIDE THE GHOST LINE', `You are ${pct(GHOST_LINE.speed - 1)} faster while you are on the blue line. Leave it for debris and pods, and come straight back.`, w.line);
  if ((w.lanes ?? 0) >= 0.5) { const s = tr.sections.find(x => LANES[x.kind]); if (s) add('lanes', 'TAKE THE FAST LANE', LANES[s.kind]!(/^the /i.test(s.name) ? s.name : `the ${s.name}`), w.lanes!); }
  tips.sort((a, b) => b.saves - a.saves);
  const out = tips.slice(0, 5), t = p.trouble >= 0 ? tr.sections[p.trouble] : null;
  // a fork is always worth a line of its own, however little there is in it
  for (const f of tips.filter(x => x.id === 'route' && !out.includes(x))) { const k = out.map(x => x.id).lastIndexOf('reserves'); if (out.length < 6) out.push(f); else if (k >= 0) out.splice(k, 1, f); }
  if (t && CRAFT[t.kind]) out.push({ id: 'trouble', title: `WATCH OUT: ${t.name.toUpperCase()}`, text: CRAFT[t.kind]!, saves: 0 });
  if ((w.ability ?? 0) < 0.5 && (r.ability === 'towHook' || r.ability === 'empPulse')) out.push({ id: 'ability0', title: `FORGET THE ${r.abilityShort}`, text: `The ${r.abilityName} needs a rival to work on. Alone on this track it does nothing for your time.`, saves: 0 });
  return out;
}

/** one thing that cost time, and about how much (s over the race) */
export interface Lost { title: string; text: string; cost: number }
export interface Debrief { /** s behind the coach (ahead: below 0) */ gap: number; target: number; line: string; lost: Lost[]; good: string[]; rows: [string, string, string][] }

/** the debrief of a finished run */
export function debrief(t: Trainer, tr: Track, total: number): Debrief {
  const p = t.plan, w = p.worth, r = t.ship.racer, L = t.laps, laps = L.length || 1, sum = (f: (l: (typeof L)[number]) => number) => L.reduce((a, l) => a + f(l), 0), worth = (h: Habit) => Math.max(0, w[h] ?? 0);
  const target = planAt(p, laps, t.pace), gap = total - target, lost: Lost[] = [], good: string[] = [], short = (have: number, want: number) => (want > 0 ? Math.min(1, Math.max(0, 1 - have / want)) : 0);
  const put = (title: string, text: string, cost: number) => { if (cost >= 0.3) lost.push({ title, text, cost }); }, k = laps / 3;
  const missed = sum(l => l.missed), crashes = sum(l => l.crashes), scrapes = sum(l => l.hits) - crashes, near = sum(l => l.near), uses = sum(l => l.uses), spins = sum(l => l.spins), pods = L.map(l => l.pods), n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
  put(n(missed, 'MISSED RING'), 'Each one takes a fifth of your speed. Turn for the next ring as soon as you are through the last.', missed * COACH_COST.ring);
  put(crashes ? n(crashes, 'CRASH', 'CRASHES') : n(scrapes, 'SCRAPE'), crashes ? 'A crash costs speed, salvage and your nerve. A wider gap is always quicker than a wreck.' : 'Give debris a hand\'s width more. The near miss still counts.', crashes * COACH_COST.crash + scrapes * COACH_COST.knock);
  const podShare = short(pods.reduce((a, b) => a + b, 0), p.pods.slice(0, laps).reduce((a, b) => a + b, 0)); put('TOO LITTLE SALVAGE', `You had ${list(pods.map(String))} pods at the end of each lap. The coach has ${list(p.pods.slice(0, laps).map(String))}.`, worth('pods') * k * podShare);
  const tapped = worth('patience') * k * (t.boosts ? t.tapped / t.boosts : 0), on = t.flown ? t.boosted / t.flown : 0, power = t.ship.st.boostPower, idleBar = Math.max(0, p.boosted - on) * t.flown * power / (1 + power);
  if (tapped >= idleBar) put('BOOST LET GO EARLY', `${t.tapped} of your ${t.boosts} boosts stopped with a good deal left in the bar. Hold each one until it is empty.`, tapped);
  else put('BOOST MORE', `${t.boosts ? `Your boost was on for ${pct(on)} of the race` : 'You never boosted'}. The coach has it on for ${pct(p.boosted)}: whenever the bar is over half, empty it.`, idleBar);
  const idle = Math.max(0, p.uses * k - uses); if (worth('ability') >= 0.5) put(`${r.abilityName.toUpperCase()} LEFT UNUSED`, `You ${uses ? `used it ${n(uses, 'time')}` : 'never used it'}. There is room for about ${Math.round(p.uses * k)}.`, worth('ability') * k * short(uses, p.uses * k) * (idle >= 1 ? 1 : 0));
  put('MORE NEAR MISSES', `You had ${near}. The coach gets about ${Math.round(p.near * k)}, by passing debris a little closer.`, worth('near') * k * short(near, p.near * k));
  put('RESERVES LEFT OVER', `${t.ship.reserve > 0.99 ? 'You never touched them' : `${pct(t.ship.reserve)} of them never got used`}. They are worth nothing after the line.`, worth('reserves') * k * t.ship.reserve);
  if (worth('spins') > 0) put('FEW SPINS', `You ${spins ? `spun ${n(spins, 'time')}` : 'never did one'}. Tap your Reserves right after a near miss${r.ability === 'juiceUp' ? ', best on a fresh bottle' : ''}.`, worth('spins') * k * short(spins, p.spins * k) * (1 - t.ship.reserve * 0.5));
  if (w.line !== undefined && t.flown > 0) { const held = t.online / t.flown; put('OFF THE GHOST LINE', `You were on it ${pct(held)} of the time. Half is a good run.`, worth('line') * k * short(held, 0.5)); }
  for (const f of tr.forks) { const cost = p.forks[f.id] ?? [], best = f.routes[cost.indexOf(0)], other = L.filter(l => l.routes[f.id] !== undefined && cost[l.routes[f.id]] > 0); if (best && other.length) put(`${f.name.toUpperCase()}: WRONG WAY`, `Take ${best.name}. You went another way ${n(other.length, 'time')}.`, other.reduce((a, l) => a + cost[l.routes[f.id]] / 3, 0)); }
  // where on the lap it went
  const seg = Array.from({ length: p.perLap }, (_, i) => L.reduce((a, _l, l) => { const at = l * p.perLap + i, from = at ? t.marks[at - 1] : 0, mine = (t.marks[at] ?? NaN) - from, coach = planAt(p, l + (i + 1) / p.perLap, t.pace) - planAt(p, l + i / p.perLap, t.pace); return a + (Number.isFinite(mine) ? mine - coach : 0); }, 0));
  const worst = seg.indexOf(Math.max(...seg)), s = tr.sectionAt((worst + 0.5) / p.perLap * tr.length), s1 = s ?? tr.sections.find(x => x.s0 > (worst + 0.5) / p.perLap * tr.length);
  lost.sort((a, b) => b.cost - a.cost); const top = lost.slice(0, 3);
  if (seg[worst] >= 1 && gap > 0) top.push({ title: s ? `SLOWEST IN ${s.name.toUpperCase()}` : `SLOWEST ${s1 ? `BEFORE ${s1.name.toUpperCase()}` : 'ON THE WAY HOME'}`, text: `${s && CRAFT[s.kind] ? CRAFT[s.kind] : 'Look for the ring after the next one, and boost here if the bar allows it.'}`, cost: seg[worst] });
  if (!missed) good.push('every ring'); if (!crashes && !scrapes) good.push('not a scratch'); if (near >= p.near * k && p.near) good.push(`${near} near misses`); if (pods[laps - 1] >= SALVAGE_SPEED.max) good.push('a full load of salvage'); if (t.boosts > 2 && !t.tapped) good.push('every boost held to the end');
  const say = COACH_LINES[r.id] ?? COACH_LINES.vex, line = gap <= 0 ? say.beat : gap < target * 0.06 ? say.close : say.off;
  return { gap, target, line, lost: top, good, rows: [
    ['Salvage by lap', pods.join(' · '), p.pods.slice(0, laps).join(' · ')], ['Boost on', pct(on), pct(p.boosted)], ['Near misses', String(near), String(Math.round(p.near * k))], ['Spins', String(spins), String(Math.round(p.spins * k))],
    ...(worth('ability') >= 0.5 ? [[r.abilityName, String(uses), String(Math.round(p.uses * k))] as [string, string, string]] : []), ['Rings missed', String(missed), '0'], ['Knocks', String(crashes + scrapes), '0'],
  ] };
}
/** the coach's times at a race speed, for the plan's heading */
export const targets = (p: CoachPlan, pace: number) => ({ time: p.time * slower(pace), lap: p.lap * slower(pace) });
