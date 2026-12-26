import { ELEMENT, type ElementDef } from '../config/elements';
import { ORB_IDS, ORBS, SOCKET, type LinkId, type OrbId, type SpellId, type TraitId } from '../config/orbs';
import type { GearId } from '../config/weapons';
import { armState, type ArmState } from './arms';
import type { Life } from './life';

/** 持っている魔晶石。uid は石ごとの番号で、穴にはこの番号を書く */
export interface Orb {
  uid: number;
  id: OrbId;
  xp: number;
}
export const orbLv = (o: Orb) => (o.xp >= SOCKET.xp[2] ? 3 : o.xp >= SOCKET.xp[1] ? 2 : 1);
/** 次のレベルまでの割合。最高なら1 */
export const orbNext = (o: Orb) => {
  const lv = orbLv(o);
  return lv === 3 ? 1 : (o.xp - SOCKET.xp[lv - 1]) / (SOCKET.xp[lv] - SOCKET.xp[lv - 1]);
};
export const orbName = (o: Orb) => ORBS[o.id].spell?.[orbLv(o) - 1] ?? ORBS[o.id].name;
export const socketsOf = (rank: number) => SOCKET.at.filter((r) => rank >= r).length;
const uid = (l: Life) => Math.max(0, ...l.orbs.map((o) => o.uid)) + 1;
const find = (l: Life, u: number | undefined) => (u ? l.orbs.find((o) => o.uid === u) : undefined);

/** 石を手に入れる。もう持てなければ null */
export function addOrb(l: Life, id: OrbId): Orb | null {
  if (l.orbs.length >= SOCKET.max || l.orbs.filter((o) => o.id === id).length >= SOCKET.same) return null;
  const o = { uid: uid(l), id, xp: 0 };
  l.orbs.push(o);
  return o;
}
/** 買う。できたら空文字 */
export function buyOrb(l: Life, id: OrbId): string {
  if (l.money < ORBS[id].price) return 'お金が足りない';
  if (!addOrb(l, id)) return 'これ以上は持てない';
  l.money -= ORBS[id].price;
  return '';
}
/** 強敵が落とす石 */
export function dropOrb(l: Life, r: () => number = Math.random): Orb | null {
  return r() < SOCKET.drop ? addOrb(l, ORB_IDS[Math.floor(r() * ORB_IDS.length)]) : null;
}
/** どの武器にはめてあるか */
export const wornOn = (l: Life, u: number) =>
  (Object.entries(l.arms) as [GearId, ArmState][]).find(([, s]) => s.slots.includes(u))?.[0] ?? null;

/** 穴にはめる。u が 0 なら外す。ほかの穴にはめてあった石は、そこから移す */
export function setOrb(l: Life, g: GearId, slot: number, u: number): string {
  const s = armState(l, g);
  if (slot >= socketsOf(s.rank)) return `ランク${SOCKET.at[slot]}で開く`;
  if (u && !find(l, u)) return 'その石は持っていない';
  if (u)
    for (const q of Object.values(l.arms)) {
      const i = q.slots.indexOf(u);
      if (i >= 0) q.slots[i] = 0;
    }
  while (s.slots.length <= slot) s.slots.push(0);
  s.slots[slot] = u;
  return '';
}
/** はめてある石。穴の順で、空きは null */
export function setOrbs(l: Life, g: GearId): (Orb | null)[] {
  const s = armState(l, g);
  return Array.from({ length: socketsOf(s.rank) }, (_, i) => find(l, s.slots[i]) ?? null);
}

/** 戦いで使う魔法。支援の効き目まで計算してある */
export interface Spell {
  uid: number;
  id: SpellId;
  name: string;
  lv: number;
  /** 癒しでは null */ el: ElementDef | null;
  value: number;
  r: number;
  hits: number;
  cd: number;
  /** 0 なら効き目なし */
  all: number;
  twin: number;
  drain: number;
}
export function spellsOf(l: Life, g: GearId): Spell[] {
  const S = setOrbs(l, g);
  return S.flatMap((o, i) => {
    if (!o || ORBS[o.id].kind !== 'magic') return [];
    const d = ORBS[o.id],
      lv = orbLv(o),
      pair = S[i ^ 1],
      link = (id: LinkId) => (pair?.id === id ? ORBS[id].value[orbLv(pair) - 1] : 0);
    return [
      {
        uid: o.uid,
        id: o.id as SpellId,
        name: orbName(o),
        lv,
        el: d.el ? ELEMENT[d.el] : null,
        value: d.value[lv - 1],
        r: d.r?.[lv - 1] ?? 0,
        hits: d.hits?.[lv - 1] ?? 1,
        cd: d.cd! * (link('swift') || 1),
        all: link('all'),
        twin: link('twin'),
        drain: link('drain'),
      },
    ];
  });
}
/** 能力の石の効き目の合計 */
export function traitsOf(l: Life, g: GearId): Record<TraitId, number> {
  const out: Record<TraitId, number> = { power: 0, keen: 0, life: 0, zeal: 0, haste: 0, guard: 0 };
  for (const o of setOrbs(l, g)) if (o && o.id in out) out[o.id as TraitId] += ORBS[o.id].value[orbLv(o) - 1];
  return out;
}
/** はめてある石を育てる。レベルが上がった石を返す */
export function growOrbs(l: Life, g: GearId, xp: number): Orb[] {
  return setOrbs(l, g).filter((o): o is Orb => {
    if (!o) return false;
    const was = orbLv(o);
    o.xp = Math.min(SOCKET.xp[2], o.xp + xp);
    return orbLv(o) > was;
  });
}
/** はじめに持っている石。炎と拡散を、つながった穴にはめておく */
export function starterOrbs(l: Life) {
  l.orbs = [
    { uid: 1, id: 'fire', xp: 0 },
    { uid: 2, id: 'all', xp: 0 },
  ];
  armState(l, l.gear).slots = [1, 2];
}
/** 古い保存に石が無ければ配り、壊れた値を直す */
export function reviveOrbs(l: Life) {
  if (!Array.isArray(l.orbs)) {
    for (const s of Object.values(l.arms)) s.slots = [];
    starterOrbs(l);
    return;
  }
  const seen = new Set<number>();
  l.orbs = l.orbs
    .filter((o) => o && o.id in ORBS && o.uid > 0 && !seen.has(o.uid) && !!seen.add(o.uid))
    .slice(0, SOCKET.max)
    .map((o) => ({ uid: o.uid, id: o.id, xp: Math.max(0, Math.min(SOCKET.xp[2], Number(o.xp) || 0)) }));
  const used = new Set<number>();
  for (const s of Object.values(l.arms))
    s.slots = s.slots.map((u) => (seen.has(u) && !used.has(u) && !!used.add(u) ? u : 0));
}
