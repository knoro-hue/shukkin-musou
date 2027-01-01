import { HAIRS, type HairId } from '../config/hairs';
import type { Life } from './life';

/** 美容院の代金を払う。できたら空文字 */
export function payHair(l: Life, id: HairId): string {
  const { price } = HAIRS[id];
  if (l.money < price) return 'お金が足りない';
  l.money -= price;
  return '';
}
