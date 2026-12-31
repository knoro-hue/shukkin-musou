import { describe, expect, it } from 'vitest';
import { QUALITY } from '../../src/config/tuning';
import { FRAME, Meter, Pace, steady, steps } from '../../src/core/clock';

/** gap コマに1つ、間に合わないコマを混ぜる */
const run = (p: Pace, gap: number, n: number, beat = 1000 / 60) => {
  const out = [];
  for (let i = 1; i <= n; i++) out.push(p.add(i % gap ? beat : beat * 2));
  return out.filter(Boolean);
};
describe('コマ落ちの見張り', () => {
  it('平均が毎秒55コマ以上でも、落ちたコマが続けば軽くする', () => {
    expect(run(new Pace(), 12, 120)).toContain('late');
    expect(run(new Pace(), 6, 60)[0]).toBe('late');
  });
  it('落ちなければ余裕、たまの1つでは軽くしない。長い読み込みは数えない', () => {
    const p = new Pace();
    expect(run(p, 1e9, QUALITY.frames * 3)).toEqual(['fine', 'fine', 'fine']);
    expect(run(p, 50, 300)).not.toContain('late');
    expect(p.add(500)).toBeNull();
  });
  it('毎秒30回の端末では、30回を基準にする', () => {
    const p = new Pace();
    p.beat = 1000 / 30;
    expect(run(p, 1e9, 120, 1000 / 30)).toEqual(['fine', 'fine']);
  });
  it('毎秒120回の画面を見分け、体を進める幅もそろえる', () => {
    const p = new Pace();
    run(p, 1e9, 60, 1000 / 120);
    expect(p.fast).toBe(true);
    run(p, 1e9, 60);
    expect(p.fast).toBe(false);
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
