import { describe, expect, it } from 'vitest';
import { OUTFIT_IDS, OUTFITS } from '../../src/config/heroes';
import {
  garment,
  gainsOf,
  gainText,
  lookCode,
  readCode,
  RETIRED,
  SHELF_IDS,
  shelfOf,
  SUIT_PRICE,
  suitText,
  topOf,
  WEAR_IDS,
  PAJAMA,
} from '../../src/config/wear';
import { buyWear, putOn, strip } from '../../src/life/closet';
import { newLife, reviveLife } from '../../src/life/life';
import { needs } from '../../src/render/closet';

describe('服', () => {
  it('パジャマは店にも衣装棚にも並ばない', () => {
    for (const p of Object.values(PAJAMA)) {
      for (const id of Object.values(p.on)) expect(WEAR_IDS).not.toContain(id);
      expect(readCode(lookCode(p.outfit, p.on))).toEqual(p);
    }
  });
  it('どの棚にも品物がそろっている。指輪・ネックレス・イヤリングは別々の棚に並ぶ', () => {
    for (const s of SHELF_IDS)
      expect(WEAR_IDS.filter((id) => shelfOf(id) === s).length, s).toBeGreaterThanOrEqual(
        s === 'neck' ? 4 : ['ring', 'necklace', 'ear'].includes(s) ? 12 : 8,
      );
    expect(shelfOf('chain')).toBe('necklace');
    expect(shelfOf('hoops')).toBe('ear');
    expect(shelfOf('goldring')).toBe('ring');
    expect(shelfOf('whitesneaker')).toBe('shoes');
  });
  it('パンツは、ワイドとバレルが半分より多い', () => {
    const L = WEAR_IDS.filter((id) => shelfOf(id) === 'pants').map(garment);
    expect(L.filter((g) => g.barrel || (g.width ?? 1) > 1.25).length).toBeGreaterThan(L.length / 2);
    expect(L.filter((g) => g.barrel).length).toBeGreaterThanOrEqual(4);
  });
  it('取り扱いをやめた服は、買値を返す。読み直しても二重には返さない', () => {
    const l = newLife(1);
    l.closet.items = ['rider', 'camo', 'chino'] as never;
    l.closet.on = { top: 'camo' } as never;
    const a = reviveLife(JSON.parse(JSON.stringify(l)));
    expect(a.money).toBe(l.money + RETIRED.camo + RETIRED.chino);
    expect(a.closet).toMatchObject({ items: ['rider'], on: {} });
    expect(reviveLife(JSON.parse(JSON.stringify(a))).money).toBe(a.money);
    for (const id of Object.keys(RETIRED)) expect(WEAR_IDS).not.toContain(id);
  });
  it('高級の服に柄は無い', () => {
    for (const id of WEAR_IDS) {
      const g = garment(id);
      if (g.genre === '高級' && g.print) expect(g.print, id).toBe('leather');
    }
  });
  it('革・ブルゾン・パーカーは、背広の型紙ではなく専用の仕立てで作る', () => {
    for (const id of WEAR_IDS) {
      const g = garment(id);
      if (g.part === 'top' && ['革', 'アウトドア', 'ミリタリー', 'スポーツ', 'カジュアル'].includes(g.genre))
        expect(g.style, id).toBeTruthy();
    }
  });
  it('首もとに着けていた首飾りは、古い保存からネックレスへ移る', () => {
    const l = newLife(1);
    l.closet.items = ['chain'];
    l.closet.on = { neck: 'chain' };
    expect(reviveLife(l).closet.on).toEqual({ necklace: 'chain' });
  });
  it('説明の数字は、実際の性能と同じ', () => {
    const { value } = OUTFITS.vest;
    expect(suitText('vest')).toEqual(['体力+10', '足の速さ+25%', '威力+8%', '「技」で使うやる気が3割減る']);
    expect(Math.round((1 - value) * 10)).toBe(3);
    // 文の中の割合と、効き目の値
    const said: Partial<Record<(typeof OUTFIT_IDS)[number], number>> = {
      suit: OUTFITS.suit.value * 10,
      double: (OUTFITS.double.value - 1) * 10,
      blazer: (OUTFITS.blazer.value - 1) * 10,
      knit: (OUTFITS.knit.value - 1) * 100,
      coat: OUTFITS.coat.value * 100,
      three: OUTFITS.three.value,
      tweed: OUTFITS.tweed.value,
    };
    for (const [id, n] of Object.entries(said)) expect(OUTFITS[id as 'suit'].note, id).toContain(String(Math.round(n)));
    for (const id of WEAR_IDS) expect(gainText(garment(id)).length, id).toBeGreaterThan(0);
  });
  it('効果は、着ている物の合計', () => {
    const g = gainsOf('suit', { top: 'rider', bottom: 'slimslacks' });
    expect(g.power).toBeCloseTo(0.18);
    expect(g.keen).toBeCloseTo(0.2);
    expect(g.guard).toBeCloseTo(0.1);
    expect(g.speed).toBeCloseTo(0.1);
    expect(g.hp).toBe(10);
  });
  it('買うとお金が減って持ち物になり、もう一度選ぶと脱ぐ', () => {
    const l = newLife(1);
    l.money = 40_000;
    expect(putOn(l, 'rider')).not.toBe('');
    expect(buyWear(l, 'rider')).toBe('');
    expect(l.money).toBe(2_000);
    expect(buyWear(l, 'mountain')).toBe('お金が足りない');
    putOn(l, 'rider');
    expect(lookCode(l.outfit, l.closet.on)).toBe('suit+rider');
    putOn(l, 'rider');
    expect(l.closet.on).toEqual({});
    putOn(l, 'rider');
    strip(l);
    expect(l.closet.on).toEqual({});
  });
  it('売るのをやめた一式とネクタイは、買値を返してスーツに戻す', () => {
    const { closet: _, ...old } = { ...newLife(1), outfit: 'coat' as const },
      l = reviveLife(old);
    expect([l.outfit, l.closet.sets]).toEqual(['suit', ['suit']]);
    const had = { ...newLife(1), money: 1_000, outfit: 'coat' as const },
      back = reviveLife({
        ...had,
        closet: {
          sets: ['suit', 'coat'],
          items: ['rider', 'redtie' as never],
          on: { top: 'denim', neck: 'redtie' as never },
        },
      });
    expect(back.money).toBe(1_000 + 42_000 + 3_800);
    expect([back.outfit, back.closet]).toEqual(['suit', { sets: ['suit'], items: ['rider'], on: {} }]);
    // 読み込み直しても、二重には返さない
    expect(reviveLife(back).money).toBe(back.money);
  });
  it('着せ替えの鍵から、要る素材が決まる', () => {
    expect(readCode('suit+denim+pleats')).toEqual({ outfit: 'suit', on: { top: 'denim', bottom: 'pleats' } });
    expect(topOf('suit+trench')).toBe('coat');
    expect(needs('f-knit+denim+wideslacks+scarf').sort()).toEqual(['f-coat', 'f-knit', 'f-suit']);
    expect(needs('m-vest')).toEqual(['m-vest']);
  });
  it('一式の値段は、すべて決まっている', () => {
    for (const id of OUTFIT_IDS) expect(SUIT_PRICE[id]).toBeGreaterThanOrEqual(0);
  });
});
