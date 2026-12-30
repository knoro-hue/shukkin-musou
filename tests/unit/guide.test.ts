import FILES from 'virtual:voices';
import { describe, expect, it, vi } from 'vitest';
import { BOSS_ORDER } from '../../src/config/bosses';
import { ELEMENT_IDS } from '../../src/config/elements';
import { bossWord, GUIDE, weakWord, WORDS, type WordId } from '../../src/config/guide';
import { Guide, type Scene } from '../../src/game/guide';

const scene = (o: Partial<Scene> = {}): Scene => ({
  key: 'a',
  goal: 'street',
  tips: ['zeal', 'punch'],
  fight: false,
  ...o,
});
const run = (g: Guide, s: Scene | null, sec: number) => {
  const heard: (WordId | null)[] = [];
  for (let t = 0; t < sec; t += 0.1) {
    g.update(0.1, s);
    if (heard.at(-1) !== g.now) heard.push(g.now);
  }
  return heard.filter(Boolean);
};

describe('進行役のもちゃ', () => {
  it('場面が変わると行き先を教え、間を空けて助言する。同じ助言は繰り返さない', () => {
    const g = new Guide(() => {});
    expect(run(g, scene(), 3)).toEqual(['street']);
    expect(run(g, scene(), 70)).toEqual(['street', 'zeal', 'punch']);
    expect(run(g, scene({ key: 'b', goal: 'seat' }), 4)).toEqual(['seat']);
  });
  it('はじめて会ったときだけ名乗り、続けて行き先を教える', () => {
    const met = vi.fn(),
      g = new Guide(() => {}, met);
    g.met = false;
    expect(run(g, scene(), 14)).toEqual(['hello', 'street']);
    expect(met).toHaveBeenCalledTimes(1);
  });
  it('押すと次の助言へ進み、言い尽くしたら今やることへ戻る', () => {
    const g = new Guide(() => {});
    run(g, scene(), 2);
    const got = [0, 1, 2, 3].map(() => (g.next(scene()), g.now));
    expect(got).toEqual(['zeal', 'punch', 'street', 'zeal']);
  });
  it('戦いでは手番ごとに、大切なものから1つ。話せない場面では黙る', () => {
    const g = new Guide(() => {}),
      s = (n: number): Scene => ({ key: `f${n}`, goal: null, tips: ['danger', 'turn'], fight: true });
    expect(run(g, s(0), 1)).toEqual(['danger']);
    g.update(0.1, null);
    expect(g.now).toBeNull();
    expect(run(g, s(1), 1)).toEqual(['turn']);
    expect(run(g, s(2), 1)).toEqual([]);
  });
  it('属性と幹部の助言がそろい、どの言葉にも声がある', () => {
    for (const id of ELEMENT_IDS) expect(WORDS[weakWord(id)]).toBeTruthy();
    for (const id of BOSS_ORDER) expect(WORDS[bossWord(id)]).toBeTruthy();
    const clips = Object.keys(FILES.mocha[''].clips);
    expect(Object.keys(WORDS).filter((k) => !clips.includes(`tip-${k}`))).toEqual([]);
    expect(GUIDE.gap).toBeGreaterThan(10);
  });
});
