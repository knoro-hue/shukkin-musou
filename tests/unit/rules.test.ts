import { describe, expect, it } from 'vitest';
import { BOSS_MOVES } from '../../src/config/bosses';
import { ENEMIES } from '../../src/config/enemies';
import { carry, floorAt, HALL, HALL_IN, HALL_OUT } from '../../src/config/hall';
import { MY_SEAT, ROUTE, STAGES } from '../../src/config/stages';
import { BENCHES, MEET, crowdSeats, HEADCOUNT, STROLL } from '../../src/config/office';
import { NPCS } from '../../src/story/script';
import { INPUT, PLAYER } from '../../src/config/tuning';
import { inShape } from '../../src/combat/shapes';
import { ActionBuffer } from '../../src/input/buffer';
import { resolve, type Box } from '../../src/stage/collision';

describe('公平さの決まり', () => {
  it('全ての予備動作が0.6秒以上', () => {
    for (const e of Object.values(ENEMIES))
      for (const a of e.attacks) expect(a.windup, `${e.name} ${a.name}`).toBeGreaterThanOrEqual(0.6);
    const walk = (o: object, path: string) => {
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === 'object' && v) walk(v, `${path}.${k}`);
        else if (/windup/i.test(k)) expect(v, `${path}.${k}`).toBeGreaterThanOrEqual(0.6);
      }
    };
    walk(BOSS_MOVES, 'boss');
    expect(BOSS_MOVES.H.slam.second).toBeGreaterThanOrEqual(0.6);
  });
  it('大きな円の攻撃は、中心からでも回避1回で外へ出るか無敵で抜けられる', () => {
    for (const r of [BOSS_MOVES.M.meeting.r, BOSS_MOVES.H.slam.r]) expect(PLAYER.dodgeDist).toBeGreaterThan(r);
    expect(PLAYER.dodgeInvuln).toBeGreaterThan(0.25);
  });
});

describe('場所', () => {
  it('戦闘範囲・出入口・席・道順はステージの中に収まる', () => {
    for (const st of STAGES) {
      const x0 = st.minX ?? -st.half,
        inside = (x: number, z: number) => x > x0 && x < st.half && z > st.zMin && z < st.zMax;
      for (const d of st.doors) expect(inside(d.x, d.z), st.id).toBe(true);
      if (st.arena) {
        expect(st.arena[0]).toBeGreaterThanOrEqual(st.zMin);
        expect(st.arena[1]).toBeLessThanOrEqual(st.zMax);
        expect(st.arena[1] - st.arena[0]).toBeGreaterThan(14);
      }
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
  it('主人公を入れて150人いる', () => {
    expect(HEADCOUNT).toBe(150);
    expect(used.length + STROLL.length + named.length + 1).toBe(150);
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

describe('先行入力', () => {
  it(`${INPUT.bufferMs}ms 以内は残り、過ぎると消える`, () => {
    const b = new ActionBuffer();
    b.push({ type: 'light' });
    b.tick(INPUT.bufferMs / 1000 - 0.001);
    expect(b.peek()?.type).toBe('light');
    b.tick(0.002);
    expect(b.peek()).toBeNull();
  });
});

describe('当たり判定', () => {
  it('直線・扇・円の内外', () => {
    const line = { kind: 'line', x: 0, z: 0, dir: 0, len: 5, w: 1 } as const;
    expect(inShape(line, 0, 4)).toBe(true);
    expect(inShape(line, 0.8, 4)).toBe(false);
    expect(inShape(line, 0, -1)).toBe(false);
    const cone = { kind: 'cone', x: 0, z: 0, dir: Math.PI, r: 3, half: 0.8 } as const;
    expect(inShape(cone, 0, -2)).toBe(true);
    expect(inShape(cone, 0, 2)).toBe(false);
    expect(inShape({ kind: 'circle', x: 1, z: 1, r: 1 }, 1.5, 1.5)).toBe(true);
  });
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
