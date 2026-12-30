import vex from '../assets/portraits/vex.webp';
import nyla from '../assets/portraits/nyla.webp';
import grokk from '../assets/portraits/grokk.webp';
import k7 from '../assets/portraits/k7.webp';
import bomber from '../assets/portraits/bomber.webp';
import junky from '../assets/portraits/junky.webp';
import { SPEAKERS, type Speaker } from '../data/campaign';

/** Racer portraits (cropped from the concept sheets); the Court and Pip get a badge instead. */
const PORTRAITS: Partial<Record<Speaker, string>> = { vex, nyla, grokk, k7, bomber, junky };
const BADGES: Partial<Record<Speaker, string>> = { court: 'VC', pip: 'PIP' };

export function portrait(s: Speaker, cls = 'face'): string {
  const src = PORTRAITS[s], c = SPEAKERS[s].color;
  return src ? `<img class="${cls}" src="${src}" alt="" style="--c:${c}">` : `<div class="${cls} badge" style="--c:${c}">${BADGES[s] ?? '?'}</div>`;
}

/** A speaker's portrait with their name, role and a line of dialogue. */
export function speakerCard(s: Speaker, text: string, cls = ''): string {
  const sp = SPEAKERS[s];
  return `<div class="spk ${cls}" style="--c:${sp.color}">${portrait(s)}<div class="say"><div class="who"><b>${sp.name}</b><span>${sp.role}</span></div><p>${text}</p></div></div>`;
}
