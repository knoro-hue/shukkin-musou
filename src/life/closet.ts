import { OUTFITS, OUTFIT_IDS, type OutfitId } from '../config/heroes';
import { freshCloset, garment, isWear, RETIRED, SUIT_PRICE, WEAR_IDS, type WearId } from '../config/wear';
import type { Life } from './life';

export type AnyWear = OutfitId | WearId;
const isSet = (id: AnyWear): id is OutfitId => id in OUTFITS;
export const priceOf = (id: AnyWear) => (isSet(id) ? SUIT_PRICE[id] : garment(id).price);
export const nameOf = (id: AnyWear) => (isSet(id) ? OUTFITS[id].name : garment(id).name);
export const owns = (l: Life, id: AnyWear) => (isSet(id) ? l.closet.sets.includes(id) : l.closet.items.includes(id));
export const isOn = (l: Life, id: AnyWear) => (isSet(id) ? l.outfit === id : l.closet.on[garment(id).part] === id);

/** 着る。部位の服をもう一度選ぶと脱ぐ */
export function putOn(l: Life, id: AnyWear, force = false): string {
  if (!force && !owns(l, id)) return 'まだ持っていない';
  if (isSet(id)) l.outfit = id;
  else {
    const p = garment(id).part;
    if (l.closet.on[p] === id) delete l.closet.on[p];
    else l.closet.on[p] = id;
  }
  return '';
}
/** 部位の服をすべて脱いで、一式だけに戻す */
export const strip = (l: Life) => {
  l.closet.on = {};
};
/** 買う。できたら空文字 */
export function buyWear(l: Life, id: AnyWear): string {
  if (owns(l, id)) return 'もう持っている';
  const p = priceOf(id);
  if (l.money < p) return 'お金が足りない';
  l.money -= p;
  if (isSet(id)) l.closet.sets.push(id);
  else l.closet.items.push(id);
  return '';
}
/** 全部の服を持たせる（強くてニューゲーム・木人道場） */
export const fillCloset = (l: Life) => {
  l.closet.sets = [...OUTFIT_IDS];
  l.closet.items = [...WEAR_IDS];
};
/** 古い保存を直す。衣装棚が無かった頃は、着ていた一式だけを持ち物にする */
export function reviveCloset(l: Life) {
  const c = l.closet as Life['closet'] | undefined,
    base = freshCloset(l.outfit);
  if (c && !l.plus) for (const id of new Set<string>(c.items ?? [])) l.money += RETIRED[id] ?? 0;
  l.closet = c
    ? {
        sets: [...new Set([...base.sets, ...(c.sets ?? [])])].filter((id) => id in OUTFITS),
        items: [...new Set(c.items ?? [])].filter(isWear),
        on: {},
      }
    : base;
  // 分類が変わった服（首飾りなど）も、いまの部位へ移して着たままにする
  if (c && l.plus) fillCloset(l);
  for (const id of Object.values(c?.on ?? {}))
    if (isWear(id) && l.closet.items.includes(id)) l.closet.on[garment(id).part] = id;
}
