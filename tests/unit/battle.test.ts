import { describe, expect, it } from 'vitest';
import { DROPS, SHARD_IDS } from '../../src/config/arms';
import { ARENAS, ARENA_R } from '../../src/config/arenas';
import { STAGES, stageIndex } from '../../src/config/stages';
import { COMMON_SHARDS, FRIENDS, LEVEL, RARES, RARE_IDS, REWARD, type SpoilId } from '../../src/config/battle';
import { ENEMIES, type EnemyId } from '../../src/config/enemies';
import { MAX_FOES } from '../../src/config/tuning';
import { foeLevel, foeScale, gainExp, need, rollRare } from '../../src/life/level';
import { newLife, reviveLife } from '../../src/life/life';
import { collect, type Fallen } from '../../src/life/spoils';

const IDS = Object.keys(REWARD) as SpoilId[];
describe('レベル', () => {
  it('必要な経験値は増え続け、まとめて上がっても余りが残る', () => {
    for (let i = 1; i < LEVEL.max; i++) expect(need(i + 1)).toBeGreaterThan(need(i));
    const l = newLife(1);
    expect(gainExp(l, need(1) + need(2) + 3)).toBe(2);
    expect([l.lv, l.exp]).toEqual([3, 3]);
    gainExp(l, 1e9);
    expect([l.lv, l.exp]).toEqual([LEVEL.max, 0]);
  });
  it('敵は主人公に合わせて強くなり、メイドさんは街の誰よりも強い', () => {
    const l = newLife(1);
    for (const id of IDS) {
      l.lv = 1;
      const a = foeLevel(l, id);
      l.lv = 30;
      const b = foeLevel(l, id);
      expect(a, id).toBeGreaterThanOrEqual(1);
      expect(b, id).toBe(30 + REWARD[id].lv);
      expect(foeScale(b).hp).toBeGreaterThan(foeScale(a).hp);
      expect(foeScale(b).power).toBeGreaterThan(foeScale(a).power);
    }
    for (const id of ['walker', 'mate', 'jerk', 'tourist', 'pack', 'tout', 'phone'] as EnemyId[]) {
      expect(REWARD.maid.lv, id).toBeGreaterThan(REWARD[id].lv);
      expect(ENEMIES.maid.hp, id).toBeGreaterThan(ENEMIES[id].hp);
    }
  });
  it('育つほど、敵の伸びに主人公の伸びが追いつく', () => {
    // 装備や勉強を除いた体力だけで比べても、敵の威力の伸びを大きく下回らない
    const at = (lv: number) => (100 + LEVEL.hp * (lv - 1)) / 100 / foeScale(lv).power;
    expect(at(30)).toBeGreaterThan(1);
  });
  it('古い保存はレベル1から始まり、壊れた値は直る', () => {
    expect(reviveLife({ day: 3 })).toMatchObject({ lv: 1, exp: 0 });
    expect(reviveLife({ lv: 999, exp: 1e9 }).lv).toBe(LEVEL.max);
    expect(reviveLife({ lv: NaN, exp: -5 })).toMatchObject({ lv: 1, exp: 0 });
  });
});
describe('レア敵', () => {
  it('確率どおりに現れ、必ず普通より得をする', () => {
    const n = 20000,
      hit = { gold: 0, crystal: 0, legend: 0, none: 0 };
    for (let i = 0; i < n; i++) hit[rollRare(1, () => (i + 0.5) / n) ?? 'none']++;
    for (const id of RARE_IDS) {
      expect(hit[id] / n).toBeCloseTo(RARES[id].chance, 2);
      expect(RARES[id].exp * RARES[id].yen).toBeGreaterThan(3);
    }
    expect(hit.none).toBeGreaterThan(n * 0.8);
  });
});
describe('戦利品', () => {
  it('お金と経験値が必ず入り、所持金とレベルへ反映される', () => {
    for (const id of IDS)
      for (const r of [0, 0.5, 0.999]) {
        const l = newLife(1),
          was = l.money,
          s = collect(l, [{ id, lv: 1 }], false, () => r),
          q = REWARD[id];
        expect(s.yen, id).toBeGreaterThanOrEqual(q.yen[0]);
        expect(s.yen, id).toBeLessThanOrEqual(q.yen[1]);
        expect(l.money - was).toBe(s.yen);
        expect(s.exp).toBe(q.exp);
        expect(s.ups).toBe(l.lv - 1);
      }
  });
  it('強敵は決まったカケラとジェムを落とし、次はレベルが1つ上がる', () => {
    for (const who of Object.keys(DROPS)) {
      const l = newLife(1),
        lv = foeLevel(l, 'chief', who),
        s = collect(l, [{ id: 'chief', who, lv: 1 }], false, () => 0.99);
      expect(s.shards[DROPS[who][0]]).toBeGreaterThanOrEqual(DROPS[who][1]);
      expect(l.shards).toEqual(s.shards);
      expect(s.gems).toBeGreaterThan(0);
      l.lv = 1;
      expect(foeLevel(l, 'chief', who)).toBe(lv + 1);
    }
  });
  it('レア敵と、集団を全員どかしたときは、多くもらえる', () => {
    const get = (list: Fallen[], crowd = false) => collect(newLife(1), list, crowd, () => 0.5),
      one = get([{ id: 'walker', lv: 1 }]);
    expect(get([{ id: 'walker', lv: 1, rare: 'gold' }]).yen).toBeGreaterThan(one.yen * 5);
    expect(get([{ id: 'walker', lv: 1, rare: 'legend' }]).gems).toBeGreaterThan(0);
    expect(get([{ id: 'walker', lv: 1 }], true).yen).toBeGreaterThan(one.yen);
    expect(get([{ id: 'walker', lv: 20 }]).exp).toBeGreaterThan(one.exp * 2);
  });
  it('雑魚でも必ずカケラを落とし、役職者は一桁多い。覇晶は絞る', () => {
    let k = 0;
    const r = () => (k = (k * 16807 + 7919) % 2147483647) / 2147483647,
      sum = (s: Partial<Record<string, number>>) => Object.values(s).reduce<number>((p, q) => p + (q ?? 0), 0),
      get = (id: SpoilId, who?: string) => collect(newLife(1), [{ id, who, lv: 1 }], false, r).shards;
    for (const id of ['walker', 'mate', 'phone', 'tout', 'jerk', 'tourist', 'pack', 'thug'] as SpoilId[])
      expect(sum(get(id)), id).toBeGreaterThanOrEqual(3);
    for (const who of ['kawabe', 'noguchi', 'morishita']) expect(sum(get('chief', who)), who).toBeGreaterThan(50);
    let lr = 0;
    for (let i = 0; i < 2000; i++) lr += get('chief', 'noguchi').lr ?? 0;
    expect(lr / 2000).toBeGreaterThan(0.05);
    expect(lr / 2000).toBeLessThan(0.16);
  });
  it('社長とジョーカーのカケラは、ふつうの敵からは出ない', () => {
    expect(COMMON_SHARDS).not.toContain('top');
    expect(COMMON_SHARDS).not.toContain('trump');
    expect(COMMON_SHARDS).not.toContain('lr');
    for (const id of COMMON_SHARDS) expect(SHARD_IDS).toContain(id);
  });
});
describe('戦いの場', () => {
  it('加勢を足しても人数の上限を超えない', () => {
    for (const v of Object.values(FRIENDS)) expect(1 + v[1]).toBeLessThanOrEqual(MAX_FOES);
  });
  it('戦う場所は、駅前と18階の2つ。どちらも歩ける範囲に収まる', () => {
    expect(Object.keys(ARENAS)).toEqual(['street', 'office']);
    for (const a of Object.values(ARENAS)) {
      const d = STAGES[stageIndex(a.theme)];
      expect(a.x - ARENA_R).toBeGreaterThan(d.minX ?? -d.half);
      expect(a.x + ARENA_R).toBeLessThan(d.half);
      expect(a.z - ARENA_R).toBeGreaterThan(d.zMin);
      expect(a.z + ARENA_R).toBeLessThan(d.zMax);
    }
  });
});
