import { afterEach, describe, expect, it, vi } from 'vitest';
import java from '../android/app/src/main/java/com/spacewasters/wreckracing/MainActivity.java?raw';
import gradle from '../android/app/build.gradle?raw';
import { touchFirst } from '../src/core/input';
import { androidPlatform, type AndroidBridge } from '../src/platform/android';

const bridge = () => ({ racing: vi.fn(), leave: vi.fn(), saveFile: vi.fn() } satisfies AndroidBridge);
afterEach(() => { vi.unstubAllGlobals(); });

describe('the Android app', () => {
  it('is the web version, always full screen, that leaves by the back button and not by a Quit button', () => {
    const p = androidPlatform(bridge(), () => {});
    expect(p.info.kind).toBe('android'); expect(p.info.canQuit).toBe(false); expect(p.steam).toBeNull();
    const doc = { documentElement: { requestFullscreen: vi.fn() }, fullscreenElement: null }; vi.stubGlobal('document', doc);
    p.info.setFullscreen(true); expect(doc.documentElement.requestFullscreen).not.toHaveBeenCalled();
  });
  it('starts as a touch game even with a mouse attached; a browser goes by its main pointer', () => {
    vi.stubGlobal('window', { spacewastersAndroid: bridge() }); vi.stubGlobal('matchMedia', () => ({ matches: false })); expect(touchFirst()).toBe(true);
    vi.stubGlobal('window', {}); expect(touchFirst()).toBe(false);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' })); expect(touchFirst()).toBe(true);
  });
  it('passes the game\'s calls to the app, and the phone\'s back button to the game', () => {
    const page = new EventTarget(); vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    const b = bridge(), { info } = androidPlatform(b, () => {}), back = vi.fn();
    info.racing?.(true); expect(b.racing).toHaveBeenCalledWith(true);
    info.saveFile?.('save.json', '{}'); expect(b.saveFile).toHaveBeenCalledWith('save.json', '{}');
    info.leave?.(); expect(b.leave).toHaveBeenCalledTimes(1);
    info.onBack?.(back); page.dispatchEvent(new Event('spacewasters:back')); expect(back).toHaveBeenCalledTimes(1);
  });
  it('the app has every call the game makes, under the same names', () => {
    const calls = [...java.matchAll(/@JavascriptInterface\s+public void (\w+)\(([^)]*)\)/g)].map(m => [m[1], m[2] ? m[2].split(',').length : 0]);
    expect(Object.fromEntries(calls)).toEqual({ racing: 1, leave: 0, saveFile: 2 });
    expect(java).toContain("dispatchEvent(new Event('spacewasters:back'))"); expect(java).toContain('"spacewastersAndroid"');
  });
  it('keeps the address the saves belong to, and the name the store knows it by', () => {
    expect(java).toContain('HOST = "appassets.androidplatform.net"'); // changing either loses every player's save
    expect(gradle).toContain("applicationId = 'com.spacewasters.wreckracing'");
  });
  it('knows the type of every file the build puts in the app', () => {
    const types = [...java.slice(java.indexOf('Map.of(')).split(');')[0].matchAll(/"(\w+)", "[\w/+-]+"/g)].map(m => m[1]);
    for (const t of ['html', 'js', 'css', 'webp', 'png', 'jpg', 'svg', 'woff2', 'webmanifest']) expect(types, t).toContain(t);
  });
});
