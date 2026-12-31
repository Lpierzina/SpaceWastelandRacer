import { afterEach, describe, expect, it, vi } from 'vitest';
import java from '../android/app/src/main/java/com/spacewasters/wreckracing/MainActivity.java?raw';
import gradle from '../android/app/build.gradle?raw';
import { touchFirst } from '../src/core/input';
import { androidPlatform, shopState, type AndroidBridge } from '../src/platform/android';

/** the app's Java by file name: main (every build), debug (the test app) and release (the store's) */
const files = import.meta.glob<string>('../android/app/src/*/java/**/*.java', { query: '?raw', import: 'default', eager: true });
const source = (set: string, name: string) => files[`../android/app/src/${set}/java/com/spacewasters/wreckracing/${name}.java`];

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
    expect(java).toContain("dispatchEvent(new Event('spacewasters:"); expect(java).toContain('tell("back")'); expect(java).toContain('"spacewastersAndroid"');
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

describe('the full game for sale in the Android app', () => {
  const state = (s: object) => JSON.stringify({ owned: false, pending: false, price: '', note: '', ...s });

  it('has nothing for sale where the app has no shop', () => { expect(androidPlatform(bridge(), () => {}).shop).toBeNull(); });

  it('asks the app for the state, passes on buying and restoring, and hears when something changes', () => {
    const page = new EventTarget(); vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    let now = state({ price: '$4.99' }); const app = { state: () => now, buy: vi.fn(), restore: vi.fn() };
    const shop = androidPlatform(bridge(), () => {}, app).shop!, news = vi.fn(); shop.onChange(news);
    expect(shop.state()).toEqual({ owned: false, pending: false, price: '$4.99', note: '' });
    shop.buy(); expect(app.buy).toHaveBeenCalledTimes(1); shop.restore(); expect(app.restore).toHaveBeenCalledTimes(1);
    now = state({ owned: true }); page.dispatchEvent(new Event('spacewasters:shop')); expect(news).toHaveBeenCalledTimes(1); expect(shop.state().owned).toBe(true);
  });

  it('never takes an answer it can\'t read for a purchase', () => {
    for (const odd of ['', 'null', '[]', '"yes"', '{"owned":"true"}', '{"owned":1,"note":"what"}', 'undefined']) expect(shopState(odd).owned, odd).toBe(false);
    expect(shopState('oops').note).toBe('offline'); expect(shopState('{"note":"what"}').note).toBe('');
  });

  it('the app has the same calls and the same words for how it went', () => {
    const shop = source('main', 'Shop');
    expect([...shop.matchAll(/@JavascriptInterface\s+public (\w+) (\w+)\(\)/g)].map(m => `${m[1]} ${m[2]}`)).toEqual(['String state', 'void buy', 'void restore']);
    for (const note of [...shop.matchAll(/(?:QUIET|BUSY|OFFLINE|FAILED|NOTHING) = "(\w*)"/g)].map(m => m[1])) expect(shopState(state({ note })).note).toBe(note);
    expect([...shop.matchAll(/\.put\("(\w+)"/g)].map(m => m[1])).toEqual(['owned', 'pending', 'price', 'note']);
    expect(java).toContain('"spacewastersShop"'); expect(java).toContain('tell("shop")');
  });

  it('the store\'s version sells through Google; the pretend shop is in the test app alone', () => {
    expect(source('release', 'Shops')).toContain('new PlayShop('); expect(source('debug', 'Shops')).toContain('new PretendShop(');
    for (const [path, text] of Object.entries(files)) if (!path.includes('/src/debug/')) expect(/Pretend/.test(text), path).toBe(false);
    expect(gradle).toMatch(/com\.android\.billingclient:billing:(?:[89]|\d\d)\./); // Google takes nothing older from August 2026
  });

  it('hands over what was paid for, once it is paid, and tells Google so', () => {
    const play = source('main', 'PlayShop');
    expect(play).toContain('PurchaseState.PURCHASED'); expect(play).toContain('acknowledgePurchase('); expect(play).toContain('enablePendingPurchases(');
    expect(play).not.toContain('consumeAsync'); // that would let it be bought twice
  });
});
