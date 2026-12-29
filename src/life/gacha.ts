import { KINDS, RANK_MAX, SHARDS } from '../config/arms';
import { GACHA, GOODS3, GOODS4, type Goods } from '../config/gacha';
import { WEAPONS, type GearId } from '../config/weapons';
import { FOUND_IDS, orbName, type OrbId } from '../config/orbs';
import { armState } from './arms';
import { addOrb } from './orbs';
import { yen, type Life } from './life';

export interface Prize {
  star: 3 | 4 | 5;
  name: string;
  /** 重なったときや、初めての武器のときの一言 */ note: string;
  gear?: GearId;
  goods?: Goods;
  orb?: OrbId;
  fresh?: boolean;
}
type Rnd = () => number;
const GEARS = Object.keys(KINDS) as GearId[];
/** ★ごとの武器の種類 */
export const armsOf = (star: 4 | 5) =>
  GEARS.flatMap((g) => KINDS[g].flatMap((k, i) => (i && !!k.prize === (star === 5) ? [{ g, i }] : [])));

/** 武器を受け取る。重なったらランクが上がる */
export function giveArm(l: Life, g: GearId, i: number, star: 4 | 5): Prize {
  const s = armState(l, g),
    name = KINDS[g][i].name;
  if (!s.kinds.includes(i)) {
    s.kinds.push(i);
    const first = !l.owned.includes(g);
    if (first) l.owned.push(g);
    s.kind = i;
    return { star, name, gear: g, fresh: true, note: first ? '初めての武器' : `${WEAPONS[g].name}の新しい種類` };
  }
  const up = Math.min(Math.max(0, RANK_MAX - s.rank), star === 5 ? GACHA.dupe5 : GACHA.dupe4);
  if (up) {
    s.rank += up;
    return { star, name, gear: g, note: `重なった：ランク+${up}` };
  }
  const id = star === 5 ? 'lr' : 'top';
  l.shards[id] = (l.shards[id] ?? 0) + 1;
  return { star, name, gear: g, note: `重なった：${SHARDS[id].name}` };
}
const goods = (l: Life, list: Goods[], star: 3 | 4, r: Rnd): Prize => {
  let v = r() * list.reduce((n, q) => n + q.w, 0);
  const d = list.find((q) => (v -= q.w) < 0) ?? list[0];
  if (d.orb) {
    const id = FOUND_IDS[Math.min(FOUND_IDS.length - 1, Math.floor(r() * FOUND_IDS.length))];
    if (addOrb(l, id)) return { star, goods: d, orb: id, name: orbName(id), note: '魔晶石' };
    // もう持てないときは、星晶のカケラに替わる
    l.shards.trump = (l.shards.trump ?? 0) + 1;
    return { star, goods: { shard: 'trump', n: 1, w: 0 }, name: SHARDS.trump.name, note: '石がいっぱい：×1' };
  }
  if (d.money) l.money += d.money;
  if (d.shard) l.shards[d.shard] = (l.shards[d.shard] ?? 0) + d.n;
  return {
    star,
    goods: d,
    name: d.shard ? SHARDS[d.shard].name : '臨時手当',
    note: d.shard ? `×${d.n}` : yen(d.money!),
  };
};
/** 福引を回す。ジェムが足りなければ null */
export function draw(l: Life, n: 1 | 10, r: Rnd = Math.random): Prize[] | null {
  const cost = n === 10 ? GACHA.ten : GACHA.single;
  if (l.gems < cost) return null;
  l.gems -= cost;
  const out: Prize[] = [];
  for (let i = 0; i < n; i++) {
    const v = r();
    let star: 3 | 4 | 5 = v < GACHA.rate5 ? 5 : v < GACHA.rate5 + GACHA.rate4 ? 4 : 3;
    l.pity++;
    if (l.pity >= GACHA.pity) star = 5;
    // 10回分なら、★4以上が必ず1つ入る
    else if (star === 3 && i === 9 && out.every((q) => q.star === 3)) star = 4;
    if (star === 5) l.pity = 0;
    if (star === 5 || (star === 4 && r() < GACHA.arm4)) {
      const list = armsOf(star as 4 | 5),
        q = list[Math.min(list.length - 1, Math.floor(r() * list.length))];
      out.push(giveArm(l, q.g, q.i, star as 4 | 5));
    } else out.push(goods(l, star === 4 ? GOODS4 : GOODS3, star as 3 | 4, r));
  }
  return out;
}
