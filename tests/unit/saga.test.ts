import { describe, expect, it } from 'vitest';
import { newLife, reviveLife } from '../../src/life/life';
import { CHAPTERS, cluesOf, opens, SAGA, sagaDone, sagaNow } from '../../src/story/saga';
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
    l.saga = { at: SAGA.length, day: 9 };
    expect(sagaDone(l)).toBe(true);
    expect(sagaNow(l)).toBeNull();
    expect(cluesOf(l).length).toBe(SAGA.filter((s) => s.clue).length);
  });
  it('古い保存は、はじめから始まる', () => {
    expect(reviveLife({ day: 40 }).saga.at).toBe(0);
  });
});
