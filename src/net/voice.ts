import type { NetRoom } from './protocol';

/**
 * Voice chat in a private room: players talk to each other over their headsets, if they choose to. Every two games in it
 * have a connection of their own (WebRTC, encrypted), so the sound never passes through our server, which only carries
 * the few messages two games need to find each other. Nothing here runs, and no microphone is asked for, until the
 * player joins; leaving the chat or the room lets go of the microphone.
 */

/** what one game tells another: `c` says which attempt at connecting it is about (a new one replaces the last) */
export interface VoiceSignal { c: number; sdp?: { type: 'offer' | 'answer'; sdp: string }; ice?: RTCIceCandidateInit[]; again?: boolean }
export type VoiceLink = 'connecting' | 'on' | 'blocked';
/** `open`: the microphone is on until you mute it; `hold`: only while the talk key is down */
export type VoiceMode = 'open' | 'hold';
export interface VoiceSettings { mode: VoiceMode;
  /** the microphone to use, as the browser knows it ('' = the system's own choice) */
  mic: string;
  /** turn the game down while a friend talks */
  duck: boolean }
/** a friend in the chat: `level` 0..1, how loud they are now */
export interface VoiceFriend { id: string; link: VoiceLink; level: number; talking: boolean; volume: number }

/** where the sound comes from and goes to: the browser's, or a test's */
export interface VoiceHost {
  connect(config: RTCConfiguration): RTCPeerConnection;
  /** the microphone, by id ('' = the default one) */
  microphone(id: string): Promise<MediaStream>;
  /** plays a friend's sound; returns how to set its volume and how to stop it */
  play(track: MediaStreamTrack): { volume(v: number): void; stop(): void };
  /** how loud a microphone is, 0..1 */
  meter(stream: MediaStream): { level(): number; stop(): void };
}

interface Peer {
  id: string; n: number; link: VoiceLink; pc: RTCPeerConnection | null; c: number; tries: number;
  sender: RTCRtpSender | null; receiver: RTCRtpReceiver | null; out: { volume(v: number): void; stop(): void } | null;
  /** candidates of ours not sent yet, and of theirs that came before their offer or answer */
  mine: RTCIceCandidateInit[]; theirs: RTCIceCandidateInit[]; ready: boolean;
  timer?: ReturnType<typeof setTimeout>; flush?: ReturnType<typeof setTimeout>;
  level: number; heard: number;
}

/** candidates are collected this long before they're sent, together: a message each would use up the server's allowance */
const FLUSH_MS = 300;
/** a try that isn't connected by now won't be */
const TRY_MS = 12000;
/** how long until the next one, after each that failed */
const AGAIN_MS = [1000, 3000, 8000, 20000];
/** louder than this is talking, for this long after */
const TALK = 0.02, TALK_MS = 450;

/** speech needs little: half the browser's usual, and next to nothing while nobody speaks */
const BITRATE = 28000;
export const thrifty = (sdp: string) => sdp.replace(/^(a=fmtp:\d+ (?=[^\r\n]*useinbandfec=1)(?![^\r\n]*usedtx)[^\r\n]*)/gm, '$1;usedtx=1');

/** why there's no microphone, for the player */
export function micTrouble(e: unknown): string {
  switch ((e as { name?: string })?.name) {
    case 'NotAllowedError': case 'SecurityError': return 'The microphone is not allowed. You can hear the others; to talk, allow it in your system or browser settings and join again.';
    case 'NotFoundError': case 'OverconstrainedError': return 'No microphone found. You can hear the others; to talk, plug in a headset and join again.';
    case 'NotReadableError': case 'AbortError': return 'Something else is using the microphone. You can hear the others; to talk, free it and join again.';
    default: return 'The microphone could not be opened. You can hear the others.';
  }
}

export class Voice {
  /** `asking`: waiting for the player to allow the microphone */
  state: 'off' | 'asking' | 'on' = 'off';
  /** no microphone: you hear the others, they don't hear you */
  listening = false;
  /** you switched your microphone off (when it isn't on a talk key) */
  muted = false;
  /** your own level, and whether the others hear you now */
  level = 0; talking = false;
  /** the chat changed: who is in it, a connection, your microphone */
  onChange: () => void = () => {};
  private peers = new Map<string, Peer>();
  /** how loud each friend is played, 0..1 (by their id in this room) */
  private volumes = new Map<string, number>();
  private mic: MediaStream | null = null; private meter: { level(): number; stop(): void } | null = null;
  private held = false; private away = false; private myHeard = -1e9;
  private room: NetRoom | null = null; private serial = 0; private asked = 0;

  constructor(
    private net: { me: string; ice: RTCIceServer[] | null; send(m: object): void },
    private settings: () => VoiceSettings,
    private host: VoiceHost = browserHost,
    private now: () => number = () => performance.now(),
  ) {}

  /** whether the room you're in can have a voice chat: private, on a server that knows it, in a browser that can */
  get offered() { return !!this.net.ice && !!this.room && !this.room.public && canTalk(); }
  get active() { return this.state !== 'off'; }
  get friends(): VoiceFriend[] {
    return [...this.peers.values()].map(p => ({ id: p.id, link: p.link, level: p.level, talking: p.link === 'on' && this.now() - p.heard < TALK_MS, volume: this.volumes.get(p.id) ?? 1 }));
  }
  /** a friend is talking: the game can make room for them */
  get heard() { for (const p of this.peers.values()) if (p.link === 'on' && this.now() - p.heard < TALK_MS && (this.volumes.get(p.id) ?? 1) > 0) return true; return false; }

  /** Join the room's chat. Called from a click: the browser asks for the microphone. Resolves with something the player should know, or ''. */
  async join(): Promise<string> {
    if (this.state !== 'off' || !this.offered) return '';
    const code = this.room!.code, ask = ++this.asked;
    this.state = 'asking'; this.muted = false; this.held = false; this.onChange();
    const note = await this.openMic();
    // they left the room, or the chat, while the question was on screen
    if (this.state !== 'asking' || ask !== this.asked) return '';
    if (this.room?.code !== code) { this.leave(); return ''; }
    this.state = 'on';
    this.gate();
    this.net.send({ t: 'voice', on: true, mic: this.sending });
    this.onChange();
    return note;
  }

  /** leave the chat, and let go of the microphone */
  leave() {
    if (this.state === 'off') return;
    if (this.state === 'on') this.net.send({ t: 'voice', on: false });
    this.close();
  }

  /** the room as the server has it now (null: you left it, or lost the connection) */
  onRoom(room: NetRoom | null) {
    const other = !room || !!this.room && room.code !== this.room.code;
    this.room = room;
    if (other) { this.volumes.clear(); if (this.active) this.close(); else this.onChange(); }
    if (this.state !== 'on' || !room) return;
    // the server hasn't seen us join yet
    if (!room.players.find(p => p.id === this.net.me)?.voice) return;
    const there = new Map(room.players.filter(p => p.voice && p.id !== this.net.me).map(p => [p.id, p.voice!]));
    let changed = false;
    for (const p of [...this.peers.values()]) if (there.get(p.id) !== p.n) { this.drop(p); changed = true; }
    let k = 0;
    for (const [id, n] of there) if (!this.peers.has(id)) {
      const p: Peer = { id, n, link: 'connecting', pc: null, c: 0, tries: 0, sender: null, receiver: null, out: null, mine: [], theirs: [], ready: false, level: 0, heard: -1e9 };
      this.peers.set(id, p); changed = true;
      // (one after the other: a full room at once would be a burst of messages)
      if (this.offers(p)) p.timer = setTimeout(() => this.offer(p), 120 * k++); else this.giveUpLater(p);
    }
    if (changed) this.onChange();
  }

  /** something from another player's game, passed on by the server */
  onSignal(from: string, n: number, d: VoiceSignal) {
    const p = this.peers.get(from);
    if (!p || p.n !== n || !d || typeof d.c !== 'number') return;
    if (d.again) { if (this.offers(p) && d.c === p.c) this.retry(p); return; }
    void this.hear(p, d).catch(() => this.failed(p, d.c));
  }

  // ---------------------------------------------------------------- your microphone

  /** your microphone would be heard, if you spoke (the talk key aside) */
  get sending() { return !!this.mic && (this.settings().mode === 'hold' || !this.muted); }
  /** the talk key, a controller's button or the one on the screen: down or up. With an open microphone, a press mutes it or not */
  talkKey(down: boolean) {
    if (down === this.held) return;
    this.held = down;
    if (this.state !== 'on' || this.listening) return;
    if (this.settings().mode === 'open') { if (down) this.mute(!this.muted); } else this.gate();
  }
  mute(on: boolean) { if (on === this.muted) return; this.muted = on; this.changed(); }
  /** the game went out of sight on a phone: nobody should be heard without knowing it */
  hide(away: boolean) { this.away = away; this.gate(); }
  /** the settings changed: another microphone, or how it's opened */
  async changed(mic = false): Promise<string> {
    let note = '';
    if (mic && this.state === 'on') { note = await this.openMic(); if (this.state !== 'on') return ''; for (const p of this.peers.values()) void p.sender?.replaceTrack(this.track); }
    this.gate();
    if (this.state === 'on') this.net.send({ t: 'voice', mic: this.sending });
    this.onChange();
    return note;
  }

  private get track() { return this.mic?.getAudioTracks()[0] ?? null; }
  private async openMic(): Promise<string> {
    const asked = this.asked;
    this.closeMic();
    try {
      const mic = await this.host.microphone(this.settings().mic).catch(e => {
        // the one they chose isn't plugged in now: the system's own choice, rather than none
        if (this.settings().mic && ['NotFoundError', 'OverconstrainedError'].includes((e as { name?: string })?.name ?? '')) return this.host.microphone('');
        throw e;
      });
      if (this.state === 'off' || asked !== this.asked) { mic.getTracks().forEach(t => t.stop()); return ''; }
      this.closeMic();
      this.mic = mic; this.gate(); // (before anyone is given it: a muted player's new microphone is never open for a moment)
      this.meter = this.host.meter(mic); this.listening = false;
      // unplugged
      const t = this.track; if (t) t.onended = () => { if (this.mic === mic) { this.closeMic(); this.listening = true; void this.changed(); } };
      return '';
    } catch (e) { this.listening = true; return micTrouble(e); }
  }
  private closeMic() { this.mic?.getTracks().forEach(t => { t.onended = null; t.stop(); }); this.mic = null; this.meter?.stop(); this.meter = null; this.level = 0; }
  /** whether your voice goes out at this moment: the track itself is switched, so nothing leaves the game when it's off */
  private gate() {
    const t = this.track, on = this.state === 'on' && !this.away && (this.settings().mode === 'hold' ? this.held : !this.muted);
    if (t && t.enabled !== on) t.enabled = on;
    if (!on) this.talking = false;
  }

  // ---------------------------------------------------------------- your friends

  volume(id: string) { return this.volumes.get(id) ?? 1; }
  setVolume(id: string, v: number) { this.volumes.set(id, v); this.peers.get(id)?.out?.volume(v); this.onChange(); }

  /** once a frame: who is talking, and how loud */
  update() {
    if (this.state !== 'on') return;
    const t = this.now();
    this.level = this.track?.enabled ? this.meter?.level() ?? 0 : 0;
    if (this.level > TALK) this.myHeard = t;
    this.talking = !!this.track?.enabled && t - this.myHeard < TALK_MS;
    for (const p of this.peers.values()) {
      const s = p.link === 'on' ? p.receiver?.getSynchronizationSources?.()[0] : undefined;
      // (between two words nothing is sent at all, and the last level stays: only a fresh one counts. Browsers don't agree
      // on whether its time is counted from 1970 or from when the page opened)
      const age = s ? Math.min(Math.abs(performance.now() - s.timestamp), Math.abs(Date.now() - s.timestamp)) : Infinity;
      p.level = age < 400 ? s!.audioLevel ?? 0 : 0;
      if (p.level > TALK) p.heard = t;
    }
  }

  // ---------------------------------------------------------------- a connection

  /** of two games, the one whose id comes first makes the offer */
  private offers(p: Peer) { return this.net.me < p.id; }
  private say(p: Peer, d: VoiceSignal) { this.net.send({ t: 'voice', to: p.id, n: p.n, d }); }

  private open(p: Peer, c: number): RTCPeerConnection {
    this.shut(p);
    const pc = this.host.connect({ iceServers: this.net.ice ?? [], bundlePolicy: 'max-bundle' });
    p.pc = pc; p.c = c; p.ready = false; p.mine = [];
    if (p.link === 'on') { p.link = 'connecting'; this.onChange(); }
    pc.onicecandidate = e => {
      if (p.pc !== pc || !e.candidate?.candidate) return;
      p.mine.push(e.candidate.toJSON());
      p.flush ??= setTimeout(() => { p.flush = undefined; if (p.pc === pc && p.mine.length) this.say(p, { c, ice: p.mine.splice(0) }); }, FLUSH_MS);
    };
    pc.ontrack = e => {
      if (p.pc !== pc) return;
      p.receiver = e.receiver; p.out?.stop(); p.out = this.host.play(e.track); p.out.volume(this.volume(p.id));
    };
    pc.onconnectionstatechange = () => {
      if (p.pc !== pc) return;
      if (pc.connectionState === 'connected') { clearTimeout(p.timer); p.tries = 0; if (p.link !== 'on') { p.link = 'on'; this.slim(p); this.onChange(); } }
      else if (pc.connectionState === 'failed') this.failed(p, c);
    };
    return pc;
  }

  private async offer(p: Peer) {
    if (this.peers.get(p.id) !== p) return;
    const c = ++this.serial, pc = this.open(p, c);
    try {
      p.sender = pc.addTransceiver(this.track ?? 'audio', { direction: 'sendrecv' }).sender;
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      if (p.pc !== pc) return;
      this.say(p, { c, sdp: { type: 'offer', sdp: thrifty(o.sdp ?? '') } });
      this.giveUpLater(p);
    } catch { this.failed(p, c); }
  }

  private async hear(p: Peer, d: VoiceSignal) {
    if (d.sdp?.type === 'offer' && !this.offers(p)) {
      const pc = this.open(p, d.c);
      this.giveUpLater(p);
      await pc.setRemoteDescription(d.sdp);
      if (p.pc !== pc) return;
      const tr = pc.getTransceivers()[0];
      if (tr) { tr.direction = 'sendrecv'; p.sender = tr.sender; await tr.sender.replaceTrack(this.track); }
      const a = await pc.createAnswer();
      await pc.setLocalDescription(a);
      if (p.pc !== pc) return;
      this.say(p, { c: d.c, sdp: { type: 'answer', sdp: thrifty(a.sdp ?? '') } });
      await this.early(p, pc);
    } else if (d.sdp?.type === 'answer' && this.offers(p) && d.c === p.c && p.pc?.signalingState === 'have-local-offer') {
      const pc = p.pc;
      await pc.setRemoteDescription(d.sdp);
      await this.early(p, pc);
    }
    if (Array.isArray(d.ice) && d.c === p.c && p.pc) {
      if (!p.ready) p.theirs.push(...d.ice);
      else for (const x of d.ice) await p.pc.addIceCandidate(x).catch(() => { /* one this browser can't use */ });
    }
  }
  /** their candidates that came before the connection could take them */
  private async early(p: Peer, pc: RTCPeerConnection) {
    if (p.pc !== pc) return;
    p.ready = true;
    for (const x of p.theirs.splice(0)) await pc.addIceCandidate(x).catch(() => { /* one this browser can't use */ });
  }

  /** speech only: less for a phone's connection to carry, seven times over in a full room */
  private slim(p: Peer) {
    const s = p.sender; if (!s?.getParameters) return;
    const q = s.getParameters(); if (!q.encodings?.length) return;
    q.encodings[0].maxBitrate = BITRATE;
    void s.setParameters(q).catch(() => { /* as it is, then */ });
  }

  private giveUpLater(p: Peer) { clearTimeout(p.timer); p.timer = setTimeout(() => this.failed(p, p.c), TRY_MS); }

  /** this try came to nothing: another one, later and later (the one who offers starts it; the other can ask) */
  private failed(p: Peer, c: number) {
    if (this.peers.get(p.id) !== p || c !== p.c) return;
    const wait = AGAIN_MS[Math.min(p.tries++, AGAIN_MS.length - 1)];
    const link = p.tries > 1 ? 'blocked' : 'connecting';
    clearTimeout(p.timer);
    p.timer = setTimeout(() => { if (this.offers(p)) void this.offer(p); else { this.say(p, { c: p.c, again: true }); this.giveUpLater(p); } }, wait);
    if (link !== p.link) { p.link = link; this.onChange(); }
  }
  private retry(p: Peer) { clearTimeout(p.timer); void this.offer(p); }

  private shut(p: Peer) {
    clearTimeout(p.timer); clearTimeout(p.flush); p.flush = undefined; p.theirs = [];
    p.out?.stop(); p.out = null; p.receiver = null; p.sender = null; p.level = 0;
    const pc = p.pc; p.pc = null;
    if (pc) { pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null; pc.close(); }
  }
  private drop(p: Peer) { this.shut(p); this.peers.delete(p.id); }

  private close() {
    this.state = 'off'; this.asked++; this.listening = false; this.talking = false; this.held = false; this.muted = false;
    for (const p of [...this.peers.values()]) this.drop(p);
    this.closeMic();
    this.onChange();
  }
}

// ---------------------------------------------------------------- the browser

/** a browser that can do this at all, on a page that may (https, or the apps) */
export const canTalk = () => typeof RTCPeerConnection === 'function' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

let ears: AudioContext | null = null;
export const browserHost: VoiceHost = {
  connect: config => new RTCPeerConnection(config),
  microphone: id => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { exact: id } } : {}) } }),
  play(track) {
    // an element of its own, not the game's sound engine: that stops with a hidden window, and a friend shouldn't
    const el = document.createElement('audio'); el.autoplay = true; el.srcObject = new MediaStream([track]);
    const start = () => { void el.play().catch(() => { /* not before the player does something: the next press tries again */ }); };
    addEventListener('pointerdown', start, { once: true }); addEventListener('keydown', start, { once: true });
    start();
    return { volume: v => { el.volume = v; el.muted = v <= 0; }, stop: () => { removeEventListener('pointerdown', start); removeEventListener('keydown', start); el.pause(); el.srcObject = null; } };
  },
  meter(stream) {
    try {
      ears ??= new AudioContext(); void ears.resume();
      const src = ears.createMediaStreamSource(stream), an = ears.createAnalyser(); an.fftSize = 512; src.connect(an);
      const buf = new Float32Array(an.fftSize);
      return { level: () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.min(1, Math.sqrt(s / buf.length) * 2); },
        stop: () => { src.disconnect(); void ears?.suspend(); } };
    } catch { return { level: () => 0, stop: () => {} }; }
  },
};

/** the microphones to choose from. Their names are known once one has been allowed */
export async function microphones(): Promise<{ id: string; label: string }[]> {
  try {
    return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.label && !['default', 'communications'].includes(d.deviceId))
      .map(d => ({ id: d.deviceId, label: d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') }));
  } catch { return []; }
}
