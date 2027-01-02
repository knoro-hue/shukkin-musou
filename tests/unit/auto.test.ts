import { describe, expect, it } from 'vitest';
import { railBoxes } from '../../src/config/street';
import { HALL } from '../../src/config/hall';
import { FRONT } from '../../src/config/office';
import { ROUTE, STAGES } from '../../src/config/stages';
import { AutoWalk, findPath } from '../../src/game/auto';
import { resolve, type Box } from '../../src/stage/collision';
import { Ground } from '../../src/stage/city';

const area: Box = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };

describe('自動移動', () => {
  it('壁を回り込んで着く。ふさがっていれば道は無い', () => {
    const wall: Box = { minX: -10, maxX: 6, minZ: -0.2, maxZ: 0.2 },
      p = { x: -5, z: 5 },
      auto = new AutoWalk();
    auto.start('a');
    let got: unknown = null;
    for (let i = 0; i < 900 && got !== 'there'; i++) {
      got = auto.update(1 / 30, 'a', { boxes: [wall], area }, [p.x, p.z], [-5, -5], 0.5);
      if (!Array.isArray(got)) continue;
      p.x += got[0] * 0.12;
      p.z += got[1] * 0.12;
      resolve(p, 0.42, [wall], area);
    }
    expect(got).toBe('there');
    expect(findPath({ boxes: [{ ...wall, maxX: 10 }], area }, [-5, 5], [-5, -5])).toBeNull();
  });
  it('体がやっと通るすき間も、立つ場所によらず抜けられる', () => {
    const wall = (minX: number, maxX: number): Box => ({ minX, maxX, minZ: -0.2, maxZ: 0.2 });
    for (let i = 0; i < 12; i++)
      expect(
        findPath({ boxes: [wall(-10, 1.3), wall(2.31, 10)], area }, [-5 + i * 0.07, 5 + i * 0.05], [-5, -5]),
      ).not.toBeNull();
  });
  it('会社の入口の前に、物を置いていない', () => {
    const r = 0.8;
    for (const q of STAGES.find((q) => q.id === 'office')!.props)
      if (Math.abs(q.z - FRONT.wall) < 1.6)
        expect(
          Math.abs(q.x) + r < FRONT.half || Math.abs(q.x) - 0.4 > FRONT.half + FRONT.gate,
          `${q.kind} ${q.x}`,
        ).toBe(true);
  });
  it('行き先が変わったら止まる', () => {
    const auto = new AutoWalk();
    auto.start('a');
    expect(auto.update(0.1, 'b', { boxes: [], area }, [0, 0], [5, 5], 0.5)).toBeNull();
    expect(auto.on).toBe(false);
  });
  it('駅から会社のエレベーターまで、曲がり角ごとに道が引ける。帰りも同じ', () => {
    const ground = new Ground(HALL.rooms, [...HALL.rails, ...HALL.stands]),
      boxes: Box[] = [...railBoxes(), ...HALL.rails, ...HALL.stands].map(([minX, maxX, minZ, maxZ]) => ({
        minX,
        maxX,
        minZ,
        maxZ,
      })),
      street: Box = { minX: -192.5, maxX: 34, minZ: -196, maxZ: 14.4 };
    for (const R of [ROUTE.in, [...ROUTE.out].reverse()])
      R.slice(1).forEach((b, i) => {
        const p = findPath({ boxes, area: street, ground }, R[i], b);
        expect(p, `${R[i]} → ${b}`).not.toBeNull();
        const len = p!.slice(1).reduce((n, q, k) => n + Math.hypot(q[0] - p![k][0], q[1] - p![k][1]), 0);
        expect(len).toBeLessThan(Math.hypot(b[0] - R[i][0], b[1] - R[i][1]) * 1.4 + 1);
      });
  });
});
