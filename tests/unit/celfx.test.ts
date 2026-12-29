import { describe, expect, it } from 'vitest';
import { CELFX, onTwos } from '../../src/config/celfx';

describe('技の光', () => {
  it('コマ数を決めると、その間は同じ形のまま止まる', () => {
    expect(onTwos(0.1, 12)).toBe(onTwos(0.16, 12));
    expect(onTwos(0.1, 12)).toBeLessThan(onTwos(0.17, 12));
    // 0 なら刻まない
    expect(onTwos(0.123, 0)).toBe(0.123);
  });
  it('光は毎コマなめらかに動き、反転はごく短い', () => {
    for (const v of Object.values(CELFX.stepFps)) expect(v).toBe(0);
    expect(CELFX.peak.negative).toBeLessThanOrEqual(0.08);
    expect(CELFX.white).toBeLessThan(0.5);
  });
});
