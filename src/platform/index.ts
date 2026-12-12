import type { Platform } from './types';
import { webPlatform } from './web';
import { desktopPlatform } from './desktop';

export function createPlatform(onUnlock: (id: string) => void): Platform {
  return window.spacewasteDesktop ? desktopPlatform(window.spacewasteDesktop, onUnlock) : webPlatform(onUnlock);
}
export * from './types';
