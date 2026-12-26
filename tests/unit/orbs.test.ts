import { describe, expect, it } from 'vitest';
import { ORB_IDS, ORBS, SOCKET } from '../../src/config/orbs';
import { armState } from '../../src/life/arms';
import { draw } from '../../src/life/gacha';
import { newLife, reviveLife } from '../../src/life/life';
import {
  addOrb,
  buyOrb,
  dropOrb,
  growOrbs,
  orbLv,
  setOrb,
  setOrbs,
  socketsOf,
  spellsOf,
  traitsOf,
  wornOn,
} from '../../src/life/orbs';
import { ORB } from '../../src/ui/glyphs';

const armed = () => {
  const l = newLife(1);
  armState(l, l.gear).rank = 30;
  return l;
};
describe('魔晶石', () => {
  it('はじめから炎の魔法が使え、拡散がつながっている', () => {
    const l = newLife(1),
      [s] = spellsOf(l, l.gear);
    expect([s.id, s.name]).toEqual(['fire', 'ファイア']);
    expect(s.all).toBeGreaterThan(0);
  });
  it('穴はランクとともに増える', () => {
    expect([1, 6, 12, 18, 25, 30].map(socketsOf)).toEqual([2, 3, 4, 5, 6, 6]);
    const l = newLife(1);
    addOrb(l, 'ice');
    expect(setOrb(l, l.gear, 2, 3)).toContain('ランク6');
  });
  it('支援石は、つながった相手の魔法だけを強くする', () => {
    const l = armed(),
      g = l.gear,
      ice = addOrb(l, 'ice')!,
      twin = addOrb(l, 'twin')!;
    setOrb(l, g, 2, ice.uid);
    setOrb(l, g, 4, twin.uid);
    expect(spellsOf(l, g)[1].twin).toBe(0);
    setOrb(l, g, 3, twin.uid);
    const [a, b] = spellsOf(l, g);
    expect(b.twin).toBeGreaterThan(0);
    expect(a.twin).toBe(0);
    expect(b.all).toBe(0);
  });
  it('1つの石は1か所にだけはまり、外せる', () => {
    const l = armed();
    expect(wornOn(l, 1)).toBe(l.gear);
    setOrb(l, 'fists', 0, 1);
    expect(wornOn(l, 1)).toBe('fists');
    expect(setOrbs(l, l.gear)[0]).toBeNull();
    setOrb(l, 'fists', 0, 0);
    expect(wornOn(l, 1)).toBeNull();
    expect(setOrb(l, 'fists', 0, 99)).not.toBe('');
  });
  it('はめた石だけが育ち、レベルが上がると強くなる', () => {
    const l = armed(),
      spare = addOrb(l, 'ice')!,
      was = spellsOf(l, l.gear)[0];
    expect(growOrbs(l, l.gear, SOCKET.xp[1])).toHaveLength(2);
    expect(spare.xp).toBe(0);
    const now = spellsOf(l, l.gear)[0];
    expect(now.name).toBe('ファイアストーム');
    expect(now.value).toBeGreaterThan(was.value);
    growOrbs(l, l.gear, 9999);
    expect(orbLv(l.orbs[0])).toBe(3);
    expect(growOrbs(l, l.gear, 9999)).toHaveLength(0);
  });
  it('能力石の効き目は足し合わせる', () => {
    const l = armed(),
      a = addOrb(l, 'power')!,
      b = addOrb(l, 'power')!;
    setOrb(l, l.gear, 2, a.uid);
    setOrb(l, l.gear, 3, b.uid);
    expect(traitsOf(l, l.gear).power).toBeCloseTo(ORBS.power.value[0] * 2);
  });
  it('お金と持てる数を守って買える', () => {
    const l = newLife(1);
    l.money = 0;
    expect(buyOrb(l, 'ice')).toContain('お金');
    l.money = 1e7;
    for (let i = 0; i < SOCKET.same; i++) expect(buyOrb(l, 'ice')).toBe('');
    const m = l.money;
    expect(buyOrb(l, 'ice')).not.toBe('');
    expect(l.money).toBe(m);
  });
  it('強敵と福引からも手に入る', () => {
    const l = newLife(1);
    expect(dropOrb(l, () => 0)).not.toBeNull();
    expect(dropOrb(l, () => 0.99)).toBeNull();
    l.gems = 1e6;
    let k = 7;
    const r = () => (k = (k * 16807) % 2147483647) / 2147483647,
      got = Array.from({ length: 20 }, () => draw(l, 10, r)!).flat();
    expect(got.some((q) => q.orb)).toBe(true);
    expect(l.orbs.length).toBeLessThanOrEqual(SOCKET.max);
    expect(new Set(l.orbs.map((o) => o.uid)).size).toBe(l.orbs.length);
  });
  it('壊れた保存を直す', () => {
    const l = reviveLife({
      hero: 'taira',
      orbs: [
        { uid: 1, id: 'fire', xp: -5 },
        { uid: 1, id: 'ice', xp: 0 },
        { uid: 2, id: 'x' as never, xp: 0 },
      ],
      arms: { fists: { rank: 1, kind: 0, kinds: [0], nodes: [], slots: [1, 2] } },
    });
    expect(l.orbs).toEqual([{ uid: 1, id: 'fire', xp: 0 }]);
    expect(l.arms.fists!.slots).toEqual([1, 0]);
  });
  it('どの石にも絵と、上がっていく効き目がある', () => {
    expect(new Set(Object.values(ORB)).size).toBe(ORB_IDS.length);
    for (const id of ORB_IDS) {
      const d = ORBS[id],
        total = d.value.map((v, i) => v * (d.hits?.[i] ?? 1)),
        up = id === 'swift' ? [...total].reverse() : total;
      expect(up[0], id).toBeLessThan(up[1]);
      expect(up[1], id).toBeLessThan(up[2]);
    }
  });
});
