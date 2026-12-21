// The graphics chip's name, shortened for the F3 overlay: which chip draws the game matters on laptops with two.

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 4060 Laptop GPU" */
export function gpuName(raw: string): string {
  let s = raw.trim();
  const angle = /^ANGLE \([^,]*, (.*), [^,]*\)$/.exec(s); // ANGLE (vendor, device, back end)
  if (angle) s = angle[1];
  s = s.replace(/ \(0x[0-9a-f]+\)/i, '') // Windows: the PCI id and the Direct3D details
    .replace(/ Direct3D.*$/i, '')
    .replace(/ \([^()]*,[^()]*\)$/, '') // Linux: the driver details, e.g. "(radeonsi, vangogh, LLVM ...)"
    .trim();
  if (!s) return 'unknown';
  return s.length > 48 ? s.slice(0, 47) + '…' : s;
}

/** the name of the chip behind a WebGL context ('unknown' where the browser hides it) */
export function contextGpu(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return gpuName(typeof raw === 'string' ? raw : '');
}
