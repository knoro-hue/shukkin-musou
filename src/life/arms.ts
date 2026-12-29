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
import { RETIRED_GEAR } from '../config/grow';
import type { GearId } from '../config/weapons';
import type { Life } from './life';

/** 1系統の武器の育ち具合 */
export interface ArmState {
  rank: number;
  /** 使っている種類と、持っている種類 */ kind: number;
  kinds: number[];
  nodes: NodeId[];
  /** 穴にはめた魔晶石の番号。空きは 0 */ slots: number[];
}
/** 戦いで使う形にまとめたもの */
export interface Arm extends Stats {
  rank: number;
  kind: number;
  /** 見た目の段階（10・20・30と、LRで上がる） */ tier: number;
  nodes: NodeId[];
  gifts: GiftId[];
}
export const freshArm = (): ArmState => ({ rank: 1, kind: 0, kinds: [0], nodes: [], slots: [] });
export const armState = (l: Life, g: GearId): ArmState => (l.arms[g] ??= freshArm());

/** LRに進化した武器か */
export const isLR = (s: { rank: number }) => s.rank > RANK_MAX;

/** 能力値：基本の値 ＋ ランクの伸び × 得意 ＋ 種類の増減 */
export function armOf(s: ArmState, g: GearId): Arm {
  const out = {} as Stats,
    mod = KINDS[g][s.kind].mod;
  for (const id of STAT_IDS)
    out[id] =
      STATS[id].base +
      STATS[id].grow *
        (APTITUDE[g][id] ?? 1) *
        (Math.min(s.rank, RANK_MAX) - 1 + Math.max(0, s.rank - RANK_MAX) * LR.boost) +
      (mod[id] ?? 0) +
      (isLR(s) ? (LR.add[id] ?? 0) : 0);
  return {
    ...out,
    rank: s.rank,
    kind: s.kind,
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
};

/** 足りないものの名前。払えるなら null */
export function lacking(l: Life, p: Price): string | null {
  if (l.money < (p.money ?? 0)) return 'お金';
  const id = SHARD_IDS.find((q) => (l.shards[q] ?? 0) < (p[q] ?? 0));
  return id ? SHARDS[id].name : null;
}
function pay(l: Life, p: Price) {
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
/** 種類を替える。持っていなければ手に入れる */
export function useKind(l: Life, g: GearId, i: number): string {
  const s = armState(l, g);
  if (!s.kinds.includes(i)) {
    if (KINDS[g][i].prize) return '福引の★5で手に入る';
    const p = KINDS[g][i].price,
      no = lacking(l, p);
    if (no) return `${no}が足りない`;
    pay(l, p);
    s.kinds.push(i);
  }
  s.kind = i;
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
const repay = (l: Life, p: Price) => {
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
    const s = { ...freshArm(), ...l.arms[g] };
    if (!KINDS[g]) delete l.arms[g];
    else {
      s.rank = Math.max(1, Math.min(LR_MAX, Math.floor(s.rank) || 1));
      s.kinds = [...new Set([0, ...s.kinds.filter((i) => KINDS[g][i])])];
      if (!s.kinds.includes(s.kind)) s.kind = 0;
      s.nodes = [...new Set(s.nodes.map((n) => OLD_NODES[n] ?? n))].filter((n) => n in NODES);
      s.slots = Array.isArray(s.slots) ? s.slots.map((u) => Number(u) || 0) : [];
      l.arms[g] = s;
    }
  }
}
