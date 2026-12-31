/** 画質の段階。auto は、まず最高の画質で始め、続けて重いときだけ下げる */
export type Quality = 'auto' | 'high' | 'smooth';
export type Level = 'full' | 'mid' | 'lite' | 'off';
/** 材質の書き方を軽くするか。材質を作るときに読む */
export const TIER = { low: false };
/** 戦いの最高段。人物の面を細かくし、影を3072画素にする */
export const FINE = { on: false };
/** 主人公と話し相手だけは、最高画質ならいつも面を細かくする */
export const NEAR = { on: false };
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const PLANS: Record<'high' | 'phone' | 'smooth', { level: Level; ratio: number; low: boolean }> = {
  high: { level: 'full', ratio: 2, low: false },
  phone: { level: 'full', ratio: 2, low: false },
  smooth: { level: 'lite', ratio: 1.1, low: true },
};
export const planOf = (q: Quality) => PLANS[q === 'auto' ? (isTouch() ? 'phone' : 'high') : q];

/** 種類ごとの画質。0 自動、1 低、2 中、3 高 */
export type Grade3 = 0 | 1 | 2 | 3;
export interface Parts {
  /** 人物（画面そのものの細かさと、陰・輪郭の仕上げ） */ human: Grade3;
  /** 技の光と粒 */ art: Grade3;
  /** 地面 */ field: Grade3;
  /** 建物・木・通行人・車 */ town: Grade3;
}
export type PartKey = keyof Parts;
export const PARTS: Record<PartKey, string> = { human: '人', art: '技', field: 'フィールド', town: '建物' };
export const GRADE3 = ['自動', '低', '中', '高'];
export const AUTO_PARTS: Parts = { human: 0, art: 0, field: 0, town: 0 };
/** 始めの設定。人物と技をきれいに、地面と建物を軽く */
export const FIRST_PARTS: Parts = { human: 3, art: 3, field: 1, town: 1 };
/** 部屋の中では家具が目の前に来るので、背景をこれより粗くしない */
export const ROOM_BACK = 0.65;
/** 人物の段ごとの、画面の細かさと仕上げ（0番は使わない） */
export const HUMAN: { level: Level; ratio: number }[] = [
  { level: 'full', ratio: 2 },
  { level: 'lite', ratio: 1.25 },
  { level: 'mid', ratio: 1.75 },
  { level: 'full', ratio: 2.5 },
];
/** 技の粒の量 */
export const ART = [1, 0.4, 0.7, 1];
/** 背景の、画面に対する細かさ。人物より粗く描いて重ねる */
export const BACK = [0, 0.42, 0.65, 1];
/** 自動のときの、背景の細かさ */
export const AUTO_BACK: Record<Level, number> = { full: 0.62, mid: 0.6, lite: 0.6, off: 1 };
/** 地面だけを描くときの層 */
export const FIELD = 7;

export interface Rung {
  level: Level;
  ratio: number;
}
const DEEP: Level[] = ['full', 'mid', 'lite', 'off'],
  RUNGS: Rung[] = [
    { level: 'full', ratio: 2 },
    { level: 'full', ratio: 1.6 },
    { level: 'mid', ratio: 1.5 },
    { level: 'mid', ratio: 1.25 },
    { level: 'lite', ratio: 1.1 },
    { level: 'lite', ratio: 1 },
    { level: 'lite', ratio: 0.75 },
  ];
/** top から下りていく段。見た目の差が小さい順に、細かさ → 光と影 と軽くする */
export const ladder = (top: Rung): Rung[] => [
  top,
  ...RUNGS.filter(
    (r) =>
      DEEP.indexOf(r.level) >= DEEP.indexOf(top.level) &&
      r.ratio <= top.ratio &&
      (r.level !== top.level || r.ratio < top.ratio),
  ),
];
