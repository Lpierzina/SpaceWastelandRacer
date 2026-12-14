import { describe, expect, it } from 'vitest';
import { defaultSave } from '../src/core/save';
import { buyNext, nextTier, prizeFor } from '../src/game/economy';
import { shipStats } from '../src/game/stats';
import { racerById } from '../src/data/racers';
import { TRACKS } from '../src/data/tracks';
import { TRACK06 } from '../src/data/track06';
import { TRACK09 } from '../src/data/track09';
import { TRACK10 } from '../src/data/track10';

describe('economy', () => {
  it('buys tiers in order and deducts credits', () => {
    let save = { ...defaultSave(), credits: 10000 };
    const r1 = buyNext(save, 'engine');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    save = r1.save;
    expect(save.owned.engine).toBe(1);
    expect(save.credits).toBe(10000 - 1500);
    expect(nextTier(save, 'engine')?.tier).toBe(2);
  });
  it('refuses when credits are short and does not mutate the save', () => {
    const save = { ...defaultSave(), credits: 100 };
    const r = buyNext(save, 'armor');
    expect(r).toEqual({ ok: false, reason: 'credits' });
    expect(save.owned.armor).toBe(0);
  });
  it('reports maxed lines', () => {
    const save = { ...defaultSave(), credits: 1e6 };
    save.owned.boost = 3;
    expect(buyNext(save, 'boost')).toEqual({ ok: false, reason: 'maxed' });
  });
  it('parts change flight stats', () => {
    const racer = racerById('vex');
    const stock = shipStats(racer, defaultSave());
    const save = defaultSave(); save.owned.engine = 3; save.owned.armor = 2;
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
