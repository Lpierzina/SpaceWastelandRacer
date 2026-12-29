import { describe, expect, it } from 'vitest';
import { defaultSave, deserialize, migrate, parseSave, serialize, stockShips, SAVE_VERSION } from '../src/core/save';
import { marksPrice, noMarks, partLine, type PartCategory } from '../src/data/parts';
import { shipState } from '../src/game/campaign';

describe('save', () => {
  it('shows the ghost in Time Trials by default, and remembers the Quick Race mode', () => {
    const d = defaultSave();
    expect(d.settings.ghost).toBe('trial');
    expect(d.quickMode).toBe('race');
    // a save from before ghosts: the defaults; anything unknown is put right
    const old = JSON.parse(serialize(d)); delete old.settings.ghost; delete old.quickMode;
    expect(deserialize(JSON.stringify(old)).settings.ghost).toBe('trial');
    expect(deserialize(JSON.stringify(old)).quickMode).toBe('race');
    const odd = { ...old, quickMode: 'drag', settings: { ...old.settings, ghost: 'sometimes' } };
    expect(deserialize(JSON.stringify(odd)).settings.ghost).toBe('trial');
    expect(deserialize(JSON.stringify(odd)).quickMode).toBe('race');
    const set = { ...old, quickMode: 'trial', settings: { ...old.settings, ghost: 'all' } };
    expect(deserialize(JSON.stringify(set)).settings.ghost).toBe('all');
    expect(deserialize(JSON.stringify(set)).quickMode).toBe('trial');
    // the ghosts are not in the save
    expect(serialize(d)).not.toMatch(/ghosts/);
  });
  it('round-trips', () => {
    const s = defaultSave(); s.credits = 1234; s.campaign.ships = ['scrap', 'drone']; s.owned.drone.engine = 2;
    expect(deserialize(serialize(s))).toEqual(s);
  });
  it('migrates v1 part lists', () => {
    const m = migrate({ version: 1, credits: 500, parts: ['engine:2', 'armor:1', 'bogus:3'] });
    expect(m.version).toBe(SAVE_VERSION);
    // three tiers then, ten marks now: tier 2 is Mk V, tier 1 Mk III (never fewer stats than before)
    expect(m.owned).toEqual({ ...stockShips(), scrap: { ...noMarks(), engine: 5, armor: 3 } });
    expect(m.credits).toBe(500);
    expect(m.accomplishments.blackBox.done).toBe(false);
  });
  it('moves three-tier parts to marks once (v8), and leaves marks alone after', () => {
    const v7 = migrate({ ...defaultSave(), version: 7, owned: { engine: 3, thrusters: 2, armor: 1, boost: 0, nanites: 3 } });
    expect(v7.owned.scrap).toEqual({ engine: 8, thrusters: 5, armor: 3, boost: 0, nanites: 8 });
    expect(migrate(JSON.parse(serialize(v7))).owned).toEqual(v7.owned);
    expect(migrate({ ...defaultSave(), owned: { ...stockShips(), scrap: { ...noMarks(), engine: 99, armor: 'x' }, tank: { engine: 3 } } }).owned).toEqual({ ...stockShips(), scrap: { ...noMarks(), engine: 10 } });
  });
  it('one set of parts for every ship (before v9) stays on one ship: the one you fly in the campaign', () => {
    const marks = { engine: 6, thrusters: 3, armor: 5, boost: 3, nanites: 5 }, v8 = { ...defaultSave(), version: 8, owned: marks };
    expect(migrate({ ...v8, lastRacer: 'junky' }).owned).toEqual({ ...stockShips(), scrap: marks }); // (Quick Races are flown stock)
    const c = { ...v8.campaign, entered: ['c1'], ships: ['scrap', 'hauler'], ship: 'hauler' };
    const camp = migrate({ ...v8, lastRacer: 'junky', campaign: c });
    expect(camp.owned).toEqual({ ...stockShips(), hauler: marks }); expect(camp.credits).toBe(v8.credits);
    // once: loaded again, nothing moves
    expect(migrate(JSON.parse(serialize({ ...camp, campaign: { ...camp.campaign, ship: 'scrap' } }))).owned).toEqual(camp.owned);
  });
  it('parts work in the campaign only (v10): those on ships you don\'t have there are refunded in full, once', () => {
    const v9 = { ...defaultSave(), version: 9, credits: 1000, lastShip: 'junky', owned: { ...stockShips(), scrap: { ...noMarks(), engine: 2 }, drone: { ...noMarks(), armor: 1 }, junky: { ...noMarks(), engine: 3, boost: 1 } } };
    const cost = (c: PartCategory, n: number) => partLine(c).tiers.slice(0, n).reduce((a, t) => a + t.price, 0);
    const s = migrate(v9);
    expect(s.owned).toEqual({ ...stockShips(), scrap: { ...noMarks(), engine: 2 } });
    expect(s.credits).toBe(1000 + cost('armor', 1) + cost('engine', 3) + cost('boost', 1)); expect(marksPrice(v9.owned.junky)).toBe(cost('engine', 3) + cost('boost', 1));
    expect(s).not.toHaveProperty('lastShip');
    expect(migrate(JSON.parse(serialize(s)))).toEqual(s);
    // a ship you own there keeps its parts
    const own = migrate({ ...v9, campaign: { ...v9.campaign, ships: ['scrap', 'drone'] } });
    expect(own.owned.drone.armor).toBe(1); expect(own.credits).toBe(1000 + cost('engine', 3) + cost('boost', 1));
  });
  it('survives corrupt data', () => {
    expect(deserialize('{not json')).toEqual(defaultSave());
    expect(migrate(null)).toEqual(defaultSave());
    expect(migrate({ credits: -50 }).credits).toBe(0);
  });
  it('carries v2 "missions" over as accomplishments and starts a fresh campaign', () => {
    const m = migrate({ version: 2, missions: { blackBox: { progress: 2, done: false, found: ['bb1', 'bb2'] }, titanWin: { progress: 1, done: true } } });
    expect(m.accomplishments.blackBox.progress).toBe(2);
    expect(m.accomplishments.titanWin.done).toBe(true);
    expect(m.accomplishments.siegeWin.done).toBe(false);
    expect('missions' in m).toBe(false);
    expect(m.campaign).toEqual({ introSeen: false, entered: [], done: [], logs: [], unread: [], faction: null, ships: ['scrap'], ship: 'scrap', scenes: [] });
  });
  it('keeps only valid campaign entries', () => {
    const m = migrate({ version: 3, campaign: { introSeen: true, entered: ['c1', 7, null], done: 'x', logs: ['log-a'] } });
    expect(m.campaign).toEqual({ introSeen: true, entered: ['c1'], done: [], logs: ['log-a'], unread: [], faction: null, ships: ['scrap'], ship: 'scrap', scenes: [] });
  });
  it('v4 pilots who passed the old Hauler trial at Titan\'s Fall can still buy her; circuit cut-scenes are remembered', () => {
    const v4 = migrate({ version: 4, campaign: { done: ['c1-claim', 'c2-tow'], ships: ['scrap'] } });
    expect(shipState(v4, 'hauler')).toBe('forSale');
    expect(shipState(migrate({ version: 4, campaign: { done: ['c1-claim'] } }), 'hauler')).not.toBe('forSale');
    // from v5 on, c2-tow is the Tow Line: passing it does not put the Hauler on sale
    expect(shipState(migrate({ version: 5, campaign: { done: ['c2-tow'] } }), 'hauler')).not.toBe('forSale');
    expect(migrate({ version: 5, campaign: { scenes: ['c4', 9] } }).campaign.scenes).toEqual(['c4']);
  });
  it('v3 saves start the campaign in a Scrapper with no people chosen; v4 keeps only valid ships', () => {
    const m = migrate({ version: 4, campaign: { faction: 'thrask', ships: ['hauler', 'bogus', 3], ship: 'phantom' } });
    expect(m.campaign.faction).toBe('thrask');
    expect(m.campaign.ships).toEqual(['scrap', 'hauler']);
    expect(m.campaign.ship).toBe('scrap');
    const n = migrate({ version: 4, campaign: { faction: 'pirates', ships: ['scrap', 'drone'], ship: 'drone' } });
    expect(n.campaign.faction).toBe(null);
    expect(n.campaign.ship).toBe('drone');
  });
  it('fills new settings fields for old saves', () => {
    const m = migrate({ version: 2, settings: { master: 0.3 } });
    expect(m.settings.master).toBe(0.3);
    expect(m.settings.quality).toBe('medium');
  });
});

describe('save files (export / import)', () => {
  it('a saved game reads back the same, and the How to play card stays seen', () => {
    const s = defaultSave(); s.credits = 12345; s.tips = ['howto']; s.settings.difficulty = 'hard';
    const back = parseSave(serialize(s))!;
    expect(back.credits).toBe(12345);
    expect(back.tips).toEqual(['howto']);
    expect(back.settings.difficulty).toBe('hard');
  });
  it('anything that is not a save is refused', () => {
    for (const t of ['', 'hello', '[]', 'null', '{"a":1}', '{"version":"7","credits":5}']) expect(parseSave(t)).toBeNull();
  });
});
