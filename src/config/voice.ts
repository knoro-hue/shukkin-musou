import { ARTES } from './artes';
import { STYLES } from './moves';
import { SPECIALS } from './specials';

/**
 * 声の設定。音源は public/voice/<人物の id>/<鍵>.mp3（または .ogg）に置く。
 * 同じ鍵で何種類も言わせるときは <鍵>-1.mp3、<鍵>-2.mp3 …と番号を付ける。置いていない鍵は、何も鳴らさずに進む
 */
export type Slot = 'shout' | 'line' | 'chant' | 'cutin';
export interface SlotDef {
  /** 大きさ */ gain: number;
  /** 鳴っている声を、同じ大切さの声が止めてよくなるまでの秒数 */ hold: number;
  /** 読み込みを待ってでも言う長さ（秒）。過ぎたら場面に合わないので言わない */ late: number;
  /** 鳴っている間、曲を下げる長さ（秒）。0 なら下げない */ duck: number;
  /** 強さ。同じ人の、これより弱いスロットの声を止める。強い声が鳴っている間は出ない */ over: number;
}
export const SLOTS: Record<Slot, SlotDef> = {
  // 攻撃・被弾の短い掛け声
  shout: { gain: 0.8, hold: 0.28, late: 0.15, duck: 0, over: 0 },
  // 技名・名乗り・勝利のセリフ
  line: { gain: 1, hold: 0, late: 0.9, duck: 0.7, over: 1 },
  // 術の長い詠唱
  chant: { gain: 0.95, hold: 0, late: 0.6, duck: 1.4, over: 1 },
  // 発動の決め台詞と、必殺技・奥義（CUTIN_VOICE）。どの声よりも優先する
  cutin: { gain: 1.1, hold: 0, late: 0.25, duck: 1, over: 2 },
};
/** 響き。sec は残る長さ、decay は消える速さ、pre は響き始めるまでの間、wet は全体の量 */
export const REVERB = { sec: 1.3, decay: 2.8, pre: 0.018, wet: 0.9 };

export interface LineDef {
  slot: Slot;
  /** 大切さ。鳴っている間に、これより軽い声は割り込まない */ rank: number;
  /** 響きへ送る量（0〜1） */ reverb: number;
  /** 音源が無いときに代わりに使う鍵 */ or?: string;
}
const shout = (rank: number, or?: string): LineDef => ({ slot: 'shout', rank, reverb: 0, or }),
  line = (rank: number, reverb = 0, slot: Slot = 'line', or?: string): LineDef => ({ slot, rank, reverb, or });
/** 鍵の一覧。鍵の最初の言葉で引く */
export const LINES: Record<string, LineDef> = {
  /** 通常攻撃 / 技の締め / 被弾 */ atk: shout(1),
  end: shout(2, 'atk'),
  hurt: shout(3),
  /** 主人公選び / 戦いの始まり / 勝利ポーズ / 強敵の大技 / 強敵が倒れたとき */ intro: line(1),
  start: line(1),
  win: line(3),
  big: line(2, 0.12),
  down: line(3),
  /** 技名。tech-<系統>-<番号 1〜10> */ tech: line(1),
  /** 必殺技。special-<系統>-<1か2>、奥義は arte-<武器>。個別の音源が無ければ special（共通の気合い）を使う */
  special: line(3, 0.28, 'cutin', 'special'),
  arte: line(3, 0.34, 'cutin', 'special'),
  /** 超能力の詠唱。chant-<1〜3>、大魔法は grand-<1〜2> */ chant: line(2, 0.3, 'chant'),
  grand: line(2, 0.4, 'chant'),
  /** 術の決め台詞。release-<1〜3>。無ければ技の締めの掛け声 */ release: line(3, 0.3, 'cutin', 'end'),
};
export const lineOf = (key: string): LineDef => LINES[key.split('-')[0]] ?? line(1);

/** 技・必殺技・奥義の名前 → 鍵 */
export const NAMED = new Map<string, string>([
  ...Object.entries(STYLES).flatMap(([id, s]) =>
    s.techs.map((m, i) => [m.name, `tech-${id}-${i + 1}`] as [string, string]),
  ),
  ...Object.entries(SPECIALS).flatMap(([id, L]) =>
    L.map((d, i) => [d.name, `special-${id}-${i + 1}`] as [string, string]),
  ),
  ...Object.entries(ARTES).map(([id, d]) => [d.name, `arte-${id}`] as [string, string]),
]);
