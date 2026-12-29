import { chain, K, OUT, type Part } from './key';

/**
 * 奥義のカットインの立ち姿。武器ごとに1つ。斜め前を向いて立ち、腰から上が絵になる形にする。
 * 息をする程度にしか動かさない
 */
const STAND: Part = {
    hip: [0.02, -0.03, 0],
    turn: [0.1, 0, 0.03],
    chest: [0.06, -0.06, -0.02],
    head: [0, 0.03, -0.05],
    L: [0.34, 0.86, 0.06],
    R: [-0.34, 0.86, 0.06],
    fL: [0.12, 0.1, 0],
    fR: [-0.15, -0.12, 0.05],
    lift: [0, 0],
    toe: [0.2, 0.4],
    up: 0,
    tilt: [0, 0],
    eL: OUT,
    eR: OUT,
  },
  /** ゆっくり息を吸って、また吐く */
  hold = (k: Part) => {
    const all = { ...STAND, ...k },
      c = all.chest!;
    return chain(
      { ...(all as Required<Part>), t: 0 } as Parameters<typeof chain>[0],
      K(1.5, all, 1, { chest: [c[0], c[1] - 0.045, c[2]], hip: [all.hip![0], all.hip![1] + 0.006, all.hip![2]] }),
      K(3.2, all, 1),
    );
  };
export const CUT_KEYS = {
  /** 拳：右の拳を顔の横で固め、左の手は腰に引く */
  cutFists: hold({
    turn: [-0.22, 0.02, 0.03],
    chest: [-0.2, 0, 0],
    R: [-0.09, 1.17, 0.4],
    L: [0.25, 1.0, 0.06],
    eR: [0.7, -0.8, 0],
    eL: [0.9, -0.2, -0.9],
  }),
  /** 双刀：胸の前で二本の刃を交差させる */
  cutRulers: hold({
    L: [-0.02, 1.15, 0.31],
    R: [-0.02, 1.1, 0.38],
    bL: [-0.66, 0.74, 0.12],
    bR: [0.66, 0.74, 0.12],
    eL: [1, -0.5, 0],
    eR: [1, -0.5, 0],
  }),
  /** 太刀：刃を斜めに立てて、顔の横に構える */
  cutHarisen: hold({
    turn: [-0.3, 0, 0.02],
    chest: [-0.2, -0.02, 0],
    R: [-0.24, 1.3, 0.22],
    bR: [0.24, 0.96, 0.1],
    L: [-0.21, 1.17, 0.21],
    bL: [0.24, 0.96, 0.1],
    eR: [1, -0.5, -0.2],
    eL: [0.6, -0.9, 0],
  }),
  /** 銃：右腕を伸ばして狙う。体も顔も銃口も、同じ斜め前へ向ける */
  cutStapler: hold({
    turn: [0.3, 0, 0.03],
    chest: [0.2, -0.02, 0],
    head: [0, 0.04, -0.06],
    R: [-0.16, 1.32, 0.42],
    bR: [0.02, 0, 1],
    L: [0.28, 0.98, 0.02],
    eR: [0.15, -1, -0.1],
    eL: [1, -0.1, -0.7],
  }),
  /** 魔導書：左の手のひらを前へかざす */
  cutPsy: hold({
    turn: [-0.12, 0, 0.02],
    L: [0.0, 1.22, 0.44],
    R: [-0.2, 1.08, 0.24],
    eL: [0.8, -0.8, 0],
    eR: [0.9, -0.5, -0.3],
  }),
};
/**
 * 武器ごとの撮り方。yaw は体を斜めへ向ける角度、face は顔だけをカメラへ戻す角度（0 なら武器と同じ向き）、
 * low は見上げる強さ、roll は画面の傾き、x は頭を左へ寄せる量、high は写す高さの倍率
 */
export const CUT_VIEW: Record<
  string,
  { yaw: number; face: number; low: number; roll: number; x: number; high: number }
> = {
  fists: { yaw: 0.5, face: -0.08, low: 0.16, roll: -0.05, x: 0.075, high: 1 },
  rulers: { yaw: 0.55, face: -0.12, low: 0.12, roll: 0.05, x: 0.075, high: 1.05 },
  harisen: { yaw: 0.45, face: -0.08, low: 0.14, roll: -0.04, x: 0.07, high: 1.05 },
  stapler: { yaw: 0.36, face: 0, low: 0.02, roll: -0.06, x: 0.11, high: 1.1 },
  psy: { yaw: 0.5, face: -0.1, low: 0.18, roll: 0.04, x: 0.075, high: 1.05 },
};
