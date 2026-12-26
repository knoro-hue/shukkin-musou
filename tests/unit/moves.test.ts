import { describe, expect, it } from 'vitest';
import { KINDS } from '../../src/config/arms';
import { HEROES, HERO_IDS } from '../../src/config/heroes';
import { chainOf, comboList, STYLES, techsOf, type MoveDef, type StyleId } from '../../src/config/moves';
import { bladeOf, SWINGS, timeOf } from '../../src/config/swings';
import { GAP, JUDGE } from '../../src/config/turns';
import { WEAPONS } from '../../src/config/weapons';
import { CLIP_INFO } from '../../src/render/motion';

const all = Object.entries(STYLES) as [StyleId, (typeof STYLES)[StyleId]][],
  every = (id: StyleId) => [...STYLES[id].chain, ...STYLES[id].techs, ...STYLES[id].chase],
  total = (m: MoveDef) => m.dmg * m.hits.length;
describe('武器ごとの技', () => {
  it('振りの元の動きが全て存在し、素材の長さに収まる', () => {
    for (const [id, s] of Object.entries(SWINGS)) {
      const c = CLIP_INFO[s.clip];
      expect(c, id).toBeTruthy();
      expect(s.hit - s.pre, `${id} 始まり`).toBeGreaterThanOrEqual(-0.001);
      expect(s.hit, `${id} 当たる時刻`).toBeLessThan(c.dur);
    }
  });
  it('輪が見えてから押すまでに、前の1撃から十分な間がある', () => {
    for (const [id, s] of all)
      for (const m of every(id))
        for (let i = 1; i < m.hits.length; i++) {
          const a = timeOf(bladeOf(m.hits[i - 1]), s.quick),
            b = timeOf(bladeOf(m.hits[i]), s.quick);
          expect(a.tail + b.lead, `${id} ${m.name} ${i}`).toBeGreaterThan(JUDGE.early);
        }
  });
  it('攻撃か、自分を強める構えのどちらかになっている', () => {
    for (const [id] of all)
      for (const m of every(id)) {
        expect(!!m.buff !== m.hits.length > 0, `${id} ${m.name}`).toBe(true);
        if (!m.buff) expect(m.dmg, `${id} ${m.name}`).toBeGreaterThan(0);
      }
  });
  it('はじめから攻撃と技が使え、鍛えると両方とも増える', () => {
    for (const [id, s] of all) {
      const none = () => false;
      expect(chainOf(id, none).length, id).toBeGreaterThanOrEqual(3);
      expect(chainOf(id, none).length, id).toBeLessThan(s.chain.length);
      expect(techsOf(id, none).length, id).toBeGreaterThanOrEqual(3);
      expect(techsOf(id, none).length, id).toBeLessThan(s.techs.length);
      for (const m of s.techs) expect(m.cost > 0 && m.cost <= 100, m.name).toBe(true);
      for (const m of [...s.chain, ...s.chase]) expect(m.cost, m.name).toBe(0);
    }
  });
  it('やる気を使う技は、同じ振りの数の基本攻撃より強い', () => {
    for (const [id, s] of all) {
      const base = Math.max(...s.chain.filter((m) => !m.need).map((m) => m.dmg));
      for (const m of s.techs) if (!m.buff) expect(total(m), `${id} ${m.name}`).toBeGreaterThan(base);
    }
  });
  it('どの武器にも、だんだん強くなる追撃が3つある', () => {
    for (const [id, s] of all) {
      const p = s.chase.map(total);
      expect(p[0], id).toBeLessThan(p[1]);
      expect(p[1], id).toBeLessThan(p[2]);
    }
  });
  it('武器ごとに技名と技表が違う', () => {
    for (const [id] of all) {
      const n = every(id).map((m) => m.name);
      expect(new Set(n).size, id).toBe(n.length);
      expect(comboList(id).length).toBeGreaterThanOrEqual(5);
    }
    expect(new Set(all.map(([id]) => JSON.stringify(comboList(id)))).size).toBe(all.length);
  });
  it('間合いと種類が全ての武器にある', () => {
    expect(Object.keys(GAP).sort()).toEqual(Object.keys(STYLES).sort());
    expect(Object.keys(KINDS).length).toBeGreaterThanOrEqual(all.length);
  });
});
describe('主人公', () => {
  it('全員が違う武器を持ち、遠隔が2人以上いる', () => {
    const w = HERO_IDS.map((h) => HEROES[h].weapon);
    expect(new Set(w).size).toBe(HERO_IDS.length);
    expect(w.filter((g) => STYLES[WEAPONS[g].style].far).length).toBeGreaterThanOrEqual(2);
  });
});
