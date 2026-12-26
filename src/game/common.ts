import type { NodeId } from '../config/arms';
import type { Style } from '../config/moves';
import type { Theme } from '../config/stages';

export type Mode =
  | 'title'
  | 'play'
  | 'talk'
  | 'focus'
  | 'encounter'
  | 'victory'
  | 'intro'
  | 'reveal'
  | 'finisher'
  | 'lift'
  | 'ending'
  | 'dead'
  | 'home'
  | 'result';
/** 次の時刻まで暗転する演出などで、操作を受けない状態も lift に含める */
export const INTRO_SEC = 2.4;
/** 駅舎を背にした登場の構図 */
export const STATION_SHOT = { x: 0, y: 2.75, z: 7, dist: 6.4, height: 1.25, yaw: Math.PI };
/** 景色の明るさ。evening は帰り道 */
export const LIGHTS: Record<
  Theme | 'evening',
  { sky: number; ground: number; key: number; bg: number; near: number; far: number }
> = {
  akiba: { sky: 0xdcecff, ground: 0xb8a890, key: 0xfff0d0, bg: 0xb4dcf0, near: 60, far: 330 },
  evening: { sky: 0xe0b8d8, ground: 0xa07880, key: 0xffb070, bg: 0xf0b89c, near: 50, far: 300 },
  office: { sky: 0xfff2e0, ground: 0xa89078, key: 0xffe8cc, bg: 0xe0ceb0, near: 30, far: 80 },
  home: { sky: 0xffffff, ground: 0xe4d8c4, key: 0xffe4b8, bg: 0xf2e6cc, near: 30, far: 80 },
  top: { sky: 0xd8b0a0, ground: 0x4a2830, key: 0xffd8b0, bg: 0x1e0c12, near: 22, far: 60 },
};
export interface GoalInfo {
  title: string;
  text: string;
  x: number;
  z: number;
  y: number;
  id: string;
}

/** 分を時刻の文字にする */
export const hm = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
/** 弱だけを押し続けたときの技の並び */
export const comboKeys = (s: Style, has: (n: NodeId) => boolean) => {
  const out: string[] = [];
  for (let k: string | undefined = s.start.l; k && !out.includes(k); k = s.moves[k].l) {
    const { need } = s.moves[k];
    if (need && !has(need)) break;
    out.push(k);
  }
  return out;
};
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
