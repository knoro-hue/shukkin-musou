import type { Slot } from './voice';

/**
 * 超能力（魔導書）の、ふつうの術の時間割。
 *   右を向いて本を読む → 顔のカットイン → 体だけを相手へ回す → 左手を伸ばす → 発動と決め台詞
 * 大魔法・必殺技・奥義（本をしまい、両手を合わせて両手で放つ）は、この時間割を使わない
 */
export type CastCue =
  /** 右を向き、本を開いて読み始める */
  | 'ON_CAST_START'
  /** 詠唱の声と字幕 */
  | 'CHANT_VOICE'
  /** 顔のカットイン */
  | 'CUTIN'
  /** 腰と背骨だけを相手へ回す */
  | 'TORSO_TURN'
  /** 左手を相手へ伸ばす */
  | 'LEFT_HAND'
  /** 左の手のひらから術が出る。決め台詞もここ */
  | 'ON_SPECIAL_RELEASE';
export interface CastKey {
  /** 全体を 0〜1 としたときの時刻 */ at: number;
  cue: CastCue;
  /** ここから取る姿勢（形は rites.ts） */ pose?: 'chant' | 'aim' | 'release';
  /** ここで切り替えるカメラ */ shot?: 'recite' | 'cast';
  /** 声のスロット */ voice?: Slot;
  /** 術が出る骨 */ socket?: 'handL';
}
export interface CastLine {
  /** 全体の長さ（秒） */ sec: number;
  keys: CastKey[];
}
export const CASTS = {
  /** 技と、宝珠の魔法 */
  tech: {
    sec: 2.75,
    keys: [
      { at: 0, cue: 'ON_CAST_START', pose: 'chant', shot: 'recite' },
      { at: 0.04, cue: 'CHANT_VOICE', voice: 'chant' },
      { at: 0.3, cue: 'CUTIN' },
      { at: 0.7, cue: 'TORSO_TURN', pose: 'aim', shot: 'cast' },
      { at: 0.75, cue: 'LEFT_HAND', pose: 'release' },
      { at: 0.8, cue: 'ON_SPECIAL_RELEASE', voice: 'cutin', socket: 'handL' },
    ],
  },
  /** 通常攻撃。毎回見るものなので、詠唱の声とカットインは省いて短くする */
  attack: {
    sec: 1.5,
    keys: [
      { at: 0, cue: 'ON_CAST_START', pose: 'chant', shot: 'recite' },
      { at: 0.5, cue: 'TORSO_TURN', pose: 'aim', shot: 'cast' },
      { at: 0.6, cue: 'LEFT_HAND', pose: 'release' },
      { at: 0.7, cue: 'ON_SPECIAL_RELEASE', voice: 'shout', socket: 'handL' },
    ],
  },
} satisfies Record<string, CastLine>;
/** 詠唱の前半（字幕）と後半（カットイン）、発動の決め台詞。声の鍵は並び順に chant-1〜、release-1〜 */
export const VERSES: { chant: [string, string]; release: string }[] = [
  { chant: ['集え、虚空に眠る億の星屑よ', '我が左手に宿り、因果の鎖を断て'], release: 'ひれ伏せ。これが虚空の答えだ' },
  { chant: ['応えよ、誰にも見えざる王の手', 'その指先で、世の理を握り潰せ'], release: '終わりだ。砕け散れ' },
  { chant: ['開け、閉ざされし星の門', '禁じられた七つ目の頁を、今ここに'], release: '頁は閉じた。墜ちろ' },
];
