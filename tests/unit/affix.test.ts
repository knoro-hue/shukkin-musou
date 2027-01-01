import { describe, expect, it } from 'vitest';
import { ALCHEMY, FX, FX_IDS } from '../../src/config/affix';
import { CAT } from '../../src/config/cats';
import { FORM_AT } from '../../src/config/arms';
import { alchemyYen, atRisk, canBrew, fillNew, lockSlot, rollSlot, transmute } from '../../src/life/alchemy';
import { armName, armOf, armState, slotsOf } from '../../src/life/arms';
import { myCat } from '../../src/life/cats';
import { GEM_YEN, newLife, reviveLife } from '../../src/life/life';

const lcg = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const copy = <T>(q: T): T => JSON.parse(JSON.stringify(q));
describe('猫錬金', () => {
  it('ランクが上がるほど強く、説明の文が出る', () => {
    for (const id of FX_IDS) {
      const { v, note } = FX[id];
      for (let i = 1; i < 4; i++) expect(v[i], id).toBeGreaterThan(v[i - 1]);
      for (const k of v) expect(note(k), id).toMatch(/[0-9]/);
    }
  });
  it('猫が育つほど、SとAが出やすい。画面の確率のとおりに出る', () => {
    const rate = (lv: number) => {
      const l = newLife(1),
        r = lcg(9),
        n = [0, 0, 0, 0];
      myCat(l).lv = lv;
      for (let i = 0; i < 20_000; i++) n[rollSlot(l, [], r).g]++;
      return n.map((q) => q / 20_000);
    };
    const a = rate(1),
      b = rate(CAT.max);
    expect(a[3]).toBeCloseTo(ALCHEMY.s(1), 2);
    expect(b[3]).toBeCloseTo(ALCHEMY.s(CAT.max), 2);
    expect(b[2]).toBeGreaterThan(a[2] * 1.8);
    expect(b[0]).toBeGreaterThan(0);
  });
  it('レベルで名前が変わり、枠が増える。枠は全て埋まり、重ならない', () => {
    const l = newLife(1),
      s = armState(l, 'fists'),
      names = new Set<string>();
    l.money = 1e9;
    FORM_AT.forEach((rank, i) => {
      s.rank = rank;
      names.add(armName(l, 'fists'));
      expect(slotsOf(s)).toBe(i + 1);
      for (let k = 0; k < 50; k++) {
        expect(transmute(l, 'fists')).toBe('');
        expect(new Set(s.fx.map((q) => q.id)).size).toBe(i + 1);
      }
    });
    expect(names.size).toBe(FORM_AT.length);
  });
  it('固定した能力は変わらず、固定した数に比例して高くなる', () => {
    const l = newLife(1),
      s = armState(l, 'psy');
    s.rank = 30;
    l.money = 0;
    expect(transmute(l, 'psy')).toContain('お金');
    l.money = 1e9;
    transmute(l, 'psy');
    const base = alchemyYen(l, 'psy');
    lockSlot(l, 'psy', 1);
    lockSlot(l, 'psy', 3);
    expect(alchemyYen(l, 'psy')).toBe(base * 3);
    const keep = copy([s.fx[1], s.fx[3]]),
      was = l.money;
    for (let i = 0; i < 100; i++) {
      transmute(l, 'psy');
      expect([s.fx[1], s.fx[3]]).toEqual(keep);
      expect(new Set(s.fx.map((q) => q.id)).size).toBe(4);
    }
    expect(was - l.money).toBe(base * 300);
    lockSlot(l, 'psy', 0);
    lockSlot(l, 'psy', 2);
    expect(transmute(l, 'psy')).toContain('固定');
    lockSlot(l, 'psy', 2);
    expect(transmute(l, 'psy')).toBe('');
    expect(lockSlot(l, 'psy', 9)).not.toBe('');
  });
  it('付いた能力が働き、固定していないSを見つける', () => {
    const l = newLife(1),
      s = armState(l, 'fists');
    expect(armOf(s, 'fists').fx).toEqual({});
    s.fx = [{ id: 'atk', g: 3 }];
    expect(armOf(s, 'fists').atk).toBeCloseTo(1 + FX.atk.v[3]);
    expect(atRisk(l, 'fists')?.id).toBe('atk');
    lockSlot(l, 'fists', 0);
    expect(atRisk(l, 'fists')).toBeUndefined();
  });
  it('枠が空いていて、お金があるときだけ、札を光らせる', () => {
    const l = newLife(1);
    l.money = 1e6;
    expect(canBrew(l)).toBe(true);
    transmute(l, l.gear);
    expect(canBrew(l)).toBe(false);
  });
  it('福引の頃の保存は、良い能力を引き継ぎ、ほかの武器とジェムをお金で返す', () => {
    const old = {
        ...newLife(1),
        money: 1_000,
        gems: 200,
        craft: 40,
        pity: 3,
        owned: ['fists', 'stapler'],
        arms: {
          stapler: {
            rank: 1,
            use: 2,
            nodes: [],
            bag: [
              { uid: 1, kind: 0, fx: [['crit', 2]] },
              {
                uid: 2,
                kind: 2,
                fx: [
                  ['again', 1],
                  ['revive', 0],
                ],
              },
              { uid: 3, kind: 3, fx: [['again', 0]] },
            ],
          },
        },
      },
      l = reviveLife(copy(old) as never),
      s = armState(l, 'stapler');
    expect(l.money).toBe(1_000 + 200 * GEM_YEN + 4_000 + 60_000);
    expect(s.fx).toEqual([{ id: 'crit', g: 3 }]);
    expect(s.spare).toEqual([
      { id: 'again', g: 1 },
      { id: 'revive', g: 0 },
    ]);
    expect(l.relic).toEqual({ arms: old.arms, gems: 200 });
    expect(l.owned.length).toBe(5);
    // もう一度読んでも、二重には返さない
    const again = reviveLife(copy(l));
    expect(again.money).toBe(l.money);
    expect(again.arms).toEqual(l.arms);
    // 枠が増えると、控えの能力が先に入る
    s.rank = 10;
    expect(fillNew(l, 'stapler')).toEqual({ id: 'again', g: 1 });
    expect(fillNew(l, 'stapler')).toBeNull();
  });
});
