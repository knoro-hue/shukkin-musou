import { describe, expect, it } from 'vitest';
import { QUALITY } from '../../src/config/tuning';
import { Pace } from '../../src/core/clock';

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
});
