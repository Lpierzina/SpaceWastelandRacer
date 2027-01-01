import type { Platform, Shop, ShopState } from './types';
import { webPlatform } from './web';

/** The app's side of the bridge: android/app/src/main/java/com/spacewasters/wreckracing/MainActivity.java. */
export interface AndroidBridge {
  /** a race started (true) or was left (false): the screen stops turning over, and a drag from its edge is steering */
  racing(on: boolean): void;
  /** out of the app, to whatever the phone showed before */
  leave(): void;
  /** hands a file to the phone, which asks where to put it */
  saveFile(name: string, text: string): void;
}

/** The shop's side of it, only in the app for Google Play: android/app/src/main/java/com/spacewasters/wreckracing/Shop.java. */
export interface AndroidShop {
  /** a ShopState, as JSON. The app says when it has changed with a `spacewasters:shop` event */
  state(): string;
  buy(): void;
  restore(): void;
}

declare global { interface Window { spacewastersAndroid?: AndroidBridge; spacewastersShop?: AndroidShop } }

const NOTES: readonly string[] = ['', 'busy', 'offline', 'failed', 'nothing'] satisfies ShopState['note'][];
/** the app's answer, or (if it makes no sense) a full game not bought yet, from a shop out of reach */
export function shopState(json: string): ShopState {
  let s: Partial<Record<keyof ShopState, unknown>> | null = null;
  try { s = JSON.parse(json); } catch { /* not an answer */ }
  if (!s || typeof s !== 'object') return { owned: false, pending: false, price: '', note: 'offline' };
  return { owned: s.owned === true, pending: s.pending === true, price: typeof s.price === 'string' ? s.price : '',
    note: NOTES.includes(s.note as string) ? s.note as ShopState['note'] : '' };
}
const androidShop = (b: AndroidShop): Shop => ({
  state: () => shopState(b.state()), buy: () => b.buy(), restore: () => b.restore(),
  onChange(cb) { addEventListener('spacewasters:shop', () => cb()); },
});

/** The Android app: the web version (saves, ghosts and achievements in the app's own storage) in a full-screen view. */
export function androidPlatform(b: AndroidBridge, onUnlock: (id: string) => void, shop?: AndroidShop): Platform {
  const web = webPlatform(onUnlock);
  return {
    ...web, shop: shop ? androidShop(shop) : null,
    info: {
      ...web.info, kind: 'android',
      setFullscreen() { /* the app always fills the screen */ },
      onBack(cb) { addEventListener('spacewasters:back', cb); },
      racing: on => b.racing(on), leave: () => b.leave(), saveFile: (name, text) => b.saveFile(name, text),
    },
  };
}
