import type { Mien } from '../render/mien';

/** 技の帯に出す、殺気のある顔。笑わずに口を結び、影に沈んだ目もとから、縮んだ瞳だけを光らせて見すえる */
export const BAND_MIEN: Mien = {
  brow: 1.3,
  low: 0.7,
  glare: 1,
  narrow: 0.35,
  small: 0.22,
  kill: 1,
  grin: 0,
  left: 0,
  right: 0,
  press: 0.5,
  squintL: 0.1,
  squintR: 0.1,
  chin: 0.28,
  tilt: 0.11,
  gaze: [-3, 5],
};
/** 顔の帯の撮り方。turn は体を斜めに向ける角度、roll はカメラの傾き（rad） */
export interface BandShot {
  mien: Mien;
  turn: number;
  roll: number;
}
export const BAND_SHOT: BandShot = { mien: BAND_MIEN, turn: 0.62, roll: -0.07 };
const rest: Mien = {
  brow: 0,
  glare: 0,
  narrow: 0,
  grin: 0,
  left: 0,
  right: 0,
  squintL: 0,
  squintR: 0,
  chin: 0,
  tilt: 0,
  gaze: [0, 0],
};
/**
 * 会話の決め台詞に出す顔。技の決め顔とは分け、笑ってにらむ顔は使わない。
 * calm＝静かな真顔、firm＝口を結んだ真剣な顔、soft＝肩の力が抜けたほほえみ、brave＝こらえて顔を上げる
 */
export const TALK_SHOTS = {
  calm: { mien: { ...rest, press: 0.15, chin: 0.05, gaze: [-2, 1] }, turn: 0.6, roll: 0 },
  firm: { mien: { ...rest, brow: 0.6, glare: 0.25, press: 0.4, chin: 0.1, gaze: [-3, 2] }, turn: 0.58, roll: 0 },
  soft: { mien: { ...rest, ease: 0.15, calm: 0.15, grin: 0.75, tilt: 0.07, gaze: [-2, 0] }, turn: 0.6, roll: 0 },
  brave: { mien: { ...rest, ease: 0.6, brow: 0.2, press: 0.1, grin: 0.25, gaze: [4, 3] }, turn: 0.66, roll: 0 },
} satisfies Record<string, BandShot>;
export type Mood = keyof typeof TALK_SHOTS;
