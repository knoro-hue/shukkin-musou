import { describe, expect, it } from 'vitest';
import {
  DROPS,
  EXTRA,
  GIFTS,
  KINDS,
  LR_GIFTS,
  LR_MAX,
  NODE_IDS,
  NODES,
  RANK_MAX,
  rankPrice,
  REMATCH,
  SHARD_IDS,
  STAT_IDS,
} from '../../src/config/arms';
import { UNITS } from '../../src/config/units';
import { ARTES } from '../../src/config/artes';
import { lastHit, SPECIALS, totalDamage } from '../../src/config/specials';
import type { GearId } from '../../src/config/weapons';
import { armOf, armState, isLR, loot, PLAIN, rankUp, unlock, useKind } from '../../src/life/arms';
import { foeLevel } from '../../src/life/level';
import { giveArm } from '../../src/life/gacha';
import { newLife, reviveLife } from '../../src/life/life';

const GEARS = Object.keys(KINDS) as GearId[],
  rich = () => {
    const l = newLife(1);
    l.money = 1e9;
    for (const s of SHARD_IDS) l.shards[s] = 999;
    l.owned = [...GEARS];
    return l;
  };
describe('武器の成長', () => {
  it('ランク1・基本の品は、拾った物と同じ強さ', () => {
    for (const g of GEARS) {
      const a = armOf(armState(newLife(1), g), g);
      for (const id of STAT_IDS) expect(a[id]).toBe(PLAIN[id]);
    }
  });
  it('30まで上がり、上がるほど全ての値が伸びる', () => {
    for (const g of GEARS) {
      const l = rich(),
        a = armOf(armState(l, g), g);
      for (let i = 1; i < RANK_MAX; i++) expect(rankUp(l, g)).toBe('');
      const b = armOf(armState(l, g), g);
      expect(b.rank).toBe(30);
      expect(b.tier).toBe(3);
      for (const id of STAT_IDS) expect(b[id], `${g} ${id}`).toBeGreaterThan(a[id]);
      expect(b.atk).toBeLessThan(2);
      expect(b.crit).toBeLessThan(0.5);
    }
  });
  it('30の先はLRに進化して50まで上がり、専用の能力が加わる。覇晶だけは節目に要る', () => {
    for (const g of GEARS) {
      const l = rich();
      armState(l, g).rank = RANK_MAX;
      const a = armOf(armState(l, g), g);
      l.shards.lr = 2;
      expect(rankUp(l, g)).toContain('覇晶');
      expect(isLR(armState(l, g))).toBe(false);
      l.shards.lr = 999;
      for (const s of SHARD_IDS) l.shards[s] = 9999;
      expect(rankUp(l, g)).toBe('');
      const b = armOf(armState(l, g), g);
      expect(b.tier).toBe(4);
      expect(b.gifts).toContain(LR_GIFTS[g].id);
      expect(GIFTS[g].map((q) => q.id)).not.toContain(LR_GIFTS[g].id);
      expect(b.atk).toBeGreaterThan(a.atk + 0.3);
      while (armState(l, g).rank < LR_MAX) expect(rankUp(l, g)).toBe('');
      expect(rankUp(l, g)).not.toBe('');
      const c = armOf(armState(l, g), g);
      for (const id of STAT_IDS) expect(c[id], `${g} ${id}`).toBeGreaterThan(b[id]);
      expect(c.atk).toBeLessThan(3);
      expect(c.crit).toBeLessThan(0.6);
      // 重なった★5は、ランクを下げずに覇晶になる
      const n = l.shards.lr!;
      armState(l, g).kinds.push(3);
      giveArm(l, g, 3, 5);
      expect([armState(l, g).rank, l.shards.lr]).toEqual([LR_MAX, n + 1]);
      expect(reviveLife(JSON.parse(JSON.stringify(l))).arms[g]!.rank).toBe(LR_MAX);
    }
    const lr = Array.from({ length: LR_MAX - 1 }, (_, i) => rankPrice(i + 1).lr ?? 0);
    expect(lr.reduce((p, q) => p + q)).toBe(17);
    expect(lr.slice(0, RANK_MAX - 1).every((q) => !q)).toBe(true);
  });
  it('お金か覇晶が足りないと上がらず、減りもしない', () => {
    const l = newLife(1);
    l.money = 0;
    expect(rankUp(l, l.gear)).toContain('お金');
    l.money = 1e9;
    armState(l, l.gear).rank = RANK_MAX;
    expect(rankUp(l, l.gear)).toContain('覇晶');
    expect(l.money).toBe(1e9);
  });
  it('カケラは武器に使わない。要るのはお金と、伝説の武器の覇晶だけ', () => {
    const only = (p: object) => Object.keys(p).every((q) => q === 'money' || q === 'lr');
    for (let r = 1; r < LR_MAX; r++) expect(only(rankPrice(r)), `${r}`).toBe(true);
    for (const n of NODE_IDS) expect(Object.keys(NODES[n].price)).toEqual(['money']);
  });
  it('費用はランクとともに上がる', () => {
    for (let r = 2; r < LR_MAX; r++) expect(rankPrice(r).money!).toBeGreaterThan(rankPrice(r - 1).money!);
  });
  it('派生はランクと順番を守って解放する', () => {
    const l = rich();
    expect(unlock(l, 'fists', 'zeal1')).toContain('ランク2');
    armState(l, 'fists').rank = 30;
    for (const n of NODE_IDS) expect(unlock(l, 'fists', n), n).toBe('');
    expect(unlock(l, 'fists', 'arte')).not.toBe('');
    expect(armOf(armState(l, 'fists'), 'fists').gifts).toEqual(GIFTS.fists.map((q) => q.id));
  });
  it('どの武器にも種類が4つ（1つは福引限定）と、能力が3つあり、名前が重ならない', () => {
    const names = GEARS.flatMap((g) => KINDS[g].map((k) => k.name));
    expect(new Set(names).size).toBe(GEARS.length * 4);
    for (const g of GEARS) expect(new Set(GIFTS[g].map((q) => q.id)).size).toBe(3);
  });
  it('持っている種類にだけ、替えられる。ほかは福引で手に入れる', () => {
    const l = rich(),
      { money } = l;
    expect(useKind(l, 'fists', 1)).toContain('福引');
    giveArm(l, 'fists', 1, 4);
    expect(useKind(l, 'fists', 0)).toBe('');
    expect(useKind(l, 'fists', 1)).toBe('');
    expect([l.money, armState(l, 'fists').kind]).toEqual([money, 1]);
  });
  it('連続技を増やしていた頃の保存は、やる気の強化に読み替える', () => {
    const l = reviveLife({ arms: { fists: { rank: 20, nodes: ['combo1', 'combo3', 'gift1'] as never } } } as never);
    expect(l.arms.fists!.nodes).toEqual(['zeal1', 'zeal3', 'gift1']);
  });
  it('強敵はカケラを落とし、倒すたびに強くなる', () => {
    const l = newLife(1);
    for (const who of Object.keys(DROPS)) {
      const lv = foeLevel(l, 'mate', who),
        n = loot(l, who)!.n;
      expect(foeLevel(l, 'mate', who)).toBe(lv + 1);
      for (let i = 0; i < 40; i++) loot(l, who);
      expect(loot(l, who)!.n).toBeGreaterThan(n);
      expect(foeLevel(l, 'mate', who)).toBe(lv + REMATCH.max);
    }
    expect(loot(l, 'sakura')).toBeNull();
  });
  it('どのカケラにも、落とす相手がいる', () =>
    expect(
      new Set([...Object.values(DROPS).map((q) => q[0]), ...Object.values(EXTRA).flatMap((q) => Object.keys(q))]),
    ).toEqual(new Set(SHARD_IDS)));
  it('古い保存や壊れた値を直す', () => {
    const l = reviveLife({
      hero: 'shino',
      arms: { fists: { rank: 99, kind: 8, kinds: [7], nodes: ['x' as never] } },
    });
    expect(l.arms.fists).toEqual({ rank: LR_MAX, kind: 0, kinds: [0], nodes: [] });
    expect(l.shards).toEqual({});
  });
  it('派生に必要なランクは上限以内', () => {
    for (const n of NODE_IDS) expect(NODES[n].rank).toBeLessThanOrEqual(RANK_MAX);
  });
});
describe('奥義', () => {
  it('ユニット必殺は全ての武器にあり、普通の必殺技より強く、奥義より弱い', () => {
    expect(Object.keys(UNITS).sort()).toEqual([...GEARS].sort());
    for (const id of GEARS) {
      const u = UNITS[id],
        solo = totalDamage(SPECIALS[id]);
      expect(totalDamage(u), id).toBeGreaterThan(solo * 1.15);
      expect(totalDamage(u), id).toBeLessThan(totalDamage(ARTES[id]) * 0.75);
      expect(['box', 'cross', 'shot', 'star']).toContain(u.cat);
      expect(u.time).toBeGreaterThan(lastHit(u) + 0.5);
    }
  });
  const normal = Math.max(...Object.values(SPECIALS).map(totalDamage));
  it('武器ごとに違い、必殺技の2倍より強い', () => {
    expect(Object.keys(ARTES).sort()).toEqual([...GEARS].sort());
    expect(new Set(Object.values(ARTES).map((d) => d.name)).size).toBe(GEARS.length);
    for (const d of Object.values(ARTES)) {
      expect(totalDamage(d), d.name).toBeGreaterThan(normal * 2);
      expect(totalDamage(d), d.name).toBeLessThan(normal * 2.6);
    }
  });
  it('時間内に終わり、時刻が順番に並び、決めの前に着地する', () => {
    for (const d of Object.values(ARTES)) {
      expect(d.beats.filter((b) => 'last' in b && b.last)).toHaveLength(1);
      expect(lastHit(d), d.name).toBeLessThan(d.time - 0.3);
      for (const b of d.beats) {
        if (b.do === 'realm') expect(b.t + b.sec, d.name).toBeLessThan(d.time);
        if ('n' in b && 'gap' in b) expect(b.t + b.n * b.gap + 0.3, d.name).toBeLessThan(lastHit(d) + 0.35);
      }
      for (const L of [d.pose, d.cam, d.fly ?? []] as number[][][])
        for (let i = 1; i < L.length; i++) expect(L[i][0], d.name).toBeGreaterThan(L[i - 1][0]);
      if (d.fly) {
        expect(d.fly.at(-1)![1], d.name).toBe(0);
        expect(d.fly.at(-1)![0], d.name).toBeLessThanOrEqual(lastHit(d));
      }
    }
  });
});
