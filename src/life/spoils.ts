import { gainsOf } from '../config/wear';
import { DROPS, type ShardId } from '../config/arms';
import {
  SHARD_ODDS,
  LEGEND_LR,
  PARTY_BONUS,
  RARES,
  BONUS,
  REWARD,
  type RareId,
  type Reward,
  type SpoilId,
} from '../config/battle';
import { CAT } from '../config/cats';
import { extra, loot } from './arms';
import { growCat, myCat } from './cats';
import { foeScale, tideOf } from './level';
import type { Life } from './life';
import { bodyOf } from './total';

type Rnd = () => number;
/** 倒した相手 */
export interface Fallen {
  id: SpoilId;
  who?: string;
  lv: number;
  rare?: RareId | null;
}
/** 戦利品のまとめ。受け取った後の値なので、画面はこれを並べるだけでよい */
export interface Spoils {
  yen: number;
  shards: Partial<Record<ShardId, number>>;
  /** 育った猫のレベル */ cat: number;
}

/** カケラのかたまり1つの数 */
const LUMP = 50;
/** 倒した相手の分をまとめて受け取る。crowd は、道をふさぐ集団を全員どかしたとき */
export function collect(l: Life, list: Fallen[], crowd = false, r: Rnd = Math.random): Spoils {
  const s: Spoils = { yen: 0, shards: {}, cat: 0 },
    shard = (id: ShardId, n: number) => {
      s.shards[id] = (s.shards[id] ?? 0) + n;
    },
    any = <T>(a: T[]) => a[Math.floor(r() * a.length)],
    take = (q: Reward, k: ReturnType<typeof foeScale>, rare: (typeof RARES)[RareId] | null) => {
      s.yen += Math.round(((q.yen[0] + (q.yen[1] - q.yen[0]) * r()) * k.yen * (rare?.yen ?? 1)) / 100) * 100;
      // 1個ずつ種類を決めるので、いろいろなカケラが混ざって出る
      for (let i = (r() < q.shard ? q.n : 0) + (rare?.shard ?? 0); i > 0; i--) shard(any(SHARD_ODDS), 1);
      if (rare?.legend) shard('lr', LEGEND_LR);
      // カケラのかたまり
      if (r() < q.lump + (rare?.lump ?? 0)) shard(any(SHARD_ODDS), LUMP);
      if (rare?.legend) s.yen += BONUS.legend;
    };
  let cat = 0;
  for (const f of list) {
    // お金は週ごとに増える。敵ごとの差は、もとの額に含めてある
    const k = { ...foeScale(f.lv), yen: foeScale(tideOf(l)).yen };
    take(REWARD[f.id], k, f.rare ? RARES[f.rare] : null);
    const big = !!f.who && f.who in DROPS,
      got = loot(l, f.who);
    cat += growCat(myCat(l), big ? CAT.rival : CAT.kill);
    for (const [id, n] of extra(f.who, r)) shard(id, n);
    if (!got) continue;
    // 強敵は、決まったカケラと報奨金も落とす
    shard(got.id, got.n);
    s.yen += BONUS.rival;
  }
  if (crowd) take(PARTY_BONUS, foeScale(1), null);
  // 服の能力
  const w = gainsOf(l.outfit, l.closet.on);
  s.yen = Math.round((s.yen * (1 + w.yen)) / 100) * 100;
  // 結晶盤と、武器の能力
  const { traits: t, abilities: a, arm } = bodyOf(l, { hp: 0, power: 1, speed: 1 }),
    { fx } = arm,
    more = a.has('jackpot') ? 1.5 : 1;
  s.yen = Math.round((s.yen * (1 + t.money) * (1 + (fx.wealth ?? 0)) * more) / 100) * 100;
  // 覇晶は武器の素材なので、カケラの割り増しは乗らない
  for (const [id, n] of Object.entries(s.shards) as [ShardId, number][])
    if (id !== 'lr') s.shards[id] = Math.round(n * (1 + t.shard + w.shard) * (1 + (fx.hunt ?? 0)) * more);
  l.money += s.yen;
  for (const [id, n] of Object.entries(s.shards) as [ShardId, number][]) l.shards[id] = (l.shards[id] ?? 0) + n;
  if (cat) s.cat = myCat(l).lv;
  return s;
}
