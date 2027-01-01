/** 髪型。はじめの画面では自由に選べ、街では美容院で切り替える */
export interface HairDef {
  name: string;
  note: string;
  /** 美容院の代金 */ price: number;
  /**
   * 毛先の高さ（素材の座標、m）。あごが 1.30、肩が 1.20 あたり。none は元の長さのまま。
   * back は後ろ、nape はえり足、side は顔の横。curl は毛先を内へ巻く割合
   */
  tips: { back: number; nape: number; side: number; curl: number } | null;
}
export const HAIRS = {
  long: { name: 'ロング', note: '腰まで届く、元の長さ', price: 3_000, tips: null },
  semi: {
    name: 'セミロング',
    note: '胸の高さでそろえる',
    price: 4_000,
    tips: { back: 1.11, nape: 1.1, side: 1.17, curl: 0.12 },
  },
  bob: {
    name: 'ボブ',
    note: 'あごの下で切りそろえる',
    price: 5_000,
    tips: { back: 1.265, nape: 1.255, side: 1.27, curl: 0.34 },
  },
  short: {
    name: 'ショート',
    note: '首すじを見せる短髪',
    price: 6_000,
    tips: { back: 1.315, nape: 1.285, side: 1.325, curl: 0.42 },
  },
  wolf: {
    name: 'ウルフ',
    note: '上は短く、えり足だけ長く残す',
    price: 6_500,
    tips: { back: 1.3, nape: 1.15, side: 1.29, curl: 0.3 },
  },
} satisfies Record<string, HairDef>;
export type HairId = keyof typeof HAIRS;
export const HAIR_IDS = Object.keys(HAIRS) as HairId[];
export const isHair = (id: unknown): id is HairId => typeof id === 'string' && id in HAIRS;
