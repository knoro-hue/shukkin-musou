import { describe, expect, it } from 'vitest';
import { DELTA, FOCUS, LIFE } from '../../src/config/life';
import { rankPrice } from '../../src/config/arms';
import { BILLS, DEBT } from '../../src/config/grow';
import { PATH_IDS } from '../../src/config/crystal';
import { TRAIN } from '../../src/config/training';
import { bodyOf } from '../../src/life/total';
import { traitsOf } from '../../src/life/crystal';
import { actsLeft, cook, drill, freshBody, gainOf, learn, sleepWell, wash } from '../../src/life/training';
import { JOBS, pickJob } from '../../src/life/jobs';
import {
  apply,
  dateOf,
  dunning,
  equip,
  Focus,
  isHoliday,
  newLife,
  nextDay,
  nextOf,
  WEEKS,
  overtimeYen,
  payday,
  repay,
  reviveLife,
  settleBill,
  titleOf,
  yearRank,
} from '../../src/life/life';
import { deliver, meeting, NPCS, offer, opening, overtime, reaction, refused, leaving } from '../../src/story/script';
import type { After, Ctx, Step, Talk } from '../../src/story/types';

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) & 0xfffff) / 0x100000;
const play = (
  t: (c: Ctx) => Talk,
  choose: (s: Extract<Step, { k: 'ask' }>) => number,
  life = newLife(3),
  evening = false,
) => {
  const after: After = {},
    steps: Step[] = [],
    g = t({ life, evening, fit: true, after, heal() {}, spirit() {} });
  let r = g.next(0);
  while (!r.done) {
    steps.push(r.value);
    expect(steps.length).toBeLessThan(60);
    r = g.next(r.value.k === 'ask' ? choose(r.value) : 0);
  }
  return { after, steps };
};
const fits = (steps: Step[]) => {
  for (const s of steps) {
    expect([...s.text].length, s.text).toBeLessThanOrEqual(54);
    if (s.k === 'ask') {
      expect(s.options.length).toBeGreaterThan(1);
      expect(s.options.length).toBeLessThanOrEqual(4);
      for (const o of s.options) expect([...o].length, o).toBeLessThanOrEqual(20);
    }
  }
};

describe('暦', () => {
  it('4月1日から3月31日までの365日', () => {
    expect(dateOf(1).text).toBe('4月1日(月)');
    expect(dateOf(31).text).toContain('5月1日');
    expect(dateOf(275).text).toContain('12月31日');
    expect(dateOf(365).text).toContain('3月31日');
    expect(new Set(Array.from({ length: 365 }, (_, i) => dateOf(i + 1).text)).size).toBe(365);
  });
  it('1週を、月曜の出勤と土曜の休みの2回で進み、365日目で終わる', () => {
    const l = newLife(1);
    let n = 1;
    const seen = [l.day];
    while (nextDay(l)) {
      n++;
      seen.push(l.day);
    }
    expect(seen.slice(0, 5)).toEqual([1, 6, 8, 13, 15]);
    expect(new Set(seen.map((d) => dateOf(d).week))).toEqual(new Set(['月', '土']));
    // 日ごとに進んでいた頃の、週の途中の保存も続けられる
    expect([3, 5, 7].map(nextOf)).toEqual([6, 6, 8]);
    expect(n).toBe(WEEKS * 2 - 1);
    expect(l.day).toBe(365);
  });
  it('給料は出勤した日に、1週間ぶんが入る', () => {
    const l = newLife(1);
    let n = 0;
    do if (!isHoliday(l.day)) n += payday(l);
    while (nextDay(l));
    expect(n).toBe(53 * 59_500);
    expect(l.money).toBe(LIFE.startMoney + n);
    expect(l.sum.earned).toBe(n);
  });
});
describe('給料と評価', () => {
  it('増減は決めた幅に収まり、下限と上限を超えない', () => {
    for (const k of Object.keys(DELTA) as (keyof typeof DELTA)[])
      for (let i = 0; i < 200; i++) {
        const l = newLife(1, 'shino', 'rulers', 'coat'),
          r = apply(l, k);
        expect(r.pay).toBeGreaterThanOrEqual(DELTA[k].pay[0]);
        expect(r.pay).toBeLessThanOrEqual(DELTA[k].pay[1]);
        expect(l.pay).toBe(LIFE.startPay + r.pay);
      }
    const l = newLife(1);
    for (let i = 0; i < 80; i++) apply(l, 'punch');
    expect(l.pay).toBe(0);
    expect(l.rating).toBe(0);
    for (let i = 0; i < 80; i++) apply(l, 'great');
    expect(l.rating).toBe(100);
  });
  it('スーツを着ていると、増える額は2割増え、減る額は2割減る', () => {
    for (const k of ['great', 'fail'] as const) {
      const [a, b] = (['coat', 'suit'] as const).map((o) => apply(newLife(1, 'shino', 'rulers', o), k, () => 0.5).pay);
      expect(b / a).toBeCloseTo(k === 'great' ? 1.2 : 0.8, 1);
    }
  });
  it('属性は武器で決まる。別の属性を選んでいた保存も、武器に合わせて直る', () => {
    const { element: _e, ...old } = newLife(1, 'fumiriya', 'stapler');
    expect(reviveLife(old).element).toBe('bolt');
    expect(reviveLife({ ...old, element: 'fire' }).element).toBe('bolt');
  });
  it('マイナスのほうが大きく、殴って得をすることは少ない', () => {
    expect(-DELTA.fail.pay[0]).toBeGreaterThan(DELTA.great.pay[1]);
    expect(-DELTA.punch.rating[0]).toBeGreaterThan(DELTA.great.rating[1]);
    const m = (k: 'punch' | 'lucky') => (DELTA[k].pay[0] + DELTA[k].pay[1]) / 2;
    expect(m('lucky') * LIFE.punchLuck + m('punch') * (1 - LIFE.punchLuck)).toBeLessThan(-10000);
    expect(LIFE.punchLuck).toBeLessThan(0.2);
  });
  it('肩書と年間評価が全ての範囲で決まる', () => {
    for (let r = 0; r <= 100; r++)
      for (const pay of [0, 250000, 3000000]) {
        expect(titleOf(r)).toBeTruthy();
        expect(yearRank({ ...newLife(1), rating: r, pay }).comment).toBeTruthy();
      }
  });
});
describe('成長と買い物', () => {
  it('鍛錬は帰宅ごとに決まった回数。5つのどれも、その場で上がり、高いほど上がりにくい', () => {
    const l = newLife(1);
    for (const k of PATH_IDS) {
      l.acts = 0;
      expect(drill(l, k)).toBe(4);
      expect(traitsOf(l)[k]).toBe(4 + traitsOf({ ...l, body: freshBody() })[k]);
    }
    l.acts = 0;
    for (let i = 0; i < TRAIN.nights; i++) expect(drill(l, 'str')).toBe(4);
    expect(actsLeft(l)).toBe(0);
    expect(drill(l, 'str')).toBe(0);
    // やり切って眠ると、体力も上がる
    expect(sleepWell(l)).toBe(TRAIN.sleepVit);
    nextDay(l);
    expect([l.phase, actsLeft(l), sleepWell(l)]).toEqual(['home', TRAIN.holiday, 0]);
    expect(drill(l, 'dex')).toBe(4);
    l.body.int = 90;
    expect(drill(l, 'int')).toBe(1);
    l.body.int = TRAIN.max;
    expect(drill(l, 'int')).toBe(0);
    l.body.vit = TRAIN.max;
    l.acts = 9;
    expect(sleepWell(l)).toBe(0);
  });
  it('シャワーで1回の伸びが増え、料理で1回多く鍛えられる。どちらも帰宅ごとに1回', () => {
    const l = newLife(1),
      was = gainOf(l, 'str'),
      left = actsLeft(l);
    expect([wash(l), wash(l)]).toEqual([true, false]);
    expect([gainOf(l, 'str'), drill(l, 'str')]).toEqual([was + TRAIN.shower.gain, was + TRAIN.shower.gain]);
    l.acts = 0;
    l.money = TRAIN.meal.yen - 1;
    expect(cook(l)).toContain('お金');
    l.money = TRAIN.meal.yen;
    expect([cook(l), l.money, actsLeft(l)]).toEqual(['', 0, left + TRAIN.meal.acts]);
    expect(cook(l)).not.toBe('');
    expect(actsLeft(reviveLife(JSON.parse(JSON.stringify(l))))).toBe(left + TRAIN.meal.acts);
    nextDay(l);
    // 次の日には元に戻り、また浴びられる
    expect([gainOf(l, 'str'), wash(l)]).toEqual([was, true]);
  });
  it('段階が0〜10だった頃の能力は、いまの能力値へ移す', () => {
    const l = reviveLife({ skill: { work: 2, talk: 3, power: 10, tough: 1 }, gym: 4 } as never);
    expect(l.body).toEqual({ str: 100, dex: 0, vit: 10, int: 20, luck: 30 });
    expect('skill' in l || 'gym' in l).toBe(false);
    expect(reviveLife(JSON.parse(JSON.stringify(l))).body).toEqual(l.body);
  });
  it('一年でおおよそ全部を極められる', () => {
    let n = 0;
    for (let v = 0; v < TRAIN.max; n++) v += TRAIN.gain.find(([top]) => v < top)![1];
    const year = 52 * (TRAIN.nights + TRAIN.holiday);
    expect(n * PATH_IDS.length).toBeGreaterThan(year * 0.7);
    expect(n * PATH_IDS.length).toBeLessThan(year * 1.3);
  });
  it('仕事がうまくいくと、その仕事に合う能力が上がる。失敗や断りでは上がらない', () => {
    const l = newLife(1);
    expect(learn(l, 'desk', 'great')).toEqual({ k: 'int', n: 3 });
    expect(learn(l, 'errand', 'ok')).toEqual({ k: 'vit', n: 2 });
    expect(learn(l, 'meeting', 'fail')).toBeNull();
    l.body.dex = TRAIN.max;
    expect(learn(l, 'meeting', 'great')).toBeNull();
  });
  it('残業は、しても断っても評価と月給が変わらず、した分の残業代だけが出る', () => {
    const l = newLife(1),
      was = [l.rating, l.pay];
    apply(l, 'overtime');
    apply(l, 'overtimeNo');
    expect([l.rating, l.pay]).toEqual(was);
    // 月給25万円なら、1時間あたり約1,488円の1.25倍で3時間
    expect(overtimeYen(l)).toBe(5580);
  });
  it('知力を鍛えると、やる気と闘気の消費が減り、闘気がたまりやすくなる', () => {
    const l = newLife(1),
      kit = { hp: 0, power: 1, speed: 1 },
      a = bodyOf(l, kit);
    l.body.int = 8;
    const b = bodyOf(l, kit);
    expect(b.thrift).toBeCloseTo(a.thrift * (1 - 0.016));
    expect(b.traits.calm).toBeCloseTo(0.012);
    expect(b.traits.fury).toBeCloseTo(0.024);
  });
  it('知力で緑が広がり、運でマイナスだけが軽くなる', () => {
    expect(new Focus(0, rnd, 100).good).toBeGreaterThan(FOCUS.good + 0.1);
    expect(new Focus(1, rnd, 100).good).toBeLessThan(0.6);
    const a = newLife(1),
      b = newLife(1);
    b.body.luck = 100;
    expect(apply(b, 'fail', () => 0).pay).toBeGreaterThan(apply(a, 'fail', () => 0).pay * 0.6);
    expect(apply(b, 'great', () => 0).pay).toBe(apply(a, 'great', () => 0).pay);
  });
  it('なくした武器は、買値と鍛えた分を返し、使っていた人には最初の武器を渡す', () => {
    const old = {
      ...newLife(1),
      money: 1_000,
      gear: 'bow',
      owned: ['fists', 'bow', 'cards'],
      arms: { bow: { rank: 3, kind: 1, kinds: [0, 1], nodes: ['zeal1'], slots: [1, 0] } },
    };
    const l = reviveLife(JSON.parse(JSON.stringify(old)));
    expect(l.gear).toBe('psy');
    expect(l.owned).toEqual(['fists', 'psy']);
    // 弓と手裏剣の買値、ランク2回分、派生1つ
    expect(l.money).toBe(1_000 + 54_000 + 24_000 + rankPrice(1).money! + rankPrice(2).money! + 4_000);
    expect(Object.keys(l.arms)).not.toContain('bow');
    expect(reviveLife(JSON.parse(JSON.stringify(l))).money).toBe(l.money);
  });
  it('持っている武器にだけ、持ち替えられる', () => {
    const l = newLife(1);
    expect(equip(l, 'stapler')).toBe(false);
    l.owned.push('stapler');
    expect(equip(l, 'stapler')).toBe(true);
    expect(l.gear).toBe('stapler');
    expect(newLife(1, 'fumiriya').owned).toEqual(['fists', 'psy']);
    const l2 = reviveLife(newLife(1, 'fumiriya', 'harisen', 'hoodie' as never));
    expect([l2.owned, l2.gear, l2.outfit]).toEqual([['fists', 'harisen'], 'harisen', 'tweed']);
    expect(reviveLife({ ...newLife(1), outfit: 'x' } as never).outfit).toBe('suit');
  });
  it('武器を選べなかった頃の保存も読み込める', () => {
    const { hero: _h, ...old } = newLife(4);
    const l = reviveLife({ ...old, day: 40, owned: ['harisen'], gear: null } as never);
    expect(l.hero).toBe('shino');
    expect(l.day).toBe(40);
    expect(l.owned.sort()).toEqual(['fists', 'harisen', 'psy']);
    expect(l.gear).toBe('psy');
  });
  it('急な出費は最初の週と最終日には来ず、年に二十回ほど。文面が収まる', () => {
    let n = 0;
    for (let s = 0; s < 20; s++) {
      const l = newLife(s * 977 + 5);
      do {
        if (isHoliday(l.day)) continue;
        payday(l);
        if (l.bill) {
          n++;
          expect(l.day).toBeGreaterThanOrEqual(DEBT.from);
          expect(l.day).toBeLessThan(365);
          expect(l.bill.cost).toBeGreaterThan(0);
          l.bill = null;
        }
      } while (nextDay(l));
    }
    expect(n / 20).toBeGreaterThan(15);
    expect(n / 20).toBeLessThan(32);
    for (const b of BILLS) expect([...b.text].length).toBeLessThanOrEqual(30);
  });
  it('払えない分は借金になり、次の出勤日から取り立て。返せば止まる', () => {
    const l = { ...newLife(1), day: 9, money: 10_000, bill: { label: 'x', text: '', cost: 50_000 } };
    expect(settleBill(l)).toBe(40_000);
    expect([l.money, l.debt, l.bill]).toEqual([0, 40_000, null]);
    expect(settleBill(l)).toBe(0);
    expect(dunning(l)).toBe(false);
    nextDay(l);
    expect(dunning(l)).toBe(true);
    payday(l);
    expect(l.debt).toBe(43_200);
    l.money = 3_200;
    expect(repay(l)).toBe(3_200);
    expect(dunning(l)).toBe(true);
    l.money = 99_000;
    repay(l);
    expect([l.debt, l.money, dunning(l)]).toEqual([0, 59_000, false]);
  });
  it('土日だけ休み。初日と最終日は平日で、休みは年104日', () => {
    const off = Array.from({ length: 365 }, (_, i) => i + 1).filter(isHoliday);
    expect(off.length).toBe(104);
    for (const d of off) expect('土日').toContain(dateOf(d).week);
    expect([isHoliday(1), isHoliday(5), isHoliday(6), isHoliday(7), isHoliday(8), isHoliday(365)]).toEqual([
      false,
      false,
      true,
      true,
      false,
      false,
    ]);
  });
  it('週末は自宅で始まる', () => {
    const l = { ...newLife(1), day: 5 };
    nextDay(l);
    expect(l.phase).toBe('home');
    nextDay(l);
    expect(l.phase).toBe('commute');
  });
  it('土日も出勤していた頃の保存は、休日の朝に直す', () => {
    const { acts: _r, ask: _a, ...old } = { ...newLife(4), day: 13, phase: 'job' as const, slot: 2 };
    const l = reviveLife(old);
    expect([l.phase, l.slot, l.acts]).toEqual(['home', 0, 0]);
    expect(reviveLife({ ...old, day: 12 }).phase).toBe('job');
  });
  it('残業は、引き受ける・断る・殴り倒すを最後まで選べる', () => {
    const seen = new Set<number>();
    for (let day = 1; day <= 40; day++)
      for (const w of ['仕方ない|21時', '定時なので|それでも', '殴り倒']) {
        const c = play(
          overtime('kawabe'),
          (s) => s.options.findIndex((o) => w.split('|').some((q) => o.startsWith(q))),
          { ...newLife(3), day },
        );
        fits(c.steps);
        seen.add(c.steps.filter((s) => s.k === 'ask').length);
        expect(w.startsWith('殴') ? c.after.hit : c.after.take).toBe(!w.startsWith('定時'));
      }
    expect([...seen].sort()).toEqual([1, 2]);
  });
});
describe('集中ゲージ', () => {
  it('中央で3回止めれば大成功、外せば失敗。やる気で緑が広がる', () => {
    const go = (off: number) => {
      const f = new Focus(0, rnd);
      while (!f.done) {
        f.pos = f.zone + off;
        f.tap();
      }
      return f.result;
    };
    expect(go(0)).toBe('great');
    expect(go(0.08)).toBe('ok');
    expect(go(0.4)).toBe('fail');
    expect(new Focus(1).good).toBeCloseTo(FOCUS.good + FOCUS.spirit);
    for (let i = 0; i < 300; i++) {
      const f = new Focus(1, rnd);
      expect(f.zone - f.good / 2).toBeGreaterThan(0);
      expect(f.zone + f.good / 2).toBeLessThan(1);
      for (let k = 0; k < 200; k++) {
        f.update(0.05);
        expect(f.pos >= 0 && f.pos <= 1).toBe(true);
      }
    }
  });
});
describe('仕事', () => {
  const ids = new Set(NPCS.filter((n) => n.stage === 'office').map((n) => n.id));
  it('依頼主と届け先が18階に居て、名前が重複しない', () => {
    for (const j of JOBS) {
      expect(ids.has(j.by), j.id).toBe(true);
      if (j.kind === 'errand') {
        expect(ids.has(j.to!), j.id).toBe(true);
        expect(j.to).not.toBe(j.by);
      }
      if (j.kind === 'meeting') expect(j.rounds!.length).toBeGreaterThan(0);
    }
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(JOBS.length);
    expect(new Set(NPCS.map((n) => n.id)).size).toBe(NPCS.length);
  });
  it('365日、1日3件の仕事が重複せずに来る。同じ日は同じ仕事', () => {
    const kinds: Record<string, number> = {};
    for (let day = 1; day <= 365; day++) {
      const l = { ...newLife(42), day },
        used: string[] = [];
      for (let s = 0; s < 3; s++) {
        const j = pickJob(l, s, used)!;
        expect(j, `${day}日目`).toBeTruthy();
        expect(pickJob(l, s, used)).toBe(j);
        expect(used).not.toContain(j.id);
        used.push(j.id);
        kinds[j.kind] = (kinds[j.kind] ?? 0) + 1;
      }
    }
    for (const k of ['desk', 'errand', 'meeting']) expect(kinds[k]).toBeGreaterThan(200);
  });
  it('早退した上司や受け取り手の仕事は来ない。全員早退でも止まらない', () => {
    for (let day = 1; day < 200; day++) {
      const l = { ...newLife(7), day, absent: ['M', 'kawabe', 'sakura'] },
        j = pickJob(l, 0)!;
      expect(['M', 'kawabe'].includes(j.by) || j.to === 'sakura').toBe(false);
    }
    expect(
      pickJob({ ...newLife(7), absent: ['kawabe', 'morishita', 'noguchi', 'nagashima', 'M', 'C', 'G'] }, 0),
    ).toBeNull();
  });
  it('全ての会話が最後まで進み、文字数が画面に収まり、いつでも殴れる', () => {
    for (let n = 0; n < 60; n++) {
      seed = n * 97 + 1;
      const l = { ...newLife(n), debt: 123_400, money: n * 9_000, day: 1 + n * 6, slot: n % 3 },
        any = (s: { options: string[] }) => Math.floor(rnd() * s.options.length);
      for (const x of NPCS) fits(play((c) => x.talk(c), any, l, n % 2 === 1).steps);
      fits(play(opening, any, l).steps);
      fits(play(leaving, any, l).steps);
      fits(play(overtime('M'), any, l).steps);
      for (const j of JOBS) {
        fits(play(offer(j), any, l).steps);
        for (const ok of [true, false]) fits(play(refused(j, ok), any, l).steps);
        for (const r of ['great', 'ok', 'fail'] as const) fits(play(reaction(j, r, true), any, l).steps);
        if (j.kind === 'errand') fits(play(deliver(j), any, l).steps);
        if (j.kind === 'meeting') fits(play(meeting(j), any, l).steps);
      }
    }
    const hit = (s: { options: string[] }) => {
      const i = s.options.findIndex((o) => o.startsWith('殴'));
      expect(i, s.options.join()).toBeGreaterThanOrEqual(0);
      return i;
    };
    for (const j of JOBS) {
      expect(play(offer(j), hit).after.hit).toBe(true);
      if (j.kind === 'errand') expect(play(deliver(j), hit).after.hit).toBe(true);
      if (j.kind === 'meeting') expect(play(meeting(j), hit).after.hit).toBe(true);
    }
    expect(play(overtime('G'), hit).after.hit).toBe(true);
  });
  it('名案を選べば会議は大成功、失言なら失敗', () => {
    for (const j of JOBS.filter((q) => q.kind === 'meeting'))
      for (const want of [2, 0]) {
        const texts = j.rounds!.flatMap((r) => r.c.filter((c) => c.s === want).map((c) => c.t));
        expect(play(meeting(j), (s) => s.options.findIndex((o) => texts.includes(o))).after.score).toBe(want);
      }
  });
});
