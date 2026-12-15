import { PROTOCOL_VERSION, type ServerMsg } from './protocol';

export type NetStatus = 'idle' | 'connecting' | 'open' | 'closed';
type WsLike = Pick<WebSocket, 'send' | 'close' | 'readyState'> & {
  onopen: ((e: Event) => void) | null; onclose: ((e: CloseEvent) => void) | null;
  onerror: ((e: Event) => void) | null; onmessage: ((e: MessageEvent) => void) | null;
};

/**
 * One connection to the multiplayer server: says hello, keeps an estimate of the server's clock (ping / pong; the
 * sample with the shortest round trip wins) and hands every other message to `onMessage`.
 */
export class NetClient {
  status: NetStatus = 'idle';
  id = '';
  name = '';
  /** server clock minus this page's clock, in ms */
  offset = 0;
  /** best round trip seen, in ms */
  rtt = Infinity;
  onMessage: (m: ServerMsg) => void = () => {};
  /** the connection went away (not after close()); `reason` is for players */
  onClosed: (reason: string) => void = () => {};
  private ws: WsLike | null = null;
  private samples: { rtt: number; offset: number }[] = [];
  private pingTimer: ReturnType<typeof setTimeout> | undefined;
  private pings = 0;
  private closing = false;

  constructor(private open: (url: string) => WsLike = url => new WebSocket(url) as WsLike, private now: () => number = () => Date.now()) {}

  /** the server's clock now (ms) */
  serverNow() { return this.now() + this.offset; }

  /** connect and say hello; resolves with the welcome, rejects with a message for players */
  connect(url: string, name: string, racer: string, timeoutMs = 8000): Promise<Extract<ServerMsg, { t: 'welcome' }>> {
    this.close();
    this.closing = false; this.status = 'connecting'; this.samples = []; this.rtt = Infinity; this.pings = 0;
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (why: string) => { if (settled) return; settled = true; clearTimeout(timer); this.close(); reject(new Error(why)); };
      const timer = setTimeout(() => fail('The server did not answer. Check the address in Multiplayer › Server, or try again later.'), timeoutMs);
      let ws: WsLike;
      try { ws = this.open(url); } catch { fail('That server address is not valid.'); return; }
      this.ws = ws;
      ws.onopen = () => { this.send({ t: 'hello', v: PROTOCOL_VERSION, name, racer }); };
      ws.onerror = () => fail('Could not reach the multiplayer server.');
      ws.onclose = e => {
        if (!settled) { fail(e.reason ? `The server closed the connection: ${e.reason}.` : 'Could not reach the multiplayer server.'); return; }
        const was = this.status; this.status = 'closed'; this.stopPings(); this.ws = null;
        if (!this.closing && was === 'open') this.onClosed(e.reason === 'server restarting' ? 'The server is restarting. Try again in a moment.' : 'Lost the connection to the server.');
      };
      ws.onmessage = e => {
        let m: ServerMsg;
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (m.t === 'pong') { this.onPong(m.c, m.s); return; }
        if (m.t === 'welcome' && !settled) {
          settled = true; clearTimeout(timer);
          this.status = 'open'; this.id = m.id; this.name = m.name;
          this.offset = m.s - this.now(); // a first guess, refined by the pings
          this.ping(); this.schedulePings();
          resolve(m);
          return;
        }
        if (m.t === 'error' && m.code === 'version' && !settled) { fail(m.msg); return; }
        this.onMessage(m);
      };
    });
  }

  send(m: object) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }

  close() {
    this.closing = true; this.stopPings();
    if (this.ws) { try { this.ws.close(1000); } catch { /* already gone */ } this.ws = null; }
    this.status = 'idle'; this.id = '';
  }

  private ping() { this.pings++; this.send({ t: 'ping', c: this.now() }); }
  /** quick pings for the first few seconds (to settle the clock), then every five seconds */
  private schedulePings() {
    this.stopPings();
    const next = () => { this.pingTimer = setTimeout(() => { this.ping(); next(); }, this.pings < 6 ? 700 : 5000); };
    next();
  }
  private stopPings() { clearTimeout(this.pingTimer); this.pingTimer = undefined; }

  /** a pong: the clock offset from the round trip (assumed symmetric); the quickest of the recent samples is the best */
  onPong(c: number, s: number) {
    const t = this.now(), rtt = Math.max(0, t - c);
    this.samples.push({ rtt, offset: s - (c + rtt / 2) });
    if (this.samples.length > 10) this.samples.shift();
    const best = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    this.offset = best.offset; this.rtt = best.rtt;
  }
}
