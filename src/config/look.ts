import type { StyleId } from './moves';

/** 場所ごとの光。sky＝環境光（全体を底上げする光）、sun＝斜め上からの強い光、from＝光の来る向き */
export const LIGHT = {
  street: { sky: 1.25, sun: 3.9, from: [62, 180, 52] },
  indoor: { sky: 1.1, sun: 3.1, from: [6, 8, 5] },
} as const;
/** 人物のセル塗り。dark＝影側に残す主な光の割合、line＝輪郭線の太さの倍率、rim＝斜め後ろから縁に当てる光の強さ */
export const CEL = { dark: 0.24, line: 1.4, rim: 0.85 };
/** 髪の塗り。sat＝影の色の鮮やかさ、dark＝影の暗さ、rim＝毛束の縁の光、gloss＝天使の輪の明るさ、line＝輪郭線の太さ（体を1とする） */
export const HAIR = { sat: 1.3, dark: 0.84, rim: 0.3, gloss: 0.6, line: 0.2 };

/**
 * 肌の塗り。top＝いちばん明るい所の上限（白飛びさせない）、soft＝日なたの中のゆるい陰り、
 * blush＝影との境目ににじむ赤み。white＝白いシャツなどの明るさの上限、
 * relief＝顔の立体感（鼻筋・目元・頬・くちびるの陰影）の強さ、
 * core＝丸みの高い所に乗る、ぼけた明るみ。veil＝面全体のやわらかい照り。どちらも肌の色の光で、白い筋にはしない、deep＝丸みの端に差す赤み、face＝顔のツヤ（体を1とする）、
 * base＝体の肌の下地に掛ける色。光がのる余地を残し、橙に寄るのを抑えて顔の色にそろえる。body＝体の肌の明るさの上限
 */
export const SKIN = {
  top: 0.97,
  soft: [1, 0.95, 0.94],
  blush: 0.25,
  tint: [1.02, 1.02, 1.04],
  white: 0.9,
  relief: 1,
  core: 0.1,
  veil: 0.1,
  deep: 0.7,
  face: 0.35,
  base: [0.88, 0.89, 0.97],
  body: 0.84,
};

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
  night: {
    bloom: 0.2,
    expo: 0.66,
    contrast: 1.24,
    sat: 0.86,
    low: [-0.008, -0.002, 0.022],
    high: [0.94, 0.98, 1.08],
    vignette: 0.55,
  },
  office: {
    bloom: 0.42,
    expo: 0.94,
    contrast: 1.16,
    sat: 1.02,
    low: [-0.006, 0.0, 0.02],
    high: [0.99, 1.0, 1.03],
    vignette: 0.36,
  },
  home: {
    bloom: 0.35,
    expo: 1.17,
    contrast: 1.04,
    sat: 0.98,
    low: [0.0, 0.0, 0.004],
    high: [1.0, 1.0, 1.0],
    vignette: 0.12,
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
/** 技の属性と、割れた床などの石（rock）。色と、当たったときに散るもの */
export type ElementKind = 'fire' | 'water' | 'bolt' | 'wind' | 'light' | 'dark' | 'rock';
/** 光をそのまま見せる属性か。ほかは、炎・霜・土煙などの実物で見せる */
export const lit = (el: { kind: ElementKind }) => el.kind === 'light' || el.kind === 'dark';
export interface Element {
  kind: ElementKind;
  /** 主の色と、芯の色 */ a: number;
  b: number;
}
/**
 * 技の光の色。画面の印（ELEMENTS）とは分け、実物の色に寄せる。
 * 炎は熱の色、氷は霜の白、雷は青白い放電、風は土を含んだ無色の空気。色で属性を塗り分けない
 */
export const REAL: Record<ElementKind, { a: number; b: number }> = {
  fire: { a: 0xff5f18, b: 0xffd9a0 },
  water: { a: 0xa6cade, b: 0xf6fbff },
  bolt: { a: 0x9fb6ff, b: 0xffffff },
  wind: { a: 0xc6c8c4, b: 0xffffff },
  rock: { a: 0xb8a284, b: 0xeadfce },
  dark: { a: 0x8a4cff, b: 0xe6d2ff },
  light: { a: 0xffe2ae, b: 0xffffff },
};
/** 風が巻き上げる、土ぼこりの色 */
export const GRIT = { a: 0xb9ab95, b: 0xe8e2d6 };
/** 割れた床の、暗い口と、欠けた縁の色 */
export const RUBBLE: Element = { kind: 'rock', a: 0x2a2622, b: 0x6a6258 };
/** 属性をのせない「攻撃」の光。鋼の白 */
export const PLAIN_LIGHT: Element = { kind: 'light', a: 0xb9c4d0, b: 0xffffff };
/** 属性「闇」「光」の色と、強敵がまとう紫の雷 */
export const DARK: Element = { kind: 'dark', a: 0x8a4cff, b: 0xe6d2ff };
export const HOLY: Element = { kind: 'light', a: 0xffd078, b: 0xffffff };
export const SHADOW: Element = { kind: 'bolt', a: 0x8a4cff, b: 0xe8d8ff };
/** 武器ごとの属性。拳は炎、双剣は風、刀は氷、拳銃は雷。魔導書は術ごとに全属性を使い分ける（moves.ts の element） */
export const ELEMENTS: Record<StyleId, Element> = {
  fists: { kind: 'fire', a: 0xff5a14, b: 0xffd060 },
  rulers: { kind: 'wind', a: 0x24d890, b: 0xe0ffd0 },
  harisen: { kind: 'water', a: 0x5cb8f0, b: 0xf0fbff },
  stapler: { kind: 'bolt', a: 0xffdc28, b: 0xfffbe0 },
  psy: { kind: 'dark', a: 0x8a5cff, b: 0xf0e0ff },
};
