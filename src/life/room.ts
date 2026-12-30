import { EASE, FURNITURE, SLOT_IDS, type SlotId } from '../config/room';
import type { Life } from './life';

/** 置いてある家具の番号と、持っている家具の番号 */
export type Room = Record<SlotId, number>;
export type Owned = Record<SlotId, number[]>;
const each = <T>(v: () => T) => Object.fromEntries(SLOT_IDS.map((s) => [s, v()])) as Record<SlotId, T>;
export const freshRoom = (): Room => each(() => 0);
export const freshOwned = (): Owned => each(() => [0]);

const sum = (r: Room, k: 'ease' | 'cat') => SLOT_IDS.reduce((n, s) => n + (FURNITURE[s][r[s]][k] ?? 0), 0);
export const comfort = (r: Room) => sum(r, 'ease');
export const catComfort = (r: Room) => sum(r, 'cat');
export const easeHp = (r: Room) => Math.round(comfort(r) * EASE.hp);
export const easeGauge = (r: Room) => Math.round(comfort(r) * EASE.gauge);

/** 家具を置く。持っていなければ買う。できたら空文字、できなければ理由 */
export function furnish(l: Life, s: SlotId, i: number): string {
  const d = FURNITURE[s][i];
  if (!d) return 'その家具は無い';
  if (!l.furniture[s].includes(i)) {
    if (l.money < d.price) return 'お金が足りない';
    l.money -= d.price;
    l.furniture[s].push(i);
  }
  l.room[s] = i;
  return '';
}
/** 古い保存に無い項目を補い、壊れた値を直す */
export function reviveRoom(l: Life) {
  l.furniture = { ...freshOwned(), ...l.furniture };
  l.room = { ...freshRoom(), ...l.room };
  for (const s of SLOT_IDS) {
    l.furniture[s] = [...new Set([0, ...l.furniture[s].filter((i) => FURNITURE[s][i])])];
    if (!l.furniture[s].includes(l.room[s])) l.room[s] = 0;
  }
}

/** テレビの画面の [居間の壁からの距離, 高さ, 奥行きの位置, 幅, 高さ]。レコード棚を置いていれば null */
const SCREENS: ([number, number, number, number, number] | null)[] = [
  [0.29, 0.88, -1.5, 1.25, 0.7],
  [0.29, 1.12, -1.5, 0.84, 0.46],
  [0.165, 1.22, -1.4, 2.06, 1.16],
  null,
];
export const screenOf = (r: Room) => SCREENS[r.media];
