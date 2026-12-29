import { describe, expect, it } from 'vitest';
import { strands, type Skull } from '../../src/render/strands';

describe('社員の髪', () => {
  it('頭皮に沿う所は動かず、生え際から離れた先だけが揺れる', () => {
    const k: Skull = { c: [0, 1, 0], r: [0.1, 0.1, 0.1], eye: 0.99 },
      // 頭頂から額へ下り、目の下まで垂れる1束
      ys = [1.1, 1.08, 1.0, 0.95],
      zs = [0, 0.07, 0.11, 0.12],
      pos = ys.flatMap((y, i) => [0, y, zs[i], 0.01, y, zs[i]]),
      uv = ys.flatMap(() => [0.8, 0.1, 0.81, 0.1]),
      index = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6, 5, 7, 6],
      s = strands(pos, uv, index, k);
    expect([s[0], s[8]]).toEqual([0, 0]);
    expect(s[16]).toBeGreaterThan(0.2);
    expect(s[24]).toBe(1);
  });
});
