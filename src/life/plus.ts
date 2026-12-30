import { FORGE } from '../config/affix';
import { KINDS, LR_MAX, NODE_IDS, SHARD_IDS } from '../config/arms';
import { PATH_IDS } from '../config/crystal';
import { CAT, CAT_IDS } from '../config/cats';
import { BAG_MAX, ITEM_IDS } from '../config/items';
import { PLUS } from '../config/plus';
import type { GearId } from '../config/weapons';
import { rollFx } from './affix';
import { armState } from './arms';
import { fillBoard } from './crystal';
import { fillCloset } from './closet';
import { freshCat } from './cats';
import type { Life } from './life';

/** 強くてニューゲームの持ち物にする。武器は全系統・全種類、結晶盤は全部灯っている */
export function empower(l: Life): Life {
  l.plus = true;
  l.craft = FORGE.need * FORGE.max ** 2;
  l.lv = PLUS.lv;
  l.owned = [...new Set<GearId>([...l.owned, ...(Object.keys(KINDS) as GearId[])])];
  for (const g of l.owned) {
    const s = armState(l, g);
    s.rank = PLUS.rank;
    s.bag = KINDS[g].map((_, kind) => ({ uid: kind + 1, kind, fx: rollFx(l, 5) }));
    s.use = 1;
  }
  for (const k of PATH_IDS) l.body[k] = PLUS.body;
  for (const id of CAT_IDS) l.cats[id] = { ...freshCat(id), lv: Math.min(CAT.max, PLUS.cat), bond: 100 };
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
  l.gems = Math.max(l.gems, PLUS.gems);
  for (const id of SHARD_IDS) l.shards[id] = Math.max(l.shards[id] ?? 0, PLUS.shards);
  for (const id of ITEM_IDS) l.bag[id] = BAG_MAX;
  l.debt = 0;
  // 一晩に1つ・1日1回の決まりも無い
  l.acts = l.tired = 0;
  l.fed = l.patted = l.brushed = l.washed = l.ate = 0;
}
/** その武器を一気に最高（LRの上限）まで鍛える。top で止めるランクを選べる。できたら空文字 */
export function perfect(l: Life, g: GearId, top = LR_MAX): string {
  const s = armState(l, g);
  if (!l.plus) return '強くてニューゲームだけ';
  if (s.rank >= top && s.nodes.length === NODE_IDS.length) return 'もう極めてある';
  s.rank = top;
  s.nodes = [...NODE_IDS];
  return '';
}
