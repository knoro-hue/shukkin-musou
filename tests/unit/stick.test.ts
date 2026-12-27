import { describe, expect, it } from 'vitest';
import { STICK } from '../../src/config/tuning';
import { Stick } from '../../src/input/stick';

describe('移動スティック', () => {
  it('遊びの中では動かず、倒した向きへ動き続ける', () => {
    const s = new Stick();
    expect(s.down(1, 100, 200)).toBe(true);
    s.move(1, 100 + STICK.deadPx - 1, 200);
    expect(s.value.mag).toBe(0);
    s.move(1, 100, 200 - STICK.fullPx);
    expect(s.value).toEqual({ x: 0, y: -1, mag: 1, dash: false });
    expect(s.value.mag).toBe(1);
  });
  it('最高速で歩く深さではダッシュせず、大きく倒したときだけダッシュし、戻せば歩きに戻る', () => {
    const s = new Stick();
    s.down(1, 100, 300);
    s.move(1, 100, 300 - STICK.fullPx - 20);
    expect(s.value).toMatchObject({ mag: 1, dash: false });
    s.move(1, 100, 300 - STICK.dashPx);
    expect(s.value.dash).toBe(true);
    s.move(1, 100, 300 - STICK.walkPx - 1);
    expect(s.value.dash).toBe(true);
    s.move(1, 100, 300 - STICK.walkPx + 1);
    expect(s.value).toMatchObject({ mag: 1, dash: false });
  });
  it('別の指には反応せず、離すと止まる', () => {
    const s = new Stick();
    s.down(1, 100, 200);
    expect(s.down(2, 300, 200)).toBe(false);
    s.move(2, 0, 0);
    expect(s.value.mag).toBe(0);
    s.move(1, 150, 200);
    s.up(2);
    expect(s.value.x).toBe(1);
    s.up(1);
    expect(s.value.mag).toBe(0);
  });
  it('遠くまで動かしても、少し戻すだけで逆を向ける', () => {
    const s = new Stick();
    s.down(1, 100, 200);
    s.move(1, 400, 200);
    expect(s.x - s.ox).toBeCloseTo(STICK.leashPx);
    s.move(1, 400 - STICK.leashPx - 20, 200);
    expect(s.value.x).toBeCloseTo(-1);
  });
});
