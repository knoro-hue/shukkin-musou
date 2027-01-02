import { describe, expect, it } from 'vitest';
import { BAG_MAX, ITEM_IDS, ITEMS, STARTER_BAG, STORES, type StoreId } from '../../src/config/items';
import { HERO_IDS, HEROES } from '../../src/config/heroes';
import { buyItem, held, itemNote, spendItem } from '../../src/life/items';
import { newLife, reviveLife } from '../../src/life/life';
import { ITEM } from '../../src/ui/glyphs';

describe('道具', () => {
  it('はじめから少しだけ持ち、使うと減る', () => {
    const l = newLife(1);
    expect(l.bag).toEqual(STARTER_BAG);
    for (let i = 0; i < STARTER_BAG.cooler!; i++) expect(spendItem(l, 'cooler')).toBe(true);
    expect(spendItem(l, 'cooler')).toBe(false);
    expect(held(l).map((q) => q.id)).toEqual(Object.keys(STARTER_BAG).filter((k) => k !== 'cooler'));
  });
  it('お金と持てる数を守って買える', () => {
    const l = newLife(1);
    l.money = 0;
    expect(buyItem(l, 'salve')).toContain('お金');
    l.money = 1e6;
    l.bag = {};
    for (let i = 0; i < BAG_MAX; i++) expect(buyItem(l, 'salve')).toBe('');
    expect(buyItem(l, 'salve')).not.toBe('');
    expect(l.money).toBe(1e6 - ITEMS.salve.price * BAG_MAX);
  });
  it('どの店にも品があり、どの品にも効き目と絵がある', () => {
    for (const s of Object.keys(STORES) as StoreId[])
      expect(s === 'dark' || s === 'wear' || ITEM_IDS.some((i) => ITEMS[i].store === s), s).toBe(true);
    for (const i of ITEM_IDS) {
      const d = ITEMS[i];
      expect(!!(d.heal || d.fury || d.cool || d.self || d.foes), i).toBe(true);
      expect(itemNote(i), i).not.toBe('');
      expect(ITEM[i], i).toBeTruthy();
    }
    expect(new Set(Object.values(ITEM)).size).toBe(ITEM_IDS.length + 1);
  });
  it('古い保存には配り、壊れた数は直す', () => {
    expect(reviveLife({ day: 3 }).bag).toEqual(STARTER_BAG);
    // やめた食べ物は、ほかの道具に替わる
    expect(reviveLife({ day: 3, bag: { coffee: 2, meal: 1, salve: 3 } as never }).bag).toEqual({ drink: 2, salve: 4 });
    expect(reviveLife({ day: 3, bag: { bandage: 99, cake: -1, x: 3 } as never }).bag).toEqual({ bandage: BAG_MAX });
  });
  it('はじめの武器は、刀', () => {
    for (const h of HERO_IDS) expect(HEROES[h].weapon).toBe('harisen');
  });
});
