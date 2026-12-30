import { LANES, type Lane } from '../config/street';
import type { Box } from './collision';

interface Leg {
  /** 始点までの道のり */ s: number;
  len: number;
  at: (d: number) => [x: number, z: number, turn: number];
}
/** 折れ線の角を丸めた、1本の道 */
export function track(line: Lane['line'], round = 4.5): { len: number; at: (s: number) => [number, number, number] } {
  const legs: Leg[] = [];
  let s = 0,
    [px, pz] = line[0];
  const add = (len: number, at: Leg['at']) => {
    legs.push({ s, len, at });
    s += len;
  };
  const run = (x1: number, z1: number) => {
    const x0 = px,
      z0 = pz,
      l = Math.hypot(x1 - x0, z1 - z0),
      turn = Math.atan2(x1 - x0, z1 - z0);
    if (l > 0) add(l, (d) => [x0 + ((x1 - x0) * d) / l, z0 + ((z1 - z0) * d) / l, turn]);
    px = x1;
    pz = z1;
  };
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i],
      next = line[i + 1];
    if (!next) {
      run(x, z);
      break;
    }
    // 直角の角を、四分円で曲がる
    const a = Math.atan2(x - line[i - 1][0], z - line[i - 1][1]),
      b = Math.atan2(next[0] - x, next[1] - z),
      bend = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    run(x - Math.sin(a) * round, z - Math.cos(a) * round);
    const cx = px + Math.sin(b) * round,
      cz = pz + Math.cos(b) * round;
    add((Math.PI / 2) * round, (d) => {
      const t = a + (bend * d) / ((Math.PI / 2) * round),
        // 中心から見た向きは、進む向きの真横
        q = t - Math.sign(bend) * (Math.PI / 2);
      return [cx + Math.sin(q) * round, cz + Math.cos(q) * round, t];
    });
    px = x + Math.sin(b) * round;
    pz = z + Math.cos(b) * round;
  }
  return {
    len: s,
    at(d) {
      const g = legs.find((q) => d <= q.s + q.len) ?? legs[legs.length - 1];
      return g.at(Math.max(0, d - g.s));
    },
  };
}

const TINT = [0xfaf4e6, 0x3a4666, 0xd85a4a, 0xa8b4c4, 0x6aa080, 0x3a6ab0];
export interface Car {
  x: number;
  z: number;
  turn: number;
  /** 0 乗用車、1 配送車、2 バス、3 タクシー */ kind: number;
  tint: number;
}
interface Run extends Car {
  lane: number;
  s: number;
  v: number;
  half: number;
  /** 客を乗せる所までの道のりと、残りの停車時間 */ call: number;
  wait: number;
  box: Box;
}
/** 駅前のターミナルと、その前の通りを走る車。前の車・信号・人の手前で止まる */
export class Traffic {
  readonly cars: Run[] = [];
  private tracks = LANES.map((l) => track(l.line));
  /** 信号の停止線までの道のり */ private lines: number[];
  constructor(boxes: Box[]) {
    const near = (k: number, x: number, z: number) => {
      let best = 0,
        bd = Infinity;
      for (let s = 0; s < this.tracks[k].len; s += 0.25) {
        const [px, pz] = this.tracks[k].at(s),
          d = Math.hypot(px - x, pz - z);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      return best;
    };
    this.lines = LANES.map((l, k) => near(k, l.stop, l.line[l.line.length - 1][1]));
    LANES.forEach((l, k) =>
      [...l.cars].forEach((c, i) => {
        const kind = 'cvbt'.indexOf(c),
          stop = c === 'b' ? l.bus : c === 't' ? l.taxi : undefined,
          box: Box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, moving: true };
        boxes.push(box);
        this.cars.push({
          lane: k,
          s: ((i + 0.4) / l.cars.length) * this.tracks[k].len,
          v: 0,
          half: kind === 2 ? 4.7 : 2.3,
          kind,
          tint:
            kind === 2 ? [0x3a8a6a, 0xc8483c][i % 2] : kind === 3 ? [0xf0b820, 0x2a3048][i % 2] : TINT[(i * 2 + k) % 6],
          call: stop ? near(k, stop[0], stop[1]) : -1,
          wait: stop?.[2] ?? 0,
          x: 0,
          z: 0,
          turn: 0,
          box,
        });
      }),
    );
    this.update(0, false, 1e4, 1e4);
  }
  /** go は通りの信号が青。px, pz は主人公 */
  update(dt: number, go: boolean, px: number, pz: number) {
    for (const c of this.cars) {
      const T = this.tracks[c.lane];
      let gap = 60;
      for (const e of this.cars)
        if (e !== c && e.lane === c.lane) gap = Math.min(gap, ((e.s - c.s + T.len) % T.len) - c.half - e.half - 1.4);
      const line = this.lines[c.lane] - c.s - c.half;
      if (!go && line > -1.5) gap = Math.min(gap, line);
      if (c.wait > 0 && c.call >= 0) {
        const d = c.call - c.s;
        if (d > -1) gap = Math.min(gap, d);
        if (Math.abs(d) < 0.7) c.wait -= dt;
      }
      // 人の手前で止まる
      const fx = Math.sin(c.turn),
        fz = Math.cos(c.turn),
        ahead = (px - c.x) * fx + (pz - c.z) * fz;
      if (ahead > 0 && Math.abs((px - c.x) * fz - (pz - c.z) * fx) < 1.9) gap = Math.min(gap, ahead - c.half - 1.8);
      // 角は遅く曲がる
      const bend = Math.abs(Math.sin(T.at(Math.min(T.len, c.s + 4))[2] - c.turn)) > 0.05,
        want = Math.max(0, Math.min(bend ? 4 : c.lane ? 9 : 7, gap * 1.2));
      c.v += Math.max(-14 * dt, Math.min(3.5 * dt, want - c.v));
      c.s += c.v * dt;
      if (c.s >= T.len) {
        c.s -= T.len;
        const l = LANES[c.lane];
        c.wait = (c.kind === 2 ? l.bus : c.kind === 3 ? l.taxi : undefined)?.[2] ?? 0;
      }
      [c.x, c.z, c.turn] = T.at(c.s);
      const w = c.kind === 2 ? 1.25 : 0.95,
        hx = Math.abs(fx) * c.half + Math.abs(fz) * w,
        hz = Math.abs(fz) * c.half + Math.abs(fx) * w;
      Object.assign(c.box, { minX: c.x - hx, maxX: c.x + hx, minZ: c.z - hz, maxZ: c.z + hz });
    }
  }
}
