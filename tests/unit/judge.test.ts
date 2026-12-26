import { describe, expect, it } from 'vitest';
import { gradeOf, Judge } from '../../src/battle/judge';
import { forecast, nextTurn, spend, type Turn } from '../../src/battle/order';
import { GRADE, JUDGE } from '../../src/config/turns';

describe('タイミングの判定', () => {
  it('ずれの大きさだけで決まり、早い側と遅い側で差がない', () => {
    for (const s of [-1, 1]) {
      expect(gradeOf(0, 'hit', 'tap')).toBe('perfect');
      expect(gradeOf(s * JUDGE.perfect, 'hit', 'tap')).toBe('perfect');
      expect(gradeOf(s * (JUDGE.perfect + 0.005), 'hit', 'tap')).toBe('good');
      expect(gradeOf(s * JUDGE.good, 'hit', 'tap')).toBe('good');
      expect(gradeOf(s * (JUDGE.good + 0.005), 'hit', 'tap')).toBe('miss');
    }
  });
  it('受け流しは、かわすより成功の幅が狭い', () => {
    expect(gradeOf(0.12, 'guard', 'dodge')).toBe('good');
    expect(gradeOf(0.12, 'guard', 'parry')).toBe('miss');
  });
  it('1回の押しは、いちばん近い輪1つだけに効く', () => {
    const j = new Judge(),
      a = j.add(1, 'hit'),
      b = j.add(1.4, 'hit');
    expect(j.press(1.01, 'tap')).toBe(a);
    expect(a.grade).toBe('perfect');
    expect(b.grade).toBeNull();
    // 同じ瞬間にもう一度押しても、次の輪を早押しで失わない
    expect(j.press(1.02, 'tap')).toBeNull();
    expect(j.press(1.39, 'tap')).toBe(b);
    expect(b.grade).toBe('perfect');
  });
  it('輪の前の空押しは数えず、過ぎた輪は押せない', () => {
    const j = new Judge(),
      a = j.add(1, 'hit');
    expect(j.press(1 - JUDGE.early - 0.01, 'tap')).toBeNull();
    j.update(1 + JUDGE.good + 0.01);
    expect(a.over).toBe(true);
    expect(j.press(1.05, 'tap')).toBeNull();
  });
  it('続けて打つ輪の間隔は、GOOD の幅が重ならない', () => expect(JUDGE.early).toBeGreaterThan(JUDGE.good * 2));
  it('うまく押すほど強く、押さないといちばん弱い', () => {
    expect(GRADE.perfect).toBeGreaterThan(GRADE.good);
    expect(GRADE.good).toBeGreaterThan(GRADE.miss);
    expect(GRADE.miss).toBeGreaterThan(GRADE.none);
  });
});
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
