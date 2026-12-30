import { describe, expect, it } from 'vitest';
import { defaultSave, stockShips } from '../src/core/save';
import { WINS_PER_MARK, buyNext, fitsTo, nextTier, partStock, prizeFor, resetParts } from '../src/game/economy';
import { MARK_BONUS, PART_LINES, PART_MARKS, marksFitted, noMarks, partLine } from '../src/data/parts';
import { shipStats } from '../src/game/stats';
import { HULLS, QUICK_RACERS, racerById } from '../src/data/racers';
import { TRACKS } from '../src/data/tracks';
import { TRACK06 } from '../src/data/track06';
import { TRACK09 } from '../src/data/track09';
import { TRACK10 } from '../src/data/track10';

describe('economy', () => {
  it('buys tiers in order and deducts credits', () => {
    let save = { ...defaultSave(), credits: 10000 };
    const r1 = buyNext(save, 'scrap', 'engine');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    save = r1.save;
    expect(save.owned.scrap.engine).toBe(1);
    expect(save.credits).toBe(10000 - partLine('engine').tiers[0].price);
    expect(nextTier(save, 'scrap', 'engine')?.tier).toBe(2);
  });
  it('a part goes on one ship: the others stay as they were, and each starts from stock', () => {
    const s0 = { ...defaultSave(), credits: 1e6 };
    for (const k of HULLS) expect(marksFitted(s0.owned[k])).toBe(0);
    const r = buyNext(s0, 'phantom', 'armor'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.save.owned).toEqual({ ...stockShips(), phantom: { ...noMarks(), armor: 1 } });
    expect(marksFitted(s0.owned.phantom)).toBe(0); // (the save it came from is not changed)
    // the next one along is still at Mk I, at Mk I's price
    expect(nextTier(r.save, 'phantom', 'armor')?.tier).toBe(2); expect(nextTier(r.save, 'hauler', 'armor')?.tier).toBe(1);
    // and it flies better for it, and no other does
    for (const q of QUICK_RACERS) (q.ship === 'phantom' ? expect(shipStats(q, r.save)).not : expect(shipStats(q, r.save))).toEqual(shipStats(q, s0));
  });
  it('free parts go on the ship you flew in the campaign, or on your own after a mission in one on loan or a Quick Race', () => {
    const s = defaultSave(); s.campaign.ships = ['scrap', 'drone']; s.campaign.ship = 'drone';
    expect(fitsTo(s, 'phantom', false)).toBe('drone'); expect(fitsTo(s, 'scrap', false)).toBe('drone'); // Quick Race: flown stock
    expect(fitsTo(s, 'scrap', true)).toBe('scrap'); expect(fitsTo(s, 'phantom', true)).toBe('drone');
  });
  it('refuses when credits are short and does not mutate the save', () => {
    const save = { ...defaultSave(), credits: 100 };
    const r = buyNext(save, 'scrap', 'armor');
    expect(r).toEqual({ ok: false, reason: 'credits' });
    expect(save.owned.scrap.armor).toBe(0);
  });
  it('reports maxed lines', () => {
    const save = { ...defaultSave(), credits: 1e6 };
    save.owned.scrap.boost = PART_MARKS;
    expect(buyNext(save, 'scrap', 'boost')).toEqual({ ok: false, reason: 'maxed' });
  });
  it('ten marks a line, dearer each time, +4 at Mk X', () => {
    for (const l of PART_LINES) {
      expect(l.tiers.map(t => t.tier)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      l.tiers.forEach((t, i) => { if (i) expect(t.price).toBeGreaterThan(l.tiers[i - 1].price); });
      for (const t of l.tiers) for (const v of Object.values(t.bonus)) expect(v).toBeCloseTo(t.tier * MARK_BONUS);
    }
    expect(partLine('nanites').tiers.map(t => t.regen)).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5]);
  });
  it('reset parts: every ship back to stock, nothing else touched', () => {
    const save = { ...defaultSave(), credits: 777, specials: ['shieldMk2'], owned: { ...stockShips(), scrap: { engine: 8, thrusters: 3, armor: 5, boost: 0, nanites: 1 }, junky: { ...noMarks(), boost: 4 } } };
    save.campaign = { ...save.campaign, entered: ['c1', 'c2', 'c3'] };
    const r = resetParts(save);
    expect(r.owned).toEqual(stockShips());
    expect({ ...r, owned: save.owned }).toEqual(save);
    expect(save.owned.scrap.engine).toBe(8);
  });
  it('a mark comes into stock with each circuit entered, or every few wins', () => {
    const save = { ...defaultSave(), credits: 1e6 };
    expect(partStock(save)).toBe(1);
    const one = buyNext(save, 'scrap', 'engine'); expect(one.ok).toBe(true); if (!one.ok) return;
    expect(buyNext(one.save, 'scrap', 'engine')).toEqual({ ok: false, reason: 'stock' });
    const c3 = { ...one.save, campaign: { ...one.save.campaign, entered: ['c1', 'c2', 'c3'] } };
    expect(partStock(c3)).toBe(3);
    let s = c3; for (let i = 0; i < 2; i++) { const r = buyNext(s, 'scrap', 'engine'); expect(r.ok).toBe(true); if (r.ok) s = r.save; }
    expect(s.owned.scrap.engine).toBe(3); expect(buyNext(s, 'scrap', 'engine')).toEqual({ ok: false, reason: 'stock' });
    expect(partStock({ ...save, stats: { ...save.stats, wins: WINS_PER_MARK * 2 } })).toBe(3);
    expect(partStock({ ...save, stats: { ...save.stats, wins: 1000 } })).toBe(PART_MARKS);
  });
  it('parts change flight stats', () => {
    const racer = racerById('vex');
    const stock = shipStats(racer, defaultSave());
    const save = defaultSave(); save.owned.scrap.engine = 3; save.owned.scrap.armor = 2;
    const tuned = shipStats(racer, save);
    expect(tuned.maxSpeed).toBeGreaterThan(stock.maxSpeed);
    expect(tuned.maxHull).toBeGreaterThan(stock.maxHull);
    expect(tuned.damageMult).toBeLessThan(stock.damageMult);
  });
  it('pays prizes by place', () => {
    expect([1, 2, 3, 4, 8].map(p => prizeFor(p))).toEqual([5000, 3000, 1500, 250, 250]);
    // a track's purse multiplies the prize money: Thrask Minor pays well, Halcyon Yards better, the Veil Heart the most
    expect(prizeFor(1, TRACK06.purse)).toBe(12500);
    expect(prizeFor(1, TRACK09.purse)).toBe(15000);
    expect(prizeFor(1, TRACK10.purse)).toBe(20000);
    expect(Math.max(...TRACKS.map(t => t.purse ?? 1))).toBe(TRACK10.purse);
    expect(TRACKS.filter(t => t.finishBonus).map(t => t.id)).toEqual(['track09', 'track10']);
  });
});
