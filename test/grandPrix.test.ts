import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { TRACKS } from '../src/data/tracks';
import { ABILITY, OVERTAKE, Race, idleControls, type RaceEvent, type Ship } from '../src/game/race';
import { PART_LINES, noMarks, type PartCategory } from '../src/data/parts';
import { QUICK_RACERS, RACERS, racerById } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { rivalAt, rivalStatsAt } from '../src/game/difficulty';
import { GP_GRID, GP_RULES, cleanGpRun } from '../src/data/grandPrix';
import { RIVALS } from '../src/data/rivals';
import { defaultSave, deserialize, serialize } from '../src/core/save';
import { NetClient } from '../src/net/client';
import { MpSession } from '../src/net/session';
import { RemoteShips } from '../src/net/remote';
import { FLAG, encodeState, fullRules, type GpRow, type GpRules, type NetGp, type SentGpRules } from '../src/net/protocol';
import { SoloGp, nextTrack, shuffled } from '../src/game/grandPrix';
import { movesText, scoringText, standingsHtml } from '../src/ui/gpScreens';

/*
 * Online since 1.39.0: all six racers, bombs that hang in everyone's race, and the Grand Prix (five races, F1 points for places, credits
 * for flashy flying to spend on parts between them, all reset at the end). The rules run on the server (github.com/Lpierzina/SpaceWastersServer,
 * test/grandprix.test.mjs there). Against the AI (Quick Race, 1.40.0) the game runs the same ones itself.
 */
const track = new Track(TRACK01);
function netRace(...ids: string[]) {
  const race = new Race(track, 3); race.net = true;
  const ships = ids.map((id, i) => { const s = race.addShip(racerById(id), shipStats(racerById(id)), i === 0); s.remote = i > 0; return s; });
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls())); race.drainEvents();
  return { race, ships };
}
const park = (s: Ship, p: number, x = 0) => { s.progress = p; s.x = x; s.y = 0; s.v = 0; s.vx = s.vy = 0; s.nextGate = track.gates.findIndex(g => g.s > p); };

class FakeWs {
  readyState = 0; sent: { t: string; [k: string]: unknown }[] = [];
  onopen: ((e: Event) => void) | null = null; onclose: ((e: CloseEvent) => void) | null = null; onerror: ((e: Event) => void) | null = null; onmessage: ((e: MessageEvent) => void) | null = null;
  send(s: string) { this.sent.push(JSON.parse(s)); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.({} as Event); }
  recv(m: object) { this.onmessage?.({ data: JSON.stringify(m) } as MessageEvent); }
}
const prices = Object.fromEntries(PART_LINES.map(l => [l.category, l.tiers.map(t => t.price)])) as Record<PartCategory, number[]>;
const rules: GpRules = { races: 5, points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], prizes: [1500, 1000, 500], prices,
  flash: { near: 100, chain: 200, trick: 50, pass: 200, blown: 500, wreck: 1000 }, flashMax: { near: 200, chain: 200, trick: 200, pass: 80, blown: 3, wreck: 20 },
  stars: [3500, 1500, 500], lapPoints: 3, underdog: 1000 };
/** what a server from before 1.4.0 sends: one flashiest driver, and nothing for tricks, a fastest lap or the last in the standings */
const oldRules: SentGpRules = { races: 5, points: rules.points, prizes: rules.prizes, prices, flash: { near: 100, chain: 200, pass: 200, blown: 500, wreck: 1000 }, flashMax: { near: 200, chain: 200, pass: 80, blown: 3, wreck: 20 }, flashiest: 2000 };
async function session(welcome: object) {
  const ws = new FakeWs(), save = defaultSave(); save.net.name = 'Ana';
  const mp = new MpSession(() => save, new NetClient(() => ws));
  const p = mp.connect(); ws.open();
  ws.recv({ t: 'welcome', id: 'p1', name: 'Ana', v: 2, s: Date.now(), tracks: [], roomSize: 8, ...welcome });
  await p;
  return { ws, mp };
}
const row = (o: Partial<GpRow>): GpRow => ({ id: 'p1', name: 'Ana', racer: 'vex', slot: 0, points: 0, flash: 0, money: 0, marks: noMarks(), places: [], ...o });

describe('racers online', () => {
  it('everyone the server knows can be flown; one from before 1.39.0 has the four legends and no Grand Prix', async () => {
    const now = await session({ racers: QUICK_RACERS.map(r => r.id), gp: rules });
    expect(now.ws.sent[0]).toMatchObject({ t: 'hello', gp: true });
    expect(now.mp.racers.map(r => r.id)).toEqual(['vex', 'nyla', 'grokk', 'k7', 'bomber', 'junky']); expect(now.mp.rules?.races).toBe(5);
    const old = await session({ racers: RACERS.map(r => r.id) });
    expect(old.mp.racers).toEqual(RACERS); expect(old.mp.rules).toBeNull();
    now.mp.disconnect(); old.mp.disconnect();
  });

  it('a bomb dropped here says where it hangs, and one dropped elsewhere takes our ship, not its owner', () => {
    const mine = netRace('bomber', 'vex');
    park(mine.ships[0], 600, 3); expect(mine.race.useAbility(mine.ships[0])).toBe(true);
    const e = mine.race.drainEvents().find(x => x.type === 'ability');
    expect(e?.type === 'ability' && e.bomb).toMatchObject({ progress: 600 - ABILITY.bombDrop.behind, x: 3, owner: mine.ships[0] });
    // the same bomb in the race of whoever was close behind
    const { race, ships: [me, bomber] } = netRace('vex', 'bomber');
    park(me, 588, 3); park(bomber, 640); const hull = me.hull;
    race.dropBomb(bomber, 586, 3, 0); expect(race.bombs).toHaveLength(1);
    race.step(1 / 60, [idleControls(), idleControls()]);
    const boom = race.drainEvents().find(x => x.type === 'bomb');
    expect(boom?.type === 'bomb' && boom.victims).toEqual([me]); expect(boom?.type === 'bomb' && boom.bomb.owner).toBe(bomber);
    expect(me.hull).toBeLessThan(hull); expect(race.bombs).toHaveLength(0);
  });

  it('the surge after a bomb or a reserve bottle shows on other players\' screens', () => {
    for (const id of ['bomber', 'junky']) {
      const { race, ships: [me] } = netRace(id, 'vex'); park(me, 600); me.boost = 0.1;
      expect(encodeState(me).f & FLAG.surge).toBeFalsy(); expect(race.useAbility(me)).toBe(true);
      const d = encodeState(me); expect(d.f & FLAG.surge, id).toBeTruthy();
      const there = netRace('vex', id).ships[1], r = new RemoteShips(); r.push('p2', 1000, { id: 'p2', k: 1, ...d }); r.apply(there, 'p2', 1000);
      expect(there.abilityT, id).toBeGreaterThan(0);
    }
  });
});

describe('the Grand Prix', () => {
  it('the server\'s prices are the Garage\'s: the first two marks of every line, and the last', () => {
    // (the same numbers are checked in the server's test/grandprix.test.mjs)
    expect(PART_LINES.map(l => [l.tiers[0].price, l.tiers[1].price, l.tiers[9].price])).toEqual([[1400, 2400, 26900], [1200, 2100, 22900], [1100, 1800, 20200], [1300, 2200, 24200], [1700, 2900, 32300]]);
  });

  it('parts bought in it fly: on your ship, and on the bots at their level; without any, a ship is stock', () => {
    const vex = racerById('vex'), marks = { ...noMarks(), engine: 3, nanites: 1 };
    expect(shipStats({ ...vex, marks }).stats.speed).toBeCloseTo(vex.stats.speed + 1.2); expect(shipStats({ ...vex, marks }).regen).toBe(0.25);
    expect(shipStats({ ...vex, marks: noMarks() })).toEqual(shipStats(vex)); expect(shipStats({ ...vex, marks: undefined })).toEqual(shipStats(vex));
    const bot = rivalAt({ ...vex, marks }, 'easy'); expect(bot.marks).toEqual(marks);
    expect(rivalStatsAt(shipStats(bot), 'easy').maxSpeed).toBeGreaterThan(rivalStatsAt(shipStats(vex), 'easy').maxSpeed);
  });

  it('an older server\'s rules are filled in: it pays its one flashiest driver, and nothing it doesn\'t know of', async () => {
    const old = await session({ racers: [], gp: oldRules }), now = await session({ racers: [], gp: { ...rules, flashiest: 3500 } });
    expect(old.mp.rules).toEqual({ ...rules, flash: { ...rules.flash, trick: 0 }, flashMax: { ...rules.flashMax, trick: 0 }, stars: [2000], lapPoints: 0, underdog: 0 });
    expect(now.mp.rules).toEqual(rules);
    old.mp.disconnect(); now.mp.disconnect();
  });

  it('what the host sets up, and what you buy, goes to the server; your line in the standings comes back', async () => {
    const { ws, mp } = await session({ racers: QUICK_RACERS.map(r => r.id), gp: rules });
    mp.setFormat('gp'); mp.setGpTracks(['track01']); mp.buy('engine');
    expect(ws.sent.slice(-3)).toEqual([{ t: 'config', format: 'gp' }, { t: 'config', gpTracks: ['track01'] }, { t: 'buy', part: 'engine' }]);
    expect(mp.myRow).toBeNull();
    const gp: NetGp = { race: 1, races: 5, tracks: [], table: [row({ id: 'p2', points: 25 }), row({ points: 18, money: 5200 })] };
    ws.recv({ t: 'room', room: { code: 'ABCD', public: false, host: 'p1', phase: 'shop', track: 'track02', race: 1, players: [], format: 'gp', gp } });
    expect(mp.myRow).toMatchObject({ points: 18, money: 5200 });
    mp.disconnect();
  });

  it('tracks: a shuffle gives different ones; left and right go round the list', () => {
    for (let i = 0; i < 20; i++) { const t = shuffled(5); expect(new Set(t).size).toBe(5); expect(t.every(id => TRACKS.some(x => x.id === id))).toBe(true); }
    expect(nextTrack('track10', 1)).toBe('track01'); expect(nextTrack('track01', -1)).toBe('track10'); expect(nextTrack('track04', 1)).toBe('track05');
  });

  it('the standings show every race so far, and who has left; names can\'t carry markup', () => {
    const html = standingsHtml({ race: 2, races: 5, tracks: [], table: [row({ name: '<b>', points: 43, flash: 5000, places: [1, 2] }), row({ id: 'b1', name: 'Slag', bot: true, points: 15, places: [3, 0] }), row({ id: 'p3', name: 'Cy', gone: true, points: 40, places: [2] })] }, 'p1');
    expect(html).not.toContain('<b><b>'); expect(html).toContain('<em>43</em>'); expect(html).not.toContain('5000'); // (flash is money: no part of the standings)
    expect(html).toContain('&#60;b&#62;');
    const lines = html.split('</em></div>'); expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('class="me"'); expect(lines[0].match(/<u /g)).toHaveLength(5); expect(lines[0]).toContain('<u class="p1">1</u><u class="p2">2</u><u class="no">·</u>');
    expect(lines[1]).toContain('BOT'); expect(lines[1]).toContain('<u class="p3">3</u><u class="">–</u>');
    expect(lines[2]).toContain('LEFT'); expect(lines[2]).toContain('<span>–</span>');
  });
});

describe('flash: credits for near misses, overtakes, blowing up', () => {
  const only = (race: Race, type: RaceEvent['type']) => race.drainEvents().filter(e => e.type === type);
  /** two ships side by side in the lane, far enough apart not to touch, the race under way */
  function pair() {
    const r = netRace('vex', 'nyla'); r.race.countPasses = true; r.race.time = OVERTAKE.settle + 1;
    park(r.ships[0], 600, -20); park(r.ships[1], 600, 20); return r;
  }
  const put = (race: Race, a: Ship, d: number, b: Ship) => { a.progress = b.progress + d; a.v = b.v = 0; race.step(1 / 120, [idleControls(), idleControls()]); };

  it('a pass counts once per rival per lap, for the ships we fly', () => {
    const { race, ships: [me, rival] } = pair();
    put(race, me, -10, rival); put(race, me, 2, rival); expect(only(race, 'overtake')).toHaveLength(0); // alongside isn't past
    put(race, me, 10, rival); expect(only(race, 'overtake')).toMatchObject([{ ship: me, rival }]);
    put(race, me, -10, rival); put(race, me, 10, rival); expect(only(race, 'overtake')).toHaveLength(0); // to and fro on one lap: once
    me.lap = 1; put(race, me, -10, rival); put(race, me, 10, rival); expect(only(race, 'overtake')).toHaveLength(1);
    // being passed is for the other game to say
    put(race, me, -10, rival); expect(only(race, 'overtake')).toHaveLength(0);
  });

  it('nothing for passing a wreck, someone who is home, or in the scramble off the line; nothing is counted outside a Grand Prix', () => {
    for (const how of ['wrecked', 'home', 'start', 'off'] as const) {
      const { race, ships: [me, rival] } = pair();
      if (how === 'start') race.time = 1; if (how === 'off') race.countPasses = false;
      put(race, me, -10, rival);
      if (how === 'wrecked') rival.respawn = 2; if (how === 'home') rival.finished = true;
      put(race, me, 10, rival); expect(only(race, 'overtake'), how).toHaveLength(0);
    }
  });

  it('a wreck soon after a bomb is the bomber\'s doing; one much later is your own', () => {
    for (const wait of [0, 5]) {
      const { race, ships: [me, bomber] } = netRace('vex', 'bomber');
      park(me, 588, 3); park(bomber, 700); race.dropBomb(bomber, 586, 3, 0);
      race.step(1 / 60, [idleControls(), idleControls()]); race.drainEvents();
      race.time += wait; me.hull = 0; race.step(1 / 60, [idleControls(), idleControls()]);
      const e = only(race, 'destroyed')[0]; expect(e?.type === 'destroyed' && e.by).toBe(wait ? undefined : bomber);
    }
  });

  it('is explained in plain words', () => {
    const [places, flash, extra] = scoringText(rules);
    expect(places).toContain('25-18-15-12-10-8-6-4 · fastest lap +3 '); expect(flash).toContain('trick ₡50 · overtake ₡200');
    expect(extra).toBe('Flashiest drivers of a race +₡3,500 / ₡1,500 / ₡500 · podium +₡1,500 / ₡1,000 / ₡500 · last in the standings +₡1,000');
    const old = scoringText(fullRules(oldRules)); expect(old.join()).not.toMatch(/trick|lap|last in/); expect(old[2]).toBe('Flashiest driver of a race +₡2,000 · podium +₡1,500 / ₡1,000 / ₡500');
    expect(movesText({ near: 3, chain: 2, trick: 2, pass: 1, blown: 2, wreck: 1 })).toBe('5 near misses · 2 tricks · 1 overtake · 2 blow-ups · 1 rival wrecked');
    expect(movesText({ near: 0, chain: 0, trick: 0, pass: 0, blown: 0, wreck: 0 })).toBe('');
  });
});

describe('against the AI: Quick Race › Grand Prix', () => {
  /** repeatable "random" numbers */
  const dice = (n = 1) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const start = (me = 'junky') => { const gp = new SoloGp(undefined, dice()), log: string[] = []; gp.onSave = () => log.push('save'); gp.onRoom = () => log.push('room'); gp.onStart = () => log.push('start'); gp.begin(me); return { gp, log }; };
  /** fly a race: `me` home in `place`, everyone else in the order they stand in the run */
  const fly = (gp: SoloGp, place: number) => { gp.grid(); return () => { const ids = gp.run!.rows.map(r => r.id).filter(id => id !== gp.me); ids.splice(place - 1, 0, gp.me); return gp.finish(ids.map((id, i) => ({ id, time: 180 + i }))); }; };

  it('is flown by the server\'s rules', () => { expect(GP_RULES).toEqual(rules); });

  it('you, the other five racers and two pilots from the championship: the same eight in every race, from stock', () => {
    for (const me of QUICK_RACERS) {
      const { gp, log } = start(me.id), ids = gp.run!.rows.map(r => r.id);
      expect(ids[0]).toBe(me.id); expect(new Set(ids).size).toBe(GP_GRID); expect(log).toEqual(['save']);
      expect(ids.slice(1, 6).sort()).toEqual(QUICK_RACERS.map(r => r.id).filter(id => id !== me.id).sort());
      expect(ids.slice(6).every(id => RIVALS.some(r => r.id === id))).toBe(true);
      const grid = gp.grid(); expect(grid.map(r => r.id).sort()).toEqual([...ids].sort()); expect(grid.every(r => Object.values(r.marks!).every(n => n === 0))).toBe(true);
      expect(new Set(gp.run!.tracks).size).toBe(5);
    }
  });

  it('pays for the place and for the flying; the flashiest three get more, and the rivals spend theirs', () => {
    const { gp } = start(), done = fly(gp, 4), [, b, c] = gp.run!.rows.map(r => r.id);
    for (let i = 0; i < 3; i++) gp.move('junky', 'near'); gp.move('junky', 'trick'); gp.move('junky', 'trick'); gp.move('junky', 'pass'); gp.move('junky', 'wreck'); gp.move(b, 'pass'); gp.move(c, 'chain');
    const m = done(), me = m.results[3];
    expect(m.results.map(r => r.points)).toEqual([25, 18, 15, 12, 10, 8, 6, 4]); expect(m.results.map(r => r.prize)).toEqual([1500, 1000, 500, 0, 0, 0, 0, 0]);
    expect(me).toMatchObject({ id: 'junky', place: 4, flash: 300 + 100 + 200 + 1000 + 3500, star: 1, moves: { near: 3, trick: 2, pass: 1, wreck: 1 } });
    // (level on ₡200: the second award goes to whoever finished ahead, and nobody without any flash gets the third for nothing)
    expect(m.results.map(r => [r.star, r.flash])).toEqual([[2, 1700], [3, 700], [undefined, 0], [1, 5100], ...Array.from({ length: 4 }, () => [undefined, 0])]);
    expect(gp.myRow).toMatchObject({ points: 12, money: 5100, flash: 5100, places: [4] });
    expect(m.gp).toMatchObject({ race: 1, races: 5, final: false }); expect(m.gp!.table[0]).toMatchObject({ id: b, points: 25 });
    // 1,500 + 1,700: a mark or two, never into debt
    const rival = gp.run!.rows.find(r => r.id === b)!; expect(rival.money).toBeLessThan(1100); expect(Object.values(rival.marks).reduce((x, n) => x + n)).toBeGreaterThan(0);
    expect(gp.run!.rows.every(r => r.money >= 0)).toBe(true);
  });

  it('the fastest lap of the race is worth 3 points, wherever they finished; level, whoever finished ahead', () => {
    const lapped = (laps: (number | undefined)[]) => { const { gp } = start(); gp.grid(); const ids = gp.run!.rows.map(r => r.id); return gp.finish(ids.map((id, i) => ({ id, time: 180 + i, lap: laps[i] }))); };
    const m = lapped([41.5, 41.2, undefined, 40.9, 42, 40.9, 43, 44]);
    expect(m.results.map(r => r.points)).toEqual([25, 18, 15, 12 + 3, 10, 8, 6, 4]); expect(m.results.filter(r => r.fastest)).toMatchObject([{ place: 4, lap: 40.9 }]);
    expect(m.gp!.table.find(r => r.id === m.results[3].id)!.points).toBe(15);
    expect(lapped([]).results.some(r => r.fastest)).toBe(false);
  });

  it('the fewest points in the standings after a race, not the last place in it, bring the underdog bonus', () => {
    const { gp } = start(), dog = (m: ReturnType<SoloGp['finish']>) => m.results.filter(r => r.underdog).map(r => [r.id, r.underdog]);
    const last = gp.run!.rows[7].id; expect(dog(fly(gp, 1)())).toEqual([[last, 1000]]);
    // you come last, but still have more points than whoever was last the time before
    const before = gp.myRow!.money, ids = gp.run!.rows.map(r => r.id).filter(id => id !== last && id !== 'junky');
    gp.grid(); expect(dog(gp.finish([...ids, last, 'junky'].map((id, i) => ({ id, time: 180 + i }))))).toEqual([[last, 1000]]); expect(gp.myRow!.money).toBe(before);
    // and when it is you, it is credits to spend, not flash
    gp.myRow!.points = 0; const { money, flash } = gp.myRow!; expect(dog(fly(gp, 8)())).toEqual([['junky', 1000]]); expect(gp.myRow).toMatchObject({ money: money + 1000, flash });
  });

  it('you buy what you can pay for; it is on your ship in the next race, in any hull', () => {
    const { gp, log } = start(); fly(gp, 1)(); gp.myRow!.money = 1400; log.length = 0;
    gp.buy('nanites'); expect(gp.myRow!.marks.nanites).toBe(0); expect(log).toEqual([]);
    gp.buy('engine'); expect(gp.myRow).toMatchObject({ money: 0, marks: { engine: 1 } }); expect(log).toEqual(['save', 'room']);
    gp.setReady(false); gp.setReady(true); expect(log).toEqual(['save', 'room', 'start']);
    expect(gp.grid().find(r => r.id === 'junky')!.marks!.engine).toBe(1);
    const tugs = gp.grid('hauler'); expect(tugs.every(r => r.ship === 'hauler')).toBe(true); expect(tugs.find(r => r.id === 'junky')!.marks!.engine).toBe(1);
  });

  it('blowing up pays three times a race; flying a race again starts its flash from nothing', () => {
    const { gp } = start(); gp.grid();
    expect([1, 2, 3, 4].map(() => gp.move('junky', 'blown'))).toEqual([true, true, true, false]);
    gp.grid(); expect(gp.move('junky', 'blown')).toBe(true); expect(gp.run!.race).toBe(0); expect(gp.move('nobody', 'near')).toBe(false);
  });

  it('after the fifth race it is over: the standings for the podium, and nothing kept', () => {
    const { gp } = start(); let m!: ReturnType<SoloGp['finish']>; const tracks = [...gp.run!.tracks];
    for (const [i, place] of [1, 2, 1, 1, 3].entries()) { expect(gp.track).toBe(tracks[i]); m = fly(gp, place)(); expect(m.track).toBe(tracks[i]); expect(m.gp!.final).toBe(i === 4); }
    expect(m.gp!.table[0]).toMatchObject({ id: 'junky', points: 25 * 3 + 18 + 15, places: [1, 2, 1, 1, 3] });
    expect(gp.run).toBeNull(); expect(gp.me).toBe('junky'); expect(gp.myRow).toBeNull(); expect(gp.room.gp.table).toEqual([]);
  });

  it('level on points: more wins, then more second places, then the last race', () => {
    const { gp } = start(); fly(gp, 3)(); const [a, b, c] = gp.run!.rows; for (const r of gp.run!.rows) { r.points = 0; r.places = [8, 8]; }
    Object.assign(a, { points: 43, places: [2, 1] }); Object.assign(b, { points: 43, places: [1, 2] }); Object.assign(c, { points: 43, places: [3, 3] });
    expect(gp.room.gp.table.slice(0, 3).map(r => r.id)).toEqual([a.id, b.id, c.id]);
  });

  it('is in the save between races, and comes back as it was; a broken one is dropped', () => {
    const { gp } = start(); fly(gp, 2)(); gp.buy('engine');
    const save = defaultSave(); save.quickMode = 'gp'; save.grandPrix = { run: gp.run, flown: 3, won: 1 };
    const back = deserialize(serialize(save)); expect(back.grandPrix).toEqual({ run: gp.run, flown: 3, won: 1 }); expect(back.quickMode).toBe('gp');
    const next = new SoloGp(); next.load(back.grandPrix.run); expect(next.myRow).toEqual(gp.myRow); expect(next.track).toBe(gp.track);
    expect(defaultSave().grandPrix.run).toBeNull(); expect(deserialize('{"version":10}').grandPrix).toEqual({ run: null, flown: 0, won: 0 });
    const run = () => JSON.parse(JSON.stringify(gp.run)); expect(cleanGpRun(run())).toEqual(gp.run);
    const broken: ((r: any) => void)[] = [r => { r.tracks[0] = 'track99'; }, r => { r.tracks.pop(); }, r => { r.race = 5; }, r => { r.race = 2; }, r => { r.me = 'slag'; }, r => { r.rows[3].racer = 'nobody'; }, r => { r.rows[3] = r.rows[2]; }, r => { r.rows[0].marks.engine = 11; }, r => { r.rows[0].money = -5; }, r => { r.rows = []; }, r => { r.rows[1].places = 'x'; }];
    for (const [i, f] of broken.entries()) { const r = run(); f(r); expect(cleanGpRun(r), `broken ${i}`).toBeNull(); }
  });

  it('in the demo it goes round the demo\'s two tracks, never one twice running', () => {
    const two = ['track01', 'track02'];
    for (let i = 1; i < 20; i++) { const t = shuffled(5, dice(i), two); expect(t).toHaveLength(5); expect(t.every((id, k) => two.includes(id) && id !== t[k - 1])).toBe(true); }
    expect(nextTrack('track02', 1, two)).toBe('track01'); expect(new SoloGp(two).tracks.every(t => two.includes(t))).toBe(true);
  });
});
