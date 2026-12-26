import { describe, expect, it } from 'vitest';
import { forecast, nextTurn, spend, type Turn } from '../../src/battle/order';

describe('行動順', () => {
  const make = (p: number[]): Turn[] => p.map((pace, key) => ({ key, pace, wait: 1 / pace }));
  it('速さに応じた回数だけ番が回る', () => {
    const L = make([1, 2]),
      n = [0, 0];
    for (let i = 0; i < 300; i++) {
      const t = nextTurn(L);
      n[t.key]++;
      spend(t);
    }
    expect(n[1] / n[0]).toBeCloseTo(2, 1);
  });
  it('予告した順番と、実際の順番が一致する', () => {
    const L = make([1, 0.72, 0.9]),
      f = forecast(L, 10),
      now = L.map((q) => q.wait);
    expect(L.map((q) => q.wait)).toEqual(now);
    expect(
      f.map(() => {
        const t = nextTurn(L);
        spend(t);
        return t.key;
      }),
    ).toEqual(f);
  });
  it('重い行動の後は、次の番が遅くなる', () => {
    const a = make([1])[0],
      b = make([1])[0];
    spend(a, 0.7);
    spend(b, 1.25);
    expect(a.wait).toBeLessThan(b.wait);
  });
});
