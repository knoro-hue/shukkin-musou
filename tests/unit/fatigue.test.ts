import { describe, expect, it } from 'vitest';
import { FATIGUE } from '../../src/config/fatigue';
import { relax, tire, tiredText, wearyOf } from '../../src/life/fatigue';
import { spendItem } from '../../src/life/items';
import { newLife, nextDay, reviveLife } from '../../src/life/life';
import { bodyOf } from '../../src/life/total';
import { myCat } from '../../src/life/cats';
import { cook, cuddle, FULL, restsLeft, sleepWell, wash, watch } from '../../src/life/training';

describe('疲労度', () => {
  it('仕事や鍛錬でたまり、シャワー・食事・眠りで減る。0〜100に収まる', () => {
    const l = newLife(1);
    for (let i = 0; i < 9; i++) tire(l, 'overtime');
    expect(l.tired).toBe(FATIGUE.max);
    wash(l);
    expect(l.tired).toBe(80);
    cook(l);
    expect(l.tired).toBe(55);
    tire(l, 'drill');
    expect(l.tired).toBe(63);
    l.bag.burger = 1;
    spendItem(l, 'burger');
    expect(l.tired).toBe(55);
    relax(l, 'sleep');
    expect(l.tired).toBe(15);
    // 寝ると週末も休む
    l.tired = 90;
    sleepWell(l);
    expect(l.tired).toBe(10);
  });
  it('リフレッシュは1日2回まで、同じものは1回だけ。疲れが減り、猫はなつく', () => {
    const l = newLife(1),
      bond = myCat(l).bond;
    l.tired = 50;
    expect([restsLeft(l), watch(l), watch(l), l.tired]).toEqual([2, true, false, 40]);
    expect([cuddle(l), cuddle(l), l.tired, myCat(l).bond, restsLeft(l)]).toEqual([true, false, 25, bond + 5, 0]);
    expect([wash(l), cook(l)]).toEqual([false, FULL]);
    nextDay(l);
    expect(restsLeft(l)).toBe(2);
  });
  it('多いほど、攻撃・番の早さ・守りが落ちる。少ないうちは響かない', () => {
    const l = newLife(1),
      kit = { hp: 0, power: 1, speed: 1 },
      a = bodyOf(l, kit);
    l.tired = FATIGUE.free;
    expect(bodyOf(l, kit)).toEqual(a);
    l.tired = FATIGUE.max;
    const b = bodyOf(l, kit);
    expect(wearyOf(l)).toBe(FATIGUE.worst);
    expect(b.power).toBeCloseTo(a.power * (1 - FATIGUE.worst));
    expect(b.nimble).toBeLessThan(a.nimble);
    expect(b.taken).toBeGreaterThan(a.taken);
    expect(b.hp).toBe(a.hp);
    expect(tiredText(l)).toContain('能力-50%');
  });
  it('古い保存には無いので、0から始める', () => {
    const { tired: _, ...old } = newLife(1);
    expect(reviveLife(old).tired).toBe(0);
  });
});
