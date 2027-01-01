import { describe, expect, it } from 'vitest';
import { SHARD_IDS } from '../../src/config/arms';
import {
  ABILITIES,
  CORE,
  NODE,
  NODES,
  PATH_IDS,
  START,
  TRAIT_MAX,
  WEB,
  type AbilityId,
} from '../../src/config/crystal';
import { oldPrice } from '../../src/config/oldboard';
import { SAGA } from '../../src/story/saga';
import {
  adviseOf,
  blockOf,
  buyShard,
  fillBoard,
  isNext,
  light,
  lightAll,
  ringsOf,
  traitsOf,
} from '../../src/life/crystal';
import { newLife, reviveLife } from '../../src/life/life';
import { bodyOf, totalOf } from '../../src/life/total';

const KIT = { hp: 0, power: 1, speed: 1 };
const rich = () => {
  const l = newLife(1);
  l.money = 1e9;
  for (const id of SHARD_IDS) l.shards[id] = 1e6;
  return l;
};
describe('結晶盤', () => {
  it('どの結晶も中心からたどれて、つながりは両側から引ける。重なる結晶は無い', () => {
    const seen = new Set([CORE]),
      go = [...NODES.filter((q) => q.links.includes(CORE))];
    for (const q of go) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      for (const id of q.links) if (id !== CORE) go.push(NODE.get(id)!);
    }
    expect(seen.size).toBe(NODES.length + 1);
    for (const q of NODES)
      for (const id of q.links) if (id !== CORE) expect(NODE.get(id)!.links, `${q.id} ${id}`).toContain(q.id);
    for (const a of NODES)
      for (const b of NODES)
        if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThan(1.1);
  });
  it('蜘蛛の巣の形。10本の放射線と7つの輪が、同じ間隔で交わり、隣どうしは全てつながる', () => {
    expect(NODES).toHaveLength(WEB.spokes * WEB.rings);
    expect(new Set(NODES.map((q) => `${q.spoke}/${q.ring}`)).size).toBe(NODES.length);
    for (const q of NODES) {
      expect(Math.hypot(q.x, q.y)).toBeCloseTo((q.ring + WEB.bare) * WEB.gap);
      expect(q.links, q.id).toHaveLength(q.ring === WEB.rings ? 3 : 4);
    }
    // 外の輪ほど、高い
    for (const q of NODES) {
      const o = NODES.find((p) => p.spoke === q.spoke && p.ring === q.ring + 1);
      if (o) expect(o.tier, `${q.id} ${o.id}`).toBeGreaterThanOrEqual(q.tier);
    }
  });
  it('全部の能力が、盤のどこかに1つずつある', () => {
    const L = NODES.flatMap((q) => (q.ability ? [q.ability] : []));
    expect([...L].sort()).toEqual((Object.keys(ABILITIES) as AbilityId[]).sort());
  });
  it('内側から順に、1つずつしか灯せない。外の輪は、メインストーリーを1章終えるごとに開く', () => {
    const l = rich(),
      line = NODES.filter((q) => q.spoke === NODES.find((o) => o.ability === 'ignite')!.spoke).sort(
        (a, b) => a.ring - b.ring,
      );
    expect(ringsOf(l)).toBe(1);
    expect(light(l, line[1])).toContain('第1章');
    l.saga.at = SAGA.length;
    expect(ringsOf(l)).toBe(WEB.rings);
    expect(light(l, line[1])).toContain('内側');
    for (const q of line) {
      const { money } = l;
      expect(isNext(l, q), q.id).toBe(true);
      expect(light(l, q)).toBe('');
      expect(l.money).toBe(money - q.price.money!);
    }
    expect(light(l, line[0])).not.toBe('');
    expect(bodyOf(l, KIT).abilities.has('ignite')).toBe(true);
    // 章を終えるごとに、1つずつ開く
    const seen = new Set<number>();
    for (l.saga.at = 0; l.saga.at <= SAGA.length; l.saga.at++) seen.add(ringsOf(l));
    expect([...seen]).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('お金やカケラが足りなければ、1つも灯さない', () => {
    const l = newLife(1);
    l.money = 0;
    expect(
      light(
        l,
        NODES.find((o) => isNext(l, o))!,
      ),
    ).toContain('お金');
    expect(l.web).toEqual(START);
    expect(NODES.every((q) => blockOf(l, q))).toBe(true);
  });
  it('おすすめ解放は、持ち分の中で順に灯し、見せたとおりの数が灯る', () => {
    const l = rich();
    l.money = 120_000;
    const L = adviseOf(l),
      was = l.web.length;
    expect(L.length).toBeGreaterThan(0);
    expect(L.every((q) => q.ring <= ringsOf(l))).toBe(true);
    const cost = L.reduce((n, q) => n + (q.price.money ?? 0), 0);
    lightAll(l);
    expect(l.web.length).toBe(was + L.length);
    expect(l.money).toBe(120_000 - cost);
    expect(l.money).toBeGreaterThanOrEqual(0);
    const poor = newLife(1);
    poor.money = 0;
    expect(adviseOf(poor)).toEqual([]);
  });
  it('腕力や知力は、10上げただけではっきり効く', () => {
    const at = (k: 'str' | 'int' | 'vit' | 'dex' | 'luck') => {
        const l = newLife(1);
        l.body[k] = 10;
        return bodyOf(l, KIT);
      },
      was = bodyOf(newLife(1), KIT);
    expect(at('str').power / was.power).toBeGreaterThan(1.1);
    expect(at('int').traits.tech - was.traits.tech).toBeCloseTo(0.1);
    expect(at('int').traits.grand - was.traits.grand).toBeCloseTo(0.1);
    expect(at('vit').hp / was.hp).toBeGreaterThan(1.08);
    expect(at('dex').arm.crit).toBeGreaterThan(was.arm.crit);
    expect(at('luck').traits.money).toBeGreaterThan(was.traits.money);
  });
  it('全部灯しても、上限を超えない', () => {
    const l = rich();
    fillBoard(l);
    const t = bodyOf(l, KIT).traits;
    for (const [k, v] of Object.entries(TRAIT_MAX)) expect(t[k as 'guard']).toBeLessThanOrEqual(v);
    for (const p of PATH_IDS) expect(t[p], p).toBeGreaterThan(60);
  });
  it('灯す前に見せた値のとおりに変わる', () => {
    const l = rich();
    l.saga.at = SAGA.length;
    for (const q of [...NODES].sort((a, b) => a.ring - b.ring)) {
      if (l.web.includes(q.id)) continue;
      const was = totalOf(l, KIT),
        said = totalOf(l, KIT, [q]);
      expect(light(l, q)).toBe('');
      expect(totalOf(l, KIT)).toEqual(said);
      if (!q.ability) expect(said, q.id).not.toEqual(was);
    }
    expect(l.web).toHaveLength(NODES.length);
  });
  it('前の盤とレベルの分は、お金とカケラで返す。2度は返さない', () => {
    const l = reviveLife({
        money: 100,
        lv: 11,
        board: { str: { n: 7, side: [2] }, wall: { n: 1, side: [] } },
      } as never),
      paid = [...Array.from({ length: 7 }, (_, i) => oldPrice('guts', i, false)), oldPrice('guts', 2, true)];
    expect(l.money).toBe(100 + paid.reduce((n, q) => n + q.money!, 0) + oldPrice('meet', 0, false).money! + 80_000);
    expect(l.shards.guts).toBeGreaterThan(40);
    expect(l.web).toEqual(START);
    expect(l.rebuilt).toBe(true);
    expect('board' in l || 'lv' in l || 'exp' in l).toBe(false);
    const again = reviveLife(JSON.parse(JSON.stringify(l)));
    expect([again.money, again.shards, again.web]).toEqual([l.money, l.shards, l.web]);
  });
  it('魔晶石があった頃の保存は、石をお金に替える', () => {
    const l = reviveLife({ money: 100, orbs: [{ id: 'power' }, { id: 'tyrant' }] } as never);
    expect(l.money).toBe(100 + 20_000 + 12_000_000);
    expect('orbs' in l).toBe(false);
    expect(reviveLife(l).money).toBe(l.money);
  });
  it('なくした外側の能力は、灯していた分を返す', () => {
    const l = reviveLife({ money: 0, web: ['str-1', 'str-P', 'vit-Q'], mute: ['stoic'] } as never);
    expect([l.web, l.money, l.shards.top]).toEqual([['str-1'], 260_000, 6]);
    expect('mute' in l).toBe(false);
    expect(reviveLife(JSON.parse(JSON.stringify(l))).money).toBe(260_000);
  });
  it('壊れた保存を直す', () => {
    const l = reviveLife({ web: ['str-1', 'str-1', 'x', 3] } as never);
    expect(l.web).toEqual(['str-1']);
    expect(traitsOf(l).str).toBeGreaterThan(0);
  });
  it('闇商人からカケラを買える', () => {
    const l = newLife(1);
    l.money = 12_000;
    expect(buyShard(l, 0)).toBe('');
    expect([l.money, l.shards.post]).toEqual([0, 30]);
    expect(buyShard(l, 0)).toContain('お金');
  });
});
