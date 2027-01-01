import {
  APTITUDE,
  DROPS,
  EXTRA,
  GIFTS,
  FORM_AT,
  FORM_GAIN,
  FORMS,
  GEAR_IDS,
  LR,
  LR_GIFTS,
  LR_MAX,
  NODES,
  OLD_NODES,
  RANK_MAX,
  rankPrice,
  REMATCH,
  SHARD_IDS,
  SHARDS,
  STAT_IDS,
  STATS,
  type GiftId,
  type NodeId,
  type Price,
  type ShardId,
  type Stats,
} from '../config/arms';
import { FX, type FxId, type Grade } from '../config/affix';
import { RETIRED_GEAR } from '../config/grow';
import type { GearId } from '../config/weapons';
import type { Life } from './life';

/** 武器の能力の枠に入っている1つ。g はランク、lock は錬金で変えない印 */
export interface Slot {
  id: FxId;
  g: Grade;
  lock?: boolean;
}
/** 1系統の武器の育ち具合 */
export interface ArmState {
  /** 武器のレベル */ rank: number;
  nodes: NodeId[];
  fx: Slot[];
  /** 1系統に1つへまとめる前に付いていた能力。枠が増えたとき、先に入る */ spare?: Slot[];
}
/** 戦いで使う形にまとめたもの */
export interface Arm extends Stats {
  rank: number;
  kind: number;
  /** 見た目の段階（名前が変わるごとに上がる） */ tier: number;
  nodes: NodeId[];
  gifts: GiftId[];
  /** 特殊効果の合計 */ fx: Partial<Record<FxId, number>>;
}
const freshArm = (): ArmState => ({ rank: 1, nodes: [], fx: [] });
export const armState = (l: Life, g: GearId): ArmState => (l.arms[g] ??= freshArm());
/** 名前の段（0〜4） */
export const formOf = (s: { rank: number }) => FORM_AT.filter((n) => s.rank >= n).length - 1;
/** 能力の枠の数 */
export const slotsOf = (s: { rank: number }) => formOf(s) + 1;
/** いまの武器の名前 */
export const armName = (l: Life, g: GearId) => FORMS[g].names[formOf(armState(l, g))];
/** 能力の値打ち。並べ替えに使う */
export const worth = (q: Slot) => (q.g * 2 + 1) * (FX[q.id].special ? 1.6 : 1);

/** LRに進化した武器か */
export const isLR = (s: { rank: number }) => s.rank > RANK_MAX;

/** 能力値：基本の値 ＋ レベルの伸び × 得意 ＋ 名前の段ごとの持ち味 */
export function armOf(s: ArmState, g: GearId): Arm {
  const out = {} as Stats,
    form = formOf(s),
    { mod } = FORMS[g],
    fx: Arm['fx'] = {};
  for (const { id, g: k } of s.fx) fx[id] = Math.min(FX[id].max ?? Infinity, (fx[id] ?? 0) + FX[id].v[k]);
  for (const id of STAT_IDS)
    out[id] =
      STATS[id].base +
      STATS[id].grow *
        (APTITUDE[g][id] ?? 1) *
        (Math.min(s.rank, RANK_MAX) - 1 + Math.max(0, s.rank - RANK_MAX) * LR.boost) +
      (mod[id] ?? 0) * FORM_GAIN[form] +
      (isLR(s) ? (LR.add[id] ?? 0) : 0) +
      (fx[id as FxId] ?? 0);
  return {
    ...out,
    rank: s.rank,
    kind: Math.min(3, form),
    fx,
    tier: form,
    nodes: s.nodes,
    gifts: [
      ...GIFTS[g].filter((_, i) => s.nodes.includes(`gift${i + 1}` as NodeId)),
      ...(isLR(s) ? [LR_GIFTS[g]] : []),
    ].map((q) => q.id),
  };
}
/** 拾った物を振るときは、育てた能力が乗らない */
export const PLAIN: Arm = {
  ...(Object.fromEntries(STAT_IDS.map((id) => [id, STATS[id].base])) as Stats),
  rank: 1,
  kind: 0,
  tier: 0,
  nodes: [],
  gifts: [],
  fx: {},
};

/** 足りないものの名前。払えるなら null */
export function lacking(l: Life, p: Price): string | null {
  if (l.money < (p.money ?? 0)) return 'お金';
  const id = SHARD_IDS.find((q) => (l.shards[q] ?? 0) < (p[q] ?? 0));
  return id ? SHARDS[id].name : null;
}
export function pay(l: Life, p: Price) {
  l.money -= p.money ?? 0;
  for (const id of SHARD_IDS) if (p[id]) l.shards[id] = (l.shards[id] ?? 0) - p[id]!;
}
/** どれも、できたら空文字、できなければ理由を返す */
export function rankUp(l: Life, g: GearId): string {
  const s = armState(l, g);
  if (!l.owned.includes(g)) return 'まだ持っていない';
  if (s.rank >= LR_MAX) return 'もう最高レベルだ';
  const price = rankPrice(s.rank),
    no = lacking(l, price);
  if (no) return `${no}が足りない`;
  pay(l, price);
  s.rank++;
  return '';
}
export function unlock(l: Life, g: GearId, n: NodeId): string {
  const s = armState(l, g),
    d = NODES[n];
  if (s.nodes.includes(n)) return 'もう解放してある';
  if (s.rank < d.rank) return `レベル${d.rank}から`;
  const no = lacking(l, d.price);
  if (no) return `${no}が足りない`;
  pay(l, d.price);
  s.nodes.push(n);
  return '';
}
/** 強敵を倒した。落とすカケラを返し、次に会うときのレベルを1つ上げる（level.ts） */
export function loot(l: Life, who: string | undefined): { id: ShardId; n: number } | null {
  const d = who ? DROPS[who] : undefined;
  if (!d) return null;
  const was = l.felled[who!] ?? 0,
    n = Math.round(d[1] * (1 + REMATCH.bonus * Math.min(REMATCH.bonusMax, Math.floor(was / REMATCH.bonusEvery))));
  l.felled[who!] = was + 1;
  return { id: d[0], n };
}
/** 役職者がさらに落とす、珍しい素材。端数は確率 */
export function extra(who: string | undefined, r: () => number): [ShardId, number][] {
  return (Object.entries((who && EXTRA[who]) || {}) as [ShardId, number][])
    .map(([id, v]): [ShardId, number] => [id, Math.floor(v) + (r() < v % 1 ? 1 : 0)])
    .filter(([, n]) => n > 0);
}
export const repay = (l: Life, p: Price) => {
  l.money += p.money ?? 0;
  for (const id of SHARD_IDS) if (p[id]) l.shards[id] = (l.shards[id] ?? 0) + p[id]!;
};
/** なくした武器を引き取る。買値と、レベル・派生に使った分を返す。強くてニューゲームは、もともと全て持っている */
function retire(l: Life) {
  const owned = l.owned as string[],
    arms = l.arms as Record<string, Partial<ArmState> | undefined>;
  for (const [g, money] of Object.entries(RETIRED_GEAR)) {
    const s = arms[g];
    if (owned.includes(g) && !l.plus) {
      l.money += money;
      for (let r = 1; r < Math.min(RANK_MAX, Number(s?.rank) || 1); r++) repay(l, rankPrice(r));
      for (const n of Array.isArray(s?.nodes) ? s.nodes : []) if (NODES[n]) repay(l, NODES[n].price);
    }
    delete arms[g];
  }
  // 武器は、はじめから5系統すべてを持っている
  l.owned = [...GEAR_IDS];
}
/** 種類ごとに何本も持てた頃の武器 */
interface OldPiece {
  uid: number;
  kind: number;
  fx?: [FxId, number][];
}
/** 手放した武器の値段（種類ごと） */
const OLD_YEN = [4_000, 15_000, 15_000, 60_000];
const slot = (q: Partial<Slot> | undefined): q is Slot => !!q && !!FX[q.id!]?.v[q.g!];
const unique = (L: Slot[]) => L.filter((q, i) => L.findIndex((o) => o.id === q.id) === i);
/** 持っていた武器を1つにまとめる。能力は良い順に残し、まとめた分はお金で返す */
function merge(l: Life, s: ArmState, bag: OldPiece[], use = 0) {
  const all = bag.flatMap((q) =>
    (q.fx ?? [])
      // 前の「無印・上・極」は、C・B・S にあたる
      .map(([id, g]) => ({ id, g: (g === 2 ? 3 : g) as Grade, on: q.uid === use }))
      .filter(slot)
      .map((o) => ({ ...o, on: q.uid === use })),
  );
  all.sort((a, b) => b.g - a.g || Number(b.on) - Number(a.on) || worth(b) - worth(a));
  const L = unique(all.map(({ id, g }) => ({ id, g })));
  s.fx = L.slice(0, slotsOf(s));
  if (L.length > s.fx.length) s.spare = L.slice(s.fx.length);
  if (!l.plus) for (const q of bag) if (q.uid !== use) l.money += OLD_YEN[q.kind] ?? 0;
}
/** 古い保存に無い項目を補い、壊れた値を直す */
export function reviveArms(l: Life) {
  l.arms ??= {};
  l.shards ??= {};
  l.felled ??= {};
  retire(l);
  for (const g of Object.keys(l.arms) as GearId[]) {
    if (!FORMS[g]) {
      delete l.arms[g];
      continue;
    }
    const was = l.arms[g] as Partial<ArmState> & { bag?: OldPiece[]; use?: number },
      s: ArmState = { ...freshArm(), rank: Math.max(1, Math.min(LR_MAX, Math.floor(was.rank!) || 1)) };
    // 最終奥義は、はじめから使えるようになった。派生で解放していた人には、その代金を返す
    if (!l.plus && (was.nodes as string[] | undefined)?.includes('arte')) l.money += 80_000;
    s.nodes = [...new Set((was.nodes ?? []).map((n) => OLD_NODES[n] ?? n))].filter((n) => n in NODES);
    if (Array.isArray(was.bag)) merge(l, s, was.bag, was.use);
    else {
      s.fx = unique((Array.isArray(was.fx) ? was.fx : []).filter(slot)).slice(0, slotsOf(s));
      const rest = unique((Array.isArray(was.spare) ? was.spare : []).filter(slot));
      if (rest.length) s.spare = rest;
    }
    l.arms[g] = s;
  }
}
