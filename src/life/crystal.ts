import {
  CORE,
  DARK_SHARDS,
  NO_TRAITS,
  NODE,
  NODES,
  START,
  TRAIT_IDS,
  TRAIT_MAX,
  WEB,
  type AbilityId,
  type BoonId,
  type Node,
  type Traits,
} from '../config/crystal';
import { OLD_LEN, OLD_LEVEL, OLD_RIM, OLD_ORBS, OLD_PATHS, oldPrice } from '../config/oldboard';
import { lacking, pay, repay } from './arms';
import { chaptersOf } from '../story/saga';
import type { Life } from './life';

export const isLit = (l: Life, id: string) => id === CORE || l.web.includes(id);
/** いま開いている輪の数。メインストーリーを1章終えるごとに1つ増える。強くてニューゲームでは、始めから全部 */
export const ringsOf = (l: Life) => (l.plus ? WEB.rings : Math.min(WEB.rings, 1 + chaptersOf(l)));
/** 同じ放射線の、1つ内側の結晶 */
const innerOf = (q: Node) => (q.ring === 1 ? CORE : INNER.get(q.id)!);
const INNER = new Map(
  NODES.flatMap((q) => {
    const o = NODES.find((n) => n.spoke === q.spoke && n.ring === q.ring - 1);
    return o ? [[q.id, o.id] as const] : [];
  }),
);
/** 1つ内側が灯っていて、輪も開いている。次に灯せる所か */
export const isNext = (l: Life, q: Node) => !isLit(l, q.id) && q.ring <= ringsOf(l) && isLit(l, innerOf(q));
/** 灯せない理由。灯せるなら空文字 */
export function blockOf(l: Life, q: Node): string {
  if (isLit(l, q.id)) return 'もう灯っている';
  if (q.ring > ringsOf(l)) return `メインストーリー第${q.ring - 1}章を終えると開く`;
  if (!isLit(l, innerOf(q))) return '1つ内側の結晶が先';
  const no = lacking(l, q.price);
  return no ? `${no}が足りない` : '';
}
/** 1つ灯す */
export function light(l: Life, q: Node): string {
  const no = blockOf(l, q);
  if (no) return no;
  pay(l, q.price);
  l.web.push(q.id);
  return '';
}
/** 鍛錬と、灯した結晶の効き目の合計。plus は、これから灯したつもりの分 */
export function traitsOf(l: Life, plus: Node[] = []): Traits {
  const out = { ...NO_TRAITS, ...l.body };
  for (const q of [...l.web.map((id) => NODE.get(id)!), ...plus]) for (const k of TRAIT_IDS) out[k] += q.gifts[k] ?? 0;
  for (const k of TRAIT_IDS) out[k] = Math.min(out[k], TRAIT_MAX[k] ?? Infinity);
  return out;
}
/** 身につけた能力 */
export const abilitiesOf = (l: Life, plus: Node[] = []): Set<AbilityId> =>
  new Set([...l.web.map((id) => NODE.get(id)!), ...plus].flatMap((q) => (q.ability ? [q.ability] : [])));
/** 身につけた、おまけの力 */
export const boonsOf = (l: Life, plus: Node[] = []): BoonId[] =>
  [...l.web.map((id) => NODE.get(id)!), ...plus].flatMap((q) => (q.boon ? [q.boon] : []));
/** 全部を灯す（強くてニューゲーム・木人道場） */
export const fillBoard = (l: Life) => {
  l.web = NODES.map((q) => q.id);
  l.coached = 2;
};
/** 闇商人からカケラを買う */
export function buyShard(l: Life, i: number): string {
  const [id, n, price] = DARK_SHARDS[i];
  if (l.money < price) return 'お金が足りない';
  l.money -= price;
  l.shards[id] = (l.shards[id] ?? 0) + n;
  return '';
}
/** 前の結晶盤（道ごとの数と枝）や、レベル、魔晶石があった頃の保存 */
interface Old {
  web?: unknown;
  board?: Record<string, { n?: number; side?: number[] } | undefined>;
  orbs?: { id: string }[];
  lv?: number;
  plus?: boolean;
}
/** 古い保存を直す。前の盤に使った分と、レベルの分は、お金とカケラで全部返す */
export function reviveBoard(l: Life, old: Old) {
  const was = l.money;
  if (Array.isArray(old.orbs) && !old.board && !old.plus)
    for (const o of old.orbs) l.money += (o && OLD_ORBS[o.id]) || 0;
  for (const s of Object.values(l.arms)) delete (s as { slots?: unknown }).slots;
  // 短い間だけ盤の外側にあった能力。灯していた分を返す
  if (Array.isArray(old.web))
    for (const id of new Set(old.web)) if (/^[a-z]+-[PQ]$/.test(String(id))) repay(l, OLD_RIM);
  if (Array.isArray(old.web)) l.web = [...new Set(old.web as string[])].filter((id) => NODE.has(id));
  else {
    l.web = [...START];
    if (old.plus) fillBoard(l);
    else {
      for (const [id, shard] of Object.entries(OLD_PATHS)) {
        const q = old.board?.[id];
        if (!q) continue;
        const n = Math.min(OLD_LEN, Math.floor(Number(q.n)) || 0);
        for (let i = 0; i < n; i++) repay(l, oldPrice(shard, i, false));
        for (const i of new Set(q.side ?? [])) if (i >= 0 && i < n) repay(l, oldPrice(shard, i, true));
      }
      for (let i = 1; i < Math.min(99, Number(old.lv) || 1); i++) repay(l, OLD_LEVEL);
      if (old.board) l.rebuilt = true;
    }
  }
  // 返した分を、その日の稼ぎに数えない
  l.start = { ...l.start, money: l.start.money + l.money - was };
  for (const k of ['orbs', 'board', 'lv', 'exp', 'mute']) delete (l as unknown as Record<string, unknown>)[k];
}
