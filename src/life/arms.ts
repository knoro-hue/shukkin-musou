import {
  APTITUDE,
  DROPS,
  EXTRA,
  GIFTS,
  KINDS,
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

/** 1本の武器。同じ種類でも、付いている特殊効果が違う */
export interface Piece {
  uid: number;
  kind: number;
  /** 特殊効果と等級。良い物が先頭 */ fx: [FxId, Grade][];
  /** 手放さない印 */ lock?: boolean;
}
/** 1系統の武器の育ち具合 */
export interface ArmState {
  rank: number;
  /** 使っている1本と、持っている全部 */ use: number;
  bag: Piece[];
  nodes: NodeId[];
}
/** 戦いで使う形にまとめたもの */
export interface Arm extends Stats {
  rank: number;
  kind: number;
  /** 見た目の段階（10・20・30と、LRで上がる） */ tier: number;
  nodes: NodeId[];
  gifts: GiftId[];
  /** 特殊効果の合計 */ fx: Partial<Record<FxId, number>>;
}
export const freshArm = (): ArmState => ({ rank: 1, use: 1, bag: [{ uid: 1, kind: 0, fx: [] }], nodes: [] });
export const armState = (l: Life, g: GearId): ArmState => (l.arms[g] ??= freshArm());

/** いま使っている1本 */
export const pieceOf = (s: ArmState): Piece => s.bag.find((q) => q.uid === s.use) ?? s.bag[0];

/** LRに進化した武器か */
export const isLR = (s: { rank: number }) => s.rank > RANK_MAX;

/** 能力値：基本の値 ＋ ランクの伸び × 得意 ＋ 種類の増減 */
export function armOf(s: ArmState, g: GearId): Arm {
  const out = {} as Stats,
    piece = pieceOf(s),
    mod = KINDS[g][piece.kind].mod,
    fx: Arm['fx'] = {};
  for (const [id, k] of piece.fx) fx[id] = Math.min(FX[id].max ?? Infinity, (fx[id] ?? 0) + FX[id].v[k]);
  for (const id of STAT_IDS)
    out[id] =
      STATS[id].base +
      STATS[id].grow *
        (APTITUDE[g][id] ?? 1) *
        (Math.min(s.rank, RANK_MAX) - 1 + Math.max(0, s.rank - RANK_MAX) * LR.boost) +
      (mod[id] ?? 0) +
      (isLR(s) ? (LR.add[id] ?? 0) : 0) +
      (fx[id as FxId] ?? 0);
  return {
    ...out,
    rank: s.rank,
    kind: piece.kind,
    fx,
    tier: isLR(s) ? 4 : Math.floor(s.rank / 10),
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
  if (s.rank >= LR_MAX) return 'もう最高ランクだ';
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
  if (s.rank < d.rank) return `ランク${d.rank}から`;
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
/** なくした武器を引き取る。買値と、ランク・派生に使った分を返す。強くてニューゲームは、もともと全て持っている */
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
  l.owned = l.owned.filter((g) => g in KINDS);
}
/** 古い保存に無い項目を補い、壊れた値を直す */
export function reviveArms(l: Life) {
  l.arms ??= {};
  l.shards ??= {};
  l.felled ??= {};
  retire(l);
  for (const g of Object.keys(l.arms) as GearId[]) {
    const was = l.arms[g] as Partial<ArmState> & { kind?: number; kinds?: number[] },
      s: ArmState = { ...freshArm(), rank: was.rank ?? 1, nodes: was.nodes ?? [] };
    if (!KINDS[g]) delete l.arms[g];
    else {
      s.rank = Math.max(1, Math.min(LR_MAX, Math.floor(s.rank) || 1));
      if (Array.isArray(was.bag)) {
        const seen = new Set<number>();
        s.bag = was.bag
          .filter((q) => KINDS[g][q?.kind] && Number.isInteger(q.uid) && !seen.has(q.uid) && !!seen.add(q.uid))
          .map((q) => ({ ...q, fx: (q.fx ?? []).filter(([id, k]) => FX[id]?.v[k] !== undefined) }));
        s.use = was.use ?? 0;
      } else {
        // 種類ごとに1つだった頃の保存は、それぞれを効果なしの1本にする
        const kinds = [...new Set([0, ...(was.kinds ?? []).filter((i) => KINDS[g][i])])];
        s.bag = kinds.map((kind, i) => ({ uid: i + 1, kind, fx: [] }));
        s.use = Math.max(0, kinds.indexOf(was.kind ?? 0)) + 1;
      }
      if (!s.bag.length) s.bag = freshArm().bag;
      if (!s.bag.some((q) => q.uid === s.use)) s.use = s.bag[0].uid;
      s.nodes = [...new Set(s.nodes.map((n) => OLD_NODES[n] ?? n))].filter((n) => n in NODES);
      l.arms[g] = s;
    }
  }
}
