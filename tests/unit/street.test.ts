import { describe, expect, it } from 'vitest';
import { HALL } from '../../src/config/hall';
import { STORES } from '../../src/config/items';
import { ROUTE } from '../../src/config/stages';
import { railBoxes, PARTY, SPOTS } from '../../src/config/street';
import { newLife } from '../../src/life/life';
import { Ground } from '../../src/stage/city';
import { FIRST, isPest, NPCS, streetOf } from '../../src/story/script';

const ground = new Ground(HALL.rooms, [...HALL.rails, ...HALL.stands]),
  boxes = railBoxes(),
  /** 壁か柵までの距離 */
  room = (x: number, z: number) =>
    Math.min(
      ground.dist(x, z),
      ...boxes.map(([a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - d))),
    );

describe('通勤路', () => {
  it('道順は、柵にも壁にもぶつからずに会社まで通れる', () => {
    for (const R of [ROUTE.in, ROUTE.out])
      R.slice(1).forEach(([x1, z1], i) => {
        const [x0, z0] = R[i],
          n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5);
        for (let k = 0; k <= n; k++) {
          const x = x0 + ((x1 - x0) * k) / n,
            z = z0 + ((z1 - z0) * k) / n;
          expect(room(x, z), `${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(0.35);
        }
      });
  });
  it('立ちはだかる場所は通路の中で、店の前ではない', () => {
    for (const [x, z] of SPOTS) {
      expect(room(x, z), `${x},${z}`).toBeGreaterThan(1.2);
      expect(room(x, z), `${x},${z}`).toBeLessThan(3.6);
      for (const s of Object.values(STORES)) expect(Math.hypot(s.at[0] - x, s.at[1] - z)).toBeGreaterThan(4);
    }
  });
  it('迷惑な人と集団は、日によって入れ替わり、場所が重ならない', () => {
    const seen = new Set<string>(),
      where = new Set<number>();
    let n = 0,
      crowd = 0;
    for (let day = 1; day <= 200; day++)
      for (const e of [false, true]) {
        const { party, jerks } = streetOf(7, day, e),
          groups = Object.values(party).filter((q) => q >= 0),
          at = [...groups, ...jerks.map((j) => j.at)];
        expect(new Set(at).size).toBe(at.length);
        // 駅から歩く朝は、必ずだれかに出会う
        if (!e) expect(at.length).toBeGreaterThan(0);
        expect(at.every((i) => i < SPOTS.length)).toBe(true);
        const l = newLife(7);
        l.day = day;
        const who = NPCS.filter((q) => (q.party || isPest(q.id)) && q.when!(l, e));
        expect(who.length).toBe(groups.length * PARTY.row.length + jerks.length);
        for (const q of who) expect(q.at!(l, e)).toHaveLength(3);
        jerks.forEach((j) => {
          seen.add(j.id);
          where.add(j.at);
          n++;
        });
        crowd += groups.length;
      }
    expect(seen.size).toBe(NPCS.filter((q) => isPest(q.id)).length);
    expect(where.size).toBe(SPOTS.length);
    expect(n + crowd).toBeLessThan(400 * 1.3);
    expect(crowd).toBeGreaterThan(40);
    // はじめての朝は、初戦の相手と、道の先にもう1人。夕方も必ずいる
    for (let seed = 1; seed < 60; seed++) {
      const first = streetOf(seed, 1, false);
      expect(first.jerks[0]).toEqual({ id: FIRST, at: 0 });
      expect(new Set(first.jerks.map((j) => j.id)).size).toBe(2);
      expect(new Set(first.jerks.map((j) => j.at)).size).toBe(2);
      expect(streetOf(seed, 1, true).jerks.length).toBeGreaterThan(0);
    }
  });
});
