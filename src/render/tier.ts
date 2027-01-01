export type Level = 'full' | 'mid' | 'lite' | 'off';
/** 材質の書き方を軽くするか。材質を作るときに読む */
export const TIER = { low: false };
/** 主人公と話し相手だけは、最高画質ならいつも面を細かくする */
export const NEAR = { on: false };
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** 種類ごとの画質。1 低、2 中、3 高。選んだまま動かさない */
export type Grade3 = 1 | 2 | 3;
export interface Parts {
  /** 人物（画面そのものの細かさと、陰・輪郭の仕上げ） */ human: Grade3;
  /** 技の光と粒 */ art: Grade3;
  /** 地面 */ field: Grade3;
  /** 建物・木・通行人・車 */ town: Grade3;
}
export type PartKey = keyof Parts;
export const PARTS: Record<PartKey, string> = { human: '人', art: '技', field: 'フィールド', town: '建物' };
export const GRADE3: Record<Grade3, string> = { 1: '低', 2: '中', 3: '高' };
/** 始めの設定。人物と技をきれいに、地面と建物を軽く */
export const FIRST_PARTS: Parts = { human: 3, art: 3, field: 1, town: 1 };
/** 部屋の中では家具が目の前に来るので、背景をこれより粗くしない */
export const ROOM_BACK = 0.65;
/** 人物の段ごとの、画面の細かさと仕上げ */
export const HUMAN: Record<Grade3, { level: Level; ratio: number }> = {
  1: { level: 'lite', ratio: 1.1 },
  2: { level: 'mid', ratio: 1.4 },
  3: { level: 'full', ratio: 1.75 },
};
/** 勝利の止め絵の細かさ。顔と服が大きく写り、敵も技も無いので上げられる。上げすぎると、端末の記憶が足りずに落ちる */
export const STILL_RATIO: Record<Grade3, number> = { 1: 1.4, 2: 2, 3: 2.5 };
/** 技の粒の量 */
export const ART: Record<Grade3, number> = { 1: 0.4, 2: 0.7, 3: 1 };
/** 背景の、画面に対する細かさ。人物より粗く描いて重ねる */
export const BACK: Record<Grade3, number> = { 1: 0.42, 2: 0.65, 3: 1 };
/** 地面だけを描くときの層 */
export const FIELD = 7;
/** 輪郭のぼやけた技の光（炎・煙・閃光・光の柱など）の層。粗い絵に1回だけ描いて、画面へ重ねる */
export const GLOW = 9;
/** その粗い絵の、画面に対する細かさ。重なるほど効くので、技の光を盛っても重くなりにくい */
export const MIST = 0.42;
