import type { SHOTS } from '../render/director';
import type { Slot } from './voice';

/**
 * 超能力（魔導書）の、ふつうの術の時間割。時刻はどれも詠唱を始めてからの秒数。
 *   右を向いて本を読む → 顔のカットイン（その裏で体を回し、左手を差し出す）→ 光が手元へ集まる → 息を止める → 解放
 * カットインが終わるときには、もう構えができている。大魔法・奥義・最終奥義は、この時間割を使わない（rites.ts）
 */
export type CastCue =
  /** 右を向き、本を開いて読み始める */
  | 'ON_CAST_START'
  /** 詠唱の声と字幕 */
  | 'CHANT_VOICE'
  /** 顔のカットイン。sec は見せる長さ */
  | 'CUTIN'
  /** 腰と背骨だけを相手へ回す */
  | 'TORSO_TURN'
  /** 左手を相手へ差し出す */
  | 'LEFT_HAND'
  /** まわりの光が、手のひらへ集まる */
  | 'CONVERGE'
  /** 集まりきって、一瞬だけ全てが止まる */
  | 'HOLD'
  /** 左の手のひらから術が出る。決め台詞の最初の一言もここ */
  | 'ON_SPECIAL_RELEASE';
export interface CastKey {
  /** 時刻（秒） */ at: number;
  cue: CastCue;
  /** ここから取る姿勢（形は rites.ts） */ pose?: 'chant' | 'aim' | 'release';
  /** ここで切り替えるカメラ */ shot?: keyof typeof SHOTS & ('recite' | 'cast' | 'gather' | 'unleash');
  /** 続く長さ（秒） */ sec?: number;
  /** 声のスロット */ voice?: Slot;
  /** 術が出る骨 */ socket?: 'handL';
}
export interface CastLine {
  /** 全体の長さ（秒） */ sec: number;
  keys: CastKey[];
}
export const CASTS = {
  tech: {
    sec: 3.72,
    keys: [
      { at: 0, cue: 'ON_CAST_START', pose: 'chant', shot: 'recite' },
      { at: 0.1, cue: 'CHANT_VOICE', voice: 'chant' },
      { at: 1.85, cue: 'CUTIN', sec: 1.15 },
      { at: 2.3, cue: 'TORSO_TURN', pose: 'aim', shot: 'cast' },
      { at: 2.45, cue: 'LEFT_HAND' },
      { at: 3.0, cue: 'CONVERGE', shot: 'gather' },
      { at: 3.48, cue: 'HOLD' },
      { at: 3.6, cue: 'ON_SPECIAL_RELEASE', pose: 'release', shot: 'unleash', voice: 'cutin', socket: 'handL' },
    ],
  },
  /** 通常攻撃。毎回見るものなので、詠唱の声とカットインは省き、同じ流れを短く見せる */
  attack: {
    sec: 1.3,
    keys: [
      { at: 0, cue: 'ON_CAST_START', pose: 'chant', shot: 'recite' },
      { at: 0.55, cue: 'TORSO_TURN', pose: 'aim', shot: 'cast' },
      { at: 0.65, cue: 'LEFT_HAND' },
      { at: 0.85, cue: 'CONVERGE' },
      { at: 1.1, cue: 'HOLD' },
      { at: 1.18, cue: 'ON_SPECIAL_RELEASE', pose: 'release', voice: 'shout', socket: 'handL' },
    ],
  },
} satisfies Record<string, CastLine>;

/** 解放の強さ。技 / 通常攻撃 */
export const PUNCH = {
  tech: {
    /** 放った瞬間に止まる / 着弾で止まる（秒） */ stop: 0.06,
    hit: 0.14,
    /** 放った瞬間 / 着弾の画面の揺れ */ shake: 0.22,
    quake: 0.6,
    /** 画角を外へ広げる勢い（0〜1） */ kick: 1,
    /** 明暗を強め、中心から光を差す強さ（0〜1） */ drama: 1,
    /** 弾が届くまで（秒） */ fly: 0.36,
  },
  attack: { stop: 0.02, hit: 0.05, shake: 0.06, quake: 0.2, kick: 0.35, drama: 0.3, fly: 0.24 },
};
