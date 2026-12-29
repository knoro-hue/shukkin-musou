/** 髪の色。hex が空なら元の色のまま */
export const DYES = {
  none: { name: '元の色', hex: '' },
  pink: { name: 'ピンク', hex: '#f2a0b6' },
  rose: { name: '赤', hex: '#b8303c' },
  orange: { name: 'オレンジ', hex: '#e08a4a' },
  gold: { name: '金', hex: '#f0d27a' },
  brown: { name: '茶', hex: '#8a5a40' },
  black: { name: '黒', hex: '#2c2c38' },
  silver: { name: '銀', hex: '#dfe3ec' },
  sky: { name: '水色', hex: '#93cfe8' },
  blue: { name: '青', hex: '#3f5fb4' },
  green: { name: '緑', hex: '#6fb58a' },
  violet: { name: '紫', hex: '#8e6cc0' },
} as const;
export type DyeId = keyof typeof DYES;
export const DYE_IDS = Object.keys(DYES) as DyeId[];
/** 見た目の組み合わせ。hair はモデルから借りる髪（空なら、顔に付いてきた髪か主人公の髪型）、own は服もモデルのもの */
export interface Parts {
  hair: string;
  own: boolean;
  dye: DyeId;
}
export const PLAIN_PARTS: Parts = { hair: '', own: false, dye: 'none' };
