/** 18階の間取り。x は左右対称、z は奥がマイナス。人数や席はここから決まる */
export interface Seat {
  x: number;
  z: number;
  dir: number;
  /** 椅子だけで空いている */ empty?: boolean;
  /** 机を置かない（大机・談話席） */ bare?: boolean;
}
const P = Math.PI,
  PITCH = 1.7;
/** 18階にいる人数（主人公と、名前のある人を含む） */
export const HEADCOUNT = 150;
/** 向かい合わせの机の列。c は中心の x、z0 から n 席 */
export const BENCHES: {
  c: number;
  z0: number;
  n: number;
  /** 片側だけ（内側は名前のある人の席） */ outer?: boolean;
}[] = [1, -1]
  .flatMap((s) => [
    { c: 6.95 * s, z0: -5.65, n: 8, outer: true },
    { c: 11.6 * s, z0: -5.65, n: 8 },
    { c: 16.6 * s, z0: -5.65, n: 8 },
    { c: 11.6 * s, z0: 9.9, n: 7 },
    { c: 16.6 * s, z0: 9.9, n: 7 },
  ])
  .filter((b) => b.c > -16);
/** 左の壁沿いに並ぶ会議室。gate は入口の中心、table は机の中心 */
export const ROOMS = { x0: -20, x1: -14.9, z0: 11, d: 5.7, n: 5, door: 1.5 };
export const roomAt = (i: number) => {
  const z1 = ROOMS.z0 - i * ROOMS.d;
  return { z0: z1 - ROOMS.d, z1, gate: z1 - 1.15, table: { x: -17.5, z: z1 - 3.2 } };
};
/** 主人公が呼ばれる会議室 */
export const MEET_ROOM = 2;
const table = roomAt(MEET_ROOM).table;
/** 会議の席。入口に近い側に主人公、奥に呼んだ上司、机の両側に同僚 */
export const MEET = {
  me: { x: table.x + 1.6, z: table.z, dir: -Math.PI / 2 },
  chair: { x: table.x - 1.65, z: table.z, dir: Math.PI / 2 },
  mates: [
    [table.x, table.z + 1.25, Math.PI],
    [table.x, table.z - 1.25, 0],
  ] as [number, number, number][],
};
/** 幹部の席。奥の窓を背にして並ぶ。机の中心 */
export const EXEC = { z: -35.6, back: 1.15, x: { M: -4.4, C: 0, G: 4.4 } };
/** 植え込みのある大きな木の机 */
export const TABLE = { x: 0, z: 4.2, w: 2.9, d: 7.2 };
/** 社長室。壁はガラスで、手前の中央が入口 */
export const PRESIDENT = { x0: 9, x1: 20, z0: -39, z1: -26.5, door: 14.5, desk: [14.5, -35.6] as [number, number] };
/** 談話スペースの机 */
export const LOUNGE: [number, number][] = [
  [-12.4, -29.5],
  [-16.8, -29.5],
  [-12.4, -34.6],
  [-16.8, -34.6],
];
export const SEAT_GAP = 1.27;

/** 名前の無い社員の席。空席は決まった席だけにして、毎日同じ景色にする */
export function crowdSeats(named: number, walking: number): Seat[] {
  const out: Seat[] = [];
  for (const b of BENCHES)
    for (let i = 0; i < b.n; i++)
      for (const s of [1, -1]) {
        if (b.outer && s !== Math.sign(b.c)) continue;
        out.push({ x: b.outer ? b.c + s * 0.9 : b.c + s * SEAT_GAP, z: b.z0 - i * PITCH, dir: (-P / 2) * s });
      }
  for (const s of [1, -1])
    for (let i = 0; i < 4; i++)
      out.push({ x: TABLE.x + s * (TABLE.w / 2 + 0.38), z: TABLE.z + 2.55 - i * PITCH, dir: (-P / 2) * s, bare: true });
  for (const [x, z] of LOUNGE) for (const s of [1, -1]) out.push({ x: x + s * 0.95, z, dir: (-P / 2) * s, bare: true });
  for (let i = 0; i < ROOMS.n; i++) {
    if (i === MEET_ROOM) continue;
    const { x, z } = roomAt(i).table;
    for (const s of [1, -1])
      for (const q of [-0.6, 0.6]) out.push({ x: x + q, z: z + s * 1.25, dir: s > 0 ? P : 0, bare: true });
  }
  const want = HEADCOUNT - 1 - named - walking;
  let spare = out.length - want;
  if (spare < 0) throw new Error('席が足りません');
  // 奥から順に、散らして空席にする
  for (let k = 0; spare > 0; k++) {
    const q = out[(k * 37 + 11) % out.length];
    if (!q.empty) {
      q.empty = true;
      spare--;
    }
  }
  return out;
}
/** 通路を歩く人の往復 [x0, z0, x1, z1] */
export const STROLL: [number, number, number, number][] = [
  [9.1, 9, 9.1, -20],
  [-9.1, -21, -9.1, 9],
  [14.1, 9, 14.1, -19],
  [-14.1, -19, -14.1, 9],
  [-13.9, -4.1, 18, -4.1],
  [18, -20.6, 8.6, -20.6],
  [-8.6, -24.4, -18.6, -24.4],
  [4.4, 10, 4.4, -2.4],
  [-4.4, -2.4, -4.4, 10],
  [18.9, -22, 18.9, 9],
];
