import { describe, expect, it } from 'vitest';
import { newLife, reviveLife } from '../../src/life/life';
import { CHAPTERS, cluesOf, opens, SAGA, sagaNow, sagaWhen } from '../../src/story/saga';
import { billOf, KITS } from '../../src/config/bossarts';
import { NPCS } from '../../src/story/script';
import type { After } from '../../src/story/types';

/** 選択肢を順に試しながら、会話を最後まで進める */
function run(talk: (typeof SAGA)[number]['talk'], first: number) {
  const after: After = {},
    t = talk({ life: newLife(1), evening: false, fit: true, after, heal() {}, spirit() {} });
  let r = t.next(0),
    n = 0,
    pick = first;
  while (!r.done && n++ < 200) {
    const s = r.value;
    r = t.next(s.k === 'ask' ? pick++ % s.options.length : 0);
  }
  return { after, n };
}
describe('メインストーリー', () => {
  it('どの選択肢でも最後まで進み、戦いの場面には勝った後の会話がある', () => {
    for (const s of SAGA)
      for (let i = 0; i < 3; i++) {
        const { after, n } = run(s.talk, i);
        expect(n, s.goal).toBeLessThan(200);
        expect(!!after.hit, s.goal).toBe(!!s.won);
        if (s.won) expect(run(s.won, i).n).toBeLessThan(200);
      }
  });
  it('章は順に並び、相手はその場所にいる', () => {
    SAGA.forEach((s, i) => {
      expect(s.ch).toBeLessThanOrEqual(CHAPTERS.length);
      if (i) expect(s.ch - SAGA[i - 1].ch).toBeLessThanOrEqual(1);
      expect(NPCS.find((q) => q.id === s.who)?.stage, s.who).toBe(s.stage);
    });
    expect(SAGA.at(-1)!.ch).toBe(CHAPTERS.length);
  });
  it('日をあけてから次へ進み、証拠がたまる', () => {
    const l = newLife(1);
    expect(sagaNow(l)).toBeNull();
    l.day = 2;
    expect(sagaNow(l)).toBe(SAGA[0]);
    expect(opens(l)).toBe(true);
    l.saga = { ...l.saga, at: SAGA.length, day: 9 };
    expect(l.saga.at).toBe(SAGA.length);
    expect(sagaNow(l)).toBeNull();
    expect(cluesOf(l).length).toBe(SAGA.filter((s) => s.clue).length);
  });
  it('進められない間は、続きの時期を示す', () => {
    const l = newLife(1);
    expect(sagaWhen(l, 'akiba', false)).toBe('次の出勤日に続く');
    l.day = 2;
    expect(sagaWhen(l, 'akiba', false)).toBe('会社に着くと続く');
    l.saga = { ...l.saga, at: SAGA.findIndex((s) => s.stage === 'akiba'), day: 2 };
    l.day = 9;
    expect(sagaWhen(l, 'office', false)).toBe('帰り道に続く');
  });
  it('古い保存は、はじめから始まる', () => {
    expect(reviveLife({ day: 40 }).saga.at).toBe(0);
  });
  it('場面を足す前の保存は、同じ場面の続きから始まる', () => {
    const at = (n: number) => reviveLife({ day: 40, saga: { at: n, day: 30 } as never }).saga.at,
      was = 'mido sakura guard mint C hiruma hinata reception kuroki sakura shiraishi hiruma2 president mido'.split(
        ' ',
      );
    was.forEach((who, i) => {
      expect(SAGA[at(i)].who).toBe(who);
      if (i) expect(at(i)).toBeGreaterThan(at(i - 1));
    });
    expect(at(14)).toBe(SAGA.length);
    // 版2の、受付の場面とその先
    const two = (n: number) => reviveLife({ day: 40, saga: { at: n, day: 30, v: 2 } as never }).saga.at;
    expect([9, 10, 20].map((n) => SAGA[two(n)].who)).toEqual(['hinata', 'reception', 'mido']);
    expect(two(21)).toBe(SAGA.length);
    // 読み替えは1度だけ
    const l = reviveLife({ day: 40, saga: { at: 4, day: 30 } as never });
    expect(reviveLife(JSON.parse(JSON.stringify(l))).saga.at).toBe(l.saga.at);
  });
  it('リーダー・幹部・永井・御堂・蛭間・ジョーカーの全員と、本筋で戦う', () => {
    const foes = new Set(SAGA.filter((s) => s.won).map((s) => s.who));
    for (const k of Object.keys(KITS)) expect(foes.has(k), k).toBe(true);
    for (const k of foes) {
      expect(billOf(k), k).toBeTruthy();
      expect(KITS[k].ult, k).toBeTruthy();
    }
  });
});
