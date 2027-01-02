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
/**
 * フロント。エレベーターを降りると、正面に社名の壁と受付がある。壁の両脇のガラスの入口から、オフィスへ入る。
 * wall は社名の壁の z、half はその半分の幅、gate は入口の幅、back はエレベーターの前の z
 */
export const FRONT = { wall: 13.6, half: 2.7, gate: 2.2, desk: 15.5, back: 23 };
/** 18階にいる人数（主人公と、名前のある人を含む） */
export const HEADCOUNT = 140;
/** 部署。s は左(-1)と右(1)、z0 は1列目の席。手前の2つと、中央の広場をはさんだ奥の2つに分かれる */
export interface Dept {
  name: string;
  s: 1 | -1;
  z0: number;
  /** 部署の床の範囲 [手前, 奥] */ zone: [number, number];
  /** 席にいる長 */ head: string;
}
/** 1列の席の数 */
const ROWS = 5;
export const DEPTS: Dept[] = [
  { name: '経理部', s: -1, z0: 8.3, zone: [9.6, -4.4], head: 'C' },
  { name: '営業部', s: 1, z0: 8.3, zone: [9.6, -4.4], head: 'G' },
  { name: '企画部', s: -1, z0: -7.9, zone: [-6.7, -20.8], head: 'M' },
  { name: '総務部', s: 1, z0: -7.9, zone: [-6.7, -20.8], head: 'noguchi' },
];
/** 向かい合わせの机の列。c は中心の x、z0 から n 席 */
export const BENCHES: {
  c: number;
  z0: number;
  n: number;
  /** 片側だけ（内側は名前のある人の席） */ outer?: boolean;
}[] = DEPTS.flatMap(({ s, z0 }) => [
  { c: 6.95 * s, z0, n: ROWS, outer: true },
  { c: 11.6 * s, z0, n: ROWS },
  { c: 16.6 * s, z0, n: ROWS },
]);
/** 部署の長の机。それぞれの部署の奥で、部下の席を見渡す。机の中心と、椅子までの距離 */
export const HEAD = { x: 12.2, behind: 9.9, back: 1.15 };
export const headAt = (id: string): { x: number; z: number; dir: number } => {
  const d = DEPTS.find((q) => q.head === id)!;
  return { x: HEAD.x * d.s, z: d.z0 - HEAD.behind - HEAD.back, dir: 0 };
};
/** 奥の壁沿いに並ぶ3つの会議室。入口は手前(+z)。table は机の中心 */
export const ROOMS = { x0: -12, w: 8, z0: -39, z1: -33.4, n: 3, door: 1.5 };
export const roomAt = (i: number) => {
  const x0 = ROOMS.x0 + i * ROOMS.w,
    x1 = x0 + ROOMS.w;
  return { x0, x1, gate: x0 + 1.5, table: { x: x0 + 4.4, z: -36.5 } };
};
/** 主人公が呼ばれる会議室 */
const MEET_ROOM = 1;
const table = roomAt(MEET_ROOM).table;
/** 会議の席。入口に近い側に主人公、奥に呼んだ上司、机の両側に同僚 */
export const MEET = {
  me: { x: table.x, z: table.z + 1.3, dir: Math.PI },
  chair: { x: table.x, z: table.z - 1.35, dir: 0 },
  mates: [
    [table.x + 1.75, table.z, -Math.PI / 2],
    [table.x - 1.75, table.z, Math.PI / 2],
  ] as [number, number, number][],
};
/** 植え込みのある大きな木の机 */
export const TABLE = { x: 0, z: 4.2, w: 2.9, d: 7.2 };
/** 社長室。壁はガラスで、手前の中央が入口 */
export const PRESIDENT = { x0: 12, x1: 20, z0: -39, z1: -27, door: 16, desk: [16, -35.6] as [number, number] };
/** 談話スペースの机 */
export const LOUNGE: [number, number][] = [
  [-14.6, -28.4],
  [-17.9, -28.4],
  [-14.6, -33.2],
  [-17.9, -33.2],
];
const SEAT_GAP = 1.27;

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
  [9.15, 9, 9.15, -15],
  [-9.15, -15, -9.15, 9],
  [14.1, 9, 14.1, 0.6],
  [-14.1, 0.6, -14.1, 9],
  [14.1, -7.4, 14.1, -15.6],
  [-18.4, -5.6, 18.4, -5.6],
  [11, -24.6, -11, -24.6],
  [3.6, 9.6, 3.6, -14],
  [-3.6, -14, -3.6, 9.6],
  [-18.85, -22, -18.85, -6],
];
