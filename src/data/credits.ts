/** The credits: the Credits screen on the main menu, and the roll after the championship ending. Edit freely. */
export interface CreditBlock { title: string; lines: string[] }

export const CREDITS: CreditBlock[] = [
  { title: 'Created by', lines: ['Lucas Pierzina'] },
  { title: 'Game design, story, characters and direction', lines: ['Lucas Pierzina'] },
  { title: 'Engine and tools', lines: ['three.js (MIT licence)', 'Vite and TypeScript', 'Electron, for the desktop build', 'Barlow typeface by Jeremy Tribby (SIL Open Font License)', 'Claude Code'] },
  { title: 'Music and sound', lines: ['Synthesised live in the browser: every engine, blast and heartbeat is made as you play'] },
  { title: 'Thanks', lines: ['Every pilot who flew the Veil', 'and you, waster'] },
];
