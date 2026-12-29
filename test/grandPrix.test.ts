import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { TRACKS } from '../src/data/tracks';
import { ABILITY, OVERTAKE, Race, idleControls, type RaceEvent, type Ship } from '../src/game/race';
import { PART_LINES, noMarks, type PartCategory } from '../src/data/parts';
import { QUICK_RACERS, RACERS, racerById } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { rivalAt, rivalStatsAt } from '../src/game/difficulty';
import { defaultSave } from '../src/core/save';
import { NetClient } from '../src/net/client';
import { MpSession } from '../src/net/session';
import { RemoteShips } from '../src/net/remote';
import { FLAG, encodeState, type GpRow, type GpRules, type NetGp } from '../src/net/protocol';
import { movesText, nextTrack, scoringText, shuffled, standingsHtml } from '../src/ui/gpScreens';

/*
 * Online since 1.39.0: all six racers, bombs that hang in everyone's race, and the Grand Prix (five races, F1 points for places, credits
 * for flashy flying to spend on parts between them, all reset at the end). The rules run on the server (github.com/Lpierzina/SpaceWastersServer,
 * test/grandprix.test.mjs there).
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
  flash: { near: 100, chain: 200, pass: 200, blown: 500, wreck: 1000 }, flashMax: { near: 200, chain: 200, pass: 80, blown: 3, wreck: 20 }, flashiest: 2000 };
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
    expect(places).toContain('25-18-15-12-10-8-6-4 '); expect(flash).toContain('overtake ₡200'); expect(extra).toBe('Flashiest driver of a race +₡2,000 · podium +₡1,500 / ₡1,000 / ₡500');
    expect(movesText({ near: 3, chain: 2, pass: 1, blown: 2, wreck: 1 })).toBe('5 near misses · 1 overtake · 2 blow-ups · 1 rival wrecked');
    expect(movesText({ near: 0, chain: 0, pass: 0, blown: 0, wreck: 0 })).toBe('');
  });
});
