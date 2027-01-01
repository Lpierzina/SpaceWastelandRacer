import { NetClient } from './client';
import { cleanName, fullRules, serverUrl, type BotLevel, type GpRules, type NetRoom, type ResultEntry, type RoomFormat, type ServerMsg } from './protocol';
import type { PartCategory } from '../data/parts';
import { QUICK_RACERS, RACERS, type RacerDef } from '../data/racers';
import type { SaveData } from '../core/save';
import { Voice, type VoiceHost } from './voice';

type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;

/**
 * Multiplayer, outside the race itself: the connection, the room you're in, and requests to the server.
 * main.ts runs races from `onStart`; the menus (ui/mpScreens.ts) redraw on `onRoom`.
 */
export class MpSession {
  readonly net: NetClient;
  room: NetRoom | null = null;
  /** the server's Grand Prix rules (null: an older server, which can't run one) */
  rules: GpRules | null = null;
  /** talking to the others in a private room, if you join in (1.51.0) */
  readonly voice: Voice;
  /** what the server gives games to find each other with for it (null: an older server, which has no voice chat) */
  ice: RTCIceServer[] | null = null;
  /** who you can fly online: everyone the server knows (one from before 1.39.0: the four legends) */
  racers: RacerDef[] = RACERS;
  /** the last race's results, until the next race starts */
  results: Msg<'results'> | null = null;
  onRoom: () => void = () => {};
  onStart: (m: Msg<'start'>) => void = () => {};
  /** states, effects, finishes and leavers while a race runs */
  onRaceMsg: (m: Msg<'states'> | Msg<'fx'> | Msg<'flash'> | Msg<'finished'> | Msg<'left'>) => void = () => {};
  onResults: (m: Msg<'results'>) => void = () => {};
  onError: (msg: string, code: string) => void = () => {};
  onClosed: (reason: string) => void = () => {};
  private connecting: Promise<void> | null = null;

  constructor(private save: () => SaveData, net = new NetClient(), host?: VoiceHost) {
    this.net = net;
    const me = this;
    this.voice = new Voice({ get me() { return me.net.id; }, get ice() { return me.ice; }, send: m => this.net.send(m) }, () => {
      const s = this.save().settings; return { mode: s.voiceMode, mic: s.voiceMic, duck: s.voiceDuck };
    }, host);
    net.onMessage = m => this.handle(m);
    net.onClosed = reason => { this.room = null; this.voice.onRoom(null); this.onClosed(reason); };
  }

  get connected() { return this.net.status === 'open'; }
  get me() { return this.net.id; }
  get isHost() { return !!this.room && this.room.host === this.net.id; }
  /** your line in the Grand Prix's standings */
  get myRow() { return this.room?.gp?.table.find(r => r.id === this.net.id) ?? null; }
  get myPlayer() { return this.room?.players.find(p => p.id === this.net.id) ?? null; }
  url(search = typeof location === 'undefined' ? '' : location.search) { return serverUrl(this.save().net.server, search); }

  /** connect (once; later calls wait for the same attempt) */
  connect(): Promise<void> {
    if (this.connected) return Promise.resolve();
    if (this.connecting) return this.connecting;
    const n = this.save().net;
    this.connecting = this.net.connect(this.url(), cleanName(n.name) || 'Waster', n.racer)
      .then(w => { this.rules = w.gp ? fullRules(w.gp) : null; this.racers = QUICK_RACERS.filter(r => w.racers.includes(r.id)); this.ice = w.voice ? w.voice.ice : null; })
      .finally(() => { this.connecting = null; });
    return this.connecting;
  }

  disconnect() { this.voice.onRoom(null); this.net.close(); this.room = null; this.results = null; }

  handle(m: ServerMsg) {
    switch (m.t) {
      case 'room': this.room = m.room; this.voice.onRoom(m.room); this.onRoom(); break;
      case 'voice': this.voice.onSignal(m.from, m.n, m.d); break;
      case 'start': this.room = m.room; this.voice.onRoom(m.room); this.results = null; this.onStart(m); break;
      case 'results': this.results = m; this.onResults(m); break;
      case 'states': case 'fx': case 'flash': case 'finished': this.onRaceMsg(m); break;
      case 'left': this.onRaceMsg(m); break;
      case 'error': this.onError(m.msg, m.code); break;
    }
  }

  quick() { this.net.send({ t: 'quick' }); }
  create() { this.net.send({ t: 'create' }); }
  join(code: string) { this.net.send({ t: 'join', code }); }
  leave() { this.voice.onRoom(null); this.net.send({ t: 'leave' }); this.room = null; this.results = null; }
  setRacer(racer: string) { this.net.send({ t: 'set', racer }); }
  setName(name: string) { this.net.send({ t: 'set', name }); }
  setReady(ready: boolean) { this.net.send({ t: 'set', ready }); }
  setTrack(track: string) { this.net.send({ t: 'config', track }); }
  /** host: how many bots fill the empty seats, and how well they fly */
  setBots(bots: number) { this.net.send({ t: 'config', bots }); }
  setBotLevel(botLevel: BotLevel) { this.net.send({ t: 'config', botLevel }); }
  /** host: one race, or a Grand Prix, and the tracks it is flown on */
  setFormat(format: RoomFormat) { this.net.send({ t: 'config', format }); }
  setGpTracks(gpTracks: string[]) { this.net.send({ t: 'config', gpTracks }); }
  /** between two races of a Grand Prix: the next mark of a part line */
  buy(part: PartCategory) { this.net.send({ t: 'buy', part }); }
  start() { this.net.send({ t: 'start' }); }
}

export type { ResultEntry };
