import type { Mien } from '../render/mien';

/** 帯に出す決め顔。あごを引き、上目づかいでにらんだまま、片方の口の端だけで笑う */
export const BAND_MIEN: Mien = {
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
};
