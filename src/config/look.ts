import type { StyleId } from './moves';

/** 場所ごとの光。sky＝環境光（全体を底上げする光）、sun＝斜め上からの強い光、from＝光の来る向き */
export const LIGHT = {
  street: { sky: 1.25, sun: 3.9, from: [62, 180, 52] },
  indoor: { sky: 1.1, sun: 3.1, from: [6, 8, 5] },
  arena: { sky: 0.9, sun: 3.5, from: [-6, 8, 5] },
} as const;
/** 人物のセル塗り。dark＝影側に残す主な光の割合、line＝輪郭線の太さの倍率、rim＝斜め後ろから縁に当てる光の強さ */
export const CEL = { dark: 0.24, line: 1.4, rim: 0.85 };
/** 髪の塗り。sat＝影の色の鮮やかさ、dark＝影の暗さ、rim＝毛束の縁の光、gloss＝天使の輪の明るさ */
export const HAIR = { sat: 1.45, dark: 0.8, rim: 1.1, gloss: 0.7 };

/** 戦いの背景を人物より引っ込める。light＝明るさ、sat＝鮮やかさ（1 で元のまま） */
export const BACKDROP = { light: 0.8, sat: 0.84 };
/** 画質の段ごとの、飛び散る粒の量 */
export const SPRAY = { full: 1, mid: 0.8, lite: 0.55, off: 0.4 } as const;

/** 画面全体の色調。場所ごとに変える */
export interface Grade {
  /** にじむ光の強さ */ bloom: number;
  /** 明るさ */ expo: number;
  contrast: number;
  sat: number;
  /** 暗部と明部に足す色 */ low: [number, number, number];
  high: [number, number, number];
  vignette: number;
}
export const GRADES: Record<string, Grade> = {
  akiba: {
    bloom: 0.5,
    expo: 0.92,
    contrast: 1.2,
    sat: 1.0,
    low: [-0.004, -0.002, 0.035],
    high: [1.03, 0.99, 0.965],
    vignette: 0.36,
  },
  evening: {
    bloom: 0.5,
    expo: 0.88,
    contrast: 1.2,
    sat: 0.98,
    low: [-0.012, 0.0, 0.05],
    high: [1.02, 1.0, 0.96],
    vignette: 0.42,
  },
  office: {
    bloom: 0.42,
    expo: 0.94,
    contrast: 1.16,
    sat: 1.08,
    low: [-0.008, 0.0, 0.03],
    high: [1.02, 1.0, 0.97],
    vignette: 0.36,
  },
  home: {
    bloom: 0.45,
    expo: 0.95,
    contrast: 1.1,
    sat: 1.04,
    low: [0.0, 0.0, 0.015],
    high: [1.03, 1.0, 0.95],
    vignette: 0.3,
  },
  top: {
    bloom: 0.9,
    expo: 1,
    contrast: 1.16,
    sat: 1.1,
    low: [0.01, -0.005, 0.03],
    high: [1.06, 0.98, 0.94],
    vignette: 0.5,
  },
};

/** 強敵の気配 */
export const MENACE = { kind: 'fire', a: 0xff1420, b: 0xff8a6a } as const;
/** 必殺技の前の映像 */
export const CINEMA_GRADE: Grade = {
  bloom: 0.85,
  expo: 1,
  contrast: 1.14,
  sat: 1.08,
  low: [0, 0, 0.03],
  high: [1, 1, 1.02],
  vignette: 0.5,
};

/** 技の属性。色と、当たったときに散るもの */
export type ElementKind = 'fire' | 'water' | 'bolt' | 'wind' | 'earth' | 'plasma' | 'light';
export interface Element {
  kind: ElementKind;
  /** 主の色と、芯の色 */ a: number;
  b: number;
}
/** 属性をのせない「攻撃」の光。鋼の白 */
export const PLAIN_LIGHT: Element = { kind: 'light', a: 0xb9c4d0, b: 0xffffff };
export const ELEMENTS: Record<StyleId, Element> = {
  fists: { kind: 'fire', a: 0xff5a14, b: 0xffd060 },
  umbrella: { kind: 'water', a: 0x1e8cff, b: 0xa8f0ff },
  rulers: { kind: 'bolt', a: 0x8a4cff, b: 0xe8d8ff },
  harisen: { kind: 'wind', a: 0x24d890, b: 0xe0ffd0 },
  hammer: { kind: 'earth', a: 0xffa010, b: 0xfff0a0 },
  stapler: { kind: 'plasma', a: 0x10d0e8, b: 0xd8ffff },
  cards: { kind: 'light', a: 0xff4c9c, b: 0xffe8c0 },
  legs: { kind: 'wind', a: 0x30d0a0, b: 0xe0fff0 },
  bow: { kind: 'wind', a: 0x4aa8ff, b: 0xe8faff },
  psy: { kind: 'light', a: 0x8a5cff, b: 0xf0e0ff },
};
