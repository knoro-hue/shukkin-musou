import { describe, expect, it } from 'vitest';
import { FOUND_IDS, ORB_IDS, ORBS, RETIRED, SOCKET, TRAIT_IDS, TRAIT_MAX } from '../../src/config/orbs';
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
  it('はじめから能力の石が2つ、武器にはまっている', () => {
    const l = newLife(1);
    expect(l.orbs.map((o) => o.id)).toEqual(['power', 'life']);
    expect(traitsOf(l, l.gear).power).toBe(ORBS.power.fx.power![0]);
    expect(traitsOf(l, l.gear).life).toBe(ORBS.life.fx.life![0]);
  });
  it('穴はランクとともに増える', () => {
    expect([1, 6, 12, 18, 25, 30].map(socketsOf)).toEqual([2, 3, 4, 5, 6, 6]);
    const l = newLife(1);
    addOrb(l, 'keen');
    expect(setOrb(l, l.gear, 2, 3)).toContain('ランク6');
  });
  it('魔法と支援の石があった頃の保存は、その石を外して、お金で返す', () => {
    const l = reviveLife({
      hero: 'taira',
      money: 1000,
      orbs: [
        { uid: 1, id: 'fire' as never, xp: 0 },
        { uid: 2, id: 'all' as never, xp: 0 },
        { uid: 3, id: 'keen', xp: 5 },
      ],
      arms: { fists: { rank: 12, kind: 0, kinds: [0], nodes: [], slots: [1, 2, 3] } },
    });
    expect(l.orbs).toEqual([{ uid: 3, id: 'keen', xp: 5 }]);
    expect(l.money).toBe(1000 + RETIRED.fire + RETIRED.all);
    expect(l.arms.fists!.slots).toEqual([0, 0, 3]);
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
      spare = addOrb(l, 'keen')!,
      was = traitsOf(l, l.gear).power;
    expect(growOrbs(l, l.gear, SOCKET.xp[1])).toHaveLength(2);
    expect(spare.xp).toBe(0);
    expect(traitsOf(l, l.gear).power).toBeGreaterThan(was);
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
    expect(traitsOf(l, l.gear).power).toBeCloseTo(ORBS.power.fx.power![0] * 3);
  });
  it('お金と持てる数を守って買える', () => {
    const l = newLife(1);
    l.money = 0;
    expect(buyOrb(l, 'keen')).toContain('お金');
    l.money = 1e7;
    for (let i = 0; i < SOCKET.same; i++) expect(buyOrb(l, 'keen')).toBe('');
    const m = l.money;
    expect(buyOrb(l, 'keen')).not.toBe('');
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
        { uid: 1, id: 'power', xp: -5 },
        { uid: 1, id: 'keen', xp: 0 },
        { uid: 2, id: 'x' as never, xp: 0 },
      ],
      arms: { fists: { rank: 1, kind: 0, kinds: [0], nodes: [], slots: [1, 2] } },
    });
    expect(l.orbs).toEqual([{ uid: 1, id: 'power', xp: 0 }]);
    expect(l.arms.fists!.slots).toEqual([1, 0]);
  });
  it('どの石にも絵と、上がっていく効き目がある', () => {
    expect(new Set(Object.values(ORB)).size).toBe(ORB_IDS.length);
    for (const id of ORB_IDS) {
      const L = Object.values(ORBS[id].fx);
      for (const v of L) expect(v[0] <= v[1] && v[1] <= v[2], id).toBe(true);
      expect(id === 'keen' || L.some((v) => v[0] < v[2]), id).toBe(true);
    }
  });
  it('禁断の石は桁違いに高く、買うほかに手に入らない', () => {
    const dark = ORB_IDS.filter((id) => ORBS[id].dark);
    expect(dark.length).toBeGreaterThanOrEqual(15);
    for (const id of dark) {
      expect(ORBS[id].price, id).toBeGreaterThanOrEqual(3_000_000);
      expect(FOUND_IDS).not.toContain(id);
      expect(RETIRED[id], id).toBeUndefined();
    }
    for (let i = 0; i < 50; i++) expect(ORBS[dropOrb(newLife(1), () => (i % 50) / 150)!.id].dark).toBeFalsy();
  });
  it('心眼をはめると会心率が100%上がり、上限のある効き目は超えない', () => {
    const l = armed();
    l.money = 1e9;
    expect(buyOrb(l, 'truth')).toBe('');
    setOrb(l, l.gear, 2, l.orbs.at(-1)!.uid);
    expect(traitsOf(l, l.gear).keen).toBe(1);
    for (const id of ['adamant', 'adamant', 'nought', 'nought'] as const) buyOrb(l, id);
    l.orbs.slice(-4).forEach((o, i) => setOrb(l, l.gear, [0, 1, 3, 4][i], o.uid));
    const t = traitsOf(l, l.gear);
    for (const k of TRAIT_IDS) expect(t[k], k).toBeLessThanOrEqual(TRAIT_MAX[k] ?? Infinity);
    expect(t.guard).toBe(0.95);
  });
});
