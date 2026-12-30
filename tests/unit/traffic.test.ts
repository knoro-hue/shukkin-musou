import { describe, expect, it } from 'vitest';
import { LANES, railBoxes, TERMINAL } from '../../src/config/street';
import { Traffic, track } from '../../src/stage/traffic';

describe('駅前の車', () => {
  it('道は途切れず、曲がり角で飛ばない', () => {
    for (const l of LANES) {
      const t = track(l.line);
      let [x, z] = t.at(0);
      for (let s = 0.5; s <= t.len; s += 0.5) {
        const [a, b] = t.at(s);
        expect(Math.hypot(a - x, b - z)).toBeLessThan(0.55);
        [x, z] = [a, b];
      }
      expect([x, z].map((v) => Math.round(v))).toEqual(l.line.at(-1)!.map((v) => Math.round(v)));
    }
  });
  it('流れ続け、ぶつからず、歩道の柵にも島にも乗り上げない', () => {
    const t = new Traffic([]),
      rails = railBoxes(),
      ran = t.cars.map(() => 0);
    for (let i = 0; i < 30 * 180; i++) {
      const was = t.cars.map((c) => c.s);
      t.update(1 / 30, (i / 30) % 26 < 10, 1e4, 1e4);
      t.cars.forEach((c, k) => {
        ran[k] += (c.s - was[k] + 1e4) % 1e4 > 5e3 ? 0 : Math.max(0, c.s - was[k]);
      });
      if (i % 10) continue;
      for (const c of t.cars) {
        const { minX, maxX, minZ, maxZ } = c.box,
          hit = ([a, b, d, e]: readonly number[]) => minX < b && maxX > a && minZ < e && maxZ > d;
        // 曲がる途中は箱が大きくなるので、真っすぐな間だけ見る
        if (Math.abs(Math.sin(c.turn * 2)) > 0.01) continue;
        expect(rails.some(hit), `${c.x},${c.z}`).toBe(false);
        expect(hit(TERMINAL.island)).toBe(false);
        for (const e of t.cars)
          if (e !== c && Math.abs(Math.sin(e.turn * 2)) < 0.01)
            expect(hit([e.box.minX, e.box.maxX, e.box.minZ, e.box.maxZ]), `${c.x},${c.z}`).toBe(false);
      }
    }
    for (const r of ran) expect(r).toBeGreaterThan(150);
  });
});
