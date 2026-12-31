import { describe, expect, it } from 'vitest';
import { ART, BACK, FIRST_PARTS, GRADE3, HUMAN, PARTS } from '../../src/render/tier';

describe('種類ごとの画質', () => {
  it('人と技は高、フィールドと建物は低から始める', () => {
    expect(Object.keys(PARTS)).toEqual(Object.keys(FIRST_PARTS));
    expect(FIRST_PARTS).toEqual({ human: 3, art: 3, field: 1, town: 1 });
  });
  it('段は低・中・高だけで、上げるほど細かく、多くなる', () => {
    expect(Object.values(GRADE3)).toEqual(['低', '中', '高']);
    for (const f of [(k: 1 | 2 | 3) => HUMAN[k].ratio, (k: 1 | 2 | 3) => ART[k], (k: 1 | 2 | 3) => BACK[k]]) {
      expect(f(1)).toBeLessThan(f(2));
      expect(f(2)).toBeLessThan(f(3));
    }
  });
});
