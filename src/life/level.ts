import { REMATCH, DROPS } from '../config/arms';
import { FOE_GROW, RARES, RARE_IDS, REWARD, type RareId, type SpoilId } from '../config/battle';
import { PLUS } from '../config/plus';
import { weekOf, type Life } from './life';

type Rnd = () => number;
/** その週の、敵のふつうのレベル。主人公の育ち具合には合わせないので、鍛えた分だけ楽になる */
export const tideOf = (l: Life) =>
  l.foeLv ?? Math.round(1 + (weekOf(l.day) - 1) * FOE_GROW.week) + (l.plus ? PLUS.foe : 0);
/** 敵のレベル。週ごとに上がり、強敵は倒すたびにさらに1つ上がる */
export const foeLevel = (l: Life, id: SpoilId, who?: string) =>
  Math.max(1, tideOf(l) + REWARD[id].lv + (who && who in DROPS ? Math.min(REMATCH.max, l.felled[who] ?? 0) : 0));
/** レベルによる強さの倍率 */
export const foeScale = (lv: number) => ({
  hp: 1 + (lv - 1) * FOE_GROW.hp,
  power: 1 + (lv - 1) * FOE_GROW.power,
  yen: 1 + (lv - 1) * FOE_GROW.yen,
});
/** レア敵の抽選。more は運による出やすさ。珍しい方から順に当てはめる */
export function rollRare(more = 1, r: Rnd = Math.random): RareId | null {
  let k = r();
  for (const id of [...RARE_IDS].reverse()) if ((k -= RARES[id].chance * more) < 0) return id;
  return null;
}
