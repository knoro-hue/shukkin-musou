import { relax } from './fatigue';
import { BAG_MAX, ITEM_IDS, ITEMS, STARTER_BAG, SWAPPED, type ItemId } from '../config/items';
import { effect } from '../config/debuffs';
import type { Life } from './life';

export type Bag = Partial<Record<ItemId, number>>;
/** 買う。できたら空文字 */
export function buyItem(l: Life, id: ItemId): string {
  if (l.money < ITEMS[id].price) return 'お金が足りない';
  if ((l.bag[id] ?? 0) >= BAG_MAX) return 'これ以上は持てない';
  l.money -= ITEMS[id].price;
  l.bag[id] = (l.bag[id] ?? 0) + 1;
  return '';
}
/** もらう。持てる上限で止まる */
export const addItem = (l: Life, id: ItemId, n: number) => {
  l.bag[id] = Math.min(BAG_MAX, (l.bag[id] ?? 0) + n);
};
/** 1つ使う。食べ物は疲れも取れる。持っていなければ false */
export function spendItem(l: Life, id: ItemId): boolean {
  if (!l.bag[id]) return false;
  if (!l.plus) l.bag[id]!--;
  relax(l, ITEMS[id].ease ?? 0);
  return true;
}
/** 持っている道具。並びはいつも同じ */
export const held = (l: Life) => ITEM_IDS.filter((id) => l.bag[id]).map((id) => ({ id, n: l.bag[id]! }));
export const itemNote = (id: ItemId) =>
  [
    ITEMS[id].heal && (ITEMS[id].heal >= 1 ? '体力が全て戻る' : `体力${Math.round(ITEMS[id].heal * 100)}%`),
    ITEMS[id].fury && `リミット+${ITEMS[id].fury}`,
    ITEMS[id].ease && `疲労-${ITEMS[id].ease}`,
    ITEMS[id].cool && `全部の技の待ちを${ITEMS[id].cool}ターン縮める`,
    ITEMS[id].self && effect(ITEMS[id].self).note.replace('自分：', ''),
    ITEMS[id].foes && `敵全員：${effect(ITEMS[id].foes).note}`,
  ]
    .filter(Boolean)
    .join('　');
/** 古い保存に道具が無ければ配り、壊れた値を直す */
export function reviveBag(l: Life) {
  const old = l.bag && ({ ...l.bag } as Record<string, number>);
  if (old)
    for (const [was, id] of Object.entries(SWAPPED))
      if (Number(old[was]) > 0) old[id] = (Number(old[id]) || 0) + Number(old[was]);
  l.bag = {};
  for (const id of ITEM_IDS) {
    const n = Math.floor(Number((old ?? (STARTER_BAG as Record<string, number>))[id]) || 0);
    if (n > 0) l.bag[id] = Math.min(BAG_MAX, n);
  }
}
