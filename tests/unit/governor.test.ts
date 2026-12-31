import { describe, expect, it } from 'vitest';
import { early, Governor, type Cap } from '../../src/core/governor';
import { HUMAN, ladder } from '../../src/render/tier';

/** cost(段, 秒) ミリ秒かかる絵を、hz 回の画面で sec 秒描く。毎秒の枚数と、段の移り変わりを返す */
const play = (cap: Cap, sec: number, cost: (depth: number, t: number) => number, hz = 60, bottom = 6) => {
  const g = new Governor(),
    beat = 1000 / hz,
    fps: number[] = [],
    depth: number[] = [];
  g.cap = cap;
  g.enter('fight');
  let t = 0,
    n = 0;
  while (t < sec * 1000) {
    let ms = Math.max(beat, Math.ceil(cost(g.depth, t / 1000) / beat - 0.01) * beat);
    while (early(ms, cap)) ms += beat;
    const s = Math.floor(t / 1000);
    t += ms;
    n++;
    if (Math.floor(t / 1000) !== s) {
      fps.push(n);
      depth.push(g.depth);
      n = 0;
    }
    g.add(ms, bottom);
  }
  return { fps, depth };
};
describe('目標の枚数を守る', () => {
  it('画面が速くても、目標より多くは描かない', () => {
    for (const [cap, hz] of [
      [60, 120],
      [30, 120],
      [30, 60],
      [120, 120],
    ] as [Cap, number][]) {
      const { fps } = play(cap, 5, () => 4, hz);
      expect(Math.abs(fps[3] - cap)).toBeLessThanOrEqual(1);
    }
  });
  it('重い場面で下げ、軽くなったら元の段まで必ず戻る', () => {
    const { fps, depth } = play(60, 200, (d, t) => (t > 5 && t < 40 ? 40 - d * 5 : 12));
    expect(fps[20]).toBeGreaterThanOrEqual(55);
    expect(Math.max(...depth)).toBeGreaterThan(3);
    expect(depth.at(-1)).toBe(0);
  });
  it('端末が熱で遅くなっても、下げて負担を抜き、30枚を割ったままにしない', () => {
    // 描く重さで熱がたまり、熱いほど遅くなる。いちど遅くなると、同じ絵では戻れない
    let heat = 0,
      was = 0;
    const { fps } = play(
      60,
      240,
      (d, t) => {
        const base = 15 - d * 1.8;
        heat = Math.max(0, Math.min(1, heat + (t - was) * (base > 9 ? 0.05 : -0.04)));
        was = t;
        return base * (heat > 0.8 ? 3 : heat > 0.5 ? 1.8 : 1);
      },
      120,
    );
    let low = 0,
      worst = 0;
    for (const f of fps) worst = Math.max(worst, (low = f < 30 ? low + 1 : 0));
    expect(worst).toBeLessThanOrEqual(5);
  });
  it('省電力で毎秒30回に抑えられた端末では、絵を粗くしたままにしない', () => {
    const { depth } = play(60, 60, () => 33.3);
    expect(depth[20]).toBe(0);
    expect(depth[50]).toBe(0);
  });
  it('「なし」では、段を変えない', () => {
    expect(new Set(play(0, 20, () => 50).depth)).toEqual(new Set([0]));
  });
  it('段は、選んだ画質から下へ軽くなる', () => {
    for (const h of HUMAN) {
      const L = ladder(h);
      expect(L[0]).toBe(h);
      for (let i = 1; i < L.length; i++) expect(L[i].ratio).toBeLessThanOrEqual(L[i - 1].ratio);
      expect(L.length).toBeGreaterThan(2);
    }
  });
});
