import { describe, expect, it } from 'vitest';
import { NODES_OF, PATH_IDS, PATH_LEN, RING_LV, RINGS, START, TRAIT_MAX } from '../../src/config/crystal';
import { blockOf, buyShard, canLight, light, litCount, nextOf, traitsOf } from '../../src/life/crystal';
import { newLife, reviveLife } from '../../src/life/life';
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
  it('6本の道に、環が5つ。上の環ほど高く、環ごとに枝が1つある', () => {
    for (const p of PATH_IDS) {
      const L = NODES_OF[p];
      expect(L.filter((q) => !q.side)).toHaveLength(PATH_LEN);
      expect(L.filter((q) => q.side).map((q) => q.ring)).toEqual([0, 1, 2, 3, 4]);
      const cost = Array.from({ length: RINGS }, (_, k) =>
        L.filter((q) => q.ring === k).reduce((n, q) => n + q.price.money!, 0),
      );
      for (let i = 1; i < RINGS; i++) expect(cost[i]).toBeGreaterThan(cost[i - 1]);
      for (const q of L) expect(q.gift[1], `${p} ${q.id}`).toBeGreaterThan(0);
    }
  });
  it('お金とカケラを払って、手前から順に灯す', () => {
    const l = rich(),
      q = nextOf(l, 'eye')!,
      { money } = l;
    expect(blockOf(l, 'eye', NODES_OF.eye[1])).toContain('順に');
    expect(light(l, 'eye', q)).toBe('');
    expect(l.money).toBe(money - q.price.money!);
    expect(litCount(l, 'eye')).toBe(1);
    expect(traitsOf(l).keen).toBeCloseTo(q.gift[1]);
    expect(light(l, 'eye', q)).not.toBe('');
  });
  it('枝は、つながる結晶が灯ってから。効き目は武器を替えても同じ', () => {
    const l = rich(),
      s = NODES_OF.wall.find((q) => q.side)!;
    expect(light(l, 'wall', s)).not.toBe('');
    for (let i = 0; i <= s.at; i++) light(l, 'wall', nextOf(l, 'wall')!);
    expect(light(l, 'wall', s)).toBe('');
    const was = traitsOf(l);
    l.gear = 'fists';
    expect(traitsOf(l)).toEqual(was);
  });
  it('上の環は、レベルで開く。お金やカケラが足りなければ灯せない', () => {
    const l = rich();
    l.lv = 1;
    while (nextOf(l, 'blade')!.ring === 0) expect(light(l, 'blade', nextOf(l, 'blade')!)).toBe('');
    expect(light(l, 'blade', nextOf(l, 'blade')!)).toContain(`${RING_LV[1]}`);
    const poor = newLife(1);
    poor.money = 0;
    expect(canLight(poor)).toBe(false);
    expect(light(poor, 'eye', nextOf(poor, 'eye')!)).toContain('お金');
  });
  it('全部灯しても、上限を超えない', () => {
    const l = rich();
    fillBoard(l);
    const t = traitsOf(l);
    for (const [k, v] of Object.entries(TRAIT_MAX)) expect(t[k as 'guard']).toBeLessThanOrEqual(v);
    expect(t.power).toBeGreaterThan(1.5);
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
    expect(litCount(l, 'blade')).toBe(START.blade);
    // もう一度読み込んでも、二重には返さない
    expect(reviveLife(l).money).toBe(l.money);
  });
  it('壊れた保存を直す', () => {
    const l = reviveLife({ board: { blade: { n: 999, side: [2, 3] }, eye: { n: 1, side: [2] }, x: 1 } } as never);
    expect(l.board).toEqual({ blade: { n: PATH_LEN, side: [2] }, eye: { n: 1, side: [] } });
  });
  it('闇商人からカケラを買える', () => {
    const l = newLife(1);
    l.money = 12_000;
    expect(buyShard(l, 0)).toBe('');
    expect([l.money, l.shards.post]).toEqual([0, 30]);
    expect(buyShard(l, 0)).toContain('お金');
  });
});
