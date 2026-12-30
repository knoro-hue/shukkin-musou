import { describe, expect, it } from 'vitest';
import {
  type TraitId,
  PATHS,
  NODES_OF,
  PATH_IDS,
  PATH_LEN,
  RING_LV,
  RINGS,
  START,
  TRAIT_MAX,
} from '../../src/config/crystal';
import { blockOf, buyShard, light, litCount, nextOf, traitsOf } from '../../src/life/crystal';
import { newLife, reviveLife } from '../../src/life/life';
import { totalOf } from '../../src/life/total';
import { fillBoard } from '../../src/life/crystal';
import { SHARD_IDS } from '../../src/config/arms';

const rich = () => {
  const l = newLife(1);
  l.money = 1e9;
  l.lv = 99;
  for (const id of SHARD_IDS) l.shards[id] = 1e6;
  return l;
};
describe('結晶盤', () => {
  it('5本の道に、環が5つ。上の環ほど高く、環ごとに枝が1つある', () => {
    for (const p of PATH_IDS) {
      const L = NODES_OF[p];
      expect(L.filter((q) => !q.side)).toHaveLength(PATH_LEN);
      expect(L.filter((q) => q.side).map((q) => q.ring)).toEqual([0, 1, 2, 3, 4]);
      const cost = Array.from({ length: RINGS }, (_, k) =>
        L.filter((q) => q.ring === k).reduce((n, q) => n + q.price.money!, 0),
      );
      for (let i = 1; i < RINGS; i++) expect(cost[i]).toBeGreaterThan(cost[i - 1]);
      // どの結晶も、道の能力を全部いっしょに上げる
      for (const q of L)
        for (const k of Object.keys(PATHS[p].gain) as TraitId[])
          expect(q.gifts[k], `${p} ${q.id} ${k}`).toBeGreaterThan(0);
    }
  });
  it('お金とカケラを払って、手前から順に灯す', () => {
    const l = rich(),
      q = nextOf(l, 'dex')!,
      { money } = l;
    expect(blockOf(l, 'dex', NODES_OF.dex[1])).toContain('順に');
    expect(light(l, 'dex', q)).toBe('');
    expect(l.money).toBe(money - q.price.money!);
    expect(litCount(l, 'dex')).toBe(1);
    expect(traitsOf(l).dex).toBeCloseTo(q.gifts.dex!);
    expect(light(l, 'dex', q)).not.toBe('');
  });
  it('枝は、つながる結晶が灯ってから。効き目は武器を替えても同じ', () => {
    const l = rich(),
      s = NODES_OF.dex.find((q) => q.side)!;
    expect(light(l, 'dex', s)).not.toBe('');
    for (let i = 0; i <= s.at; i++) light(l, 'dex', nextOf(l, 'dex')!);
    expect(light(l, 'dex', s)).toBe('');
    const was = traitsOf(l);
    l.gear = 'fists';
    expect(traitsOf(l)).toEqual(was);
  });
  it('上の環は、レベルで開く。お金やカケラが足りなければ灯せない', () => {
    const l = rich();
    l.lv = 1;
    while (nextOf(l, 'str')!.ring === 0) expect(light(l, 'str', nextOf(l, 'str')!)).toBe('');
    expect(light(l, 'str', nextOf(l, 'str')!)).toContain(`${RING_LV[1]}`);
    const poor = newLife(1);
    poor.money = 0;
    expect(PATH_IDS.some((p) => NODES_OF[p].some((q) => !blockOf(poor, p, q)))).toBe(false);
    expect(light(poor, 'dex', nextOf(poor, 'dex')!)).toContain('お金');
  });
  it('全部灯しても、上限を超えない', () => {
    const l = rich();
    fillBoard(l);
    const t = traitsOf(l);
    for (const [k, v] of Object.entries(TRAIT_MAX)) expect(t[k as 'guard']).toBeLessThanOrEqual(v);
    expect(t.power).toBeGreaterThan(1);
    // 5つの能力値は、どれも伸びる
    for (const p of PATH_IDS) expect(t[p], p).toBeGreaterThan(60);
  });
  it('魔晶石があった頃の保存は、石をお金に替えて、結晶盤を配る', () => {
    const l = reviveLife({
      money: 100,
      orbs: [
        { uid: 1, id: 'power', xp: 0 },
        { uid: 2, id: 'tyrant', xp: 9 },
      ],
    } as never);
    expect(l.money).toBe(100 + 20_000 + 12_000_000);
    expect('orbs' in l).toBe(false);
    expect(litCount(l, 'str')).toBe(START.str);
    // もう一度読み込んでも、二重には返さない
    expect(reviveLife(l).money).toBe(l.money);
  });
  it('壊れた保存を直す', () => {
    const l = reviveLife({ board: { str: { n: 999, side: [2, 3] }, dex: { n: 1, side: [2] }, x: 1 } } as never);
    expect(l.board).toEqual({ str: { n: PATH_LEN, side: [2] }, dex: { n: 1, side: [] } });
  });
  it('道が6本だった頃の保存は、近い道へ移し、なくなった道の分を返す', () => {
    const l = reviveLife({
      money: 0,
      board: { blade: { n: 7, side: [2] }, mind: { n: 2, side: [] }, wall: { n: 2, side: [] } },
    } as never);
    expect(l.board).toEqual({ str: { n: 7, side: [2] }, luck: { n: 2, side: [] } });
    expect(l.money).toBeGreaterThan(0);
    expect(l.shards.post).toBeGreaterThan(0);
    const again = reviveLife(JSON.parse(JSON.stringify(l)));
    expect([again.money, again.board]).toEqual([l.money, l.board]);
  });
  it('総合ステータスは、灯す前に見せた値のとおりに変わる', () => {
    for (const p of PATH_IDS) {
      const l = rich(),
        kit = { hp: 0, power: 1, speed: 1 };
      for (let q = nextOf(l, p); q; q = nextOf(l, p)) {
        const was = totalOf(l, kit),
          said = totalOf(l, kit, q);
        expect(light(l, p, q)).toBe('');
        expect(totalOf(l, kit)).toEqual(said);
        expect(said, `${p} ${q.id}`).not.toEqual(was);
      }
    }
  });
  it('闇商人からカケラを買える', () => {
    const l = newLife(1);
    l.money = 12_000;
    expect(buyShard(l, 0)).toBe('');
    expect([l.money, l.shards.post]).toEqual([0, 30]);
    expect(buyShard(l, 0)).toContain('お金');
  });
});
