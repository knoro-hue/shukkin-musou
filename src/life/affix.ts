import { KINDS } from '../config/arms';
import { FORGE, FX, FX_IDS, type FxId, type Grade } from '../config/affix';
import type { GearId } from '../config/weapons';
import { armState, type ArmState, type Piece } from './arms';
import type { Life } from './life';

type Star = 3 | 4 | 5;
type Rnd = () => number;
export const starOf = (g: GearId, kind: number): Star => (KINDS[g][kind].prize ? 5 : kind ? 4 : 3);

/** 鑑定のレベルと、次のレベルまでの点数 */
export function craftOf(l: Life): { lv: number; left: number } {
  const lv = Math.min(FORGE.max, Math.floor(Math.sqrt(l.craft / FORGE.need)));
  return { lv, left: lv >= FORGE.max ? 0 : FORGE.need * (lv + 1) ** 2 - l.craft };
}
/** 特殊効果を無作為に決める。least は、付く数の下限 */
export function rollFx(l: Life, star: Star, r: Rnd = Math.random, least = 0): Piece['fx'] {
  const { lv } = craftOf(l),
    [lo, hi] = FORGE.slots[star],
    out: Piece['fx'] = [];
  let n = lo;
  while (n < hi && r() < FORGE.more(lv)) n++;
  n = Math.max(n, least);
  while (out.length < n) {
    const special = r() < FORGE.special(lv),
      pool = FX_IDS.filter((id) => !!FX[id].special === special && !out.some((q) => q[0] === id)),
      id = pool[Math.min(pool.length - 1, Math.floor(r() * pool.length))],
      v = r(),
      top = FORGE.top(lv, star);
    out.push([id, v < top ? 2 : v < top + FORGE.high(lv) ? 1 : 0]);
  }
  return out.sort((a, b) => worth(b) - worth(a));
}
const worth = ([id, g]: [FxId, Grade]) => (g * 2 + 1) * (FX[id].special ? 1.6 : 1);
/** 並べ替えと、あふれたときに手放す順に使う値打ち */
export const scoreOf = (g: GearId, q: Piece) => starOf(g, q.kind) * 2 + q.fx.reduce((n, f) => n + worth(f), 0);
/** いちばん良い効果の言葉を付けた、武器の名前 */
export const titleOfPiece = (g: GearId, q: Piece) => `${q.fx[0] ? FX[q.fx[0][0]].title : ''}${KINDS[g][q.kind].name}`;

/** 新しい1本を加える。あふれたら、装備中と鍵付きを除いて弱い物から手放す */
export function addPiece(l: Life, g: GearId, kind: number, fx: Piece['fx']): Piece {
  const s = armState(l, g),
    q: Piece = { uid: Math.max(0, ...s.bag.map((o) => o.uid)) + 1, kind, fx };
  s.bag.push(q);
  while (s.bag.length > FORGE.bag) {
    const poor = s.bag
      .filter((o) => o !== q && o.uid !== s.use && !o.lock)
      .sort((a, b) => scoreOf(g, a) - scoreOf(g, b))[0];
    if (!poor) break;
    drop(l, g, s, poor);
  }
  return q;
}
const drop = (l: Life, g: GearId, s: ArmState, q: Piece) => {
  s.bag.splice(s.bag.indexOf(q), 1);
  l.money += FORGE.sellYen[starOf(g, q.kind)];
};
const find = (l: Life, g: GearId, uid: number) => armState(l, g).bag.find((q) => q.uid === uid);
/** どれも、できたら空文字、できなければ理由を返す */
export function usePiece(l: Life, g: GearId, uid: number): string {
  if (!find(l, g, uid)) return '持っていない';
  armState(l, g).use = uid;
  return '';
}
/** お金で特殊効果を付け直す。付いている数は減らない */
export function recast(l: Life, g: GearId, uid: number, r: Rnd = Math.random): string {
  const q = find(l, g, uid);
  if (!q) return '持っていない';
  const star = starOf(g, q.kind),
    cost = FORGE.recastYen[star];
  if (l.money < cost) return 'お金が足りない';
  l.money -= cost;
  q.fx = rollFx(l, star, r, Math.max(1, q.fx.length));
  l.craft += FORGE.recast;
  return '';
}
/** 直前の打ち直しを取り消し、前の効果へ戻す。お金は戻らない */
export function undoCast(l: Life, g: GearId, uid: number, fx: Piece['fx']): string {
  const q = find(l, g, uid);
  if (!q) return '持っていない';
  q.fx = fx;
  return '';
}
export function sellPiece(l: Life, g: GearId, uid: number): string {
  const s = armState(l, g),
    q = find(l, g, uid);
  if (!q) return '持っていない';
  if (q.uid === s.use) return '装備中は手放せない';
  if (q.lock) return '鍵がかかっている';
  drop(l, g, s, q);
  return '';
}
export function lockPiece(l: Life, g: GearId, uid: number): string {
  const q = find(l, g, uid);
  if (q) q.lock = !q.lock;
  return '';
}
