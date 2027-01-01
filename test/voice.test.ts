import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Voice, micTrouble, thrifty, type VoiceHost, type VoiceSettings, type VoiceSignal } from '../src/net/voice';
import type { NetRoom } from '../src/net/protocol';
import { defaultSave, migrate } from '../src/core/save';

// Voice chat without a browser: connections that "connect" when each side has the other's description and a candidate,
// microphones that are only tracks with a switch, and a server that does what the real one does (spacewastersserver rooms.mjs).

class Track { enabled = true; stopped = false; onended: (() => void) | null = null; constructor(readonly id = 'mic') {} stop() { this.stopped = true; } }
type PC = FakePC; const pcs: PC[] = [];
let blocked = false; // no way through between the two
class FakePC {
  connectionState = 'new'; signalingState = 'stable'; localDescription: { type: string; sdp: string } | null = null; remote: string | null = null; got: string[] = []; closed = false;
  onicecandidate: ((e: unknown) => void) | null = null; ontrack: ((e: unknown) => void) | null = null; onconnectionstatechange: (() => void) | null = null;
  out: unknown = null; readonly name = `pc${pcs.length}`; direction = '';
  private sender = { replaceTrack: async (t: unknown) => { this.out = t; }, getParameters: () => ({ encodings: [{}] as { maxBitrate?: number }[] }), setParameters: async (q: { encodings: { maxBitrate?: number }[] }) => { this.rate = q.encodings[0].maxBitrate ?? 0; } };
  rate = 0; level = 0;
  constructor(readonly config: RTCConfiguration) { pcs.push(this); }
  addTransceiver(t: unknown, o: { direction: string }) { this.out = t === 'audio' ? null : t; this.direction = o.direction; return { sender: this.sender }; }
  getTransceivers() { return [{ sender: this.sender, direction: 'recvonly' }]; }
  async createOffer() { return { type: 'offer', sdp: `${this.name}\r\na=fmtp:111 minptime=10;useinbandfec=1\r\n` }; }
  async createAnswer() { return { type: 'answer', sdp: `${this.name}\r\n` }; }
  async setLocalDescription(d: { type: string; sdp: string }) {
    this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable';
    for (let i = 0; i < 3; i++) this.onicecandidate?.({ candidate: { candidate: `${this.name}/${i}`, toJSON: () => ({ candidate: `${this.name}/${i}` }) } });
    this.onicecandidate?.({ candidate: null });
  }
  async setRemoteDescription(d: { sdp: string }) {
    if (this.closed) throw new Error('closed');
    this.remote = d.sdp.split('\r\n')[0]; this.signalingState = 'stable';
    this.ontrack?.({ track: new Track('from ' + this.remote), receiver: { getSynchronizationSources: () => this.level ? [{ audioLevel: this.level, timestamp: performance.now() }] : [] } });
  }
  async addIceCandidate(c: { candidate: string }) {
    if (!this.remote) throw new Error('too early');
    this.got.push(c.candidate);
    const other = pcs.find(p => p.name === this.remote)!;
    if (!blocked && other.remote === this.name && other.got.length) for (const p of [this, other]) p.to('connected');
  }
  to(s: string) { if (this.closed || this.connectionState === s) return; this.connectionState = s; this.onconnectionstatechange?.(); }
  close() { this.closed = true; this.connectionState = 'closed'; }
}

/** a room on a server: who is in the chat, and messages passed on between them */
class Hub {
  games = new Map<string, Game>(); private n = 1; isPublic = false; sent = 0;
  seats = new Map<string, { voice: number; mic: boolean }>();
  room(): NetRoom {
    return { code: 'ABCD', public: this.isPublic, host: 'p1', track: 'nebula', phase: 'lobby', players: [...this.seats].map(([id, s], slot) => ({ id, name: id, racer: 'vex', slot, ready: false, ...(s.voice ? { voice: s.voice, mic: s.mic } : {}) })) } as unknown as NetRoom;
  }
  tell() { const r = this.room(); for (const g of this.games.values()) if (this.seats.has(g.me)) g.voice.onRoom(structuredClone(r)); }
  from(me: string, m: { to?: string; n?: number; d?: VoiceSignal; on?: boolean; mic?: boolean }) {
    this.sent++;
    const s = this.seats.get(me); if (!s) return;
    if (m.to) { const o = this.seats.get(m.to); if (s.voice && o?.voice && o.voice === m.n) { const d = JSON.parse(JSON.stringify(m.d)); void Promise.resolve().then(() => this.games.get(m.to!)?.voice.onSignal(me, s.voice, d)); } return; }
    if (typeof m.mic === 'boolean') s.mic = m.mic;
    if (m.on && !s.voice) s.voice = this.n++; else if (m.on === false) s.voice = 0;
    this.tell();
  }
  add(me: string, mic?: () => Promise<MediaStream>) { const g = new Game(this, me, mic); this.games.set(me, g); this.seats.set(me, { voice: 0, mic: true }); this.tell(); return g; }
  remove(me: string) { this.seats.delete(me); this.games.get(me)?.voice.onRoom(null); this.tell(); }
}
class Game {
  settings: VoiceSettings = { mode: 'open', mic: '', duck: true };
  tracks: Track[] = []; asked: string[] = []; playing = new Map<string, number>(); micLevel = 0;
  readonly voice: Voice;
  constructor(hub: Hub, readonly me: string, mic?: () => Promise<MediaStream>) {
    const host: VoiceHost = {
      connect: c => new FakePC(c) as unknown as RTCPeerConnection,
      microphone: async id => { this.asked.push(id); if (mic) return mic(); const t = new Track(id || 'mic'); this.tracks.push(t); return { getTracks: () => [t], getAudioTracks: () => [t] } as unknown as MediaStream; },
      play: t => { const id = (t as unknown as Track).id; this.playing.set(id, 1); return { volume: v => { this.playing.set(id, v); }, stop: () => { this.playing.delete(id); } }; },
      meter: () => ({ level: () => this.micLevel, stop: () => {} }),
    };
    this.voice = new Voice({ me, ice: [{ urls: 'stun:x' }], send: m => hub.from(me, m as never) }, () => this.settings, host, () => Date.now());
  }
  get mic() { return this.tracks.at(-1)!; }
  links() { return this.voice.friends.map(f => `${f.id}:${f.link}`).sort(); }
}
const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers(); pcs.length = 0; blocked = false;
  vi.stubGlobal('RTCPeerConnection', FakePC); vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => {} } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('voice chat', () => {
  it('opens no microphone and no connection until you join, and lets go of both when you leave', async () => {
    const hub = new Hub(), a = hub.add('p1'), b = hub.add('p2');
    await later(5000);
    expect([a.asked, b.asked, pcs.length, hub.sent]).toEqual([[], [], 0, 0]);
    expect(await a.voice.join()).toBe('');
    await later(2000);
    expect([a.voice.state, a.mic.enabled, pcs.length]).toEqual(['on', true, 0]); // (nobody to talk to yet)
    await b.voice.join(); await later(2000);
    expect([a.links(), b.links()]).toEqual([['p2:on'], ['p1:on']]);
    expect(pcs.length).toBe(2); expect(pcs[0].config.iceServers).toEqual([{ urls: 'stun:x' }]);
    expect(pcs.map(p => (p.out as Track).id)).toEqual(['mic', 'mic']); expect(pcs[0].out).toBe(a.mic);
    expect(pcs[0].rate).toBeLessThan(32000);
    a.voice.leave(); await later(100);
    expect([a.mic.stopped, a.voice.state, a.links(), b.links(), b.playing.size, b.mic.stopped]).toEqual([true, 'off', [], [], 0, false]);
    expect(pcs.every(p => p.closed)).toBe(true);
  });

  it('a full room: everyone hears everyone, whatever order they came in, and one leaving the room breaks nothing else', async () => {
    const hub = new Hub(), games = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p10'].map(id => hub.add(id));
    for (const g of [5, 1, 7, 0, 3, 2, 6, 4].map(i => games[i])) { await g.voice.join(); await later(50); }
    await later(4000);
    for (const g of games) expect(g.links()).toEqual(games.filter(o => o !== g).map(o => `${o.me}:on`).sort());
    expect(pcs.length).toBe(56); // two ends each: no pair connected twice
    hub.remove('p3'); await later(1000);
    expect(games[2].voice.state).toBe('off'); expect(games[2].mic.stopped).toBe(true);
    for (const g of games) if (g !== games[2]) expect(g.links()).toEqual(games.filter(o => o !== g && o !== games[2]).map(o => `${o.me}:on`).sort());
  });

  it('a broken connection is made again, whichever side notices; one that can\'t be made says so and keeps trying', async () => {
    const hub = new Hub(), a = hub.add('p1'), b = hub.add('p2');
    await a.voice.join(); await b.voice.join(); await later(1000);
    pcs[1].to('failed'); await later(5000); // (p2, who doesn't make the offers)
    expect([a.links(), b.links(), pcs.length]).toEqual([['p2:on'], ['p1:on'], 4]);
    pcs[2].to('failed'); pcs[3].to('failed'); await later(5000);
    expect([a.links(), b.links()]).toEqual([['p2:on'], ['p1:on']]);
    expect(pcs.filter(p => !p.closed).length).toBe(2);
    blocked = true; for (const p of pcs) if (!p.closed) p.to('failed');
    await later(40000);
    expect([a.links(), b.links()]).toEqual([['p2:blocked'], ['p1:blocked']]);
    const sent = hub.sent; await later(60000); expect(hub.sent - sent).toBeLessThan(40);
    blocked = false; await later(60000);
    expect([a.links(), b.links()]).toEqual([['p2:on'], ['p1:on']]);
  });

  it('mute and hold to talk switch the microphone itself, and the others are told when it is off', async () => {
    const hub = new Hub(), a = hub.add('p1'), b = hub.add('p2');
    await a.voice.join(); await b.voice.join(); await later(1000);
    a.voice.talkKey(true); a.voice.talkKey(true); a.voice.talkKey(false); // one press
    expect([a.voice.muted, a.mic.enabled, hub.seats.get('p1')!.mic]).toEqual([true, false, false]);
    a.voice.talkKey(true); a.voice.talkKey(false);
    expect([a.voice.muted, a.mic.enabled, hub.seats.get('p1')!.mic]).toEqual([false, true, true]);
    a.settings.mode = 'hold'; await a.voice.changed();
    expect([a.mic.enabled, hub.seats.get('p1')!.mic]).toEqual([false, true]); // (there, if they press it)
    a.voice.talkKey(true); expect(a.mic.enabled).toBe(true);
    a.voice.hide(true); expect(a.mic.enabled).toBe(false); a.voice.hide(false); expect(a.mic.enabled).toBe(true);
    a.voice.talkKey(false); expect(a.mic.enabled).toBe(false);
    // another microphone: everyone gets the new one, and it is as closed as the old one was
    a.settings.mic = 'usb'; await a.voice.changed(true);
    expect([a.tracks.length, a.tracks[0].stopped, a.mic.id, a.mic.enabled, pcs[0].out]).toEqual([2, true, 'usb', false, a.mic]);
  });

  it('without a microphone you still hear the others', async () => {
    const hub = new Hub(), a = hub.add('p1', async () => { throw Object.assign(new Error(), { name: 'NotAllowedError' }); }), b = hub.add('p2');
    expect(await a.voice.join()).toMatch(/not allowed/); await b.voice.join(); await later(1000);
    expect([a.voice.listening, a.links(), b.links(), pcs[0].out, a.playing.size, hub.seats.get('p1')!.mic]).toEqual([true, ['p2:on'], ['p1:on'], null, 1, false]);
    a.voice.talkKey(true); a.voice.talkKey(false); expect(a.voice.muted).toBe(false);
    for (const name of ['NotFoundError', 'NotReadableError', 'Other']) expect(micTrouble({ name })).toMatch(/hear the others/);
  });

  it('says who is talking, and how loud you play them', async () => {
    const hub = new Hub(), a = hub.add('p1'), b = hub.add('p2');
    await a.voice.join(); await b.voice.join(); await later(1000);
    a.voice.update(); expect(a.voice.heard).toBe(false);
    pcs[0].level = 0.3; a.voice.update(); expect(a.voice.friends[0]).toMatchObject({ talking: true, level: 0.3, volume: 1 }); expect(a.voice.heard).toBe(true);
    pcs[0].level = 0; await later(200); a.voice.update(); expect(a.voice.heard).toBe(true); // (between two words)
    await later(400); a.voice.update(); expect(a.voice.heard).toBe(false);
    a.voice.setVolume('p2', 0); pcs[0].level = 0.3; a.voice.update();
    expect([a.voice.heard, [...a.playing.values()]]).toEqual([false, [0]]);
    // ... and it holds when they come back
    b.voice.leave(); await later(50); await b.voice.join(); await later(1000);
    expect([...a.playing.values()]).toEqual([0]);
    b.micLevel = 0.2; b.voice.update(); expect(b.voice.talking).toBe(true);
    b.voice.mute(true); b.voice.update(); expect([b.voice.talking, b.voice.level]).toEqual([false, 0]);
  });

  it('is never there in a quick match, and a question answered too late opens nothing', async () => {
    const hub = new Hub(); hub.isPublic = true; const q = hub.add('p1');
    expect(q.voice.offered).toBe(false); await q.voice.join(); expect([q.voice.state, q.asked]).toEqual(['off', []]);
    const h2 = new Hub(), t = new Track(); let yes = () => {};
    const a = h2.add('p1', () => new Promise(r => { yes = () => r({ getTracks: () => [t], getAudioTracks: () => [t] } as unknown as MediaStream); }));
    const asked = a.voice.join(); expect(a.voice.state).toBe('asking');
    h2.remove('p1'); yes(); await asked; await later(100);
    expect([a.voice.state, t.stopped, h2.sent]).toEqual(['off', true, 0]);
  });

  it('asks for silence to cost nothing, once', () => {
    const line = 'a=fmtp:111 minptime=10;useinbandfec=1';
    expect(thrifty(`v=0\r\n${line}\r\na=x\r\n`)).toBe(`v=0\r\n${line};usedtx=1\r\na=x\r\n`);
    expect(thrifty(thrifty(line))).toBe(`${line};usedtx=1`);
  });

  it('its settings are saved, and broken ones made safe', () => {
    expect(defaultSave().settings).toMatchObject({ voiceMode: 'open', voiceMic: '', voiceDuck: true });
    expect(migrate({ version: 8, settings: { voiceMode: 'loud', voiceMic: 7, voiceDuck: 'x' } }).settings).toMatchObject({ voiceMode: 'open', voiceMic: '', voiceDuck: true });
    expect(migrate({ version: 8, settings: { voiceMode: 'hold', voiceMic: 'usb', voiceDuck: false } }).settings).toMatchObject({ voiceMode: 'hold', voiceMic: 'usb', voiceDuck: false });
  });
});
