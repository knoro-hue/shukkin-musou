import { OUTFITS, type OutfitId } from '../config/heroes';
import { freshCloset, garment, isWear, RETIRED, SUIT_PRICE, WARDROBE, WEAR_IDS, type WearId } from '../config/wear';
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
  if (!WARDROBE) return;
  l.closet.sets = ['suit'];
  l.closet.items = [...WEAR_IDS];
};
/** 古い保存を直す。売るのをやめた服と一式は買値を返し、一式の人は、はじめのスーツへ着替える */
export function reviveCloset(l: Life) {
  const c = l.closet as Life['closet'] | undefined;
  if (!WARDROBE) {
    // 着せ替えを止めている間は、買ってあった服を買値で引き取る
    if (c && !l.plus) {
      // はじめから持っている物は、買っていないので返さない
      const free: string[] = freshCloset().items;
      for (const id of new Set<string>(c.items ?? []))
        if (!free.includes(id)) l.money += isWear(id) ? garment(id).price : (RETIRED[id] ?? 0);
      for (const id of new Set(c.sets ?? [])) l.money += SUIT_PRICE[id] ?? 0;
    }
    l.outfit = 'suit';
    l.closet = { ...freshCloset(), on: {}, items: [] };
    return;
  }
  if (c && !l.plus) {
    for (const id of new Set<string>(c.items ?? [])) l.money += RETIRED[id] ?? 0;
    for (const id of new Set(c.sets ?? [])) l.money += SUIT_PRICE[id] ?? 0;
  }
  l.outfit = 'suit';
  l.closet = { ...freshCloset(), on: {}, items: [...new Set(c?.items ?? [])].filter(isWear) };
  // 分類が変わった服（首飾りなど）も、いまの部位へ移して着たままにする
  if (c && l.plus) fillCloset(l);
  for (const id of Object.values(c?.on ?? {}))
    if (isWear(id) && l.closet.items.includes(id)) l.closet.on[garment(id).part] = id;
}
