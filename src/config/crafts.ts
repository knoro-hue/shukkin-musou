import type { KeyId } from './keys';
import { PACE } from './key';

/**
 * 手付けの技の時間割。動き（keys.ts）・当たり・カメラ・文字の出番を、ここの秒で合わせる。
 * 技を増やすときは、keys.ts に姿勢を足し、ここに1つ書いて、moves.ts の技に craft を付ける
 */
export interface CraftHit {
  /** 当たる時刻（秒。keys の時刻と同じ時計） */ at: number;
  /** 振り抜きの長さ */ whip: number;
  /** 当たって止まる長さ */ stop: number;
  /** 打つ部位。光と軌跡は、ここから出る */ by: 'handL' | 'handR' | 'legL2' | 'legR2' | 'footR';
  /** 相手のやられ動作 */ show: KeyId;
  /** 途中の一撃で、後ろへ滑らせる勢い（m/秒） */ push?: number;
  /** 飛ばす勢いと、打ち上げる勢い（m/秒） */ fling?: readonly [number, number];
}
export interface Craft {
  keys: KeyId;
  /** 相手の中心から離れて立つ距離（m） */ gap: number;
  /** 走り込みの最後の、技の中で進む距離（m）。keys の始まりの腰の位置と合わせる */ run: number;
  hits: readonly CraftHit[];
  /** 締めの後、決めの形で残る時刻まで */ end: number;
  /** 名乗りと走り込みの速さの倍率 */ fast: number;
  /** 最初の一撃を打つ前に、力をためる間 */ charge: readonly [number, number];
}
export const CRAFTS = {
  kaijin: {
    keys: 'kaijin',
    gap: 0.92,
    run: 0.5,
    hits: [
      { at: PACE.kaijin(0.34), whip: 0.08, stop: 0.11, by: 'handR', show: 'gut', push: 1.9 },
      { at: PACE.kaijin(0.94), whip: 0.12, stop: 0.17, by: 'legL2', show: 'chin', fling: [4.6, 7.2] },
    ],
    end: PACE.kaijin(1.78),
    fast: 2,
    charge: [0.1, PACE.kaijin(0.24)],
  },
} as const satisfies Record<string, Craft>;
export type CraftId = keyof typeof CRAFTS;

export const CRAFT = {
  /** 名乗り。その戦いで初めてなら詠唱と顔のカットインを入れ、2回目からは一呼吸だけ */
  vow: { first: 0.75, cutin: 0.7, again: 0.4 },
  /** 当たってから、数字と擬音・決め台詞の字幕を出すまで（秒。止め絵の間は進まない） */ hush: 0.03,
  verse: 0.12,
  /** 締めの後のスロー */ slow: { rate: 0.3, sec: 0.3 },
  /** 打たれた体の、止め絵の間の震え（m） */ shiver: 0.022,
  /** 腹を打たれて、折れたままこらえる長さ。その間に締めが入る */ hold: 0.95,
  /** 飛びのいて、構えの位置へ戻るまで */ back: 0.24,
};
