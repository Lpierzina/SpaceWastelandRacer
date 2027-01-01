/** the pictures on the track cards, by track id: each the track's own model (render/trackModel.ts), made by tools/media/maps.mjs */
const files = import.meta.glob<string>('../assets/maps/*.webp', { eager: true, import: 'default' });
export const TRACK_PICS: Record<string, string> = Object.fromEntries(Object.entries(files).map(([f, url]) => [f.replace(/^.*\/|\.webp$/g, ''), url]));
