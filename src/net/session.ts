import { NetClient } from './client';
import { cleanName, serverUrl, type BotLevel, type NetRoom, type ResultEntry, type ServerMsg } from './protocol';
import type { SaveData } from '../core/save';

type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;

/**
 * Multiplayer, outside the race itself: the connection, the room you're in, and requests to the server.
 * main.ts runs races from `onStart`; the menus (ui/mpScreens.ts) redraw on `onRoom`.
 */
export class MpSession {
  readonly net: NetClient;
  room: NetRoom | null = null;
  /** the last race's results, until the next race starts */
  results: Msg<'results'> | null = null;
  onRoom: () => void = () => {};
  onStart: (m: Msg<'start'>) => void = () => {};
  /** states, effects, finishes and leavers while a race runs */
  onRaceMsg: (m: Msg<'states'> | Msg<'fx'> | Msg<'finished'> | Msg<'left'>) => void = () => {};
  onResults: (m: Msg<'results'>) => void = () => {};
  onError: (msg: string, code: string) => void = () => {};
  onClosed: (reason: string) => void = () => {};
  private connecting: Promise<void> | null = null;

  constructor(private save: () => SaveData, net = new NetClient()) {
    this.net = net;
    net.onMessage = m => this.handle(m);
    net.onClosed = reason => { this.room = null; this.onClosed(reason); };
  }

  get connected() { return this.net.status === 'open'; }
  get me() { return this.net.id; }
  get isHost() { return !!this.room && this.room.host === this.net.id; }
  get myPlayer() { return this.room?.players.find(p => p.id === this.net.id) ?? null; }
  url(search = typeof location === 'undefined' ? '' : location.search) { return serverUrl(this.save().net.server, search); }

  /** connect (once; later calls wait for the same attempt) */
  connect(): Promise<void> {
    if (this.connected) return Promise.resolve();
    if (this.connecting) return this.connecting;
    const n = this.save().net;
    this.connecting = this.net.connect(this.url(), cleanName(n.name) || 'Waster', n.racer)
      .then(() => undefined)
      .finally(() => { this.connecting = null; });
    return this.connecting;
  }

  disconnect() { this.net.close(); this.room = null; this.results = null; }

  handle(m: ServerMsg) {
    switch (m.t) {
      case 'room': this.room = m.room; this.onRoom(); break;
      case 'start': this.room = m.room; this.results = null; this.onStart(m); break;
      case 'results': this.results = m; this.onResults(m); break;
      case 'states': case 'fx': case 'finished': this.onRaceMsg(m); break;
      case 'left': this.onRaceMsg(m); break;
      case 'error': this.onError(m.msg, m.code); break;
    }
  }

  quick() { this.net.send({ t: 'quick' }); }
  create() { this.net.send({ t: 'create' }); }
  join(code: string) { this.net.send({ t: 'join', code }); }
  leave() { this.net.send({ t: 'leave' }); this.room = null; this.results = null; }
  setRacer(racer: string) { this.net.send({ t: 'set', racer }); }
  setName(name: string) { this.net.send({ t: 'set', name }); }
  setReady(ready: boolean) { this.net.send({ t: 'set', ready }); }
  setTrack(track: string) { this.net.send({ t: 'config', track }); }
  /** host: how many bots fill the empty seats, and how well they fly */
  setBots(bots: number) { this.net.send({ t: 'config', bots }); }
  setBotLevel(botLevel: BotLevel) { this.net.send({ t: 'config', botLevel }); }
  start() { this.net.send({ t: 'start' }); }
}

export type { ResultEntry };
