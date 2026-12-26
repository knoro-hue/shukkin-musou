import type { TrackId } from '../audio/tracks';
import { HALL, HALL_IN, HALL_OUT } from './hall';
import type { WeaponId } from './weapons';

export type Theme = 'akiba' | 'office' | 'top' | 'home';
export type PropKind =
  'desk' | 'shelf' | 'monitor' | 'plant' | 'copier' | 'counter' | 'cone' | 'crate' | 'chair' | 'table';

export interface PosterDef {
  x: number;
  z: number;
  text: string;
}
export interface StageDef {
  id: Theme;
  theme: Theme;
  name: string;
  floor: string;
  /** 左端。省略すると -half */ minX?: number;
  half: number;
  zMin: number;
  zMax: number;
  /** 出入口。奥(out)と手前(in) */
  doors: { x: number; z: number; r: number }[];
  /** 幹部と戦うときに閉じ込める z の範囲 [奥, 手前] */
  arena?: [number, number];
  /** その左右の範囲。省略すると部屋の幅 */ arenaX?: [number, number];
  props: { kind: PropKind; x: number; z: number; rot?: number }[];
  weapons: { id: WeaponId; x: number; z: number }[];
  vending: { x: number; z: number }[];
  posters: PosterDef[];
  /** 最上階の扉 */
  crestDoorZ?: number;
  track: TrackId | '';
}

const P = Math.PI;
/** 壁向きの机と椅子の並び。椅子は通路側 */
const seat = (s: 1 | -1, z: number): StageDef['props'] => [
  { kind: 'desk', x: 6.1 * s, z, rot: (-P / 2) * s },
  { kind: 'chair', x: 5.25 * s, z, rot: (P / 2) * s },
];
/** 自分の席 */
export const MY_SEAT = { x: -5.25, z: -6.5, dir: -P / 2 };
/** 会議室の席 */
export const MEET = {
  me: { x: 0, z: -30.2 },
  chair: { x: 0, z: -35.4 },
  mates: [
    [-2.1, -32.8],
    [2.1, -32.8],
  ] as [number, number][],
};
const STREET: [number, number][] = [
  [0, 11],
  [-1, 0],
  [-5, -30],
  [-9, -60],
  [-14, -82],
  [-40, -83.6],
  [-72, -83.4],
  [-103, -84],
  [-103.6, -103],
  [-132.5, -103],
  [-135, -112],
  [-138, -122],
  [-142, -122],
];
/** 駅から3階のエレベーターまでの道順。帰りは逆にたどり、エスカレーターは下りの列を通る */
export const ROUTE = { in: [...STREET, ...HALL_IN], out: [...STREET, ...HALL_OUT] };

const AKIBA: StageDef = {
  id: 'akiba',
  theme: 'akiba',
  name: '秋葉原',
  floor: '通勤路',
  minX: -192.5,
  half: 34,
  zMin: -196,
  zMax: 14.4,
  doors: [
    { x: HALL.lift.x, z: HALL.lift.z, r: 1.5 },
    { x: 0, z: 12.6, r: 2.4 },
  ],
  props: [
    { kind: 'crate', x: -16.2, z: -26 },
    { kind: 'crate', x: 11.5, z: -41 },
    { kind: 'cone', x: 21, z: -52 },
    { kind: 'cone', x: 21.6, z: -54 },
    { kind: 'counter', x: -152, z: -114.6, rot: P },
    ...(
      [
        [-147.4, -128],
        [-147.4, -116],
        [-189, -140],
        [-189, -131],
        [-177, -140],
        [-191, -109.8],
        [-191, -117.8],
        [-166.2, -109.8],
      ] as const
    ).map(([x, z]) => ({ kind: 'plant' as const, x, z })),
  ],
  weapons: [
    { id: 'cone', x: 17, z: -36 },
    { id: 'cone', x: -101.6, z: -70 },
  ],
  vending: [
    { x: -191.4, z: -113.8 },
    { x: -20.4, z: -14 },
    { x: -20.4, z: -44 },
  ],
  posters: [],
  track: 'town',
};

/** 保存データは番号で場所を覚える。1 は以前のロビーで、いまは街とひと続き */
export const STAGES: StageDef[] = [
  AKIBA,
  AKIBA,
  {
    id: 'office',
    theme: 'office',
    name: '18階 オフィス',
    floor: '18F',
    half: 20,
    zMin: -39,
    zMax: 13.5,
    doors: [{ x: 0, z: 12.4, r: 1.3 }],
    arena: [-20.2, -3.6],
    arenaX: [-6.4, 6.4],
    props: [
      ...([-6.5, -10, -13.5, -17] as const).flatMap((z) => [...seat(-1, z), ...seat(1, z)]),
      { kind: 'desk', x: -4.4, z: -22, rot: 0 },
      { kind: 'desk', x: 0, z: -22, rot: 0 },
      { kind: 'desk', x: 4.4, z: -22, rot: 0 },
      { kind: 'copier', x: 6.3, z: -2.6, rot: -P / 2 },
      { kind: 'shelf', x: -6.3, z: -2.6, rot: P / 2 },
      { kind: 'plant', x: -6.4, z: -20.6 },
      { kind: 'plant', x: 6.4, z: -20.6 },
      { kind: 'table', x: 0, z: -32.8 },
      ...MEET.mates.map(([x, z]) => ({ kind: 'chair' as const, x, z, rot: x < 0 ? P / 2 : -P / 2 })),
      { kind: 'chair', x: 0, z: -30.2, rot: P },
      { kind: 'plant', x: 6.2, z: -37.6 },
      { kind: 'plant', x: -6.2, z: -37.6 },
    ],
    weapons: [
      { id: 'keyboard', x: 3.2, z: -11.8 },
      { id: 'monitor', x: -3.2, z: -15.3 },
    ],
    vending: [
      { x: -19.3, z: -36.4 },
      { x: 3.6, z: 12.6 },
    ],
    posters: [
      { x: -1, z: 7.5, text: '消しゴムは\n三年使え' },
      { x: 1, z: 7.5, text: '根性で\n直せ' },
      { x: 1, z: -14.5, text: '結論は\n次回へ' },
    ],
    track: 'office',
  },
  {
    id: 'top',
    theme: 'top',
    name: '最上階 役員会議室',
    floor: '最上階',
    half: 6.5,
    zMin: -34,
    zMax: 5,
    doors: [],
    arena: [-31.5, -11.5],
    props: [
      { kind: 'plant', x: 5.6, z: -3 },
      { kind: 'plant', x: -5.6, z: -3 },
      { kind: 'plant', x: 5.6, z: -9 },
      { kind: 'plant', x: -5.6, z: -9 },
      { kind: 'desk', x: -5.3, z: -17, rot: P / 2 },
      { kind: 'desk', x: 5.3, z: -17, rot: -P / 2 },
    ],
    weapons: [
      { id: 'chair', x: -4, z: -15 },
      { id: 'monitor', x: 4, z: -20 },
    ],
    vending: [{ x: 5.7, z: -6 }],
    posters: [{ x: -1, z: -6, text: 'Hの承認なき\n者、帰れず' }],
    crestDoorZ: -11,
    track: '',
  },
  {
    id: 'home',
    theme: 'home',
    name: '自宅',
    floor: '自宅',
    half: 3.1,
    zMin: -4,
    zMax: 1.6,
    doors: [],
    props: [{ kind: 'plant', x: -1.55, z: -3.6 }],
    weapons: [],
    vending: [],
    posters: [],
    track: 'home',
  },
];
/** 自宅での居場所 [x, z, 向き]。ソファと、部屋の空いた所 */
export const HOME = { sofa: [0.6, -1.2, -P / 2], floor: [-0.2, 0.35, -0.35] } as Record<
  'sofa' | 'floor',
  [number, number, number]
>;
export const stageIndex = (id: Theme) => STAGES.findIndex((s) => s.id === id);
