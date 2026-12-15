/**
 * HTTP long-polling, dressed as a WebSocket, for hosts whose edge won't pass WebSockets through. The server side is
 * POST /poll on the multiplayer server (see the server's docs/PROTOCOL.md):
 *   {}                         open a session                  → { sid, in }
 *   { sid, ack, wait }         receive: held until there's news → { in: [{ n, m }] }
 *   { sid, out: [{ n, m }] }   send                            → {}
 *   { sid, bye: true }         leave
 * Nothing is lost to a dropped response: the server resends until `ack` covers it, and ignores a send it has seen.
 */

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** ws(s)://host/path → http(s)://host/path, without a trailing slash */
export function httpBase(url: string) {
  return url.replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');
}

const WAIT_MS = 12_000;
const STATE_PREFIX = '{"t":"state"';

export class PollSocket {
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;

  private sid = '';
  private ack = 0;
  private outN = 0;
  private out: { n: number; m: string }[] = [];
  private sending = false;
  private sendFails = 0;
  private abort: AbortController | null = null;
  private readonly endpoint: string;

  constructor(base: string, private fetcher: Fetch = (u, i) => fetch(u, i), private sleep = (ms: number) => new Promise(r => setTimeout(r, ms))) {
    this.endpoint = httpBase(base) + '/poll';
    void this.start();
  }

  send(text: string) {
    if (this.readyState !== 1) return;
    // only the newest position matters: a state still waiting to go is replaced, not queued behind
    if (text.startsWith(STATE_PREFIX)) this.out = this.out.filter(o => !o.m.startsWith(STATE_PREFIX));
    this.out.push({ n: ++this.outN, m: text });
    this.flush();
  }

  close(code = 1000, reason = '') {
    if (this.readyState >= 2) return;
    const sid = this.sid;
    this.finish(code, reason);
    if (sid) this.post({ sid, bye: true }).catch(() => {});
  }

  private async post(body: object, signal?: AbortSignal) {
    const r = await this.fetcher(this.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store', signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<{ sid?: string; in?: { n: number; m: string }[]; closed?: { code: number; reason: string } }>;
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

  /** the receive loop: one long poll at a time, acking what came before */
  private async receive() {
    let fails = 0;
    while (this.readyState === 1) {
      this.abort = typeof AbortController === 'undefined' ? null : new AbortController();
      try {
        const r = await this.post({ sid: this.sid, ack: this.ack, wait: WAIT_MS }, this.abort?.signal);
        fails = 0;
        this.take(r);
      } catch {
        if (this.readyState !== 1) return;
        if (++fails >= 4) { this.finish(1006, 'connection lost'); return; }
        await this.sleep(400 * fails);
      }
    }
  }

  private take(r: { in?: { n: number; m: string }[]; closed?: { code: number; reason: string } }) {
    for (const { n, m } of r.in ?? []) {
      if (n <= this.ack) continue;
      this.ack = n;
      if (this.readyState !== 1) return;
      this.onmessage?.({ data: m } as MessageEvent);
    }
    if (r.closed && this.readyState === 1) this.finish(r.closed.code, r.closed.reason);
  }

  /** sends go one request at a time; whatever queued up meanwhile goes in the next */
  private flush() {
    if (this.sending || !this.out.length || this.readyState !== 1) return;
    this.sending = true;
    const batch = this.out.slice(), last = batch[batch.length - 1].n;
    this.post({ sid: this.sid, out: batch })
      .then(r => {
        this.sendFails = 0;
        this.out = this.out.filter(o => o.n > last);
        if (r.closed) this.finish(r.closed.code, r.closed.reason);
      })
      .catch(async () => {
        // kept for a retry: the server ignores anything it already handled
        if (++this.sendFails >= 4) { this.finish(1006, 'connection lost'); return; }
        await this.sleep(300 * this.sendFails);
      })
      .finally(() => { this.sending = false; this.flush(); });
  }

  private finish(code: number, reason: string) {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    this.abort?.abort();
    this.out = [];
    this.onclose?.({ code, reason, wasClean: code === 1000 } as CloseEvent);
  }
}
