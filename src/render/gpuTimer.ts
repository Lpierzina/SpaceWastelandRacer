// The GPU's own time for a frame, where the browser reports it (WebGL 2's EXT_disjoint_timer_query_webgl2, which
// desktop Chromium and so the desktop build have). Results arrive a frame or two late, so a few queries are in flight.

interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

export class GpuTimer {
  private ext: TimerExt | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private free: WebGLQuery[] = []; private pending: WebGLQuery[] = []; private active: WebGLQuery | null = null;

  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return;
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
  }

  /** whether this browser reports GPU times */
  get available() { return !!this.ext; }

  /** start timing this frame's drawing (skipped while too many results are still on their way) */
  begin() {
    const gl = this.gl, ext = this.ext;
    if (!gl || !ext || this.active || this.pending.length >= 4) return;
    const q = this.free.pop() ?? gl.createQuery(); if (!q) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q); this.active = q;
  }

  end() {
    if (!this.gl || !this.ext || !this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.pending.push(this.active); this.active = null;
  }

  /** the newest finished frame's GPU time (ms), or null if none finished since the last call */
  poll(): number | null {
    const gl = this.gl, ext = this.ext; if (!gl || !ext) return null;
    // a disjoint (the GPU clocked down, or another app took it) spoils every result in flight
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
    let ms: number | null = null;
    while (this.pending.length) {
      const q = this.pending[0];
      if (!disjoint && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!disjoint) ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
      this.pending.shift(); this.free.push(q);
    }
    return ms;
  }

  /** the context was lost: its queries went with it */
  lost() { this.free = []; this.pending = []; this.active = null; }
}
