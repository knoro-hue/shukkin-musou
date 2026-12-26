import { describe, expect, it } from 'vitest';
import { HEROES, HERO_IDS } from '../../src/config/heroes';
import { CHASES, comboList, STYLES, type StyleId } from '../../src/config/moves';
import { WEAPONS } from '../../src/config/weapons';
import { CLIP_INFO } from '../../src/render/motion';

const all = Object.entries(STYLES);
describe('武器ごとの技', () => {
  it('つながる先・始まりの技・元の動きが全て存在し、時刻の順が正しい', () => {
    for (const [id, s] of all) {
      for (const k of Object.values(s.start)) expect(s.moves[k], `${id} ${k}`).toBeTruthy();
      if (s.skill.move) expect(s.moves[s.skill.move], id).toBeTruthy();
      for (const [k, m] of Object.entries(s.moves)) {
        const at = `${id}.${k}`;
        expect(CLIP_INFO[m.clip[0]], at).toBeTruthy();
        if (m.body) expect(CLIP_INFO[m.body[0]], at).toBeTruthy();
        if (m.legs) expect(CLIP_INFO[m.legs[0]], at).toBeTruthy();
        for (const n of [m.l, m.h]) if (n) expect(s.moves[n], `${at} → ${n}`).toBeTruthy();
        const end = m.hitAt + ((m.hits ?? 1) - 1) * (m.gap ?? 0.1);
        expect(m.cancelAt, `${at} 最後の一撃より前に切れる`).toBeGreaterThanOrEqual(end - 0.02);
        expect(m.total, at).toBeGreaterThanOrEqual(m.cancelAt);
        expect(m.reach > 0 || !!m.shot || !!m.field, `${at} 当たる手段がない`).toBe(true);
      }
    }
  });
  it('どの技も、弱・強・溜め・回避・技のどれかから出せる', () => {
    for (const [id, s] of all) {
      const seen = new Set<string>(),
        go = (k?: string) => {
          if (!k || seen.has(k)) return;
          seen.add(k);
          go(s.moves[k].l);
          go(s.moves[k].h);
        };
      Object.values(s.start).forEach(go);
      go(s.skill.move);
      CHASES.forEach(go);
      expect(
        Object.keys(s.moves).filter((k) => !seen.has(k)),
        id,
      ).toEqual([]);
    }
  });
  it('どの武器にも、だんだん強くなる追撃が3つある', () => {
    for (const [id, s] of all) {
      const p = CHASES.map((k) => s.moves[k].dmg * (s.moves[k].hits ?? 1));
      expect(p[0], id).toBeLessThan(p[1]);
      expect(p[1], id).toBeLessThan(p[2]);
    }
  });
  it('武器ごとに技名と技表が違う', () => {
    const names = all.map(([, s]) => Object.values(s.moves).map((m) => m.name));
    for (const [i, n] of names.entries()) {
      expect(new Set(n).size).toBe(n.length);
      expect(n.length).toBeGreaterThanOrEqual(8);
      expect(comboList(all[i][0] as StyleId).length).toBeGreaterThanOrEqual(8);
    }
  });
  it('同時に出る弾は、弾倉の数を超えない', () => {
    const s = STYLES.stapler;
    for (const m of Object.values(s.moves)) expect(m.ammo ?? 0).toBeLessThanOrEqual(s.mag!.size);
  });
});
describe('主人公', () => {
  it('全員が違う武器を持ち、遠隔が2人以上いる', () => {
    const w = HERO_IDS.map((h) => HEROES[h].weapon);
    expect(new Set(w).size).toBe(HERO_IDS.length);
    expect(w.filter((g) => STYLES[WEAPONS[g].style].range > 6).length).toBeGreaterThanOrEqual(2);
  });
});
