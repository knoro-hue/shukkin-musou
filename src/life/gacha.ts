import { KINDS, RANK_MAX, SHARDS } from '../config/arms';
import { FORGE } from '../config/affix';
import { GACHA, GOODS } from '../config/gacha';
import { ITEMS, type ItemId } from '../config/items';
import { WEAPONS, type GearId } from '../config/weapons';
import { addPiece, rollFx, titleOfPiece } from './affix';
import { armState, type Piece } from './arms';
import { addItem } from './items';
import type { Life } from './life';

export interface Prize {
  star: 3 | 4 | 5;
  name: string;
  /** 重なったときや、初めての武器のときの一言 */ note: string;
  gear?: GearId;
  kind?: number;
  /** 手に入れた1本 */ piece?: Piece;
  item?: ItemId;
  fresh?: boolean;
}
type Rnd = () => number;
const GEARS = Object.keys(KINDS) as GearId[];
/** ★ごとの武器の種類 */
export const armsOf = (star: 3 | 4 | 5) =>
  GEARS.flatMap((g) => KINDS[g].flatMap((k, i) => ((k.prize ? 5 : i ? 4 : 3) === star ? [{ g, i }] : [])));

/** 武器を1本受け取る。特殊効果はその場で決まる。持っている種類と重なったら、系統のランクも上がる */
export function giveArm(l: Life, g: GearId, i: number, star: 3 | 4 | 5, r: Rnd = Math.random): Prize {
  const s = armState(l, g),
    first = !l.owned.includes(g);
  if (first) {
    l.owned.push(g);
    s.bag = [];
  }
  const fresh = !s.bag.some((q) => q.kind === i),
    piece = addPiece(l, g, i, rollFx(l, star, r)),
    out = { star, name: titleOfPiece(g, piece), gear: g, kind: i, piece };
  if (first) s.use = piece.uid;
  if (fresh) return { ...out, fresh, note: first ? '初めての武器' : `${WEAPONS[g].name}の新しい種類` };
  const up = star === 3 ? 0 : Math.min(Math.max(0, RANK_MAX - s.rank), star === 5 ? GACHA.dupe5 : GACHA.dupe4);
  if (up) {
    s.rank += up;
    return { ...out, note: `${WEAPONS[g].name}のランク+${up}` };
  }
  if (star < 5) return { ...out, note: '' };
  l.shards.lr = (l.shards.lr ?? 0) + 1;
  return { ...out, note: `${SHARDS.lr.name}+1` };
}
const goods = (l: Life, r: Rnd): Prize => {
  let v = r() * GOODS.reduce((n, q) => n + q[2], 0);
  const [id, n] = GOODS.find((q) => (v -= q[2]) < 0) ?? GOODS[0];
  addItem(l, id, n);
  return { star: 3, item: id, name: ITEMS[id].name, note: `×${n}` };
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
    l.craft += FORGE.pull;
    if (l.pity >= GACHA.pity) star = 5;
    // 10回分なら、★4以上が必ず1つ入る
    else if (star === 3 && i === 9 && out.every((q) => q.star === 3)) star = 4;
    if (star === 5) l.pity = 0;
    if (star > 3 || r() < GACHA.arm3) {
      const list = armsOf(star),
        q = list[Math.min(list.length - 1, Math.floor(r() * list.length))];
      out.push(giveArm(l, q.g, q.i, star, r));
    } else out.push(goods(l, r));
  }
  return out;
}
