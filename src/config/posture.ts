import type { StyleId } from './moves';
import { SWINGS, type SwingId } from './swings';

/** 武器の系統。姿勢の上限・武器の大きさの上限・使ってよい振りを、系統ごとに分ける */
export type Category = 'unarmed' | 'blade' | 'great' | 'pole' | 'gun' | 'bow' | 'magic';
/** 角度は rad、長さは m */
export interface Posture {
  /** 胸が前へ倒れてよい角度（まっすぐ立った姿勢から） */ trunk: number;
  /** 背骨・胸・首・頭を合わせた、腰からの折れ */ bend: number;
  /** 顔が下を向いてよい角度 */ head: number;
  /** 手の幅に合わせて武器の大きさを変えるときの、倍率の範囲 */ size: [number, number];
  /** 手から刃先までの長さの上限（身長に対する割合） */ reach: number;
  /** 顔と目線から武器を離す距離。0 なら見ない */ clear: number;
  /** 地に足をつけて使ってよい振り。他の系統の動きは借りない */ swings: readonly SwingId[];
}
/** 両手で握って振る動き */
const TWO: SwingId[] = ['cross', 'down', 'back', 'flat', 'sweepA', 'sweepB', 'low', 'big'],
  THRUST: SwingId[] = ['stab', 'stabB', 'stabDeep'],
  ONE: SwingId[] = ['slashA', 'slashB', 'rise', 'heavy'];
/** 宙を舞う動きは、どの系統でも使う */
export const AIR = (Object.keys(SWINGS) as SwingId[]).filter((k) => 'air' in SWINGS[k]);

export const POSTURES: Record<Category, Posture> = {
  unarmed: {
    trunk: 0.5,
    bend: 0.42,
    head: 0.24,
    size: [1, 1],
    reach: 0,
    clear: 0,
    swings: [
      ...(['lead', 'straight', 'punch', 'body', 'upper', 'lunge', 'chopL', 'palm', 'dive'] as const),
      ...(['front', 'round', 'side', 'kick'] as const),
    ],
  },
  blade: {
    trunk: 0.56,
    bend: 0.44,
    head: 0.26,
    size: [0.9, 1.12],
    reach: 0.6,
    clear: 0.2,
    swings: [...ONE, ...TWO, ...THRUST],
  },
  great: { trunk: 0.52, bend: 0.42, head: 0.24, size: [0.9, 1.08], reach: 0.78, clear: 0.26, swings: TWO },
  pole: {
    trunk: 0.5,
    bend: 0.4,
    head: 0.24,
    size: [0.9, 1.08],
    reach: 1.05,
    clear: 0.2,
    swings: [...TWO, ...THRUST, 'rise'],
  },
  gun: { trunk: 0.36, bend: 0.32, head: 0.2, size: [0.9, 1.1], reach: 0.4, clear: 0.18, swings: ['fire'] },
  bow: { trunk: 0.34, bend: 0.3, head: 0.2, size: [0.9, 1.1], reach: 0.6, clear: 0, swings: ['loose'] },
  magic: {
    trunk: 0.42,
    bend: 0.36,
    head: 0.24,
    size: [0.9, 1.1],
    reach: 0.4,
    clear: 0.16,
    swings: ['toss', 'invoke', 'invokeBoth', 'slashA', 'slashB'],
  },
};
/** 全ての武器を必ずどれかの系統に入れる。書き忘れは型の検査で止まる */
export const CATEGORY: Record<StyleId, Category> = {
  fists: 'unarmed',
  legs: 'unarmed',
  rulers: 'blade',
  harisen: 'great',
  hammer: 'great',
  umbrella: 'pole',
  stapler: 'gun',
  cards: 'magic',
  psy: 'magic',
  bow: 'bow',
};
/** 系統の決まっていない武器は、ほかの武器の動きを借りずに素手として扱う */
export const postureOf = (id: string): Posture => POSTURES[CATEGORY[id as StyleId] ?? 'unarmed'];
