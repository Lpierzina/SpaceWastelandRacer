import type { Race, Ship } from '../game/race';
import type { Track } from '../game/track';
import { h } from './menu';
import { Vector3 } from 'three';

export const fmtTime = (t: number) => {
  if (!isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
};
const ord = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

/** In-race heads-up display (DOM overlay). Updated at a reduced rate to keep layout work cheap. */
export class Hud {
  readonly el = h('div', 'hud');
  private pos = h('div', 'pos'); private lap = h('div', 'line'); private time = h('div', 'line'); private best = h('div', 'line');
  private spd = h('div', 'spd'); private cr = h('div', 'cr');
  private boost = h('i'); private hull = h('i'); private shield = h('div', 'perkline'); private perk = h('div', 'perkline');
  private map = h('canvas', 'map'); private mapCtx = this.map.getContext('2d')!;
  private center = h('div', 'center'); private section = h('div', 'section'); private warn = h('div', 'warn'); private vig = h('div', 'vignette');
  private toasts = h('div', 'toasts');
  private mapPts: [number, number][] = []; private mapBox = { minX: 0, minZ: 0, scale: 1, ox: 0, oy: 0 };
  private acc = 0;
  private lastSection = '';
  private sectionTimer = 0;
  baseCredits = 0;

  constructor() {
    const tl = h('div', 'tl'); tl.append(this.pos, this.lap, this.time, this.best);
    const tr = h('div', 'tr'); tr.append(this.spd, this.cr);
    const br = h('div', 'br');
    const meter = (label: string, bar: HTMLElement, color: string) => { const m = h('div', 'meter', `<span>${label}</span>`); const b = h('div', 'bar'); b.style.setProperty('--c', color); b.append(bar); m.append(b); return m; };
    br.append(meter('BOOST', this.boost, '#3ff0ff'), meter('HULL', this.hull, '#ff5fb8'), this.shield, this.perk);
    const bl = h('div', 'bl'); bl.append(this.map);
    this.map.width = 260; this.map.height = 200;
    this.el.append(this.vig, tl, tr, br, bl, this.section, this.center, this.warn, this.toasts);
  }

  setTrack(track: Track) {
    this.lastSection = '';
    const p = new Vector3(); const pts: [number, number][] = [];
    for (let s = 0; s < track.length; s += 40) { track.pointAt(s, p); pts.push([p.x, p.z]); }
    const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const scale = Math.min(230 / (maxX - minX), 170 / (maxZ - minZ));
    this.mapBox = { minX, minZ, scale, ox: (260 - (maxX - minX) * scale) / 2, oy: (200 - (maxZ - minZ) * scale) / 2 };
    this.mapPts = pts;
  }
  private mp(x: number, z: number): [number, number] { const b = this.mapBox; return [b.ox + (x - b.minX) * b.scale, b.oy + (z - b.minZ) * b.scale]; }

  toast(text: string, color = '#ffffff') {
    const t = h('div', 'toast', text); t.style.color = color; this.toasts.append(t);
    setTimeout(() => t.remove(), 2300);
    while (this.toasts.children.length > 3) this.toasts.firstChild?.remove();
  }

  update(race: Race, player: Ship, dt: number) {
    // countdown + section banner every frame (cheap), the rest at ~20 Hz
    if (race.phase === 'countdown') this.center.textContent = race.countdown > 3 ? '' : String(Math.ceil(race.countdown));
    else if (race.time < 1) this.center.textContent = 'GO!';
    else this.center.textContent = '';
    const sec = race.track.sectionAt(player.progress);
    const name = sec?.name ?? '';
    if (name !== this.lastSection) { this.lastSection = name; if (name) { this.section.textContent = name.toUpperCase(); this.section.classList.add('show'); this.sectionTimer = 2.5; } }
    if (this.sectionTimer > 0) { this.sectionTimer -= dt; if (this.sectionTimer <= 0) this.section.classList.remove('show'); }
    this.el.classList.toggle('flicker', sec?.kind === 'veil');
    this.acc += dt; if (this.acc < 0.05) return; this.acc = 0;
    const place = race.placeOf(player);
    this.pos.innerHTML = `${ord(place)}<small> / ${race.ships.length}</small>`;
    this.lap.textContent = `LAP  ${Math.min(player.lap + 1, race.laps)} / ${race.laps}`;
    const lapT = player.finished ? player.lapTimes[player.lapTimes.length - 1] ?? 0 : race.time - player.lapStart;
    this.time.textContent = `TIME ${fmtTime(race.time)}  ${player.penalty ? `+${player.penalty}s` : ''}`;
    this.best.textContent = `LAP  ${fmtTime(lapT)}${player.lapTimes.length ? `  BEST ${fmtTime(Math.min(...player.lapTimes))}` : ''}`;
    this.spd.innerHTML = `${Math.round(player.v * 4).toLocaleString()}<small> m/s</small>`;
    this.cr.textContent = `₡ ${(this.baseCredits + player.credits).toLocaleString()}  (+${player.credits})`;
    this.boost.style.width = `${player.boost * 100}%`;
    this.hull.style.width = `${Math.max(0, player.hullFrac) * 100}%`;
    this.shield.textContent = player.shield > 0 ? `SHIELD ${'◆'.repeat(player.shield)}` : '';
    const pk = player.st.perk;
    if (pk === 'ghostLine') { this.perk.textContent = player.ghost > 0 ? 'GHOST LINE ACTIVE' : 'GHOST LINE: press perk'; this.perk.classList.toggle('on', player.ghost > 0); }
    else if (pk === 'slipstream') { this.perk.textContent = player.drafting ? 'SLIPSTREAM: DRAFTING' : 'SLIPSTREAM'; this.perk.classList.toggle('on', player.drafting); }
    else if (pk === 'ramPlow') { this.perk.textContent = 'RAM PLOW READY'; this.perk.classList.add('on'); }
    else { this.perk.textContent = `SALVAGE ×1.25 · ${player.salvage} pods`; this.perk.classList.add('on'); }
    this.warn.textContent = player.finished ? '' : player.respawn > 0 ? `HULL BREACH — RESPAWN ${Math.ceil(player.respawn)}` : player.hullFrac < 0.25 ? 'HULL CRITICAL' : '';
    this.vig.style.boxShadow = player.hullFrac < 0.3 ? `inset 0 0 calc(var(--u) * 20) rgba(255,30,60,${0.5 - player.hullFrac})` : '';
    this.drawMap(race, player);
  }

  private drawMap(race: Race, player: Ship) {
    const c = this.mapCtx, tr = race.track; c.clearRect(0, 0, 260, 200);
    c.lineWidth = 6; c.strokeStyle = 'rgba(63,240,255,0.25)'; c.beginPath();
    this.mapPts.forEach(([x, z], i) => { const [a, b] = this.mp(x, z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.closePath(); c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(160,250,255,0.8)'; c.stroke();
    const p = new Vector3();
    for (const sec of tr.sections) {
      c.strokeStyle = sectionColor(sec);
      c.lineWidth = 4; c.beginPath();
      for (let s = sec.s0; s <= sec.s1; s += 40) { tr.pointAt(s, p); const [a, b] = this.mp(p.x, p.z); s === sec.s0 ? c.moveTo(a, b) : c.lineTo(a, b); }
      c.stroke();
    }
    for (const sh of race.ships) {
      tr.pointAt(sh.progress, p); const [a, b] = this.mp(p.x, p.z);
      c.fillStyle = sh.racer.color; c.beginPath(); c.arc(a, b, sh === player ? 6 : 4, 0, 7); c.fill();
      if (sh === player) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
    }
  }
}

/** Minimap colour of a track section. */
export function sectionColor(sec: { kind: string; theme?: string }): string {
  if (sec.theme === 'driveCore') return '#7cc4ff';
  if (sec.theme === 'hangar') return '#ffd27a';
  if (sec.theme === 'comet') return '#cfeaff';
  if (sec.theme === 'cloud') return '#5dffa0';
  if (sec.theme === 'frigate') return '#ffb070';
  if (sec.theme === 'ring') return '#e4f2ff';
  if (sec.theme === 'flak') return '#ffa050';
  switch (sec.kind) {
    case 'reactor': return '#ff7040';
    case 'veil': return '#ff6fc4';
    case 'tunnel': return '#ff9ad6';
    case 'ionRail': return '#9ffcff';
    case 'gunDeck': return '#ffc040';
    case 'crossfire': return '#ff4860';
    default: return '#ffb05a';
  }
}
