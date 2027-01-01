/** the pictures of the tracks' own 3D models (render/trackModel.ts), by track id, made by tools/media/maps.mjs */
const byId = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([f, url]) => [f.replace(/^.*\/|\.webp$/g, ''), url]));
/** on the track cards */
export const TRACK_PICS: Record<string, string> = byId(import.meta.glob<string>('../assets/maps/*.webp', { eager: true, import: 'default' }));
/** on the map in a race: see-through round the lap, drawn through the camera of render/flightMap.ts */
export const FLIGHT_PICS: Record<string, string> = byId(import.meta.glob<string>('../assets/maps/flight/*.webp', { eager: true, import: 'default' }));
