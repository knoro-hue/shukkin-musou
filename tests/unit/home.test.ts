import { describe, expect, it } from 'vitest';
import { CAT, CAT_IDS, CATS, PAWS } from '../../src/config/cats';
import { FURNITURE, SLOT_IDS } from '../../src/config/room';
import {
  feed,
  freshCat,
  growCat,
  hasPerk,
  myCat,
  pawPower,
  pawsOf,
  pawRest,
  whim,
  cared,
  caresLeft,
  tend,
} from '../../src/life/cats';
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
    const a = freshCat(),
      b = freshCat();
    growCat(b, 1e6);
    b.bond = 100;
    expect(b.lv).toBe(CAT.max);
    expect(pawPower('kinako', b, 'heal')).toBeGreaterThan(pawPower('kinako', a, 'heal'));
    expect(pawRest(b, 'heal')).toBeLessThan(pawRest(a, 'heal'));
    expect(hasPerk(b, 'save')).toBe(true);
  });
  it('戦いの手はくじで決まる。回復と手助けが多く、体力が満タンなら癒やさない', () => {
    const s = { ...freshCat(), lv: CAT.max },
      draw = (hp: number, ok = (_: string) => true) =>
        Array.from({ length: 200 }, (_, i) => whim('kinako', s, hp, ok, (i + 0.5) / 200)),
      share = (L: unknown[], ...k: string[]) => L.filter((p) => k.includes(p as string)).length / L.length;
    expect(draw(1)).not.toContain('heal');
    expect(share(draw(0.7), 'heal', 'cheer', 'lure', 'steal')).toBeGreaterThan(0.8);
    expect(share(draw(0.2), 'heal')).toBeGreaterThan(0.6);
    expect(draw(0.2, (p) => p !== 'heal')).not.toContain('heal');
    expect(whim('kinako', s, 0.2, () => false)).toBeNull();
    for (const p of draw(0.7)) expect(pawsOf('kinako', CAT.max)).toContain(p);
  });
  it('ほかの猫を連れていた保存は、育ち具合を引き継ぐ', () => {
    const old = { ...newLife(1), cat: 'gin', cats: { gin: { lv: 9, xp: 4, bond: 80, paw: 'claw' }, mike: { lv: 3 } } },
      l = reviveLife(old as never);
    expect(l.cat).toBe('kinako');
    expect(l.cats).toEqual({ kinako: { lv: 9, xp: 4, bond: 80 } });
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
    expect(myCat(l).lv).toBe(1);
  });
});
