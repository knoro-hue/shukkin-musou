import { SHARD_IDS, type Price, type ShardId } from '../config/arms';
import {
  ABILITIES,
  CORE,
  DARK_SHARDS,
  NO_TRAITS,
  NODE,
  NODES,
  START,
  TRAIT_IDS,
  TRAIT_MAX,
  type AbilityId,
  type Node,
  type Traits,
} from '../config/crystal';
import { OLD_LEN, OLD_LEVEL, OLD_ORBS, OLD_PATHS, oldPrice } from '../config/oldboard';
import { lacking, pay, repay } from './arms';
import type { Life } from './life';

export const isLit = (l: Life, id: string) => id === CORE || l.web.includes(id);
/** 灯した結晶の隣で、すぐに灯せる所か */
export const isNext = (l: Life, q: Node) => !isLit(l, q.id) && q.links.some((id) => isLit(l, id));
/** そこまで灯すのに通る結晶。いちばん安い道を、手前から順に */
export function routeTo(l: Life, goal: Node): Node[] {
  if (isLit(l, goal.id)) return [];
  const cost = new Map<string, number>([[goal.id, goal.price.money!]]),
    next = new Map<string, string>(),
    open = new Set([goal.id]);
  while (open.size) {
    const id = [...open].reduce((a, b) => (cost.get(b)! < cost.get(a)! ? b : a)),
      q = NODE.get(id)!;
    open.delete(id);
    if (isNext(l, q)) {
      const out: Node[] = [];
      for (let k: string | undefined = id; k; k = next.get(k)) out.push(NODE.get(k)!);
      return out;
    }
    for (const k of q.links) {
      const o = NODE.get(k);
      if (!o) continue;
      const c = cost.get(id)! + o.price.money!;
      if (c >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, c);
      next.set(k, id);
      open.add(k);
    }
  }
  return [];
}
/** まとめた値段 */
export function sumOf(L: Node[]): Price {
  const out: Price = {};
  for (const k of ['money', ...SHARD_IDS] as ('money' | ShardId)[]) {
    const n = L.reduce((v, q) => v + (q.price[k] ?? 0), 0);
    if (n) out[k] = n;
  }
  return out;
}
/** 灯せない理由。灯せるなら空文字 */
export function blockOf(l: Life, q: Node): string {
  if (isLit(l, q.id)) return 'もう灯っている';
  const no = lacking(l, sumOf(routeTo(l, q)));
  return no ? `${no}が足りない` : '';
}
/** そこまでの道を、まとめて灯す */
export function light(l: Life, q: Node): string {
  const no = blockOf(l, q);
  if (no) return no;
  const L = routeTo(l, q);
  pay(l, sumOf(L));
  l.web.push(...L.map((o) => o.id));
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
  new Set(
    [...l.web.map((id) => NODE.get(id)!), ...plus].flatMap((q) =>
      q.ability && !l.mute.includes(q.ability) ? [q.ability] : [],
    ),
  );
/** 身につけた能力を、外す・付け直す */
export function toggle(l: Life, id: AbilityId) {
  l.mute = l.mute.includes(id) ? l.mute.filter((k) => k !== id) : [...l.mute, id];
}
/** 全部を灯す（強くてニューゲーム・木人道場） */
export const fillBoard = (l: Life) => {
  l.web = NODES.map((q) => q.id);
  // 代償のある能力は、外した所から始める
  l.mute = ['stoic'];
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
  mute?: AbilityId[];
  board?: Record<string, { n?: number; side?: number[] } | undefined>;
  orbs?: { id: string }[];
  lv?: number;
  plus?: boolean;
}
/** 古い保存を直す。前の盤に使った分と、レベルの分は、お金とカケラで全部返す */
export function reviveBoard(l: Life, old: Old) {
  const was = l.money;
  l.mute = Array.isArray(old.mute) ? old.mute.filter((k) => k in ABILITIES) : [];
  if (Array.isArray(old.orbs) && !old.board && !old.plus)
    for (const o of old.orbs) l.money += (o && OLD_ORBS[o.id]) || 0;
  for (const s of Object.values(l.arms)) delete (s as { slots?: unknown }).slots;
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
  for (const k of ['orbs', 'board', 'lv', 'exp']) delete (l as unknown as Record<string, unknown>)[k];
}
