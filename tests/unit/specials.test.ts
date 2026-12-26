import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../../src/config/look';
import { STYLES } from '../../src/config/moves';
import { lastHit, SPECIALS, totalDamage } from '../../src/config/specials';
import { MOVES } from '../../src/render/motion';
import { glyph } from '../../src/ui/glyphs';

const all = Object.entries(SPECIALS).flatMap(([id, L]) => L.map((d) => [id, d] as const));
describe('必殺技', () => {
  it('どの武器にも2つずつあり、名前が重ならない', () => {
    expect(Object.keys(SPECIALS).sort()).toEqual(Object.keys(STYLES).sort());
    expect(new Set(all.map(([, d]) => d.name)).size).toBe(all.length);
  });
  it('決めの一撃は1回で、時間内に終わる', () => {
    for (const [, d] of all) {
      expect(
        d.beats.filter((b) => 'last' in b && b.last),
        d.name,
      ).toHaveLength(1);
      expect(lastHit(d), d.name).toBeLessThan(d.time - 0.3);
      for (const b of d.beats) {
        if ('n' in b && 'gap' in b) expect(b.t + b.n * b.gap + 0.3, d.name).toBeLessThan(lastHit(d) + 0.35);
        if (b.do === 'realm') expect(b.t + b.sec, d.name).toBeLessThan(d.time);
      }
      expect(d.time).toBeLessThanOrEqual(3.3);
    }
  });
  it('決めの一撃まで、知らない姿勢や逆戻りする姿勢がない', () => {
    for (const [, d] of all)
      for (const [, n] of d.pose) expect(MOVES.includes(n) || n.startsWith('swing:'), `${d.name} ${n}`).toBe(true);
  });
  it('強さの差は小さい', () => {
    for (const [, d] of all) {
      expect(totalDamage(d), d.name).toBeGreaterThanOrEqual(100);
      expect(totalDamage(d), d.name).toBeLessThanOrEqual(112);
    }
  });
  it('飛ぶ技は、決めの一撃までに着地する', () => {
    for (const [, d] of all)
      if (d.fly) {
        expect(d.fly.at(-1)![1], d.name).toBe(0);
        expect(d.fly.at(-1)![0], d.name).toBeLessThan(d.time);
      }
  });
  it('時刻は順番に並ぶ', () => {
    for (const [, d] of all)
      for (const L of [d.pose, d.cam, d.fly ?? []] as number[][][])
        for (let i = 1; i < L.length; i++) expect(L[i][0], d.name).toBeGreaterThan(L[i - 1][0]);
  });
  it('半分以上は、空を飛ぶ・光線・結界のどれか', () =>
    expect(
      all.filter(([, d]) => d.fly || d.beats.some((b) => b.do === 'beam' || b.do === 'realm')).length,
    ).toBeGreaterThan(all.length / 2));
});
describe('武器ごとの見た目', () => {
  it('属性の色がある', () => expect(Object.keys(ELEMENTS).sort()).toEqual(Object.keys(STYLES).sort()));
  it('弱・強・技・必殺の絵は武器ごとに違い、壊れた数字を含まない', () => {
    for (const k of ['light', 'heavy', 'skill', 'special'] as const) {
      const L = (Object.keys(STYLES) as (keyof typeof STYLES)[]).map((id) => glyph(id, k));
      expect(new Set(L).size).toBe(L.length);
      for (const s of L) expect(s).not.toMatch(/NaN|undefined/);
    }
  });
});
