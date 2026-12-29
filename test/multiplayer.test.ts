import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { Race, idleControls, type Controls } from '../src/game/race';
import { RACERS, type RacerDef } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { FLAG, DEFAULT_SERVER, INTERP_DELAY_MS, PROTOCOL_VERSION, cleanName, encodeState, normalizeServer, serverUrl, type NetState } from '../src/net/protocol';
import { RemoteShips, applyEmp } from '../src/net/remote';
import { NetClient } from '../src/net/client';
import { POLL_SPACING_MS, PollSocket, httpBase } from '../src/net/poll';
import { MpSession } from '../src/net/session';
import { AiPilot } from '../src/game/ai';
import { defaultSave, migrate } from '../src/core/save';

const track = new Track(TRACK01);
const racer = (id: string): RacerDef => RACERS.find(r => r.id === id)!;
const ctl = (o: Partial<Controls> = {}): Controls => ({ ...idleControls(), ...o });

/** an online race seen from one game: ship 0 is ours, the rest are other players' */
function netRace(...ids: string[]) {
  const race = new Race(track, 3); race.net = true;
  const ships = ids.map((id, i) => { const s = race.addShip(racer(id), shipStats(racer(id)), i === 0); s.remote = i > 0; return s; });
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls())); race.drainEvents();
  return { race, ships };
}
const state = (o: Partial<NetState> = {}): NetState => ({ id: 'p2', k: 1, p: 100, x: 0, y: 0, yw: 0, pt: 0, v: 200, l: 0, h: 1, f: 0, ...o });

describe('multiplayer protocol', () => {
  it('server addresses: page parameter, then the saved one, then the hosted server', () => {
    expect(serverUrl('', '')).toBe(DEFAULT_SERVER);
    expect(serverUrl('my.host', '')).toBe('wss://my.host');
    expect(serverUrl('my.host', '?server=ws://localhost:8080')).toBe('ws://localhost:8080');
    expect(normalizeServer('localhost:8080/')).toBe('ws://localhost:8080');
    expect(normalizeServer('https://a.b')).toBe('wss://a.b');
    expect(normalizeServer('http://a.b')).toBe('ws://a.b');
    expect(normalizeServer('  ')).toBe('');
  });

  it('names are cleaned the way the server cleans them', () => {
    expect(cleanName('  <Vex>  the   Great!! ')).toBe('Vex the Great');
    expect(cleanName('x'.repeat(30))).toHaveLength(16);
  });

  it('a ship state carries position, speed, hull and flags, rounded', () => {
    const { ships: [me] } = netRace('nyla');
    me.progress = 123.456; me.x = 1.234; me.v = 210.06; me.boosting = true; me.jammed = 1; me.hull = me.st.maxHull / 2;
    const d = encodeState(me);
    expect(d).toMatchObject({ p: 123.5, x: 1.2, v: 210.1, h: 0.5, l: 0 });
    expect(d.f & FLAG.boost).toBeTruthy();
    expect(d.f & FLAG.jammed).toBeTruthy();
    expect(d.f & FLAG.phasing).toBeFalsy();
  });

  it('saves without multiplayer settings get them; bad values are dropped', () => {
    expect(migrate({ ...defaultSave(), net: undefined }).net).toEqual(defaultSave().net);
    expect(migrate({ ...defaultSave(), net: { name: 42, racer: '', server: 'x'.repeat(500), races: -3, wins: 2.7, gps: 3, gpWins: 'x' } }).net)
      .toEqual({ name: '', racer: 'vex', server: 'x'.repeat(200), races: 0, wins: 2, gps: 3, gpWins: 0 });
  });
});

describe('remote ships', () => {
  it('are blended between the snapshots either side of the moment drawn', () => {
    const { ships: [, other] } = netRace('vex', 'grokk');
    const r = new RemoteShips();
    r.push('p2', 1000, state({ p: 100, x: 0 }));
    r.push('p2', 1050, state({ p: 110, x: 10, k: 2 }));
    r.apply(other, 'p2', 1025);
    expect(other.progress).toBeCloseTo(105);
    expect(other.x).toBeCloseTo(5);
  });

  it('carry on along their heading briefly past the newest snapshot, then hold', () => {
    const { ships: [, other] } = netRace('vex', 'grokk');
    const r = new RemoteShips();
    r.push('p2', 1000, state({ p: 100, v: 200 }));
    r.apply(other, 'p2', 1100);
    expect(other.progress).toBeCloseTo(120);
    r.apply(other, 'p2', 5000);
    expect(other.progress).toBeCloseTo(150); // a quarter of a second at most
  });

  it('a respawn jumps back instead of sweeping backwards along the track', () => {
    const { ships: [, other] } = netRace('vex', 'grokk');
    const r = new RemoteShips();
    r.push('p2', 1000, state({ p: 900 }));
    r.push('p2', 1050, state({ p: 600, f: FLAG.wrecked, k: 2 }));
    r.apply(other, 'p2', 1010); expect(other.progress).toBe(900);
    r.apply(other, 'p2', 1040); expect(other.progress).toBe(600);
    expect(other.respawn).toBeGreaterThan(0);
  });

  it('drop out-of-order snapshots', () => {
    const { ships: [, other] } = netRace('vex', 'grokk');
    const r = new RemoteShips();
    r.push('p2', 1050, state({ p: 110 }));
    r.push('p2', 1000, state({ p: 50 }));
    r.apply(other, 'p2', 1000);
    expect(other.progress).toBe(110);
  });

  it('flags show as boosting, phasing (the ability lit) and wrecked', () => {
    const { ships: [, other] } = netRace('vex', 'nyla');
    const r = new RemoteShips();
    r.push('p2', 1000, state({ f: FLAG.boost | FLAG.phasing }));
    r.apply(other, 'p2', 1000);
    expect(other.boosting).toBe(true);
    expect(other.phasing).toBe(true);
    expect(other.respawn).toBe(0);
  });
});

describe('an online race', () => {
  it('other players\' ships get no physics here: they stay where their snapshots put them', () => {
    const { race, ships: [me, other] } = netRace('vex', 'grokk');
    other.progress = 500; other.v = 300;
    for (let i = 0; i < 60; i++) race.step(1 / 60, [ctl({ throttle: 1 }), ctl({ throttle: 1 })]);
    expect(other.progress).toBe(500);
    expect(me.progress).toBeGreaterThan(-40);
  });

  it('does not end itself: the server calls it', () => {
    const { race, ships: [me, other] } = netRace('vex', 'grokk');
    me.finished = true; me.finishTime = 60; other.finished = true; other.finishTime = 61;
    for (let i = 0; i < 60 * 15; i++) race.step(1 / 60, [ctl(), ctl()]);
    expect(race.phase).toBe('racing');
  });

  it('a player who left drops to the back and cannot be targeted', () => {
    const { race, ships: [me, other] } = netRace('vex', 'grokk');
    park(me, 100); park(other, 200);
    other.gone = true; other.respawn = 1e9;
    race.updateOrder();
    expect(race.order[0]).toBe(me);
    expect(race.useAbility(me)).toBe(false); // the Tow Hook finds no one
  });

  it('an EMP fired here jams the other players\' ships in range (their games are told), and one from them jams ours', () => {
    const { race, ships: [me, other] } = netRace('k7', 'vex');
    park(me, 100); park(other, 150);
    race.useAbility(me);
    const e = race.drainEvents().find(x => x.type === 'ability');
    expect(e && e.type === 'ability' && e.victims).toContain(other);
    me.boost = 1;
    expect(applyEmp(me)).toBe(true);
    expect(me.jammed).toBeGreaterThan(0);
    expect(me.boost).toBeLessThan(1);
    // straight after, neither of us can be jammed again; the guard on another player's ship counts down here too
    expect(applyEmp(me)).toBe(false);
    expect(other.jamGuard).toBeGreaterThan(0);
    const guard = other.jamGuard; race.step(1 / 60, [ctl(), ctl()]);
    expect(other.jamGuard).toBeLessThan(guard);
  });

  it('an EMP does nothing to a ship out of phase', () => {
    const { ships: [me] } = netRace('nyla');
    me.abilityT = 1;
    expect(applyEmp(me)).toBe(false);
  });

  it('bumps between two other players\' ships are left to their own games', () => {
    const { race, ships: [, a, b] } = netRace('vex', 'grokk', 'k7');
    park(a, 300, 0); park(b, 300, 4);
    race.step(1 / 60, [ctl(), ctl(), ctl()]);
    expect([a.x, b.x, a.y, b.y]).toEqual([0, 4, 0, 0]);
  });
});

describe('bots online', () => {
  it('fly without the rubber band (there is no one player to keep close to)', () => {
    const { race, ships: [me] } = netRace('vex');
    const bot = race.addShip(racer('grokk'), shipStats(racer('grokk')), false);
    park(me, 3000); park(bot, 100);
    const banded = new AiPilot(bot, 1); banded.update(race, 1 / 60);
    const withBand = bot.aiSpeed;
    const online = new AiPilot(bot, 1); online.band = false; online.update(race, 1 / 60);
    expect(withBand - bot.aiSpeed).toBeCloseTo(0.06, 5);
  });

  it('a bot taken over from a host who left works out the gate it is due at, and the last one it passed', () => {
    const L = track.length, g = track.gates;
    const { race } = netRace('vex', 'grokk');
    const bot = race.ships[1];
    // on the grid: nothing passed yet, the respawn point stays the grid slot
    bot.progress = -40; bot.remote = true; race.adopt(bot);
    expect([bot.remote, bot.nextGate, bot.gateLap, bot.lastGateProgress]).toEqual([false, 0, 0, -40]);
    // lap 2, just past gate 3
    bot.remote = true; bot.progress = L + g[3].s + 5; race.adopt(bot);
    expect([bot.nextGate, bot.gateLap, bot.lastGateProgress, bot.lastGateX, bot.lastGateY]).toEqual([4, 1, L + g[3].s, g[3].cx, g[3].cy]);
    // past the lap's last gate: due at the first gate of the next lap
    bot.remote = true; bot.progress = L + g[g.length - 1].s + 1; race.adopt(bot);
    expect([bot.nextGate, bot.gateLap, bot.lastGateProgress]).toEqual([0, 2, L + g[g.length - 1].s]);
    // short of lap 2's first gate: the last gate passed was lap 1's last
    bot.remote = true; bot.progress = L + g[0].s - 1; race.adopt(bot);
    expect([bot.nextGate, bot.gateLap, bot.lastGateProgress]).toEqual([0, 1, g[g.length - 1].s]);
  });

  it('a bot drawn from the host\'s snapshots, then taken over mid-race, keeps its laps and gates and finishes', () => {
    // the host's game flies the bot; ours draws it, then takes it over on lap 2
    const host = new Race(track, 3); host.net = true;
    const hp = host.addShip(racer('vex'), shipStats(racer('vex')), true);
    const hb = host.addShip(racer('nyla'), shipStats(racer('nyla')), false);
    const hostPilot = new AiPilot(hb, 5); hostPilot.band = false;
    const { race, ships: [, bot] } = netRace('vex', 'nyla');
    host.countdown = 0.01;
    const remote = new RemoteShips(), dt = 1 / 60;
    let steps = 0;
    while (hb.progress < track.length * 1.4 && steps < 60 * 300) {
      host.step(dt, [idleControls(), hostPilot.update(host, dt)]); host.drainEvents();
      remote.push('b1', host.time * 1000, { id: 'b1', k: steps, ...encodeState(hb) });
      remote.apply(bot, 'b1', host.time * 1000);
      race.step(dt, [idleControls(), idleControls()]); race.drainEvents();
      steps++;
    }
    expect(bot.lap).toBe(1);
    expect(hp.progress).toBeLessThan(0); // the host's own ship sat on the grid
    race.adopt(bot);
    const ours = new AiPilot(bot, 9); ours.band = false;
    const missedBefore = bot.missedGates;
    steps = 0;
    while (!bot.finished && steps < 60 * 400) {
      race.step(dt, [idleControls(), ours.update(race, dt)]); race.drainEvents();
      steps++;
    }
    expect(bot.finished).toBe(true);
    expect(bot.lap).toBe(3);
    expect(bot.lapTimes).toHaveLength(2); // laps 2 and 3, flown here
    expect(bot.missedGates - missedBefore).toBeLessThanOrEqual(2);
  });
});

function park(sh: { progress: number; x: number; y: number; v: number; resetHeading(): void }, progress: number, x = 0, y = 0) {
  sh.progress = progress; sh.x = x; sh.y = y; sh.v = 0; sh.resetHeading();
}

/** a stand-in WebSocket: records what is sent, and the test plays the server */
class FakeWs {
  readyState = 0; sent: Record<string, unknown>[] = [];
  onopen: ((e: Event) => void) | null = null; onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null; onmessage: ((e: MessageEvent) => void) | null = null;
  send(s: string) { this.sent.push(JSON.parse(s)); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.({} as Event); }
  recv(m: object) { this.onmessage?.({ data: JSON.stringify(m) } as MessageEvent); }
  drop(reason = '') { this.readyState = 3; this.onclose?.({ reason } as CloseEvent); }
}

describe('the connection', () => {
  it('says hello, takes the welcome, and keeps the clock from the quickest ping', async () => {
    let t = 10_000; const ws = new FakeWs();
    const c = new NetClient(() => ws, () => t);
    const p = c.connect('ws://x', 'Ana', 'nyla');
    ws.open();
    expect(ws.sent[0]).toEqual({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ana', racer: 'nyla', gp: true });
    ws.recv({ t: 'welcome', id: 'p7', name: 'Ana', v: 1, s: 50_000, tracks: [], racers: [], roomSize: 8 });
    await p;
    expect(c.id).toBe('p7');
    // a slow ping (lopsided) then a quick one: the quick one sets the offset
    t = 11_000; c.onPong(10_600, 51_000); // rtt 400
    t = 12_000; c.onPong(11_980, 51_990); // rtt 20: server was 51990 at local 11990
    expect(c.rtt).toBe(20);
    expect(c.offset).toBe(40_000);
    expect(c.serverNow()).toBe(52_000);
    c.close();
  });

  it('a version mismatch or a dropped socket before the welcome rejects with a message for players', async () => {
    const ws = new FakeWs(); const c = new NetClient(() => ws);
    const p = c.connect('ws://x', 'Ana', 'vex');
    ws.open(); ws.recv({ t: 'error', code: 'version', msg: 'Reload the page to update.' });
    await expect(p).rejects.toThrow('Reload the page');
    const ws2 = new FakeWs(); const c2 = new NetClient(() => ws2, undefined, null);
    const p2 = c2.connect('ws://x', 'Ana', 'vex');
    ws2.drop();
    await expect(p2).rejects.toThrow('Could not reach');
  });

  it('a connection lost after the welcome is reported; closing it ourselves is not', async () => {
    const ws = new FakeWs(); const c = new NetClient(() => ws);
    const p = c.connect('ws://x', 'Ana', 'vex'); ws.open();
    ws.recv({ t: 'welcome', id: 'p1', name: 'Ana', v: 1, s: Date.now(), tracks: [], racers: [], roomSize: 8 });
    await p;
    let lost = '';
    c.onClosed = r => { lost = r; };
    ws.drop();
    expect(lost).toMatch(/Lost the connection/);
  });

  it('the session routes rooms, race messages and errors', async () => {
    const ws = new FakeWs(); const save = defaultSave(); save.net.name = 'Bo';
    const mp = new MpSession(() => save, new NetClient(() => ws));
    const p = mp.connect(); ws.open();
    ws.recv({ t: 'welcome', id: 'p2', name: 'Bo', v: 1, s: Date.now(), tracks: [], racers: [], roomSize: 8 });
    await p;
    const seen: string[] = [];
    mp.onRoom = () => seen.push('room'); mp.onStart = () => seen.push('start'); mp.onRaceMsg = m => seen.push(m.t);
    mp.onResults = () => seen.push('results'); mp.onError = (_m, code) => seen.push('error:' + code);
    const room = { code: 'ABCD', public: false, host: 'p2', phase: 'lobby', track: 'track01', race: 0, players: [{ id: 'p2', name: 'Bo', racer: 'vex', slot: 0, ready: false }] };
    ws.recv({ t: 'room', room });
    expect(mp.isHost).toBe(true);
    ws.recv({ t: 'start', race: 1, track: 'track01', startAt: 0, s: 0, grid: ['p2'], room });
    ws.recv({ t: 'states', s: 0, race: 1, p: [] });
    ws.recv({ t: 'results', race: 1, track: 'track01', results: [] });
    ws.recv({ t: 'error', code: 'host', msg: 'x' });
    expect(seen).toEqual(['room', 'start', 'states', 'results', 'error:host']);
    mp.setReady(true); mp.setTrack('track02'); mp.join('wxyz');
    expect(ws.sent.slice(-3)).toEqual([{ t: 'set', ready: true }, { t: 'config', track: 'track02' }, { t: 'join', code: 'wxyz' }]);
    mp.setBots(3); mp.setBotLevel('hard');
    expect(ws.sent.slice(-2)).toEqual([{ t: 'config', bots: 3 }, { t: 'config', botLevel: 'hard' }]);
    mp.disconnect();
  });
});

/** a stand-in for the server's POST /poll, with the same rules: acks, resends, sends handled once */
function fakePollServer() {
  const sess = { sid: 's1', queue: [] as { n: number; m: string }[], n: 0, inN: 0, got: [] as Record<string, unknown>[], closed: null as null | { code: number; reason: string } };
  let held: ((r: object) => void) | null = null;
  let heldLose: (() => void) | null = null;
  let failNext = 0, loseReply = false, refuse = 0;
  const reply = () => ({ in: sess.queue.slice(), ...(sess.closed ? { closed: sess.closed } : {}) });
  const push = (m: object) => {
    sess.queue.push({ n: ++sess.n, m: JSON.stringify(m) });
    if (held) { const h = held, lose = heldLose!; held = null; heldLose = null; if (loseReply) { loseReply = false; lose(); } else h(reply()); }
  };
  const calls: Record<string, unknown>[] = [];
  const fetcher = async (_url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    calls.push(b);
    if (failNext > 0) { failNext--; throw new Error('network'); }
    if (refuse > 0) { refuse--; return { ok: false, status: 429, json: async () => ({}) } as Response; }
    const respond = (body: object) => ({ ok: true, status: 200, json: async () => body }) as Response;
    if (!b.sid) return respond({ sid: sess.sid, in: [] });
    if (b.bye) return respond({});
    for (const o of b.out ?? []) {
      if (o.n <= sess.inN) continue;
      sess.inN = o.n;
      const m = JSON.parse(o.m); sess.got.push(m);
      if (m.t === 'hello') push({ t: 'welcome', id: 'p9', name: m.name, v: 1, s: 1000, tracks: [], racers: [], roomSize: 8 });
    }
    if (b.ack === undefined) return respond({});
    sess.queue = sess.queue.filter(q => q.n > b.ack);
    if (sess.queue.length || sess.closed) return respond(reply());
    return new Promise<Response>((res, rej) => { held = r => res(respond(r)); heldLose = () => rej(new Error('lost')); });
  };
  return { sess, fetcher, push, calls, refuse: (k: number) => { refuse = k; }, loseNextReply: () => { loseReply = true; }, failOnce: (k = 1) => { failNext = k; }, close: (code: number, reason: string) => { sess.closed = { code, reason }; if (held) { const h = held; held = null; h(reply()); } } };
}

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

describe('HTTP polling', () => {
  beforeEach(() => NetClient.resetTransportMemory());

  it('turns a ws:// address into the HTTP endpoint', () => {
    expect(httpBase('wss://spacewastersserver.shadw.app/')).toBe('https://spacewastersserver.shadw.app');
    expect(httpBase('ws://localhost:8080')).toBe('http://localhost:8080');
  });

  it('opens a session, says hello, gets the welcome, and leaves', async () => {
    const srv = fakePollServer();
    const sock = new PollSocket('wss://srv/', srv.fetcher, () => tick(), undefined, 5);
    const got: string[] = [];
    let opened = false;
    sock.onopen = () => { opened = true; sock.send(JSON.stringify({ t: 'hello', v: 1, name: 'Po', racer: 'vex' })); };
    sock.onmessage = e => got.push(JSON.parse(String(e.data)).t);
    await tick(40);
    expect(opened).toBe(true);
    expect(got).toEqual(['welcome']);
    srv.push({ t: 'room' }); await tick(5);
    expect(got).toEqual(['welcome', 'room']);
    // each receive acks what came before
    const polls = srv.calls.filter(c => c.ack !== undefined);
    expect(polls.at(-1)!.ack).toBe(2);
    let closed: CloseEvent | null = null;
    sock.onclose = e => { closed = e; };
    sock.close();
    expect(closed!.code).toBe(1000);
    await tick(5);
    expect(srv.calls.at(-1)).toEqual({ sid: 's1', bye: true });
  });

  it('only the newest unsent position goes; a failed send is retried and handled once', async () => {
    const srv = fakePollServer();
    const sock = new PollSocket('ws://srv', srv.fetcher, () => tick(), undefined, 5);
    await tick(20); // open, with a receive held (nothing to hear)
    srv.failOnce();
    sock.send('{"t":"state","k":1}');
    sock.send('{"t":"state","k":2}');
    sock.send('{"t":"finish","time":90}');
    sock.send('{"t":"state","k":3}');
    await tick(80);
    expect(srv.sess.got).toEqual([{ t: 'finish', time: 90 }, { t: 'state', k: 3 }]);
    sock.close();
  });

  it('messages ride along with the receive requests, which stay inside a request budget', async () => {
    const srv = fakePollServer();
    const sock = new PollSocket('ws://srv', srv.fetcher, ms => tick(ms), undefined, 40);
    const got: number[] = [];
    sock.onmessage = e => got.push(JSON.parse(String(e.data)).i);
    await tick(10);
    // a race: the server has news every 5 ms, the game sends its position every 10 ms
    let i = 0, k = 0;
    const news = setInterval(() => srv.push({ t: 'states', i: ++i }), 5);
    const pos = setInterval(() => sock.send(JSON.stringify({ t: 'state', k: ++k })), 10);
    const before = srv.calls.length;
    await tick(600);
    clearInterval(news); clearInterval(pos);
    await tick(100);
    const requests = srv.calls.length - before;
    expect(requests).toBeLessThanOrEqual(Math.ceil(700 / 40) + 2);
    expect(requests).toBeGreaterThan(5);
    // nothing lost or reordered on the way in; the latest positions got out
    expect(got).toEqual(Array.from({ length: i }, (_, j) => j + 1));
    const states = srv.sess.got.filter(m => m.t === 'state').map(m => m.k as number);
    expect(states.length).toBeGreaterThan(5);
    expect(states).toEqual([...states].sort((a, b) => a - b));
    sock.close();
  });

  it('rides out a run of refusals (a host rate limit) instead of dropping the connection', async () => {
    const srv = fakePollServer();
    const sock = new PollSocket('ws://srv', srv.fetcher, () => tick(), undefined, 5);
    const got: string[] = [];
    let closed = false;
    sock.onmessage = e => got.push(JSON.parse(String(e.data)).t);
    sock.onclose = () => { closed = true; };
    await tick(10);
    srv.refuse(8);
    srv.push({ t: 'a' }); // answers the held receive; the next eight requests are refused
    await tick(10);
    srv.push({ t: 'b' });
    await tick(80);
    expect(closed).toBe(false);
    expect(got).toEqual(['a', 'b']);
    sock.close();
  });

  it('a lost receive is polled again with the old ack, so nothing is missed', async () => {
    const srv = fakePollServer();
    const sock = new PollSocket('ws://srv', srv.fetcher, () => tick(), undefined, 5);
    const got: string[] = [];
    sock.onmessage = e => got.push(JSON.parse(String(e.data)).t);
    await tick(5);
    srv.push({ t: 'a' }); await tick(5);
    srv.loseNextReply(); srv.push({ t: 'b' }); await tick(40);
    expect(got).toEqual(['a', 'b']);
    const polls = srv.calls.filter(c => c.ack !== undefined).map(c => c.ack);
    expect(polls.slice(-2)).toEqual([1, 2]); // after the lost reply it asked again from ack 1
    sock.close();
  });

  it('the server closing the session closes the socket with its reason', async () => {
    const srv = fakePollServer();
    const sock = new PollSocket('ws://srv', srv.fetcher, () => tick(), undefined, 5);
    let reason = '';
    sock.onclose = e => { reason = e.reason; };
    await tick(5);
    srv.close(1008, 'too many messages'); await tick(5);
    expect(reason).toBe('too many messages');
    expect(sock.readyState).toBe(3);
  });

  it('cannot reach the server at all: an error, then closed', async () => {
    const srv = fakePollServer(); srv.failOnce();
    const sock = new PollSocket('ws://srv', srv.fetcher, () => tick(), undefined, 5);
    let err = false, closed = false;
    sock.onerror = () => { err = true; }; sock.onclose = () => { closed = true; };
    await tick(5);
    expect(err && closed).toBe(true);
  });
});

describe('falling back from WebSockets to polling', () => {
  beforeEach(() => NetClient.resetTransportMemory());

  it('a WebSocket that fails switches to polling, and later connections start there', async () => {
    const opened: string[] = [];
    let ws!: FakeWs, poll!: FakeWs;
    const c = new NetClient(() => { opened.push('ws'); return (ws = new FakeWs()); }, undefined, () => { opened.push('poll'); return (poll = new FakeWs()); });
    const p = c.connect('wss://x', 'Ana', 'vex');
    ws.onerror?.({} as Event); ws.drop();
    expect(opened).toEqual(['ws', 'poll']);
    poll.open();
    expect(poll.sent[0]).toMatchObject({ t: 'hello' });
    poll.recv({ t: 'welcome', id: 'p1', name: 'Ana', v: 1, s: Date.now(), tracks: [], racers: [], roomSize: 8 });
    await p;
    expect(c.transport).toBe('poll');
    expect(c.interpDelay).toBeGreaterThanOrEqual(2 * POLL_SPACING_MS);
    c.close();
    // the next connection skips the WebSocket
    const p2 = c.connect('wss://x', 'Ana', 'vex');
    expect(opened).toEqual(['ws', 'poll', 'poll']);
    poll.open(); poll.recv({ t: 'welcome', id: 'p2', name: 'Ana', v: 1, s: Date.now(), tracks: [], racers: [], roomSize: 8 });
    await p2;
    c.close();
  });

  it('a WebSocket that never opens gives way to polling after a few seconds', async () => {
    vi.useFakeTimers();
    try {
      const opened: string[] = [];
      const c = new NetClient(() => { opened.push('ws'); return new FakeWs(); }, undefined, () => { opened.push('poll'); return new FakeWs(); });
      void c.connect('wss://x', 'Ana', 'vex').catch(() => {});
      vi.advanceTimersByTime(3900);
      expect(opened).toEqual(['ws']);
      vi.advanceTimersByTime(200);
      expect(opened).toEqual(['ws', 'poll']);
      c.close();
    } finally { vi.useRealTimers(); }
  });

  it('over WebSockets the usual short delay is kept', async () => {
    const ws = new FakeWs(); const c = new NetClient(() => ws, undefined, null);
    const p = c.connect('ws://x', 'Ana', 'vex'); ws.open();
    ws.recv({ t: 'welcome', id: 'p1', name: 'Ana', v: 1, s: Date.now(), tracks: [], racers: [], roomSize: 8 });
    await p;
    expect(c.transport).toBe('ws');
    expect(c.interpDelay).toBe(INTERP_DELAY_MS);
    c.close();
  });
});
