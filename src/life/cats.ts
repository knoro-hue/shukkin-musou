import { TRAIN } from '../config/training';
import {
  CARES,
  CAT,
  CAT_IDS,
  CATS,
  FOODS,
  PAW_IDS,
  PAWS,
  PERKS,
  type CareId,
  type CatId,
  type PawId,
  type PerkId,
} from '../config/cats';
import type { Life } from './life';

export interface CatState {
  lv: number;
  xp: number;
  /** なつき度 0〜100 */ bond: number;
}
export const freshCat = (): CatState => ({ lv: 1, xp: 0, bond: 10 });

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
export const pawPower = (id: CatId, s: CatState, p: PawId) =>
  PAWS[p].value * (1 + (s.lv - 1) * CAT.grow) * (p === CATS[id].best ? CAT.best : 1);
/** 使った後に休む、猫の番の数 */
export const pawRest = (s: CatState, p: PawId) => Math.max(0, PAWS[p].wait - (s.bond >= CAT.bond ? 1 : 0));
/**
 * 猫が次に使う手。覚えていて休んでいない手から、くじで決める。
 * hp は主人公の体力の割合。減っていなければ癒やしは出ず、危ないときは出やすい。使える手が無ければ null
 */
export function whim(id: CatId, s: CatState, hp: number, rested: (p: PawId) => boolean, r = Math.random()) {
  const L = pawsOf(id, s.lv)
    .filter(rested)
    .map((p): [PawId, number] => [
      p,
      p === 'heal' ? (hp >= 0.95 ? 0 : PAWS.heal.odds * (hp < CAT.worry ? 4 : 1)) : PAWS[p].odds,
    ])
    .filter(([, w]) => w > 0);
  let t = r * L.reduce((n, [, w]) => n + w, 0);
  for (const [p, w] of L) if ((t -= w) < 0) return p;
  return L.at(-1)?.[0] ?? null;
}

/** 経験を足す。上がった段階の数を返す */
export function growCat(s: CatState, xp: number): number {
  const was = s.lv;
  s.xp += xp;
  while (s.lv < CAT.max && s.xp >= CAT.need(s.lv)) s.xp -= CAT.need(s.lv++);
  if (s.lv >= CAT.max) s.xp = 0;
  return s.lv - was;
}
export const myCat = (l: Life) => l.cats[l.cat]!;
/** ごはん。上がった段階の数を返す。だめなら null */
export function feed(l: Life, i: number): number | null {
  const f = FOODS[i],
    s = myCat(l);
  if (!caresLeft(l) || l.money < f.cost) return null;
  l.money -= f.cost;
  l.fed = l.day;
  s.bond = Math.min(100, s.bond + f.bond);
  return growCat(s, f.xp);
}
/** 遊ぶ・ブラッシング。上がった段階の数を返す。だめなら null */
export function tend(l: Life, k: Exclude<CareId, 'feed'>): number | null {
  if (!caresLeft(l)) return null;
  const s = myCat(l);
  if (k === 'play') l.patted = l.day;
  else l.brushed = l.day;
  s.bond = Math.min(100, s.bond + CARES[k].bond);
  return growCat(s, CARES[k].xp);
}
/** その世話を、今日はもう済ませた */
export const cared = (l: Life, k: CareId) => ({ feed: l.fed, play: l.patted, brush: l.brushed })[k] === l.day;
/** 今日まだできる世話の数 */
export const caresLeft = (l: Life) =>
  Math.max(0, TRAIN.cares - (['feed', 'play', 'brush'] as const).filter((k) => cared(l, k)).length);
/** 保存の読み込み。猫が何匹もいた頃の記録は、連れていた猫の育ち具合を今の猫へ引き継ぐ */
export function reviveCats(l: Life) {
  l.cats ??= {};
  const old = l.cats as Record<string, CatState | undefined>,
    was = old[l.cat];
  if (!CATS[l.cat]) {
    l.cat = CAT_IDS[0];
    const now = old[l.cat];
    if (was && !(now && now.lv > was.lv)) old[l.cat] = was;
  }
  for (const id of Object.keys(l.cats) as CatId[]) {
    if (!CATS[id]) {
      delete l.cats[id];
      continue;
    }
    const s = { ...freshCat(), ...l.cats[id] };
    s.lv = Math.max(1, Math.min(CAT.max, Math.floor(s.lv) || 1));
    s.bond = Math.max(0, Math.min(100, s.bond || 0));
    s.xp = Math.max(0, s.xp || 0);
    // お気に入りの手を選んでいた頃の記録は捨てる
    delete (s as { paw?: string }).paw;
    l.cats[id] = s;
  }
  l.cats[l.cat] ??= freshCat();
}
