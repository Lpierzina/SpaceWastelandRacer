import type { Platform } from './types';
import { webPlatform } from './web';
import { desktopPlatform } from './desktop';
import { androidPlatform } from './android';

export function createPlatform(onUnlock: (id: string) => void): Platform {
  if (window.spacewasteDesktop) return desktopPlatform(window.spacewasteDesktop, onUnlock);
  return window.spacewastersAndroid ? androidPlatform(window.spacewastersAndroid, onUnlock, window.spacewastersShop) : webPlatform(onUnlock);
}
export * from './types';
