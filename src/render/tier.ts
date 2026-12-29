/** 画質の段階。auto は、まず最高の画質で始め、続けて重いときだけ下げる */
export type Quality = 'auto' | 'high' | 'smooth';
export type Level = 'full' | 'mid' | 'lite' | 'off';
/** 材質の書き方を軽くするか。材質を作るときに読む */
export const TIER = { low: false };
/** 戦いの最高段。人物の面を細かくし、影を4096画素にする */
export const FINE = { on: false };
/** 主人公と話し相手だけは、最高画質ならいつも面を細かくする */
export const NEAR = { on: false };
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const PLANS: Record<'high' | 'phone' | 'smooth', { level: Level; ratio: number; low: boolean }> = {
  high: { level: 'full', ratio: 2, low: false },
  phone: { level: 'full', ratio: 2, low: false },
  smooth: { level: 'lite', ratio: 1.1, low: true },
};
export const planOf = (q: Quality) => PLANS[q === 'auto' ? (isTouch() ? 'phone' : 'high') : q];
