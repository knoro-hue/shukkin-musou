import { describe, expect, it } from 'vitest';
import { percent } from '../../src/ui/battleui';

describe('体力の割合', () => {
  it('生きていれば1以上、少しでも減れば99以下、倒れたら0', () => {
    expect(percent(5329, 5329)).toBe(100);
    expect(percent(5328, 5329)).toBe(99);
    expect(percent(1, 5329)).toBe(1);
    expect(percent(0, 5329)).toBe(0);
    expect(percent(79, 158)).toBe(50);
  });
});
