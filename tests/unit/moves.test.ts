import { ARTES } from '../../src/config/artes';
import { SPECIALS } from '../../src/config/specials';
import { ARTS } from '../../src/render/arts';
import { describe, expect, it } from 'vitest';
import { FORMS, RANK_MAX } from '../../src/config/arms';
import { GRAND_TECH, moveList, STYLES, techsOf, TIERS, type MoveDef, type StyleId } from '../../src/config/moves';
import { bladeOf, SWINGS, timeOf } from '../../src/config/swings';
import { GAP } from '../../src/config/turns';
import { CLIP_INFO } from '../../src/render/motion';

const all = Object.entries(STYLES) as [StyleId, (typeof STYLES)[StyleId]][],
  every = (id: StyleId) => [STYLES[id].attack, ...STYLES[id].techs],
  total = (m: MoveDef) => m.dmg * m.hits.length;
const NAMES: Record<StyleId, string[]> = {
  fists: ['灰燼・双連撃', '断罪の鉄槌', '蒼天昇撃', '瞬歩・剛拳', '絶脈・鎖骨砕', '覇光掌', '無明崩壊'],
  harisen: ['宵闇・抜閃', '鏡花水月・霞', '天翔兜割', '嵐舞・三日月払', '氷の世界', '一閃', '煉獄殺'],
  rulers: ['螺旋・双刃舞', '千刃・旋風輪', '夜叉・空中乱斬', '双影・背後襲', '十殺陣', '双影十字斬', '九十九乱舞'],
  stapler: [
    '3連装・咆哮',
    '扇面・掃射',
    '蒼穹・撃墜弾',
    '影滑り・制圧射',
    '刹那・対撃弾',
    '零距離処刑弾',
    '終焉の裁き',
  ],
  psy: [
    'ファイアーボール',
    'トルネード',
    'ライトニング',
    'ブリザード',
    'シャイニングレイ',
    'ブラックホール',
    'アトミックレイ',
    'クリムゾンフレア',
    '黒龍殺',
  ],
};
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
  it('技の名前と並びは、決めたとおり。どの技にも読みと専用の光がある', () => {
    const arts: string[] = [];
    for (const [id, s] of all) {
      expect([...s.techs.map((m) => m.name), SPECIALS[id].name, ARTES[id].name], id).toEqual(NAMES[id]);
      for (const m of s.techs) {
        expect(m.dmg, m.name).toBeGreaterThan(0);
        expect(m.read, m.name).toMatch(/^[ぁ-んー・]+$/);
        expect(Object.keys(ARTS), m.name).toContain(m.art);
        arts.push(m.art!);
      }
      for (const d of [SPECIALS[id], ARTES[id]]) expect(d.read, d.name).toMatch(/^[ぁ-んー・]+$/);
    }
    expect(new Set(arts).size).toBe(27);
  });
  it('天翔兜割は、頂点で0.15秒とどまって真下へ斬り、着地した後に次の振りがない', () => {
    const m = STYLES.harisen.techs[2];
    expect([m.name, m.hits, m.hold, m.still]).toEqual(['天翔兜割', ['down'], 0.15, true]);
    expect(m.high).toBeGreaterThan(2);
  });
  it('攻撃は、どの武器も1撃だけ', () => {
    for (const [id, s] of all) {
      expect(s.attack.hits.length, id).toBe(1);
      expect(s.attack.cost, id).toBe(0);
    }
  });
  it('技は武器ごとに6種類（魔導書は8種類）あり、ランクが上がるごとに順に使える。最後は奥義', () => {
    for (const [id, s] of all) {
      const n = id === 'psy' ? 7 : 5;
      expect(s.techs.length, id).toBe(n);
      expect(techsOf(id, 1).length, id).toBe(n === 7 ? 3 : 2);
      for (const { rank } of TIERS[n]) expect(techsOf(id, rank).at(-1)!.rank, id).toBe(rank);
      expect(techsOf(id, RANK_MAX), id).toEqual([...s.techs, GRAND_TECH[id]]);
      const g = GRAND_TECH[id],
        was = s.techs.at(-1)!;
      expect([g.name, g.grand], id).toEqual([SPECIALS[id].name, true]);
      expect(techsOf(id, g.rank - 1), id).toEqual(s.techs);
      expect(g.cost).toBeGreaterThan(was.cost);
      expect(g.cost).toBeLessThanOrEqual(100);
      expect(g.dmg, id).toBeGreaterThan(was.area === g.area ? total(was) : 0);
    }
  });
  it('上の段の技ほど、気力を多く使い、ランクが高く、強い', () => {
    for (const [id, s] of all) {
      for (let i = 1; i < s.techs.length; i++) {
        expect(s.techs[i].cost, `${id} ${s.techs[i].name}`).toBeGreaterThan(s.techs[i - 1].cost);
        expect(s.techs[i].rank, `${id} ${s.techs[i].name}`).toBeGreaterThanOrEqual(s.techs[i - 1].rank);
      }
      expect(s.techs.at(-1)!.cost).toBeLessThanOrEqual(100);
      const solo = s.techs.filter((m) => m.area === 'one').map(total);
      for (let i = 1; i < solo.length; i++) expect(solo[i], id).toBeGreaterThan(solo[i - 1]);
    }
  });
  it('気力を使う技は、攻撃より強い。全員に届く技は、合計で強い', () => {
    for (const [id, s] of all)
      for (const m of s.techs)
        expect(total(m) * (m.area === 'all' ? 2 : 1), `${id} ${m.name}`).toBeGreaterThan(s.attack.dmg);
  });
  it('同じ武器の中に、間合い・光・振りの組み合わせが同じ技はない', () => {
    for (const [id, s] of all)
      expect(
        new Set(
          s.techs.map((m) => [m.way, m.via, m.art, m.hits, m.high, m.area, m.shot?.n, m.multi, m.float].join('/')),
        ).size,
        id,
      ).toBe(s.techs.length);
  });
  it('武器ごとに技名と技表が違う', () => {
    for (const [id] of all) {
      const n = every(id).map((m) => m.name);
      expect(new Set(n).size, id).toBe(n.length);
      expect(moveList(id).length).toBe(STYLES[id].techs.length + 3);
    }
    expect(new Set(all.map(([id]) => JSON.stringify(moveList(id)))).size).toBe(all.length);
  });
  it('間合いと種類が全ての武器にある', () => {
    expect(Object.keys(GAP).sort()).toEqual(Object.keys(STYLES).sort());
    expect(Object.keys(FORMS).length).toBeGreaterThanOrEqual(all.length);
  });
});
