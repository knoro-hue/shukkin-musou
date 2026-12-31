import { describe, expect, it } from 'vitest';
import { early, type Cap } from '../../src/core/cap';

describe('fpsの上限', () => {
  it('画面の更新が速くても、上限より多くは描かない', () => {
    for (const [cap, hz, want] of [
      [60, 120, 60],
      [30, 120, 30],
      [30, 60, 30],
      [60, 60, 60],
      [120, 120, 120],
    ] as [Cap, number, number][]) {
      let n = 0,
        wait = 0;
      for (let i = 0; i < hz * 5; i++) {
        wait += 1000 / hz;
        if (early(wait, cap)) continue;
        wait = 0;
        n++;
      }
      expect(n / 5, `${cap}/${hz}`).toBeCloseTo(want, 0);
    }
  });
});
