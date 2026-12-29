// Type shims for the plain-JS concept-art painters.
declare module '*/art/ships.js' {
  export const SH: { noFx: boolean; res: number; [k: string]: any };
  export const SHIPS: Record<'scrap' | 'phantom' | 'hauler' | 'drone' | 'bomber' | 'junky', { draw: (c: CanvasRenderingContext2D) => void; notes: [number, number, string][] }>;
}
declare module '*/art/common.js' {
  export const SW: any;
}
