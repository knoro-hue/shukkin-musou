import { chain, OUT, type Key } from './key';
import type { StyleId } from './moves';

/**
 * 変身の動きと言葉。姿勢の書き方は keys.ts と同じ。
 * veil は変身の前
 */
const ease: Omit<Key, 't'> = {
    hip: [0, 0, 0],
    turn: [0, 0, 0],
    chest: [0, 0, 0],
    head: [0, 0, 0],
    L: [0.25, 0.76, 0.04],
    R: [-0.25, 0.76, 0.04],
    fL: [0.09, 0.03, 0],
    fR: [-0.09, -0.03, 0],
    eL: OUT,
    eR: OUT,
  },
  /** 光が弾けた瞬間の、両腕を開いた姿。どの武器の構えも、ここから続く */
  burst: Omit<Key, 't'> = {
    ...ease,
    hip: [0, 0.01, 0.02],
    chest: [0, -0.18, 0],
    head: [0, -0.16, 0],
    L: [0.5, 1.02, -0.08],
    R: [-0.5, 1.02, -0.08],
    fL: [0.11, 0.05, 0.1],
    fR: [-0.11, -0.05, 0.1],
  };

export const SHOW_KEYS = {
  /** 変身の前。胸に手を当てて目を伏せ、光と一緒に両腕を開く */
  veil: chain(
    { t: 0, ...ease },
    {
      t: 0.3,
      hip: [0, -0.03, 0],
      chest: [0, 0.06, 0],
      head: [0, 0.2, 0],
      R: [0.01, 1.2, 0.2],
      eR: [1, -0.7, -0.1],
      L: [0.27, 0.78, -0.03],
    },
    { t: 0.66, hip: [0, -0.05, 0], head: [0, 0.25, 0] },
    { t: 0.8, ...burst, e: 1.5 },
    { t: 1.4, ...burst },
  ),
} satisfies Record<string, Key[]>;
export interface Show {
  /** 構えるときの一言。録音のある、その武器の詠唱から選ぶ */ line: string;
  say: string;
}
export const SHOWS: Record<StyleId, Show> = {
  fists: { line: '裁きの時だ', say: 'chant-fists-2' },
  rulers: {
    line: '夜叉が笑う',
    say: 'chant-rulers-3',
  },
  harisen: { line: '参る', say: 'chant-harisen-1' },
  stapler: {
    line: '舐めるなよ',
    say: 'chant-stapler-3',
  },
  psy: { line: '開け、闇の門', say: 'chant-psy-6' },
};
/**
 * 変身の流れ（秒）。burst で光が弾けて姿が変わり、arms から grown の間に、魔力が手の中で武器の形になる。
 * 構えは、戦いの構えそのもの。言葉を言い終えたら end で戦いが始まる
 */
export const MORPH = { burst: 0.74, arms: 1.15, grown: 1.85, line: 1.95, end: 3.5, skip: 0.35 };
