import {
  APTITUDE,
  DROPS,
  GIFTS,
  KINDS,
  NODES,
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
import { GACHA } from '../config/gacha';
import type { GearId } from '../config/weapons';
import type { Life } from './life';

/** 1系統の武器の育ち具合 */
export interface ArmState {
  rank: number;
  /** 使っている種類と、持っている種類 */ kind: number;
  kinds: number[];
  nodes: NodeId[];
}
/** 戦いで使う形にまとめたもの */
export interface Arm extends Stats {
  rank: number;
  kind: number;
  /** 見た目の段階（10・20・30で上がる） */ tier: number;
  nodes: NodeId[];
  gifts: GiftId[];
}
export const freshArm = (): ArmState => ({ rank: 1, kind: 0, kinds: [0], nodes: [] });
export const armState = (l: Life, g: GearId): ArmState => (l.arms[g] ??= freshArm());

/** 能力値：基本の値 ＋ ランクの伸び × 得意 ＋ 種類の増減 */
export function armOf(s: ArmState, g: GearId): Arm {
  const out = {} as Stats,
    mod = KINDS[g][s.kind].mod;
  for (const id of STAT_IDS)
    out[id] = STATS[id].base + STATS[id].grow * (APTITUDE[g][id] ?? 1) * (s.rank - 1) + (mod[id] ?? 0);
  return {
    ...out,
    rank: s.rank,
    kind: s.kind,
    tier: Math.floor(s.rank / 10),
    nodes: s.nodes,
    gifts: GIFTS[g].filter((_, i) => s.nodes.includes(`gift${i + 1}` as NodeId)).map((q) => q.id),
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
  if (s.rank >= RANK_MAX) return 'もう最高ランクだ';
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
  if (n === 'combo3' && !s.nodes.includes('combo1')) return '先に「コンボ追加 一」が要る';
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

/** これまでに倒した回数で決まる、強敵の強さ */
export function rematch(l: Life, who: string | undefined) {
  const n = who && who in DROPS ? Math.min(REMATCH.max, l.felled[who] ?? 0) : 0;
  return { level: n, hp: 1 + n * REMATCH.hp, power: 1 + n * REMATCH.power };
}
/** 強敵を倒した。カケラを受け取り、次はもっと強くなる */
export function loot(l: Life, who: string | undefined): { id: ShardId; n: number } | null {
  const d = who ? DROPS[who] : undefined;
  if (!d) return null;
  const was = l.felled[who!] ?? 0,
    n = d[1] + Math.min(REMATCH.bonusMax, Math.floor(was / REMATCH.bonusEvery));
  l.felled[who!] = was + 1;
  l.shards[d[0]] = (l.shards[d[0]] ?? 0) + n;
  l.gems += GACHA.rival;
  return { id: d[0], n };
}
/** 古い保存に無い項目を補い、壊れた値を直す */
export function reviveArms(l: Life) {
  l.arms ??= {};
  l.shards ??= {};
  l.felled ??= {};
  for (const g of Object.keys(l.arms) as GearId[]) {
    const s = { ...freshArm(), ...l.arms[g] };
    if (!KINDS[g]) delete l.arms[g];
    else {
      s.rank = Math.max(1, Math.min(RANK_MAX, Math.floor(s.rank) || 1));
      s.kinds = [...new Set([0, ...s.kinds.filter((i) => KINDS[g][i])])];
      if (!s.kinds.includes(s.kind)) s.kind = 0;
      s.nodes = s.nodes.filter((n) => n in NODES);
      l.arms[g] = s;
    }
  }
}
