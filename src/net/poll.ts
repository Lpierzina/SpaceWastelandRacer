/**
 * HTTP long-polling, dressed as a WebSocket, for hosts whose edge won't pass WebSockets through. The server side is
 * POST /poll on the multiplayer server (see the server's docs/PROTOCOL.md):
 *   {}                               open a session                     → { sid, in }
 *   { sid, ack, wait, out? }         receive (held until there's news), and send whatever is queued → { in: [{ n, m }] }
 *   { sid, out: [{ n, m }] }         send only, while a receive is held  → {}
 *   { sid, bye: true }               leave
 * Nothing is lost to a dropped response: the server resends until `ack` covers it, and ignores a send it has seen.
 * Requests are spaced out (POLL_SPACING_MS) to stay inside hosts' per-IP rate limits.
 */

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** ws(s)://host/path → http(s)://host/path, without a trailing slash */
export function httpBase(url: string) {
  return url.replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');
}

const WAIT_MS = 12_000;
/**
 * The least time between two requests from one player. Hosts rate-limit by IP address (Shadw: 100 requests per 10 s
 * per IP, shared by everyone behind that address), so a player stays near 3 a second: outgoing messages ride along
 * with the receive requests instead of going on their own.
 */
export const POLL_SPACING_MS = 320;
/** with no successful reply for this long, the connection is given up */
const GIVE_UP_MS = 20_000;
const STATE_PREFIX = '{"t":"state"';

type Reply = { sid?: string; in?: { n: number; m: string }[]; closed?: { code: number; reason: string } };

export class PollSocket {
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;

  private sid = '';
  private ack = 0;
  private outN = 0;
  /** sent but not yet confirmed: every request carries all of it, so nothing can be skipped (see send) */
  private out: { n: number; m: string }[] = [];
  private sendInFlight = false;
  private pollStarted = 0;
  private lastRequest = -Infinity;
  private lastOk = 0;
  private abort: AbortController | null = null;
  private readonly endpoint: string;

  constructor(base: string, private fetcher: Fetch = (u, i) => fetch(u, i), private sleep = (ms: number) => new Promise(r => setTimeout(r, ms)),
    private now: () => number = () => Date.now(), private spacing = POLL_SPACING_MS) {
    this.endpoint = httpBase(base) + '/poll';
    void this.start();
  }

  /**
   * Queue a message. It goes with the next receive request; if a receive is being held open (nothing to hear yet, as in
   * a lobby) it goes on its own once the spacing allows. Requests always carry everything unconfirmed, oldest first, so
   * the server (which skips any number it has seen) can never jump past a message that is still on its way.
   */
  send(text: string) {
    if (this.readyState !== 1) return;
    // only the newest position matters: a state still waiting to go is replaced, not queued behind
    if (text.startsWith(STATE_PREFIX)) this.out = this.out.filter(o => !o.m.startsWith(STATE_PREFIX));
    this.out.push({ n: ++this.outN, m: text });
    void this.sendAlongside();
  }

  close(code = 1000, reason = '') {
    if (this.readyState >= 2) return;
    const sid = this.sid;
    this.finish(code, reason);
    if (sid) this.post({ sid, bye: true }).catch(() => {});
  }

  private async post(body: object, signal?: AbortSignal): Promise<Reply> {
    this.lastRequest = this.now();
    const r = await this.fetcher(this.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store', signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json = await r.json() as Reply;
    this.lastOk = this.now();
    return json;
  }

  /** wait until the next request is allowed */
  private async pace() {
    const wait = this.lastRequest + this.spacing - this.now();
    if (wait > 0) await this.sleep(wait);
  }

  private async start() {
    let r;
    try { r = await this.post({}); } catch {
      if (this.readyState < 2) { this.onerror?.({ type: 'error' } as Event); this.finish(1006, ''); }
      return;
    }
    if (this.readyState >= 2) return;
    if (!r.sid) { this.onerror?.({ type: 'error' } as Event); this.finish(1006, ''); return; }
    this.sid = r.sid;
    this.readyState = 1;
    this.onopen?.({ type: 'open' } as Event);
    this.take(r);
    void this.receive();
  }

  /** the receive loop: one request at a time, spaced out, acking what came before and carrying what's queued to go */
  private async receive() {
    let fails = 0;
    while (this.readyState === 1) {
      await this.pace();
      if (this.readyState !== 1) return;
      this.abort = typeof AbortController === 'undefined' ? null : new AbortController();
      const carried = this.out.slice();
      this.pollStarted = this.now();
      try {
        const r = await this.post({ sid: this.sid, ack: this.ack, wait: WAIT_MS, ...(carried.length ? { out: carried } : {}) }, this.abort?.signal);
        fails = 0;
        this.confirm(carried);
        this.take(r);
      } catch {
        if (this.readyState !== 1) return;
        if (this.now() - this.lastOk > GIVE_UP_MS) { this.finish(1006, 'connection lost'); return; }
        // refused (a host's rate limit) or a network blip: back off and try again
        await this.sleep(Math.min(4000, 700 * ++fails));
      } finally { this.pollStarted = 0; }
    }
  }

  /** a message queued while a receive is held open goes on its own, within the same request budget */
  private async sendAlongside() {
    if (this.sendInFlight || !this.out.length || this.readyState !== 1) return;
    // no receive is held (the next one will carry it), or one has only just gone out
    if (!this.pollStarted || this.now() - this.pollStarted < this.spacing) return this.retryLater();
    this.sendInFlight = true;
    try {
      await this.pace();
      if (this.readyState !== 1 || !this.out.length || !this.pollStarted) return;
      const carried = this.out.slice();
      const r = await this.post({ sid: this.sid, out: carried });
      this.confirm(carried);
      if (r.closed) this.finish(r.closed.code, r.closed.reason);
    } catch { /* still queued: the next request carries it */ } finally {
      this.sendInFlight = false;
    }
    if (this.out.length) this.retryLater();
  }

  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryLater() {
    if (this.retryTimer !== undefined || this.readyState !== 1) return;
    this.retryTimer = setTimeout(() => { this.retryTimer = undefined; void this.sendAlongside(); }, this.spacing);
  }

  /** the server has these: drop them from what's left to send */
  private confirm(carried: { n: number }[]) {
    if (!carried.length) return;
    const last = carried[carried.length - 1].n;
    this.out = this.out.filter(o => o.n > last);
  }

  private take(r: Reply) {
    for (const { n, m } of r.in ?? []) {
      if (n <= this.ack) continue;
      this.ack = n;
      if (this.readyState !== 1) return;
      this.onmessage?.({ data: m } as MessageEvent);
    }
    if (r.closed && this.readyState === 1) this.finish(r.closed.code, r.closed.reason);
  }

  private finish(code: number, reason: string) {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    this.abort?.abort();
    clearTimeout(this.retryTimer); this.retryTimer = undefined;
    this.out = [];
    this.onclose?.({ code, reason, wasClean: code === 1000 } as CloseEvent);
  }
}
