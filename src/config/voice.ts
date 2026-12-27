import { ARTES } from './artes';
import { SPECIALS } from './specials';
import { UNITS } from './units';

/**
 * 声の設定。音源は voice/<人物の id>/<鍵>.mp3（または .wav .ogg）に置く。
 * 同じ鍵で何種類も言わせるときは <鍵>-1.mp3、<鍵>-2.mp3 …と番号を付ける。置いていない鍵は、何も鳴らさずに進む
 *   詠唱・決め台詞・必殺技・勝利の一言 … 先に書き出した合成音声。軽い響きを付ける
 *   攻撃の掛け声・被弾・やられ声 …… 人の録音。短く、間をあけて鳴らし、手応えは効果音に任せる
 */

/** 音の通り道。それぞれ別の大きさを持ち、最後に1つへまとまる */
export type Bus = 'BGM' | 'SFX' | 'VOICE' | 'CUTIN_VOICE';
export const BUSES: Record<Bus, number> = { BGM: 0.5, SFX: 1, VOICE: 0.75, CUTIN_VOICE: 1 };
/** 声が鳴る間とカットインの間、曲を下げる。to はどこまで、into と out は下げる・戻す速さ（秒） */
export const DUCK = { to: 0.35, into: 0.04, out: 0.35, cutin: 1.1 };

export type Slot = 'shout' | 'line' | 'chant' | 'cutin';
export interface SlotDef {
  bus: Bus;
  /** 大きさ */ gain: number;
  /** 鳴っている声を、同じ大切さの声が止めてよくなるまでの秒数 */ hold: number;
  /** 読み込みを待ってでも言う長さ（秒）。過ぎたら場面に合わないので言わない */ late: number;
  /** 鳴っている間、曲を下げる */ duck: boolean;
  /** 強さ。同じ人の、これより弱いスロットの声を止める。強い声が鳴っている間は出ない */ over: number;
}
export const SLOTS: Record<Slot, SlotDef> = {
  // 攻撃・被弾の短い掛け声
  shout: { bus: 'VOICE', gain: 0.75, hold: 0.28, late: 0.15, duck: false, over: 0 },
  // 勝利の一言・強敵のセリフ
  line: { bus: 'VOICE', gain: 1.2, hold: 0, late: 0.9, duck: true, over: 1 },
  // 長い詠唱
  chant: { bus: 'CUTIN_VOICE', gain: 0.85, hold: 0, late: 0.6, duck: true, over: 1 },
  // 発動の決め台詞と、必殺技・奥義。どの声よりも優先する
  cutin: { bus: 'CUTIN_VOICE', gain: 1.05, hold: 0, late: 0.25, duck: true, over: 2 },
};
/** 同時に鳴らす声の上限。超えるときは、いちばん軽い声を譲る */
export const CROWD = 3;
/** 響き。sec は残る長さ、decay は消える速さ、pre は響き始めるまでの間、wet は全体の量 */
export const REVERB = { sec: 1.3, decay: 2.8, pre: 0.018, wet: 0.9 };

export interface LineDef {
  slot: Slot;
  /** 大切さ。鳴っている間に、これより軽い声は割り込まない */ rank: number;
  /** 響きへ送る量（0〜1） */ reverb: number;
  /** 音源が無いときに代わりに使う鍵 */ or?: string;
  /** 同じ人が、同じ種類の声をもう一度出せるまでの秒数 */ rest: number;
  /** 鳴らす長さの上限（秒）。過ぎたらすばやく消す。0 なら最後まで */ max: number;
}
const shout = (rank: number, rest: number, max: number, or?: string): LineDef => ({
    slot: 'shout',
    rank,
    reverb: 0,
    or,
    rest,
    max,
  }),
  line = (rank: number, reverb: number, slot: Slot, or?: string): LineDef => ({
    slot,
    rank,
    reverb,
    or,
    rest: 0,
    max: 0,
  });
/** 鍵の一覧。鍵の最初の言葉で引く */
export const LINES: Record<string, LineDef> = {
  /** 通常攻撃 / 必殺技の締め / 被弾 */ atk: shout(1, 2.5, 0.6),
  end: shout(2, 1.5, 0.7, 'atk'),
  hurt: shout(3, 2, 0.55),
  /** 強敵の大技 / 強敵が倒れたとき */ big: { ...shout(2, 2, 0.9), reverb: 0.12 },
  down: shout(3, 0, 1),
  /** 勝利ポーズ */ win: line(3, 0.18, 'line'),
  /** 必殺技。special-<武器>、奥義は arte-<武器> */ special: line(3, 0.26, 'cutin'),
  arte: line(3, 0.3, 'cutin'),
  /** ユニット必殺。unit-<武器> */ unit: line(3, 0.3, 'cutin'),
  /** 技の前の詠唱。chant-<武器>-<1〜3> */ chant: line(2, 0.26, 'chant'),
  /** 技の決め台詞。release-<武器>-<1〜3> */ release: line(3, 0.26, 'cutin', 'end'),
};
export const lineOf = (key: string): LineDef => LINES[key.split('-')[0]] ?? LINES.win;

/** 必殺技・奥義の名前 → 鍵 */
export const NAMED = new Map<string, string>([
  ...Object.entries(SPECIALS).map(([id, d]) => [d.name, `special-${id}`] as [string, string]),
  ...Object.entries(ARTES).map(([id, d]) => [d.name, `arte-${id}`] as [string, string]),
  ...Object.entries(UNITS).map(([id, d]) => [d.name, `unit-${id}`] as [string, string]),
]);
