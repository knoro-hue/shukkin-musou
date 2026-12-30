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
  /** 不敵に笑う */
  smirk: { brow: 0.85, glare: 0.45, grin: 0.35, left: 0, right: 0.9, squintL: 0, squintR: 0.12, gaze: [-14, 0] },
  /** 静かににらむ */
  cold: { brow: 1, glare: 0.8, grin: 0, left: 0, right: 0.35, squintL: 0.18, squintR: 0.18, gaze: [-12, 2] },
  /** 狙いを付けて、片目を細める */
  aim: { brow: 0.9, glare: 0.5, grin: 0.3, left: 0, right: 0.7, squintL: 0.45, squintR: 0, gaze: [-4, 0] },
  /** 楽しげに笑う */
  play: { brow: 0.5, glare: 0.25, grin: 0.9, left: 0, right: 0.4, squintL: 0, squintR: 0, gaze: [-14, 0] },
} as const satisfies Record<string, Mien>;
export const BAND_MIEN: Mien = MIEN.smirk;

/** 奥義・必殺の顔の撮り方。yaw は顔を斜めへ向ける角度、low は見上げる強さ、roll は画面の傾き */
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
