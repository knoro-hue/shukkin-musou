import { KINDS } from '../../src/config/arms';
import { describe, expect, it } from 'vitest';
import { STYLES } from '../../src/config/moves';
import { CAT, CAT_IDS, CATS, PAWS } from '../../src/config/cats';
import { RANK_MAX } from '../../src/config/arms';
import { GACHA } from '../../src/config/gacha';
import { FURNITURE, SLOT_IDS } from '../../src/config/room';
import { armState } from '../../src/life/arms';
import {
  feed,
  freshCat,
  growCat,
  hasPerk,
  myCat,
  pawMenu,
  pawPower,
  pawsOf,
  pawRest,
  pickPaw,
  cared,
  caresLeft,
  tend,
} from '../../src/life/cats';
import { armsOf, draw, giveArm } from '../../src/life/gacha';
import { newLife, nextDay, reviveLife } from '../../src/life/life';
import { comfort, easeHp, furnish } from '../../src/life/room';

describe('猫', () => {
  it('得意な手ははじめから使え、レベルが上がるとほかの手を覚える', () => {
    for (const id of CAT_IDS) {
      expect(pawsOf(id, 1)[0]).toBe(CATS[id].best);
      expect(pawsOf(id, 1).length).toBe(3);
      expect(pawsOf(id, CAT.max).length).toBe(Object.keys(PAWS).length);
    }
  });
  it('世話は1日1回、どれか1つ。育つほど強く、なつくほど休みが短い', () => {
    const l = newLife(1);
    expect(feed(l, 0)).not.toBeNull();
    expect(feed(l, 0)).toBeNull();
    for (const k of ['play', 'brush'] as const) {
      expect(cared(l, k)).toBe(false);
      expect(tend(l, k)).toBeNull();
    }
    expect(caresLeft(l)).toBe(0);
    nextDay(l);
    expect(caresLeft(l)).toBe(1);
    expect([tend(l, 'play'), tend(l, 'brush'), feed(l, 0)].map((q) => q === null)).toEqual([false, true, true]);
    const a = freshCat('kinako'),
      b = freshCat('kinako');
    growCat(b, 1e6);
    b.bond = 100;
    expect(b.lv).toBe(CAT.max);
    expect(pawPower('kinako', b)).toBeGreaterThan(pawPower('kinako', a));
    expect(pawRest(b, 'heal')).toBeLessThan(pawRest(a, 'heal'));
    expect(pawRest(a, 'punch')).toBe(0);
    expect(pawMenu('kinako', b)).not.toContain('punch');
    expect(pawMenu('kinako', { ...b, paw: 'cheer' })[0]).toBe('cheer');
    expect(new Set(pawMenu('kinako', b)).size).toBe(Object.keys(PAWS).length - 1);
    expect(hasPerk(b, 'save')).toBe(true);
  });
  it('覚えていない手は選べない', () => {
    expect(pickPaw(newLife(1), 'claw')).toBe('');
    expect(pickPaw(newLife(1), 'cheer')).not.toBe('');
  });
  it('ほかの猫を連れていた保存は、育ち具合を引き継ぐ', () => {
    const old = { ...newLife(1), cat: 'gin', cats: { gin: { lv: 9, xp: 4, bond: 80, paw: 'claw' }, mike: { lv: 3 } } },
      l = reviveLife(old as never);
    expect(l.cat).toBe('kinako');
    expect(l.cats).toEqual({ kinako: { lv: 9, xp: 4, bond: 80, paw: 'claw' } });
  });
});
describe('部屋', () => {
  it('買った家具は次からただで置ける。快適なほど体力が増える', () => {
    const l = newLife(1);
    l.money = 60_000;
    expect(furnish(l, 'sofa', 2)).toBe('');
    expect(l.money).toBe(0);
    expect(furnish(l, 'sofa', 0)).toBe('');
    expect(furnish(l, 'sofa', 2)).toBe('');
    expect(furnish(l, 'bed', 1)).not.toBe('');
    expect(easeHp(l.room)).toBeGreaterThan(0);
  });
  it('どの場所も、はじめの家具はただで、ほかは有料で快適', () => {
    for (const s of SLOT_IDS)
      FURNITURE[s].forEach((d, i) => {
        expect(d.price > 0).toBe(i > 0);
        expect(d.ease > 0).toBe(i > 0);
      });
  });
  it('キャットタワーがあると、猫が毎晩育つ', () => {
    const l = newLife(1);
    l.room.corner = 1;
    nextDay(l);
    expect(myCat(l).xp).toBeGreaterThan(0);
  });
  it('古い保存や壊れた値を直す', () => {
    const l = reviveLife({ day: 3, cat: 'nobody' as never, room: { sofa: 9 } as never });
    expect(l.room.sofa).toBe(0);
    expect(comfort(l.room)).toBe(0);
    expect(l.gems).toBe(GACHA.gift);
    expect(myCat(l).lv).toBe(1);
  });
});
describe('福引', () => {
  const lcg = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;
  it('画面に出している確率のとおりに当たる', () => {
    const l = newLife(1),
      r = lcg(77),
      n = { 3: 0, 4: 0, 5: 0 };
    l.gems = 1e9;
    for (let i = 0; i < 60_000; i++) {
      l.pity = 0;
      n[draw(l, 1, r)![0].star]++;
    }
    expect(n[5] / 60_000).toBeCloseTo(GACHA.rate5, 2);
    expect(n[4] / 60_000).toBeCloseTo(GACHA.rate4, 2);
  });
  it('10回なら★4以上が必ず入り、天井では★5が出る', () => {
    const l = newLife(1),
      dull = () => 0.999;
    l.gems = 1e6;
    expect(draw(l, 10, dull)!.some((q) => q.star >= 4)).toBe(true);
    l.pity = GACHA.pity - 1;
    expect(draw(l, 1, dull)![0].star).toBe(5);
    expect(l.pity).toBe(0);
  });
  it('カケラは出ない。どの武器も、道具も当たる', () => {
    const l = newLife(1),
      r = lcg(5),
      seen = new Set<string>();
    l.gems = 1e9;
    for (let i = 0; i < 400; i++) for (const q of draw(l, 10, r)!) seen.add(q.name);
    for (const g of Object.values(KINDS))
      for (const k of g)
        expect(
          [...seen].some((q) => q.endsWith(k.name)),
          k.name,
        ).toBe(true);
    expect(Object.keys(l.shards).filter((k) => k !== 'lr')).toEqual([]);
    expect(l.owned.length).toBe(Object.keys(KINDS).length);
  });
  it('ジェムが足りないと回せない', () => {
    const l = newLife(1);
    l.gems = GACHA.ten - 1;
    expect(draw(l, 10)).toBeNull();
    expect(l.gems).toBe(GACHA.ten - 1);
  });
  it('重なると、もう1本手に入り、系統のランクも上がる', () => {
    const l = newLife(1);
    expect(armsOf(5).length).toBe(Object.keys(STYLES).length);
    expect(giveArm(l, 'harisen', 3, 5).fresh).toBe(true);
    expect(l.owned).toContain('harisen');
    giveArm(l, 'harisen', 3, 5);
    expect(armState(l, 'harisen').rank).toBe(1 + GACHA.dupe5);
    expect(armState(l, 'harisen').bag.map((q) => q.kind)).toEqual([3, 3]);
    armState(l, 'harisen').rank = RANK_MAX;
    giveArm(l, 'harisen', 3, 5);
    expect(l.shards.lr).toBe(1);
  });
});
