import { ARTES } from '../../src/config/artes';
import { SPECIALS } from '../../src/config/specials';
import { ARTS } from '../../src/render/arts';
import { describe, expect, it } from 'vitest';
import { KINDS, RANK_MAX } from '../../src/config/arms';
import { moveList, STYLES, techsOf, TIERS, type MoveDef, type StyleId } from '../../src/config/moves';
import { bladeOf, SWINGS, timeOf } from '../../src/config/swings';
import { GAP } from '../../src/config/turns';
import { CLIP_INFO } from '../../src/render/motion';

const all = Object.entries(STYLES) as [StyleId, (typeof STYLES)[StyleId]][],
  every = (id: StyleId) => [STYLES[id].attack, ...STYLES[id].techs],
  total = (m: MoveDef) => m.dmg * m.hits.length;
const NAMES: Record<StyleId, string[]> = {
  fists: [
    '黒曜・崩牙',
    '灰燼・双連撃',
    '断罪の鉄槌',
    '蒼天昇撃',
    '隕星・肘壊',
    '影歩・零距離閃',
    '震脈波・羅刹',
    '絶脈・鎖骨砕',
    '覇王・烈震拳',
    '終焉掌・無明崩壊',
  ],
  harisen: [
    '宵闇・抜閃',
    '霜月・二段返',
    '黒棺・縦断',
    '逆鱗・昇竜斬',
    '天翔兜割',
    '幽鬼・すり抜け閃',
    '嵐舞・三日月払',
    '鏡面・受け流し',
    '漆黒・一閃断罪',
    '無常・天魔滅裂',
  ],
  rulers: [
    '雙牙・影刈',
    '螺旋・双刃舞',
    '挟撃・顎砕',
    '緋燕・双翼揚',
    '夜叉・空中乱斬',
    '双影・背後襲',
    '千刃・旋風輪',
    '十字・封殺陣',
    '双影十字斬',
    '絶界・九十九乱舞',
  ],
  stapler: [
    '鉛の宣告',
    '断続・双弾',
    '穿骨・膝崩',
    '跳弾・昇撃',
    '蒼穹・撃墜弾',
    '影滑り・制圧射',
    '扇面・掃射',
    '刹那・対撃弾',
    '零距離処刑弾',
    '審判・終末照準',
  ],
  psy: [
    '虚空・微塵',
    '深淵読本・鎖縛',
    '重圧・戒律',
    '反転・浮遊陣',
    '星霜・断片',
    '位相・歪曲',
    '境界・蝕領域',
    '禁忌・反響鏡',
    '終焉合掌・虚空葬',
    '創世剥奪・絶対零界',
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
  it('5武器×10技の名前と並びは、定義書のとおり。どの技にも読みと専用の光がある', () => {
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
    expect(new Set(arts).size).toBe(40);
  });
  it('天翔兜割は、頂点で0.15秒とどまって真下へ斬り、着地した後に次の振りがない', () => {
    const m = STYLES.harisen.techs[4];
    expect([m.name, m.hits, m.hold, m.still]).toEqual(['天翔兜割', ['down'], 0.15, true]);
    expect(m.high).toBeGreaterThan(2);
  });
  it('反撃は、蹴りや宙返りを使わず、その武器の振りで打つ', () => {
    for (const [id, s] of all) {
      const b = bladeOf(s.counter).s;
      expect([!!b.foot, !!b.air], `${id} ${s.counter}`).toEqual([false, false]);
      expect(!!b.shot, id).toBe(s.far);
    }
  });
  it('攻撃は、どの武器も1撃だけ', () => {
    for (const [id, s] of all) {
      expect(s.attack.hits.length, id).toBe(1);
      expect(s.attack.cost, id).toBe(0);
    }
  });
  it('技は武器ごとに8種類あり、ランクが上がるごとに順に使える', () => {
    for (const [id, s] of all) {
      expect(s.techs.length, id).toBe(8);
      expect(techsOf(id, 1).length, id).toBe(4);
      for (const { rank } of TIERS) expect(techsOf(id, rank).at(-1)!.rank, id).toBe(rank);
      expect(techsOf(id, RANK_MAX), id).toEqual(s.techs);
    }
  });
  it('上の段の技ほど、やる気を多く使い、ランクが高く、強い', () => {
    for (const [id, s] of all) {
      for (let i = 1; i < 8; i++) {
        expect(s.techs[i].cost, `${id} ${s.techs[i].name}`).toBeGreaterThan(s.techs[i - 1].cost);
        expect(s.techs[i].rank, `${id} ${s.techs[i].name}`).toBeGreaterThanOrEqual(s.techs[i - 1].rank);
      }
      expect(s.techs[7].cost).toBeLessThanOrEqual(100);
      const solo = s.techs.filter((m) => m.area === 'one').map(total);
      for (let i = 1; i < solo.length; i++) expect(solo[i], id).toBeGreaterThan(solo[i - 1]);
    }
  });
  it('やる気を使う技は、攻撃より強い。全員に届く技は、合計で強い', () => {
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
      ).toBe(8);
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
