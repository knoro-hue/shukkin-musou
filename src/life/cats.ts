import { CAT, CAT_IDS, CATS, FOODS, PAW_IDS, PAWS, PERKS, type CatId, type PawId, type PerkId } from '../config/cats';
import type { Life } from './life';

export interface CatState {
  lv: number;
  xp: number;
  /** なつき度 0〜100 */ bond: number;
  paw: PawId;
}
export const freshCat = (id: CatId): CatState => ({ lv: 1, xp: 0, bond: 10, paw: CATS[id].best });

/** 使える手。得意な手、続いて覚えた順 */
export function pawsOf(id: CatId, lv: number): PawId[] {
  const rest = PAW_IDS.filter((p) => p !== CATS[id].best);
  return [CATS[id].best, ...rest.filter((_, i) => lv >= CAT.learn[i])];
}
/** その手を覚える段階 */
export const pawAt = (id: CatId, p: PawId) =>
  p === CATS[id].best ? 1 : CAT.learn[PAW_IDS.filter((q) => q !== CATS[id].best).indexOf(p)];
export const hasPerk = (s: CatState, p: PerkId) => s.lv >= PERKS[p].lv;
/** 手の効き目 */
export const pawPower = (id: CatId, s: CatState, p: PawId = s.paw) =>
  PAWS[p].value * (1 + (s.lv - 1) * CAT.grow) * (p === CATS[id].best ? CAT.best : 1);
/** 使った後に休む、猫の番の数 */
export const pawRest = (s: CatState, p: PawId) => Math.max(0, PAWS[p].wait - (s.bond >= CAT.bond ? 1 : 0));
/** 戦いで選べる手。お気に入りを先頭に出す */
export const pawMenu = (id: CatId, s: CatState) => [s.paw, ...pawsOf(id, s.lv).filter((p) => p !== s.paw)];

/** 経験を足す。上がった段階の数を返す */
export function growCat(s: CatState, xp: number): number {
  const was = s.lv;
  s.xp += xp;
  while (s.lv < CAT.max && s.xp >= CAT.need(s.lv)) s.xp -= CAT.need(s.lv++);
  if (s.lv >= CAT.max) s.xp = 0;
  return s.lv - was;
}
export const myCat = (l: Life) => l.cats[l.cat]!;
/** 迎える・連れて行く猫を替える。できなければ理由 */
export function pickCat(l: Life, id: CatId): string {
  if (!l.cats[id]) {
    if (l.money < CAT.adopt) return 'お金が足りない';
    l.money -= CAT.adopt;
    l.cats[id] = freshCat(id);
  }
  l.cat = id;
  return '';
}
export function pickPaw(l: Life, p: PawId): string {
  const s = myCat(l);
  if (!pawsOf(l.cat, s.lv).includes(p)) return `Lv${pawAt(l.cat, p)}で覚える`;
  s.paw = p;
  return '';
}
/** ごはん。上がった段階の数を返す。だめなら null */
export function feed(l: Life, i: number): number | null {
  const f = FOODS[i],
    s = myCat(l);
  if (l.fed === l.day || l.money < f.cost) return null;
  l.money -= f.cost;
  l.fed = l.day;
  s.bond = Math.min(100, s.bond + f.bond);
  return growCat(s, f.xp);
}
export function pat(l: Life): number | null {
  if (l.patted === l.day) return null;
  const s = myCat(l);
  l.patted = l.day;
  s.bond = Math.min(100, s.bond + CAT.pat.bond);
  return growCat(s, CAT.pat.xp);
}
export function reviveCats(l: Life) {
  l.cats ??= {};
  for (const id of Object.keys(l.cats) as CatId[]) {
    if (!CATS[id]) {
      delete l.cats[id];
      continue;
    }
    const s = { ...freshCat(id), ...l.cats[id] };
    s.lv = Math.max(1, Math.min(CAT.max, Math.floor(s.lv) || 1));
    s.bond = Math.max(0, Math.min(100, s.bond || 0));
    s.xp = Math.max(0, s.xp || 0);
    if (!pawsOf(id, s.lv).includes(s.paw)) s.paw = CATS[id].best;
    l.cats[id] = s;
  }
  if (!CATS[l.cat]) l.cat = CAT_IDS[0];
  l.cats[l.cat] ??= freshCat(l.cat);
}
