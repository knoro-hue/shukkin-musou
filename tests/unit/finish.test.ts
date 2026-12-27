import { describe, expect, it } from 'vitest';
import {
  FINISH_FEEL,
  FINISH_ORDER,
  FINISH_PHASES,
  finishPhaseOf,
  progressAt,
  UNIT_FINISH,
  WEAPON_SKILLS_50,
} from '../../src/config/finish';
import { STYLES } from '../../src/config/moves';
import { ARTES } from '../../src/config/artes';
import { lastHit, SEAL } from '../../src/config/specials';

const all = [...Object.values(WEAPON_SKILLS_50).flat(), ...Object.values(UNIT_FINISH)];
describe('技の締めの光', () => {
  it('50技とユニット必殺の全てに型があり、6つの型を全て使う', () => {
    for (const [id, L] of Object.entries(WEAPON_SKILLS_50)) {
      expect(L, id).toHaveLength(10);
      STYLES[id as keyof typeof STYLES].techs.forEach((m, i) => expect(m.finishVfxPreset, m.name).toBe(L[i]));
    }
    expect(new Set(all.map((f) => f.preset)).size).toBe(6);
    expect(WEAPON_SKILLS_50.psy[9].preset).toBe('black_dragon');
    // 天翔兜割は、縦の1本だけ
    expect(WEAPON_SKILLS_50.harisen[4]).toMatchObject({ preset: 'slash_cross', n: 1, tilt: 1.57 });
  });
  it('刻み・止め・画角・溜め・反転は、決めた範囲に収まる', () => {
    for (const f of all) {
      expect(f.stepFps).toBeGreaterThanOrEqual(12);
      expect(f.stepFps).toBeLessThanOrEqual(24);
      expect(f.fovKick).toBeGreaterThanOrEqual(6);
      expect(f.fovKick).toBeLessThanOrEqual(12);
      expect(f.hitStopMs).toBeGreaterThanOrEqual(50);
      expect(f.hitStopMs).toBeLessThanOrEqual(300);
    }
    expect(FINISH_FEEL.hold).toBeGreaterThanOrEqual(0.08);
    expect(FINISH_FEEL.hold).toBeLessThanOrEqual(0.12);
    expect(Math.round(FINISH_FEEL.invert * 60)).toBeLessThanOrEqual(3);
  });
  it('進み具合は戻らず、5つの段階を順に通り、当たる瞬間は IMPACT の中にある', () => {
    const s = { antic: 0.5, strike: 0.3, impact: 0.3, rest: 0.4 },
      seen: string[] = [];
    let last = -1;
    for (let t = -1.2; t < 1; t += 1 / 60) {
      const p = progressAt(t, s);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
      if (seen.at(-1) !== finishPhaseOf(p)) seen.push(finishPhaseOf(p));
    }
    expect(seen).toEqual(FINISH_ORDER);
    expect(last).toBe(1);
    expect(finishPhaseOf(progressAt(0, s))).toBe('IMPACT');
    let from = 0;
    for (const k of FINISH_ORDER) {
      expect(FINISH_PHASES[k][0]).toBe(from);
      from = FINISH_PHASES[k][1];
    }
  });
  it('黒龍殺は、両手を突き出す瞬間に放たれる', () => {
    const d = ARTES.psy,
      out = d.pose.find((q) => q[1] === 'unleash')![0] + SEAL.push;
    expect(lastHit(d) - WEAPON_SKILLS_50.psy[9].strike! - FINISH_FEEL.squeeze).toBeCloseTo(out, 1);
    expect(d.cry).toContain(d.name);
  });
});
