import { describe, expect, it } from 'vitest';
import { FORGE, FX, FX_IDS } from '../../src/config/affix';
import { addPiece, craftOf, lockPiece, recast, rollFx, sellPiece, starOf, usePiece } from '../../src/life/affix';
import { armOf, armState, PLAIN } from '../../src/life/arms';
import { draw } from '../../src/life/gacha';
import { newLife, reviveLife } from '../../src/life/life';
import { collect } from '../../src/life/spoils';

const lcg = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;
describe('武器の特殊効果', () => {
  it('等級が上がるほど強く、説明の文が出る', () => {
    for (const id of FX_IDS) {
      const { v, note } = FX[id];
      expect(v[1], id).toBeGreaterThan(v[0]);
      expect(v[2], id).toBeGreaterThan(v[1]);
      for (const k of v) expect(note(k), id).toMatch(/[0-9]/);
    }
  });
  it('★ごとの数に収まり、同じ効果は重ならない。鑑定が上がるほど、多く強く付く', () => {
    const mean = (craft: number, star: 3 | 4 | 5) => {
      const l = newLife(1),
        r = lcg(9);
      l.craft = craft;
      let n = 0,
        top = 0;
      for (let i = 0; i < 4000; i++) {
        const fx = rollFx(l, star, r);
        expect(fx.length).toBeGreaterThanOrEqual(FORGE.slots[star][0]);
        expect(fx.length).toBeLessThanOrEqual(FORGE.slots[star][1]);
        expect(new Set(fx.map((q) => q[0])).size).toBe(fx.length);
        n += fx.length;
        top += fx.filter((q) => q[1] === 2).length;
      }
      return [n / 4000, top / 4000];
    };
    const most = FORGE.need * FORGE.max ** 2;
    for (const star of [3, 4, 5] as const) {
      const [a, b] = [mean(0, star), mean(most, star)];
      expect(b[0]).toBeGreaterThan(a[0] * 1.1);
      expect(b[1]).toBeGreaterThan(a[1] * 3);
    }
  });
  it('引くほど、倒すほど、鑑定が上がる', () => {
    const l = newLife(1);
    l.gems = 1e6;
    draw(l, 10, lcg(3));
    expect(l.craft).toBe(FORGE.pull * 10);
    collect(l, [{ id: 'walker', lv: 1 }]);
    expect(l.craft).toBe(FORGE.pull * 10 + FORGE.kill);
    expect(craftOf(l).left).toBeGreaterThan(0);
    l.craft = 1e9;
    expect(craftOf(l)).toEqual({ lv: FORGE.max, left: 0 });
  });
  it('装備した1本の効果だけが働く', () => {
    const l = newLife(1),
      q = addPiece(l, 'fists', 1, [
        ['atk', 2],
        ['fury', 2],
      ]),
      bare = armOf(armState(l, 'fists'), 'fists');
    expect(bare.fx).toEqual({});
    expect(usePiece(l, 'fists', q.uid)).toBe('');
    const a = armOf(armState(l, 'fists'), 'fists');
    expect(a.kind).toBe(1);
    expect(a.fx.fury).toBe(FX.fury.v[2]);
    expect(a.atk).toBeGreaterThan(PLAIN.atk + FX.atk.v[2]);
    expect(usePiece(l, 'fists', 99)).not.toBe('');
  });
  it('打ち直しはお金がかかり、付いている数は減らない', () => {
    const l = newLife(1),
      q = addPiece(l, 'fists', 0, [
        ['atk', 0],
        ['crit', 0],
      ]);
    l.money = 0;
    expect(recast(l, 'fists', q.uid)).toContain('お金');
    l.money = 1e9;
    for (let i = 0; i < 60; i++) {
      expect(recast(l, 'fists', q.uid)).toBe('');
      expect(q.fx.length).toBeGreaterThanOrEqual(2);
    }
    expect(l.money).toBe(1e9 - 60 * FORGE.recastYen[starOf('fists', 0)]);
  });
  it('装備中と鍵付きは手放せず、あふれても残る', () => {
    const l = newLife(1),
      s = armState(l, 'fists'),
      keep = addPiece(l, 'fists', 0, []);
    expect(sellPiece(l, 'fists', s.use)).not.toBe('');
    lockPiece(l, 'fists', keep.uid);
    expect(sellPiece(l, 'fists', keep.uid)).not.toBe('');
    const { money } = l;
    for (let i = 0; i < FORGE.bag + 10; i++) addPiece(l, 'fists', 1, [['atk', 2]]);
    expect(s.bag.length).toBe(FORGE.bag);
    expect(s.bag.some((q) => q.uid === s.use) && s.bag.includes(keep)).toBe(true);
    expect(l.money).toBeGreaterThan(money);
  });
  it('保存しても残り、種類ごとに1つだった頃の保存も読める', () => {
    const l = newLife(1);
    usePiece(l, 'fists', addPiece(l, 'fists', 3, [['leech', 1]]).uid);
    expect(reviveLife(JSON.parse(JSON.stringify(l))).arms.fists).toEqual(l.arms.fists);
    const old = reviveLife({ arms: { fists: { rank: 7, kind: 3, kinds: [0, 3], nodes: [] } } } as never).arms.fists!;
    expect([old.rank, old.bag.map((q) => q.kind), armOf(old, 'fists').kind]).toEqual([7, [0, 3], 3]);
  });
});
