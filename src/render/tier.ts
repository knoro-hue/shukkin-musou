/** 画質の段階。auto は、指で操作する端末なら軽め、それ以外は最高 */
export type Quality = 'auto' | 'high' | 'smooth';
export type Level = 'full' | 'mid' | 'lite' | 'off';
/** 材質の書き方を軽くするか。材質を作るときに読む */
export const TIER = { low: false };
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const PLANS: Record<'high' | 'phone' | 'smooth', { level: Level; ratio: number; low: boolean }> = {
  high: { level: 'full', ratio: 2, low: false },
  phone: { level: 'mid', ratio: 1.5, low: true },
  smooth: { level: 'lite', ratio: 1.1, low: true },
};
export const planOf = (q: Quality) => PLANS[q === 'auto' ? (isTouch() ? 'phone' : 'high') : q];
