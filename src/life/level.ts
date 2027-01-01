import { REMATCH, DROPS } from '../config/arms';
import { FOE_GROW, RARES, RARE_IDS, REWARD, type RareId, type SpoilId } from '../config/battle';
import { growthOf } from './might';
import { PLUS } from '../config/plus';
import { weekOf, type Life } from './life';

type Rnd = () => number;
/** その週の、敵のふつうのレベル。週がたつほど、結晶盤を灯すほど上がる */
export const tideOf = (l: Life) =>
  l.foeLv ??
  Math.round(1 + (weekOf(l.day) - 1) * FOE_GROW.week) +
    (l.plus ? PLUS.foe : 0) +
    Math.floor(l.web.length / FOE_GROW.web);
/** 敵のレベル。週ごとに上がり、強敵は倒すたびにさらに1つ上がる */
export const foeLevel = (l: Life, id: SpoilId, who?: string) =>
  Math.max(1, tideOf(l) + REWARD[id].lv + (who && who in DROPS ? Math.min(REMATCH.max, l.felled[who] ?? 0) : 0));
/** レベルによる強さの倍率 */
export const foeScale = (lv: number) => ({
  hp: 1 + (lv - 1) * FOE_GROW.hp,
  power: 1 + (lv - 1) * FOE_GROW.power,
  yen: 1 + (lv - 1) * FOE_GROW.yen,
});
/**
 * 実際に掛ける強さ。レベルによる倍率と、主人公の育ち具合（might.ts）に合わせた倍率の、大きい方。
 * 育った分の少しだけは主人公の得になり、週がたつとその分も追いつかれる
 */
export function foeForce(l: Life, id: SpoilId, who?: string) {
  const lv = foeLevel(l, id, who),
    a = foeScale(lv);
  if (l.foeLv !== undefined) return { lv, hp: a.hp * FOE_GROW.tough, power: a.power, guard: 1, pace: 1 };
  const g = growthOf(l),
    M = FOE_GROW.match,
    t = tideOf(l) - 1,
    own = foeScale(1 + Math.max(0, lv - 1 - t));
  return {
    lv,
    hp: FOE_GROW.tough * Math.max(a.hp, g.atk ** M.keep * (1 + t * M.hp) * own.hp),
    power: Math.max(a.power, g.def ** M.keep * (1 + t * M.power) * own.power),
    guard: g.crush ** M.keep,
    pace: g.pace ** M.pace,
  };
}
/** レア敵の抽選。more は運による出やすさ。珍しい方から順に当てはめる */
export function rollRare(more = 1, r: Rnd = Math.random): RareId | null {
  let k = r();
  for (const id of [...RARE_IDS].reverse()) if ((k -= RARES[id].chance * more) < 0) return id;
  return null;
}
