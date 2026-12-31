import { describe, expect, it } from 'vitest';
import { ART, AUTO_BACK, AUTO_PARTS, BACK, GRADE3, HUMAN, PARTS } from '../../src/render/tier';

describe('種類ごとの画質', () => {
  it('人・技・フィールド・建物の4つを、自動から始める', () => {
    expect(Object.keys(PARTS)).toEqual(Object.keys(AUTO_PARTS));
    expect(Object.values(AUTO_PARTS).every((v) => v === 0)).toBe(true);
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
