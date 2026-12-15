/** The credits: the Credits screen on the main menu, and the roll after the championship ending. Edit freely. */
export interface CreditBlock { title: string; lines: string[] }

export const CREDITS: CreditBlock[] = [
  { title: 'Created by', lines: ['Lpierzina'] },
  { title: 'Game design, story and direction', lines: ['Lpierzina'] },
  { title: 'Built with', lines: ['Claude Code'] },
  { title: 'Engine and tools', lines: ['three.js (MIT licence)', 'Vite and TypeScript', 'Electron, for the desktop build'] },
  { title: 'Music and sound', lines: ['Synthesised live in the browser: every engine, blast and heartbeat is made as you play'] },
  { title: 'Thanks', lines: ['Every pilot who flew the Veil', 'and you, waster'] },
];
