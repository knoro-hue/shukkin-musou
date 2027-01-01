import type { TrackId } from '../audio/tracks';
import { MALL } from './mall';
import { HALL, HALL_IN, HALL_OUT } from './hall';

export type Theme = 'akiba' | 'office' | 'top' | 'home' | 'mall';
export type PropKind =
  'desk' | 'shelf' | 'monitor' | 'plant' | 'copier' | 'counter' | 'cone' | 'crate' | 'chair' | 'table';

interface PosterDef {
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
  props: { kind: PropKind; x: number; z: number; rot?: number }[];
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
export const MY_SEAT = { x: -5.25, z: -11.3, dir: -P / 2 };
const STREET: [number, number][] = [
  [0, 11],
  [-7, -11],
  [-14.4, -21],
  [-14.2, -36],
  [-14, -58],
  [-14.8, -77],
  [-18, -80],
  [-46, -80.3],
  [-73, -80],
  [-81.5, -83.4],
  [-97, -83.4],
  [-99, -86],
  [-99, -100.4],
  [-104, -103],
  [-133, -103],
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
    { kind: 'crate', x: -18.6, z: -28 },
    { kind: 'crate', x: -18.8, z: -75.4 },
    { kind: 'cone', x: 25.4, z: -27 },
    { kind: 'cone', x: 25.4, z: -29 },
    { kind: 'counter', x: -152, z: -114.6, rot: P },
    ...(
      [
        [-147.4, -128],
        [-147.4, -116],
        [-189, -140],
        [-189, -131],
        [-190, -122.6],
        [-166.3, -109.6],
        [-166.3, -128.6],
        [-174, -118.2],
      ] as const
    ).map(([x, z]) => ({ kind: 'plant' as const, x, z })),
  ],
  vending: [
    { x: -190.4, z: -127 },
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
    props: [
      ...([4.9, 1.5, -7.9, -11.3, -14.7] as const).flatMap((z) => seat(-1, z)),
      ...([8.3, 4.9, 1.5, -11.3, -14.7] as const).flatMap((z) => seat(1, z)),
      { kind: 'copier', x: 6.3, z: -3.3, rot: -P / 2 },
      { kind: 'shelf', x: -6.3, z: -3.3, rot: P / 2 },
      { kind: 'plant', x: -6.4, z: -19.6 },
      { kind: 'plant', x: 6.4, z: -19.6 },
      { kind: 'plant', x: -4, z: -32.8 },
      { kind: 'plant', x: 4, z: -32.8 },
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
    props: [
      { kind: 'plant', x: 5.6, z: -3 },
      { kind: 'plant', x: -5.6, z: -3 },
      { kind: 'plant', x: 5.6, z: -9 },
      { kind: 'plant', x: -5.6, z: -9 },
      { kind: 'desk', x: -5.3, z: -17, rot: P / 2 },
      { kind: 'desk', x: 5.3, z: -17, rot: -P / 2 },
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
    half: 7.2,
    zMin: -4,
    zMax: 1.6,
    doors: [],
    props: [],
    vending: [],
    posters: [],
    track: 'home',
  },
  {
    id: 'mall',
    theme: 'mall',
    name: MALL.name,
    floor: MALL.name,
    half: MALL.half,
    zMin: -23,
    zMax: 5,
    doors: [],
    props: [],
    vending: [],
    posters: [],
    track: 'town',
  },
];
/** 自宅での居場所 [x, z, 向き]。ソファと、部屋の空いた所 */
export const HOME = { sofa: [0.6, -1.2, -P / 2], floor: [-0.2, 0.35, -0.35] } as Record<
  'sofa' | 'floor',
  [number, number, number]
>;
/** 自宅で猫が歩き回る所。dots は床の点、ways はつながり、up は飛び乗れる所 [乗る前の点, x, y, z, 向き] */
export const CAT_HOME = {
  dots: [
    [-0.3, -0.3],
    [-0.95, -0.25],
    [-1.62, -0.7],
    [-1.65, -2.1],
    [-0.95, -2.45],
    [-0.15, -2.75],
    [0.55, -3.3],
    [0.25, 0.3],
    [1.45, 0.3],
  ] as [number, number][],
  ways: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [0, 7],
    [7, 8],
  ] as [number, number][],
  sofa: [0, 0.42, 0.455, -0.62, -P / 2 - 0.35] as Perch,
};
/** 飛び乗れる所 */
export type Perch = [dot: number, x: number, y: number, z: number, dir: number];
/** 自宅の器具：鍛える人の立ち位置と向き */
export const GYM_AT = {
  power: { x: 5.6, z: -0.45, dir: 0 },
  tough: { x: 3.4, z: 0.45, dir: -0.15 },
};
export const stageIndex = (id: Theme) => STAGES.findIndex((s) => s.id === id);
