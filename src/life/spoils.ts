import { OUTFITS } from '../config/heroes';
import { DROPS, type ShardId } from '../config/arms';
import {
  COMMON_SHARDS,
  LEGEND_LR,
  PARTY_BONUS,
  RARES,
  REWARD,
  type RareId,
  type Reward,
  type SpoilId,
} from '../config/battle';
import { CAT } from '../config/cats';
import { DROP_ARM, GACHA } from '../config/gacha';
import { FOUND_IDS, SOCKET } from '../config/orbs';
import { extra, loot } from './arms';
import { growCat, myCat } from './cats';
import { armsOf, giveArm, type Prize } from './gacha';
import { foeScale, gainExp } from './level';
import type { Life } from './life';
import { addOrb, dropOrb, growOrbs, traitsOf, type Orb } from './orbs';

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
  exp: number;
  yen: number;
  gems: number;
  shards: Partial<Record<ShardId, number>>;
  orbs: Orb[];
  arms: Prize[];
  /** 上がったレベル、育った猫のレベル、育った魔晶石 */ ups: number;
  cat: number;
  grown: Orb[];
}

/** 倒した相手の分をまとめて受け取る。crowd は、道をふさぐ集団を全員どかしたとき */
export function collect(l: Life, list: Fallen[], crowd = false, r: Rnd = Math.random): Spoils {
  const s: Spoils = { exp: 0, yen: 0, gems: 0, shards: {}, orbs: [], arms: [], ups: 0, cat: 0, grown: [] },
    shard = (id: ShardId, n: number) => {
      s.shards[id] = (s.shards[id] ?? 0) + n;
    },
    any = <T>(a: T[]) => a[Math.floor(r() * a.length)],
    orb = (o: Orb | null) => o && s.orbs.push(o),
    take = (q: Reward, k: ReturnType<typeof foeScale>, rare: (typeof RARES)[RareId] | null) => {
      s.exp += Math.round(q.exp * k.exp * (rare?.exp ?? 1));
      s.yen += Math.round(((q.yen[0] + (q.yen[1] - q.yen[0]) * r()) * k.yen * (rare?.yen ?? 1)) / 100) * 100;
      // 1個ずつ種類を決めるので、いろいろなカケラが混ざって出る
      for (let i = (r() < q.shard ? q.n : 0) + (rare?.shard ?? 0); i > 0; i--) shard(any(COMMON_SHARDS), 1);
      if (rare?.arm) shard('lr', LEGEND_LR);
      if (r() < q.orb + (rare?.orb ?? 0)) orb(addOrb(l, any(FOUND_IDS)));
      if (rare && r() < rare.arm) armed();
    },
    armed = () => {
      const { g, i } = any(armsOf(4));
      s.arms.push(giveArm(l, g, i, 4));
    };
  let strong = false,
    cat = 0;
  for (const f of list) {
    // お金は主人公の育ち具合で増える。敵ごとの差は、もとの額に含めてある
    const k = { ...foeScale(f.lv), yen: foeScale(Math.max(1, l.lv)).yen };
    take(REWARD[f.id], k, f.rare ? RARES[f.rare] : null);
    const big = !!f.who && f.who in DROPS,
      got = loot(l, f.who);
    cat += growCat(myCat(l), big ? CAT.rival : CAT.kill);
    strong ||= big;
    for (const [id, n] of extra(f.who, r)) shard(id, n);
    if (!got) continue;
    // 強敵は、決まったカケラとジェムも落とす
    shard(got.id, got.n);
    s.gems += GACHA.rival;
    orb(dropOrb(l, r));
    if (r() < DROP_ARM) armed();
  }
  if (crowd) take(PARTY_BONUS, foeScale(1), null);
  // 服装の能力
  if (l.outfit === 'blazer') s.yen = Math.round((s.yen * OUTFITS.blazer.value) / 100) * 100;
  if (l.outfit === 'knit') s.exp = Math.round(s.exp * OUTFITS.knit.value);
  // 魔晶石の能力
  const t = traitsOf(l, l.gear);
  s.yen = Math.round((s.yen * (1 + t.money)) / 100) * 100;
  s.exp = Math.round(s.exp * (1 + t.exp));
  l.money += s.yen;
  l.gems += s.gems;
  for (const [id, n] of Object.entries(s.shards) as [ShardId, number][]) l.shards[id] = (l.shards[id] ?? 0) + n;
  if (cat) s.cat = myCat(l).lv;
  s.grown = list.length ? growOrbs(l, l.gear, (strong ? SOCKET.boss : SOCKET.mob) * list.length) : [];
  s.ups = gainExp(l, s.exp);
  return s;
}
