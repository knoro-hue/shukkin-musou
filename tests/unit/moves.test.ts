import { describe, expect, it } from 'vitest';
import { KINDS, RANK_MAX } from '../../src/config/arms';
import { HEROES, HERO_IDS } from '../../src/config/heroes';
import { moveList, STYLES, techsOf, TIERS, type MoveDef, type StyleId } from '../../src/config/moves';
import { bladeOf, SWINGS, timeOf } from '../../src/config/swings';
import { GAP } from '../../src/config/turns';
import { WEAPONS } from '../../src/config/weapons';
import { CLIP_INFO } from '../../src/render/motion';

const all = Object.entries(STYLES) as [StyleId, (typeof STYLES)[StyleId]][],
  every = (id: StyleId) => [STYLES[id].attack, ...STYLES[id].techs],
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
  it('1撃ごとに、動きが見える間がある', () => {
    for (const [id, s] of all)
      for (const m of every(id))
        for (let i = 1; i < m.hits.length; i++) {
          const a = timeOf(bladeOf(m.hits[i - 1]), s.quick * (m.tempo ?? 1)),
            b = timeOf(bladeOf(m.hits[i]), s.quick * (m.tempo ?? 1));
          expect(a.tail + b.lead, `${id} ${m.name} ${i}`).toBeGreaterThan(0.3);
        }
  });
  it('攻撃か、自分を強める構えのどちらかになっている', () => {
    for (const [id] of all)
      for (const m of every(id)) {
        expect(!!m.buff !== m.hits.length > 0, `${id} ${m.name}`).toBe(true);
        if (!m.buff) expect(m.dmg, `${id} ${m.name}`).toBeGreaterThan(0);
      }
  });
  it('攻撃は、どの武器も1撃だけ', () => {
    for (const [id, s] of all) {
      expect(s.attack.hits.length, id).toBe(1);
      expect(s.attack.cost, id).toBe(0);
    }
  });
  it('技は武器ごとに10種類あり、ランクが上がるごとに順に使える', () => {
    for (const [id, s] of all) {
      expect(s.techs.length, id).toBe(10);
      expect(techsOf(id, 1).length, id).toBe(4);
      for (const { rank } of TIERS) expect(techsOf(id, rank).at(-1)!.rank, id).toBe(rank);
      expect(techsOf(id, RANK_MAX), id).toEqual(s.techs);
    }
  });
  it('上の段の技ほど、やる気を多く使い、ランクが高く、強い', () => {
    for (const [id, s] of all) {
      for (let i = 1; i < 10; i++) {
        expect(s.techs[i].cost, `${id} ${s.techs[i].name}`).toBeGreaterThan(s.techs[i - 1].cost);
        expect(s.techs[i].rank, `${id} ${s.techs[i].name}`).toBeGreaterThanOrEqual(s.techs[i - 1].rank);
      }
      expect(s.techs[9].cost).toBeLessThanOrEqual(100);
      const solo = s.techs.filter((m) => m.area === 'one' && !m.buff).map(total);
      for (let i = 1; i < solo.length; i++) expect(solo[i], id).toBeGreaterThan(solo[i - 1]);
    }
  });
  it('やる気を使う技は、攻撃より強い。全員に届く技は、合計で強い', () => {
    for (const [id, s] of all)
      for (const m of s.techs)
        if (!m.buff) expect(total(m) * (m.area === 'all' ? 2 : 1), `${id} ${m.name}`).toBeGreaterThan(s.attack.dmg);
  });
  it('同じ武器の中に、間合い・光・振りの組み合わせが同じ技はない', () => {
    for (const [id, s] of all)
      expect(
        new Set(
          s.techs.map((m) =>
            [m.way, m.fx, m.hits, m.buff, m.high, m.grand, m.area, m.field, m.shot?.n, m.multi, m.float].join('/'),
          ),
        ).size,
        id,
      ).toBe(10);
  });
  it('武器ごとに技名と技表が違う', () => {
    for (const [id] of all) {
      const n = every(id).map((m) => m.name);
      expect(new Set(n).size, id).toBe(n.length);
      expect(moveList(id).length).toBe(11);
    }
    expect(new Set(all.map(([id]) => JSON.stringify(moveList(id)))).size).toBe(all.length);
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
