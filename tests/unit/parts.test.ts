import { describe, expect, it } from 'vitest';
import { FIRST_PARTS, ART, AUTO_BACK, AUTO_PARTS, BACK, GRADE3, HUMAN, PARTS } from '../../src/render/tier';

describe('種類ごとの画質', () => {
  it('人と技は高、フィールドと建物は低から始める', () => {
    expect(Object.keys(PARTS)).toEqual(Object.keys(AUTO_PARTS));
    expect(FIRST_PARTS).toEqual({ human: 3, art: 3, field: 1, town: 1 });
  });
  it('段を上げるほど細かく、多くなる', () => {
    for (const L of [HUMAN.map((h) => h.ratio), ART, BACK]) {
      expect(L).toHaveLength(GRADE3.length);
      expect(L[1]).toBeLessThan(L[2]);
      expect(L[2]).toBeLessThan(L[3]);
    }
    for (const k of Object.values(AUTO_BACK)) expect(k).toBeGreaterThanOrEqual(0.5);
  });
});
