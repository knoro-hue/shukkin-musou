import { describe, expect, it } from 'vitest';
import { GACHA } from '../../src/config/gacha';
import { armState } from '../../src/life/arms';
import { rankPrice } from '../../src/config/arms';
import { NODES } from '../../src/config/crystal';
import { blockOf, isNext } from '../../src/life/crystal';
import { boardOpen, COACH, coachOf, prepare } from '../../src/life/coach';
import { newLife, reviveLife } from '../../src/life/life';

describe('週の始めの案内', () => {
  it('2週目に福引・強化・防具、3週目に結晶盤', () => {
    const l = newLife(1);
    expect(coachOf(l)).toBe(-1);
    l.day = 8;
    expect(COACH[coachOf(l)]).toEqual(['gacha', 'forge', 'wear']);
    l.coached = 1;
    expect(coachOf(l)).toBe(-1);
    expect(boardOpen(l)).toBe(false);
    l.day = 15;
    expect(COACH[coachOf(l)]).toEqual(['board']);
    l.coached = 2;
    expect(coachOf(l)).toBe(-1);
    expect(boardOpen(l)).toBe(true);
  });
  it('案内では、その場で1回試せるだけの元手を渡す', () => {
    const l = newLife(1);
    l.money = l.gems = 0;
    prepare(l, 'gacha');
    expect(l.gems).toBe(GACHA.ten);
    prepare(l, 'forge');
    expect(l.money).toBeGreaterThanOrEqual(rankPrice(armState(l, l.gear).rank).money!);
    prepare(l, 'board');
    expect(
      blockOf(
        l,
        NODES.find((q) => isNext(l, q))!,
      ),
    ).toBe('');
  });
  it('すでに先の週まで進んだ保存では、結晶盤をそのまま使える', () => {
    expect(boardOpen(reviveLife({ day: 40 }))).toBe(true);
    expect(reviveLife({ day: 3 }).coached).toBe(0);
  });
});
