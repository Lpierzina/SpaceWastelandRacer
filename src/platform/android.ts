import type { Platform } from './types';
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

declare global { interface Window { spacewastersAndroid?: AndroidBridge } }

/** The Android app: the web version (saves, ghosts and achievements in the app's own storage) in a full-screen view. */
export function androidPlatform(b: AndroidBridge, onUnlock: (id: string) => void): Platform {
  const web = webPlatform(onUnlock);
  return {
    ...web,
    info: {
      ...web.info, kind: 'android',
      setFullscreen() { /* the app always fills the screen */ },
      onBack(cb) { addEventListener('spacewasters:back', cb); },
      racing: on => b.racing(on), leave: () => b.leave(), saveFile: (name, text) => b.saveFile(name, text),
    },
  };
}
