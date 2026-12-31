import { describe, expect, it } from 'vitest';
import { FRAME, Meter, steady, steps } from '../../src/core/clock';

describe('コマの長さ', () => {
  it('毎秒120回の画面で、体を進める幅をそろえる', () => {
    for (const ms of [7.6, 8.33, 9.2]) expect(steady(ms)).toBe(FRAME.fast);
    expect(steps(steady(8.33))).toBe(1);
  });
  it('表示は、平均といちばん遅いコマを出す', () => {
    const m = new Meter();
    let out = null;
    for (let i = 0; i < 30; i++) out = m.add(i === 5 ? 1000 / 30 : 1000 / 60) ?? out;
    expect(out).toEqual({ fps: 58, low: 30, calc: 0, draw: 0 });
  });
});
