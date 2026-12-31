import { describe, expect, it } from 'vitest';
import { TIERS } from '../../src/config/moves';
import { FURY } from '../../src/config/turns';
import { KITS } from '../../src/config/bossarts';
import { BOSS_ACTS } from '../../src/config/bosses';
import { ARM_ACTS, actsOf, arteOf } from '../../src/config/foearms';
import { ENEMIES, type FoeAct } from '../../src/config/enemies';
import { carry, floorAt, HALL, HALL_IN, HALL_OUT } from '../../src/config/hall';
import { MY_SEAT, ROUTE, STAGES } from '../../src/config/stages';
import { BENCHES, MEET, crowdSeats, HEADCOUNT, STROLL } from '../../src/config/office';
import { NPCS } from '../../src/story/script';
import { resolve, type Box } from '../../src/stage/collision';

describe('公平さの決まり', () => {
  const acts: [string, FoeAct][] = [
    ...Object.values(ENEMIES).flatMap((e) =>
      [...actsOf(e.arm, e.might), arteOf(e.arm, e.might)].map((a): [string, FoeAct] => [`${e.name} ${a.name}`, a]),
    ),
    ...Object.values(BOSS_ACTS)
      .flatMap((q): FoeAct[] => Object.values(q))
      .map((a): [string, FoeAct] => [a.name, a]),
    ...Object.entries(KITS).flatMap(([k, q]) =>
      [...q.arts, ...(q.ult ? [q.ult.act] : [])].map((a): [string, FoeAct] => [`${k} ${a.name}`, a]),
    ),
  ];
  it('どの攻撃も、振りかぶりが0.6秒以上あり、続く1撃との間は押し直せる長さがある', () => {
    for (const [n, a] of acts) {
      // 敵の技は、どれも1回だけ当たる
      expect(a.beats.length, n).toBe(1);
      if (a.beats.length) expect(a.beats[0], n).toBeGreaterThanOrEqual(0.6);
      for (const b of a.beats.slice(1)) expect(b, n).toBeGreaterThanOrEqual(0.3);
    }
  });
  it('どの敵にも、受け流せる攻撃がある', () => {
    for (const L of Object.values(ARM_ACTS)) expect(L.some((a) => !a.heavy)).toBe(true);
  });
});

describe('場所', () => {
  it('戦闘範囲・出入口・席・道順はステージの中に収まる', () => {
    for (const st of STAGES) {
      const x0 = st.minX ?? -st.half,
        inside = (x: number, z: number) => x > x0 && x < st.half && z > st.zMin && z < st.zMax;
      for (const d of st.doors) expect(inside(d.x, d.z), st.id).toBe(true);
      if (st.id === 'office') for (const p of [MY_SEAT, MEET.me, MEET.chair]) expect(inside(p.x, p.z)).toBe(true);
      if (st.id === 'akiba') for (const [x, z] of [...ROUTE.in, ...ROUTE.out]) expect(inside(x, z)).toBe(true);
    }
  });
});

describe('ビルの1〜3階', () => {
  const walk = (L: [number, number][], f: (x: number, z: number) => void) => {
    for (let i = 1; i < L.length; i++) {
      const [a, b] = L[i - 1],
        [c, d] = L[i],
        n = Math.ceil(Math.hypot(c - a, d - b) / 0.1);
      for (let k = 0; k <= n; k++) f(a + ((c - a) * k) / n, b + ((d - b) * k) / n);
    }
  };
  const room = (x: number, z: number) =>
      HALL.rooms.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1),
    bar = (x: number, z: number) =>
      [...HALL.rails, ...HALL.stands].some(
        ([x0, x1, z0, z1]) => x > x0 - 0.35 && x < x1 + 0.35 && z > z0 - 0.35 && z < z1 + 0.35,
      );
  it('道順は部屋の中だけを通り、仕切りに当たらず、床に段差がない', () => {
    for (const L of [HALL_IN, HALL_OUT]) {
      let y = NaN;
      walk(L, (x, z) => {
        expect(room(x, z), `${x},${z}`).toBe(true);
        expect(bar(x, z), `${x},${z}`).toBe(false);
        const h = floorAt(x, z);
        if (!Number.isNaN(y)) expect(Math.abs(h - y), `${x},${z}`).toBeLessThan(0.12);
        y = h;
      });
    }
  });
  it('上りは上り、下りは下りの列に乗り、1階から3階まで届く', () => {
    let up = 0,
      down = 0;
    for (const [L, sign] of [
      [HALL_IN, 1],
      [[...HALL_OUT].reverse(), -1],
    ] as [[number, number][], number][]) {
      let px = L[0][0],
        pz = L[0][1];
      walk(L, (x, z) => {
        const c = carry(x, z);
        if (c && Math.hypot(x - px, z - pz) > 0.01) {
          expect(c.x * (x - px) + c.z * (z - pz), `${x},${z}`).toBeGreaterThan(0);
          if (sign > 0) up++;
          else down++;
        }
        px = x;
        pz = z;
      });
    }
    expect(up).toBeGreaterThan(100);
    expect(down).toBeGreaterThan(100);
    expect(floorAt(...HALL_IN[0])).toBe(0);
    expect(floorAt(HALL.lift.x, HALL.lift.z)).toBe(10);
  });
});

describe('18階', () => {
  const st = STAGES.find((s) => s.id === 'office')!,
    named = NPCS.filter((n) => n.stage === 'office'),
    seats = crowdSeats(named.length, STROLL.length),
    used = seats.filter((s) => !s.empty);
  it('主人公を入れて140人いる', () => {
    expect(HEADCOUNT).toBe(140);
    expect(used.length + STROLL.length + named.length + 1).toBe(140);
  });
  it('席が部屋に収まり、重ならない', () => {
    for (const s of seats) {
      expect(Math.abs(s.x)).toBeLessThan(st.half - 1);
      expect(s.z > st.zMin && s.z < st.zMax).toBe(true);
    }
    const all = [...seats, ...named.map((n) => ({ x: n.x, z: n.z }))];
    all.forEach((a, i) =>
      all
        .slice(i + 1)
        .forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z), JSON.stringify([a, b])).toBeGreaterThan(0.9)),
    );
  });
  it('歩く人の通り道が机や名前のある人に当たらない', () => {
    for (const [x0, z0, x1, z1] of STROLL)
      for (let i = 0; i <= 40; i++) {
        const x = x0 + ((x1 - x0) * i) / 40,
          z = z0 + ((z1 - z0) * i) / 40;
        for (const s of seats) expect(Math.hypot(s.x - x, s.z - z), `${x},${z}`).toBeGreaterThan(0.7);
        for (const n of named) expect(Math.hypot(n.x - x, n.z - z)).toBeGreaterThan(0.7);
        for (const b of BENCHES)
          expect(Math.abs(b.c - x) < 0.9 && z < b.z0 + 0.8 && z > b.z0 - b.n * 1.7 + 0.8, `${x},${z}`).toBe(false);
      }
  });
});

describe('壁', () => {
  it('どの向きに高速で押し込んでも範囲の外へ出ない', () => {
    const area: Box = { minX: -6, maxX: 6, minZ: -20, maxZ: 0 },
      boxes: Box[] = [
        { minX: -5.5, maxX: -4, minZ: -8, maxZ: -6 },
        { minX: 4, maxX: 6, minZ: -12, maxZ: -9 },
        { minX: -1, maxX: 1, minZ: -15, maxZ: -14 },
      ];
    for (let i = 0; i < 720; i++) {
      const p = { x: 0, z: -5 },
        a = (i / 720) * Math.PI * 2;
      for (let k = 0; k < 240; k++) {
        p.x += Math.sin(a + k * 0.02) * 0.34;
        p.z += Math.cos(a + k * 0.02) * 0.34;
        resolve(p, 0.42, boxes, area);
        expect(
          p.x >= area.minX + 0.41 && p.x <= area.maxX - 0.41 && p.z >= area.minZ + 0.41 && p.z <= area.maxZ - 0.41,
        ).toBe(true);
      }
    }
  });
});

describe('やる気と闘気', () => {
  it('強い技ほど、威力も、たまる闘気も大きい。1やる気あたりの威力は2を下回らない', () => {
    for (const L of Object.values(TIERS))
      L.forEach((t, i) => {
        expect(t.dmg / t.cost).toBeGreaterThan(2);
        if (i) expect(t.dmg).toBeGreaterThan(L[i - 1].dmg);
      });
    expect(FURY.arte).toBe(FURY.solo * 2);
  });
});
