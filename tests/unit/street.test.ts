import { describe, expect, it } from 'vitest';
import { PARTY } from '../../src/config/street';
import { newLife } from '../../src/life/life';
import { NPCS, partyAt } from '../../src/story/script';

describe('道をふさぐ集団', () => {
  it('2組が同じ場所に重ならず、いる日といない日がある', () => {
    let on = 0,
      off = 0;
    for (let day = 1; day <= 365; day++)
      for (const e of [false, true]) {
        const a = partyAt('tour', 7, day, e),
          b = partyAt('pack', 7, day, e);
        if (a >= 0) on++;
        else off++;
        expect(a < PARTY.spots.length && b < PARTY.spots.length).toBe(true);
        if (a >= 0 && b >= 0) expect(a).not.toBe(b);
        const l = newLife(7);
        l.day = day;
        const who = NPCS.filter((n) => n.party && n.when!(l, e));
        expect(who.length).toBe((a >= 0 ? 4 : 0) + (b >= 0 ? 4 : 0));
      }
    expect(on / (on + off)).toBeGreaterThan(0.6);
    expect(off).toBeGreaterThan(50);
  });
});
