import {
  DARK_SHARDS,
  NO_TRAITS,
  NODES_OF,
  OLD_ORBS,
  OLD_PATHS,
  PATH_IDS,
  PATH_LEN,
  RING_LV,
  START,
  TRAIT_IDS,
  TRAIT_MAX,
  type Node,
  type PathId,
  type Traits,
} from '../config/crystal';
import { lacking, pay, repay } from './arms';
import type { Life } from './life';

/** 道ごとに、手前から灯した数と、灯した枝（つながる結晶の番号） */
export type Board = Partial<Record<PathId, { n: number; side: number[] }>>;
export const freshBoard = (): Board =>
  Object.fromEntries(Object.entries(START).map(([id, n]) => [id, { n, side: [] }]));
const at = (l: Life, p: PathId) => l.board[p] ?? { n: 0, side: [] };
export const litCount = (l: Life, p: PathId) => at(l, p).n;
export const isLit = (l: Life, p: PathId, q: Node) => (q.side ? at(l, p).side.includes(q.at) : q.at < at(l, p).n);
/** 灯せる順番が来ているか。枝は、つながる結晶が灯っていればよい */
export const isNext = (l: Life, p: PathId, q: Node) =>
  !isLit(l, p, q) && (q.side ? q.at < at(l, p).n : q.at === at(l, p).n);
/** 道の、次に灯す結晶。全部灯していれば null */
export const nextOf = (l: Life, p: PathId) => NODES_OF[p].find((q) => !q.side && q.at === at(l, p).n) ?? null;
/** 灯せない理由。灯せるなら空文字 */
export function blockOf(l: Life, p: PathId, q: Node): string {
  if (isLit(l, p, q)) return 'もう灯っている';
  if (!isNext(l, p, q)) return '手前の結晶から順に灯す';
  if (l.lv < RING_LV[q.ring]) return `主人公のレベル${RING_LV[q.ring]}で開く`;
  const no = lacking(l, q.price);
  return no ? `${no}が足りない` : '';
}
export function light(l: Life, p: PathId, q: Node): string {
  const no = blockOf(l, p, q);
  if (no) return no;
  pay(l, q.price);
  const s = (l.board[p] ??= { n: 0, side: [] });
  if (q.side) s.side.push(q.at);
  else s.n++;
  return '';
}
/** どれか1つでも、いま灯せるか */
export const canLight = (l: Life) => PATH_IDS.some((p) => NODES_OF[p].some((q) => !blockOf(l, p, q)));
/** 鍛錬と、灯した結晶の効き目の合計。plus は、これから灯したつもりの1つ */
export function traitsOf(l: Life, plus?: Node): Traits {
  // 自宅で鍛えた分から数え始める
  const out = { ...NO_TRAITS, ...l.body };
  const add = (q: Node) => {
    for (const k of TRAIT_IDS) out[k] += q.gifts[k] ?? 0;
  };
  if (plus) add(plus);
  for (const p of PATH_IDS) for (const q of NODES_OF[p]) if (isLit(l, p, q)) add(q);
  for (const k of TRAIT_IDS) out[k] = Math.min(out[k], TRAIT_MAX[k] ?? Infinity);
  return out;
}
/** 全部を灯す（強くてニューゲーム・木人道場） */
export const fillBoard = (l: Life) => {
  l.board = Object.fromEntries(
    PATH_IDS.map((p) => [p, { n: PATH_LEN, side: NODES_OF[p].filter((q) => q.side).map((q) => q.at) }]),
  );
};
/** 闇商人からカケラを買う */
export function buyShard(l: Life, i: number): string {
  const [id, n, price] = DARK_SHARDS[i];
  if (l.money < price) return 'お金が足りない';
  l.money -= price;
  l.shards[id] = (l.shards[id] ?? 0) + n;
  return '';
}
/** 古い保存を直す。魔晶石を持っていたら、買ったときの値段で引き取る */
export function reviveBoard(l: Life, old: { board?: Board; orbs?: { id: string }[]; plus?: boolean }) {
  if (Array.isArray(old.orbs) && !old.board && !old.plus)
    for (const o of old.orbs) l.money += (o && OLD_ORBS[o.id]) || 0;
  delete (l as { orbs?: unknown }).orbs;
  for (const s of Object.values(l.arms)) delete (s as { slots?: unknown }).slots;
  if (!old.board) {
    l.board = freshBoard();
    if (old.plus) fillBoard(l);
    return;
  }
  const b: Board = {},
    was = old.board as Record<string, { n: number; side: number[] } | undefined>;
  for (const [id, to] of Object.entries(OLD_PATHS)) {
    const q = was[id];
    if (!q) continue;
    if (to) was[to] ??= q;
    else if (!old.plus)
      for (const o of NODES_OF.int) if (o.side ? q.side?.includes(o.at) : o.at < q.n) repay(l, o.price);
  }
  for (const p of PATH_IDS) {
    const q = was[p];
    if (!q) continue;
    const n = Math.max(0, Math.min(PATH_LEN, Math.floor(Number(q.n)) || 0)),
      sides = NODES_OF[p].filter((o) => o.side && o.at < n).map((o) => o.at);
    b[p] = { n, side: sides.filter((i) => q.side?.includes(i)) };
  }
  l.board = b;
}
