import { describe, expect, it } from 'vitest';
import { HALL } from '../../src/config/hall';
import { ITEMS, STORES, type StoreId } from '../../src/config/items';
import { MALL, SHOP_IDS, SHOP_KINDS } from '../../src/config/mall';
import { Ground } from '../../src/stage/city';
import { WARDROBE } from '../../src/config/wear';
import { NPCS } from '../../src/story/script';

describe('駅ビル', () => {
  it('闇商人のほかの店は、すべて館内にあり、店員がいる', () => {
    const inside = (Object.keys(STORES) as StoreId[]).filter((id) => id !== 'dark' && (WARDROBE || id !== 'wear'));
    expect([...SHOP_IDS].sort()).toEqual(inside.sort());
    for (const id of SHOP_IDS) {
      expect(NPCS.find((n) => n.id === `shop-${id}`)?.stage, id).toBe('mall');
      expect(SHOP_KINDS[id].length).toBeGreaterThan(1);
      expect(Math.abs(STORES[id].at[0]), id).toBeGreaterThan(MALL.half);
    }
    for (const d of Object.values(ITEMS)) expect(SHOP_IDS).toContain(d.store);
  });
  it('店どうしは重ならない', () => {
    for (const a of SHOP_IDS)
      for (const b of SHOP_IDS)
        if (a !== b && Math.sign(STORES[a].at[0]) === Math.sign(STORES[b].at[0]))
          expect(Math.abs(STORES[a].at[1] - STORES[b].at[1]), `${a}-${b}`).toBeGreaterThanOrEqual(MALL.wide);
  });
  it('街の入口と案内係は、歩ける所にある', () => {
    const g = new Ground(HALL.rooms, [...HALL.rails, ...HALL.stands]),
      guide = NPCS.find((n) => n.id === 'mall-guide')!;
    expect(g.dist(MALL.gate[0], MALL.gate[1])).toBeGreaterThan(2);
    expect(g.dist(guide.x, guide.z)).toBeGreaterThan(1);
  });
});
