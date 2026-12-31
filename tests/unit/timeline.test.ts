import { describe, expect, it } from 'vitest';
import { FOE_NEXT, type FoeState } from '../../src/battle/foe';
import { ORDER, Timeline, WINDOWS } from '../../src/battle/timeline';
import { FRAME, steady, steps } from '../../src/core/clock';

describe('技の時計', () => {
  const play = (dt: number) => {
    const line = new Timeline(),
      out: string[] = [];
    line.begin(Object.fromEntries(ORDER.map((p) => [p, () => out.push(p)])));
    for (let t = -0.5; t < 0.8; t += dt) {
      line.step(t, 0.12, 0.5);
      line.emit();
    }
    return out;
  };
  it('段階に入った合図は、コマが飛んでも順番どおりに1度ずつ出る', () => {
    for (const dt of [1 / 120, 1 / 60, 0.05, 0.3]) expect(play(dt), `${dt}`).toEqual(ORDER);
  });
  it('姿勢を決めただけでは光を出さず、骨が動いた後に出す', () => {
    const line = new Timeline();
    let n = 0;
    line.begin({ IMPACT: () => n++ });
    line.step(0.01, 0.1, 0.4);
    expect(n).toBe(0);
    line.emit();
    line.emit();
    expect(n).toBe(1);
  });
  it('決めた段階の外では、斬撃も軌跡も出せない', () => {
    const line = new Timeline();
    line.begin();
    line.step(-0.4, 0.1, 0.4);
    expect([line.open('cutin'), line.open('slash'), line.open('trail'), line.open('shot')]).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(line.stray).toBe(3);
    line.step(0.01, 0.1, 0.4);
    expect([line.open('slash'), line.open('trail'), line.open('cutin')]).toEqual([true, true, false]);
    line.end();
    expect(line.open('ghost')).toBe(false);
    for (const L of [WINDOWS.slash, WINDOWS.trail, WINDOWS.shot]) expect(L).not.toContain('ANTICIPATION');
  });
  it('次の1撃を始めると、前の1撃の合図は残らない', () => {
    const line = new Timeline();
    let n = 0;
    line.begin({ IMPACT: () => n++ });
    line.step(0.01, 0.1, 0.4);
    line.begin();
    line.emit();
    expect(n).toBe(0);
  });
});
describe('1コマの進め方', () => {
  it('長く止まっても、進む時間には上限がある。画面の更新の揺れは1歩にそろえる', () => {
    expect(steady(2000)).toBe(FRAME.max);
    for (const ms of [15.2, 16.7, 18.1]) expect(steady(ms)).toBeCloseTo(FRAME.step, 9);
    expect(steady(-5)).toBe(0);
  });
  it('端数だけの短すぎる1歩を作らない', () => {
    for (let dt = 0.006; dt <= FRAME.step * FRAME.most; dt += 0.0007) {
      const one = dt / steps(dt);
      if (dt > FRAME.step) expect(one, `${dt}`).toBeGreaterThan(FRAME.step * 0.6);
      expect(one, `${dt}`).toBeLessThan(FRAME.step * 1.26);
    }
    expect(steps(0)).toBe(0);
    // 遅いときも、進める回数は増やさない
    expect(steps(FRAME.max)).toBe(FRAME.most);
  });
});
describe('敵の状態', () => {
  const all = Object.keys(FOE_NEXT) as FoeState[];
  it('打たれた後は、必ず立ちへ戻る道があり、倒れたまま歩いたり攻めたりしない', () => {
    for (const s of ['hit', 'down', 'recover'] as const) {
      expect(FOE_NEXT[s], s).not.toContain('act');
      expect(FOE_NEXT[s], s).not.toContain('move');
    }
    expect(FOE_NEXT.down).toContain('recover');
    expect(FOE_NEXT.recover).toContain('idle');
    expect(FOE_NEXT.leave).toEqual([]);
    for (const s of all) for (const n of FOE_NEXT[s]) expect(all).toContain(n);
  });
});
