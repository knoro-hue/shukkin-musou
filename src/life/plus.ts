import { KINDS, LR_MAX, NODE_IDS, SHARD_IDS } from '../config/arms';
import { CAT, CAT_IDS } from '../config/cats';
import { BAG_MAX, ITEM_IDS } from '../config/items';
import { ORB_IDS, ORBS, SOCKET } from '../config/orbs';
import { PLUS } from '../config/plus';
import { SHOP } from '../config/grow';
import type { GearId } from '../config/weapons';
import { armState } from './arms';
import { fillCloset } from './closet';
import { freshCat } from './cats';
import type { Life } from './life';

/** 強くてニューゲームの持ち物にする。武器は全系統・全種類、魔晶石は全種が最高のレベル */
export function empower(l: Life): Life {
  l.plus = true;
  l.lv = PLUS.lv;
  l.owned = [...new Set<GearId>([...l.owned, ...SHOP.map((q) => q.id)])];
  for (const g of l.owned) {
    const s = armState(l, g);
    s.rank = PLUS.rank;
    s.kinds = KINDS[g].map((_, i) => i);
  }
  for (const k of Object.keys(l.skill) as (keyof Life['skill'])[]) l.skill[k] = PLUS.skill;
  for (const id of CAT_IDS) l.cats[id] = { ...freshCat(id), lv: Math.min(CAT.max, PLUS.cat), bond: 100 };
  // 始めからはめてある2つは残し、足りない分を足す
  let uid = Math.max(0, ...l.orbs.map((o) => o.uid));
  for (const id of ORB_IDS)
    while (l.orbs.filter((o) => o.id === id).length < (ORBS[id].dark ? PLUS.dark : PLUS.orbs))
      l.orbs.push({ uid: ++uid, id, xp: 0 });
  for (const o of l.orbs) o.xp = SOCKET.xp[2];
  fillCloset(l);
  refill(l);
  l.start.money = l.money;
  return l;
}
/** 使った分を元に戻す。ふつうの始め方では何もしない */
export function refill(l: Life) {
  if (!l.plus) return;
  l.money = Math.max(l.money, PLUS.money);
  l.gems = Math.max(l.gems, PLUS.gems);
  for (const id of SHARD_IDS) l.shards[id] = Math.max(l.shards[id] ?? 0, PLUS.shards);
  for (const id of ITEM_IDS) l.bag[id] = BAG_MAX;
  l.debt = 0;
  // 一晩に1つ・1日1回の決まりも無い
  l.trained = false;
  l.fed = l.patted = l.gym = 0;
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
