import type { Mien } from '../render/mien';
import { chain, K, OUT } from './key';

/** カットインの立ち姿。映すのは顔だけなので、息をする程度に動く1つを、全部の技で使う */
export const CUT_KEYS = {
  cutFace: chain(
    {
      t: 0,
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
    K(1.5, { chest: [0.06, -0.1, -0.02], hip: [0.02, -0.024, 0] }, 1),
    K(3.2, { chest: [0.06, -0.06, -0.02], hip: [0.02, -0.03, 0] }, 1),
  ),
};

/** 決め顔の種類。片方の口の端は、カメラの側（本人の右）を上げる */
const MIEN = {
  /** あごを引き、上目づかいでにらんだまま、片方の口の端だけで笑う */
  smirk: {
    brow: 1.35,
    glare: 1,
    narrow: 0.12,
    grin: 0,
    left: 0,
    right: 1.3,
    squintL: 0.28,
    squintR: 0.24,
    chin: 0.26,
    tilt: 0.13,
    gaze: [-3, 5],
  },
  /** 静かににらむ */
  cold: {
    brow: 1.35,
    glare: 1,
    narrow: 0.08,
    grin: 0,
    left: 0,
    right: 0.5,
    squintL: 0.34,
    squintR: 0.32,
    chin: 0.24,
    tilt: 0.06,
    gaze: [-3, 5],
  },
  /** 狙いを付けて、奥の目を細める */
  aim: {
    brow: 1.3,
    glare: 1,
    narrow: 0.1,
    grin: 0,
    left: 0,
    right: 1.15,
    squintL: 0.55,
    squintR: 0.2,
    chin: 0.18,
    tilt: 0.16,
    gaze: [-2, 4],
  },
  /** 猫と組む時。歯を見せずに、大きく笑う */
  play: {
    brow: 1.1,
    glare: 0.8,
    narrow: 0.1,
    grin: 0.5,
    left: 0,
    right: 0.7,
    squintL: 0.14,
    squintR: 0.1,
    chin: 0.18,
    tilt: 0.12,
    gaze: [-5, 3],
  },
} as const satisfies Record<string, Mien>;
export const BAND_MIEN: Mien = MIEN.smirk;

/** 最終奥義・奥義の顔の撮り方。yaw は顔を斜めへ向ける角度、low は見上げる強さ、roll は画面の傾き */
export interface CutView {
  mien: Mien;
  yaw: number;
  low: number;
  roll: number;
}
const view = (mien: Mien, yaw = 0.5, low = 0.12, roll = -0.06): CutView => ({ mien, yaw, low, roll });
type Trio = Record<'solo' | 'arte' | 'unit', CutView>;
export const CUTS: Record<string, Trio> = {
  fists: { solo: view(MIEN.cold), arte: view(MIEN.smirk, 0.56, 0.2), unit: view(MIEN.play, 0.42, 0.06, 0.06) },
  rulers: { solo: view(MIEN.cold, 0.6), arte: view(MIEN.smirk), unit: view(MIEN.play, 0.42, 0.06, 0.06) },
  harisen: { solo: view(MIEN.cold, 0.62, 0.06), arte: view(MIEN.smirk, 0.5, 0.2), unit: view(MIEN.play, 0.42, 0.06) },
  stapler: { solo: view(MIEN.smirk), arte: view(MIEN.aim, 0.42, 0.06), unit: view(MIEN.play, 0.45, 0.06, 0.06) },
  psy: { solo: view(MIEN.smirk, 0.5, 0.18), arte: view(MIEN.cold, 0.5, 0.2), unit: view(MIEN.play, 0.42, 0.06, 0.06) },
};
