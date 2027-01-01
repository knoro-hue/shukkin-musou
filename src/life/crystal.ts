import {
  CORE,
  DARK_SHARDS,
  NO_TRAITS,
  NODE,
  NODES,
  OLD_WEB,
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
import { SHARD_IDS } from '../config/arms';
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
/** おすすめの度合い。値段あたりの値打ち。戦い方の変わる能力と、技の待ちの短縮を先にする */
function worth(q: Node): number {
  const cost =
      (q.price.money ?? 0) / 1_000 +
      SHARD_IDS.reduce((n, id) => n + (q.price[id] ?? 0) * (id === 'top' ? 20 : id === 'trump' ? 40 : 1), 0),
    like = { str: 1.25, vit: 1.2, int: 1.15, dex: 1.1, luck: 0.8 }[q.path];
  return (
    ((q.ability ? 2.4 : 1) * (q.boon ? (q.boon.startsWith('cut') ? 2 : 1.6) : 1) * like * (1 + q.tier * 0.35)) / cost
  );
}
/** いま払える分で、おすすめの順に灯せるだけの結晶。まだ灯さない */
export function adviseOf(l: Life): Node[] {
  const t = { ...l, web: [...l.web], shards: { ...l.shards } },
    out: Node[] = [];
  for (;;) {
    const L = NODES.filter((q) => !blockOf(t, q));
    if (!L.length) return out;
    const q = L.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    light(t, q);
    out.push(q);
  }
}
/** おすすめを、まとめて灯す。灯した数を返す */
export function lightAll(l: Life): number {
  const L = adviseOf(l);
  for (const q of L) light(l, q);
  return L.length;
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
  const had = Array.isArray(old.web) ? [...new Set(old.web as string[])] : [];
  if (had.some((id) => OLD_WEB.has(id))) {
    // 140個だった頃の盤。灯していた分を全部返し、始めから灯し直してもらう
    l.web = [...START];
    if (old.plus) fillBoard(l);
    else {
      for (const id of had) repay(l, OLD_WEB.get(id) ?? {});
      l.rebuilt = had.length > 2;
    }
  } else if (Array.isArray(old.web)) l.web = had.filter((id) => NODE.has(id));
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
