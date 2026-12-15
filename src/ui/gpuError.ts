/** The screen shown when the browser gives the game no 3D graphics (WebGL), or takes them away and never gives them back. */

export type GpuProblem = 'unavailable' | 'lost';

/** a WebGL2 context can be created on a scratch canvas right now */
export function webglAvailable(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // hand the slot straight back
    return true;
  } catch { return false; }
}

export function showGpuError(host: HTMLElement, problem: GpuProblem, detail = '') {
  if (host.querySelector('.gpu-error')) return;
  const edge = /Edg\//.test(navigator.userAgent);
  const browser = edge ? 'Edge' : /Firefox\//.test(navigator.userAgent) ? 'Firefox' : 'Chrome';
  const gpuPage = edge ? 'edge://gpu' : browser === 'Firefox' ? 'about:support' : 'chrome://gpu';
  const el = document.createElement('div'); el.className = 'gpu-error';
  const title = problem === 'lost' ? 'The graphics card stopped responding' : '3D graphics are turned off in this browser';
  const why = problem === 'lost'
    ? 'The browser reset the graphics and did not hand them back to the game.'
    : `SpaceWasters needs WebGL, and ${browser} isn't offering it right now. This usually happens after the graphics driver crashed or froze earlier: the browser then switches 3D off until it is fully restarted.`;
  el.innerHTML = `
    <div class="box">
      <h2></h2>
      <p class="why"></p>
      <ol>
        <li><b>Fully close ${browser}</b>: every window, and quit it from the taskbar tray if it keeps running in the background. Then open this page again.</li>
        <li>In ${browser} settings, under <b>System</b>, make sure <b>"Use graphics acceleration when available"</b> is on.</li>
        <li>Still stuck? Open <code>${gpuPage}</code> and check that WebGL says <b>Hardware accelerated</b>. Updating the graphics driver usually fixes it.</li>
      </ol>
      <button type="button">Try again</button>
      <p class="detail"></p>
    </div>`;
  (el.querySelector('h2') as HTMLElement).textContent = title;
  (el.querySelector('.why') as HTMLElement).textContent = why;
  (el.querySelector('.detail') as HTMLElement).textContent = detail;
  (el.querySelector('button') as HTMLButtonElement).onclick = () => location.reload();
  host.append(el);
}
