import { GEAR_IDS, LR_MAX, NODE_IDS, SHARD_IDS } from '../config/arms';
import { PATH_IDS } from '../config/crystal';
import { CAT, CAT_IDS } from '../config/cats';
import { BAG_MAX, ITEM_IDS } from '../config/items';
import { PLUS } from '../config/plus';
import type { GearId } from '../config/weapons';
import { fillNew } from './alchemy';
import { armState, slotsOf } from './arms';
import { fillBoard } from './crystal';
import { fillCloset } from './closet';
import { freshCat } from './cats';
import type { Life } from './life';

/** 強くてニューゲームの持ち物にする。武器は枠に能力が全て付き、結晶盤は全部灯っている */
export function empower(l: Life): Life {
  l.plus = l.taught = true;
  for (const id of CAT_IDS) l.cats[id] = { ...freshCat(id), lv: Math.min(CAT.max, PLUS.cat), bond: 100 };
  for (const g of GEAR_IDS) {
    const s = armState(l, g);
    s.rank = PLUS.rank;
    while (s.fx.length < slotsOf(s)) fillNew(l, g);
  }
  for (const k of PATH_IDS) l.body[k] = PLUS.body;
  fillBoard(l);
  fillCloset(l);
  refill(l);
  l.start.money = l.money;
  return l;
}
/** 使った分を元に戻す。ふつうの始め方では何もしない */
export function refill(l: Life) {
  if (!l.plus) return;
  l.money = PLUS.money;
  for (const id of SHARD_IDS) l.shards[id] = Math.max(l.shards[id] ?? 0, PLUS.shards);
  for (const id of ITEM_IDS) l.bag[id] = BAG_MAX;
  l.debt = 0;
  // 鍛錬・シャワー・料理・猫の世話の回数と疲労度は、ふつうの始め方と同じ。ここで戻すと、済ませた回数が元に戻って見える
}
/** その武器を一気に最高（LRの上限）まで鍛える。top で止めるレベルを選べる。できたら空文字 */
export function perfect(l: Life, g: GearId, top = LR_MAX): string {
  const s = armState(l, g);
  if (!l.plus) return '強くてニューゲームだけ';
  if (s.rank >= top && s.nodes.length === NODE_IDS.length) return 'もう極めてある';
  s.rank = top;
  s.nodes = [...NODE_IDS];
  while (s.fx.length < slotsOf(s)) fillNew(l, g);
  return '';
}
