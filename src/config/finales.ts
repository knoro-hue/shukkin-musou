import type { StyleId } from './moves';

/**
 * 必殺技と大技の締め。武器の系統ごとに違う形を持ち、共通の爆発は使わない。
 *   fist 拳圧の波紋 / kick 風圧の輪と叩きつけ / iai 一直線の断絶線 / lattice 格子の斬り跡 / stars 刺さった星が順に光る
 *   shell 弾道と薬莢 / pierce 突き抜ける矢の光 / seal 手のひらの魔方陣と収束光 / thrust 槍の一線 / quake 地割れ
 */
export type FinaleKind =
  'fist' | 'kick' | 'iai' | 'lattice' | 'stars' | 'shell' | 'pierce' | 'seal' | 'thrust' | 'quake';
export interface Finale {
  kind: FinaleKind;
  /** 必殺技の間の、空の色 */ dark: number;
  /** 相手の飛び方：押し出す勢いと打ち上げる勢い（m/秒） */ knock: number;
  lift: number;
  /** 自分から見て真横へ飛ばす */ side?: boolean;
  /** 打ち上げた後、床へ叩きつける */ slam?: boolean;
  /** 痺れて、次の番が遅れる */ numb?: boolean;
  /** 締めで時間が止まる長さと、その後のゆっくりの長さ（秒） */ stop: number;
  slow: number;
}
export const FINALES: Record<StyleId, Finale> = {
  fists: { kind: 'fist', dark: 0x5a1a08, knock: 17, lift: 3.4, side: true, stop: 0.16, slow: 0.6 },
  legs: { kind: 'kick', dark: 0x0a4a3c, knock: 5, lift: 10, slam: true, stop: 0.13, slow: 0.7 },
  harisen: { kind: 'iai', dark: 0x20242c, knock: 7, lift: 4, stop: 0.24, slow: 0.95 },
  rulers: { kind: 'lattice', dark: 0x2c1460, knock: 8, lift: 5.4, stop: 0.14, slow: 0.7 },
  cards: { kind: 'stars', dark: 0x4a1030, knock: 2.4, lift: 2.4, numb: true, stop: 0.1, slow: 0.6 },
  stapler: { kind: 'shell', dark: 0x083c48, knock: 9, lift: 3, stop: 0.11, slow: 0.5 },
  bow: { kind: 'pierce', dark: 0x103458, knock: 13, lift: 4.4, stop: 0.18, slow: 0.75 },
  psy: { kind: 'seal', dark: 0x2a1a5c, knock: 10, lift: 6.4, stop: 0.15, slow: 0.7 },
  umbrella: { kind: 'thrust', dark: 0x0c2c60, knock: 13, lift: 5.4, stop: 0.13, slow: 0.7 },
  hammer: { kind: 'quake', dark: 0x4a2c04, knock: 8, lift: 8.4, stop: 0.16, slow: 0.7 },
};
