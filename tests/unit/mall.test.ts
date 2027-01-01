import { describe, expect, it } from 'vitest';
import { ROUTE } from '../../src/config/stages';
import { GATE } from '../../src/config/street';
import { newLife, reviveLife } from '../../src/life/life';
import { HALL } from '../../src/config/hall';
import { ITEMS, STORES, type StoreId } from '../../src/config/items';
import { inMall, MALL, MALL_ROOM, SHOP_IDS, SHOP_KINDS, YARD } from '../../src/config/mall';
import { Ground } from '../../src/stage/city';
import { NPCS } from '../../src/story/script';

describe('駅ビル', () => {
  const ground = new Ground([...HALL.rooms, MALL_ROOM], [...HALL.rails, ...HALL.stands]);
  it('闇商人のほかの店は、すべてビルの中にあり、店員がいる', () => {
    const open = (Object.keys(STORES) as StoreId[]).filter((id) => id !== 'dark' && id !== 'wear');
    expect([...SHOP_IDS].sort()).toEqual(open.sort());
    for (const id of SHOP_IDS) {
      const c = NPCS.find((n) => n.id === `shop-${id}`)!;
      expect(c.stage, id).toBe('akiba');
      expect(inMall(c.x!, c.z!), id).toBe(true);
      expect(SHOP_KINDS[id].length).toBeGreaterThan(1);
      // 店の前まで、歩いて行ける
      expect(ground.dist(MALL.shop + 1.5, STORES[id].at[1]), id).toBeGreaterThan(0.6);
    }
    for (const d of Object.values(ITEMS)) expect(SHOP_IDS).toContain(d.store);
  });
  it('店どうしは重ならず、左右の壁の間に収まる', () => {
    const z = SHOP_IDS.map((id) => STORES[id].at[1]).sort((a, b) => a - b);
    for (let i = 1; i < z.length; i++) expect(z[i] - z[i - 1]).toBeGreaterThanOrEqual(MALL.wide);
    expect(z[0] - MALL.wide / 2).toBeGreaterThanOrEqual(MALL.z0);
    expect(z[2] + MALL.wide / 2).toBeLessThanOrEqual(MALL.z1);
  });
  it('駅を出た所から、広場を横切って中まで、ひと続きで歩ける', () => {
    for (let x = 0; x > MALL.shop + 1; x -= 0.5) expect(ground.dist(x, -0.5), `${x}`).toBeGreaterThan(0.4);
  });
});
describe('初日の手当て', () => {
  it('駅前と薬局は止められる範囲の内側、会社への道は外側', () => {
    const inside = (x: number, z: number) => x > YARD.x0 && x < YARD.x1 && z > YARD.z0;
    const c = NPCS.find((n) => n.id === 'shop-drug')!;
    expect(inside(0, 6.5)).toBe(true);
    expect(inside(c.x!, c.z!)).toBe(true);
    expect(ROUTE.in.some(([x, z]) => !inside(x, z))).toBe(true);
    expect(inside(...GATE)).toBe(false);
  });
  it('済むまで、保存しても残る', () => {
    expect(reviveLife({ day: 1, hurt: true }).hurt).toBe(true);
    expect(newLife(1).hurt).toBeUndefined();
  });
});
