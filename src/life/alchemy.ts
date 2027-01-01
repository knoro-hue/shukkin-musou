import { ALCHEMY, FX, FX_IDS, type FxId, type Grade } from '../config/affix';
import type { GearId } from '../config/weapons';
import { armState, formOf, slotsOf, type Slot } from './arms';
import { myCat } from './cats';
import { abilitiesOf, traitsOf } from './crystal';
import type { Life } from './life';

type Rnd = () => number;
/** S・A・Bの出る確率。猫が育つほど上がり、結晶盤の「錬金の極意」でAとSが2倍になる */
export function oddsOf(l: Life): [s: number, a: number, b: number] {
  const { lv } = myCat(l),
    k = abilitiesOf(l).has('jewel') ? 2 : 1;
  return [ALCHEMY.s(lv) * k, ALCHEMY.a(lv) * k, ALCHEMY.b(lv)];
}
/** 能力を1つ、無作為に決める。used にある能力とは重ならない */
export function rollSlot(l: Life, used: FxId[], r: Rnd = Math.random): Slot {
  const special = r() < ALCHEMY.special,
    pool = FX_IDS.filter((id) => !!FX[id].special === special && !used.includes(id)),
    id = pool[Math.min(pool.length - 1, Math.floor(r() * pool.length))],
    [s, a, b] = oddsOf(l),
    v = r();
  return { id, g: (v < s ? 3 : v < s + a ? 2 : v < s + a + b ? 1 : 0) as Grade };
}
/** 固定した数 */
export const locksOf = (l: Life, g: GearId) => armState(l, g).fx.filter((q) => q.lock).length;
/** 1回の値段。固定した数＋1倍。結晶盤で安くなる */
export const alchemyYen = (l: Life, g: GearId) =>
  Math.round((ALCHEMY.yen[formOf(armState(l, g))] * (1 + locksOf(l, g))) / (1 + traitsOf(l).gem) / 100) * 100;

/** 猫錬金。できたら空文字、できなければ理由を返す */
export function transmute(l: Life, g: GearId, r: Rnd = Math.random): string {
  const s = armState(l, g),
    n = slotsOf(s),
    keep = s.fx.filter((q) => q.lock),
    cost = alchemyYen(l, g);
  if (keep.length >= n) return '全て固定してある';
  if (l.money < cost) return 'お金が足りない';
  l.money -= cost;
  // 固定した能力は、いまの場所に残す
  const used = keep.map((q) => q.id);
  s.fx = Array.from({ length: n }, (_, i) => {
    if (s.fx[i]?.lock) return s.fx[i];
    const q = rollSlot(l, used, r);
    used.push(q.id);
    return q;
  });
  return '';
}
/** 枠が増えたとき、増えた分だけを埋める。1本にまとめる前の武器に付いていた能力があれば、それを先に使う */
export function fillNew(l: Life, g: GearId, r: Rnd = Math.random): Slot | null {
  const s = armState(l, g);
  if (s.fx.length >= slotsOf(s)) return null;
  const used = s.fx.map((q) => q.id),
    old = s.spare?.find((q) => !used.includes(q.id)),
    q = old ?? rollSlot(l, used, r);
  s.spare = s.spare?.filter((o) => o !== old && o.id !== q.id);
  if (!s.spare?.length) delete s.spare;
  s.fx.push(q);
  return q;
}
export function lockSlot(l: Life, g: GearId, i: number): string {
  const q = armState(l, g).fx[i];
  if (!q) return '空いている枠は固定できない';
  if (q.lock) delete q.lock;
  else q.lock = true;
  return '';
}
/** 固定し忘れている、Sランクの能力 */
export const atRisk = (l: Life, g: GearId) => armState(l, g).fx.find((q) => q.g === 3 && !q.lock);
/** 空いた枠があり、錬金できるお金もある */
export const canBrew = (l: Life) =>
  armState(l, l.gear).fx.length < slotsOf(armState(l, l.gear)) && l.money >= alchemyYen(l, l.gear);
