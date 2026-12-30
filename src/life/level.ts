import { REMATCH, DROPS } from '../config/arms';
import { FOE_GROW, LEVEL, RARES, RARE_IDS, REWARD, type RareId, type SpoilId } from '../config/battle';
import { PLUS } from '../config/plus';
import { clamp } from '../core/math';
import type { Life } from './life';

type Rnd = () => number;
/** 次のレベルに必要な経験値 */
export const need = (lv: number) => Math.round(LEVEL.base + LEVEL.step * (lv - 1) ** LEVEL.pow);

/** 経験値を足す。上がったレベルの数を返す */
export function gainExp(l: Life, n: number): number {
  const was = l.lv;
  l.exp += n;
  while (l.lv < LEVEL.max && l.exp >= need(l.lv)) l.exp -= need(l.lv++);
  if (l.lv >= LEVEL.max) l.exp = 0;
  return l.lv - was;
}
/** 敵のレベル。主人公に合わせて上がり、強敵は倒すたびにさらに1つ上がる */
export const foeLevel = (l: Life, id: SpoilId, who?: string) =>
  Math.max(
    1,
    (l.plus ? Math.ceil(l.lv * PLUS.foe) : l.lv) +
      REWARD[id].lv +
      (who && who in DROPS ? Math.min(REMATCH.max, l.felled[who] ?? 0) : 0),
  );
/** レベルによる強さの倍率 */
export const foeScale = (lv: number) => ({
  hp: 1 + (lv - 1) * FOE_GROW.hp,
  power: 1 + (lv - 1) * FOE_GROW.power,
  exp: 1 + (lv - 1) * FOE_GROW.exp,
  yen: 1 + (lv - 1) * FOE_GROW.yen,
});
/** レア敵の抽選。more は運による出やすさ。珍しい方から順に当てはめる */
export function rollRare(more = 1, r: Rnd = Math.random): RareId | null {
  let k = r();
  for (const id of [...RARE_IDS].reverse()) if ((k -= RARES[id].chance * more) < 0) return id;
  return null;
}
/** 古い保存に無い項目を補う */
export function reviveLevel(l: Life) {
  l.lv = clamp(Math.floor(l.lv) || 1, 1, LEVEL.max);
  l.exp = clamp(Math.floor(l.exp) || 0, 0, need(l.lv) - 1);
}
