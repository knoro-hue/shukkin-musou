import type { Grade } from './look';
import type { StageDef } from './stages';
import type { WeaponId } from './weapons';

/** 戦いの場。どれも半径 ARENA_R の円で、街や18階とは切り離して描く */
export type ArenaId = 'street' | 'office' | 'cafe' | 'top' | 'void';
export const ARENA_R = 9;

export interface ArenaLook {
  /** 空の上と地平の色、星や窓明かりの色 */ zenith: number;
  horizon: number;
  spark: number;
  /** 床の色、床の明るさ、映り込みの強さ（0〜1）、場の縁の光 */ floor: number;
  pool: number;
  wet: number;
  edge: number;
  /** 環境光と主な光 */ sky: number;
  ground: number;
  key: number;
  /** 舞う粒の色と、昇る(1)か降る(-1)か */ mote: number;
  drift: 1 | -1;
  grade: Grade;
}
export interface ArenaDef {
  stage: StageDef<'arena'>;
  look: ArenaLook;
  /** 落ちている物。毎回この中から1つ */ arms: WeaponId[];
}
const stage = (arena: ArenaId, name: string, props: StageDef['props'] = [], vending: StageDef['vending'] = []) =>
    ({
      id: 'arena',
      theme: 'arena',
      arena,
      name,
      floor: '戦闘',
      half: ARENA_R,
      zMin: -ARENA_R,
      zMax: ARENA_R,
      doors: [],
      props,
      vending,
      posters: [],
      track: '',
    }) satisfies StageDef<'arena'>,
  grade = (g: Partial<Grade>): Grade => ({
    bloom: 0.8,
    expo: 1.04,
    contrast: 1.16,
    sat: 1.12,
    low: [-0.004, 0, 0.035],
    high: [1.02, 1, 1],
    vignette: 0.42,
    ...g,
  });

export const ARENAS: Record<ArenaId, ArenaDef> = {
  street: {
    stage: stage(
      'street',
      '電気街の交差点',
      [
        { kind: 'cone', x: -6.4, z: -4.4 },
        { kind: 'cone', x: 6.6, z: -3.6 },
        { kind: 'crate', x: -7, z: 2.6 },
        { kind: 'crate', x: 5.4, z: -6 },
      ],
      [{ x: 7.9, z: 1.6 }],
    ),
    look: {
      zenith: 0x080a26,
      horizon: 0x8a2f6e,
      spark: 0xffd8f0,
      floor: 0x6a7088,
      pool: 0xb8c4ff,
      wet: 0.8,
      edge: 0x38b8ff,
      sky: 0xaab4f0,
      ground: 0x60406e,
      key: 0xffd8c0,
      mote: 0xff9ad8,
      drift: 1,
      grade: grade({}),
    },
    arms: ['cone', 'chair'],
  },
  office: {
    stage: stage('office', '夜のオフィス', [
      { kind: 'desk', x: -6.2, z: -4.6, rot: 0.9 },
      { kind: 'desk', x: 6.2, z: -4.6, rot: -0.9 },
      { kind: 'plant', x: -7.4, z: 2.4 },
      { kind: 'chair', x: 5.2, z: 4.6, rot: 2 },
    ]),
    look: {
      zenith: 0x04101e,
      horizon: 0x1f5c8c,
      spark: 0xffe0a0,
      floor: 0x59708c,
      pool: 0xcfe8ff,
      wet: 0.7,
      edge: 0x5ad0ff,
      sky: 0xbcd4f4,
      ground: 0x3c4c68,
      key: 0xf4f4ff,
      mote: 0xd8ecff,
      drift: -1,
      grade: grade({ bloom: 0.7 }),
    },
    arms: ['keyboard', 'monitor', 'chair'],
  },
  cafe: {
    stage: stage('cafe', 'メイド喫茶の舞台', [
      { kind: 'table', x: -6.6, z: -3.6 },
      { kind: 'table', x: 6.6, z: -3.6 },
      { kind: 'chair', x: -7.4, z: 2, rot: 1.4 },
      { kind: 'chair', x: 7.4, z: 2, rot: -1.4 },
    ]),
    look: {
      zenith: 0x24102e,
      horizon: 0xc0508c,
      spark: 0xffe8c0,
      floor: 0xc89ab4,
      pool: 0xffe0ec,
      wet: 0.5,
      edge: 0xff7ac0,
      sky: 0xffd4e4,
      ground: 0x7a4a68,
      key: 0xffe8d0,
      mote: 0xffb0d8,
      drift: 1,
      grade: grade({ sat: 1.08, vignette: 0.38 }),
    },
    arms: ['chair'],
  },
  top: {
    stage: stage('top', '役員の間'),
    look: {
      zenith: 0x120408,
      horizon: 0x7a2018,
      spark: 0xffc060,
      floor: 0x8c4438,
      pool: 0xffd8a8,
      wet: 0.45,
      edge: 0xffb030,
      sky: 0xf0c0a8,
      ground: 0x5a2430,
      key: 0xffe0b0,
      mote: 0xffb050,
      drift: 1,
      grade: grade({ bloom: 0.85, high: [1.05, 0.99, 0.95], vignette: 0.5 }),
    },
    arms: ['chair', 'monitor'],
  },
  void: {
    stage: stage('void', '切り札の舞台'),
    look: {
      zenith: 0x06021a,
      horizon: 0x4a20a8,
      spark: 0xe0c8ff,
      floor: 0x4c3c84,
      pool: 0xc8b0ff,
      wet: 0.85,
      edge: 0xb060ff,
      sky: 0xc0a8ff,
      ground: 0x3c2870,
      key: 0xf0e0ff,
      mote: 0xc090ff,
      drift: 1,
      grade: grade({ bloom: 0.95, vignette: 0.5 }),
    },
    arms: [],
  },
};
