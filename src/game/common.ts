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
  /** 冒頭の場面 */
  | 'reel'
  /** エレベーターの映像 */
  | 'ride'
  | 'ending'
  | 'dead'
  | 'home'
  | 'result';
/** 次の時刻まで暗転する演出などで、操作を受けない状態も lift に含める */
/** 名のある相手の登場：歩み寄る → 武器を振り上げる → 振り下ろして姿を現す → 主人公が抜く、の区切り（秒） */
export const INTRO = { raise: 1.5, show: 2.2, end: 3.9 };
/** 駅舎を背にした登場の構図 */
export const STATION_SHOT = { x: 0, y: 2.75, z: 7, dist: 6.4, height: 1.25, yaw: Math.PI };
/** 景色の明るさ。evening は帰り道 */
export const LIGHTS: Record<
  Theme | 'evening' | 'night',
  { sky: number; ground: number; key: number; bg: number; near: number; far: number }
> = {
  akiba: { sky: 0xdcecff, ground: 0xb8a890, key: 0xfff0d0, bg: 0xb4dcf0, near: 60, far: 330 },
  evening: { sky: 0xe0b8d8, ground: 0xa07880, key: 0xffb070, bg: 0xf0b89c, near: 50, far: 300 },
  night: { sky: 0x98a0bc, ground: 0x565672, key: 0xd8d8e8, bg: 0x121a34, near: 40, far: 260 },
  office: { sky: 0xf6f9ff, ground: 0xb4bac8, key: 0xffffff, bg: 0xdfe5ee, near: 30, far: 80 },
  home: { sky: 0xffffff, ground: 0xffffff, key: 0xfffdfa, bg: 0xf4f4f3, near: 30, far: 80 },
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
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
