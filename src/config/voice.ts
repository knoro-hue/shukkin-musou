import MANIFEST from '../../voice/manifest.json';
import { ARTES } from './artes';
import { SPECIALS } from './specials';
import type { EnemyId } from './enemies';

/**
 * 声の設定。音源は voice/<人物の id>/<鍵>.mp3（または .wav .ogg）に置く。
 * 同じ鍵で何種類も言わせるときは <鍵>-1.mp3、<鍵>-2.mp3 …と番号を付ける。置いていない鍵は、何も鳴らさずに進む
 *   主人公の声 … 先に書き出した合成音声。詠唱・決め台詞・奥義・勝利の一言には、軽い響きを付ける
 *   敵の台詞 … 同じく合成音声。種類ごと（柄の悪い男、酔っぱらい、浮かれた若者、会社員、女性、重役、ジョーカー）に、短い一言だけ
 */

/** 音の通り道。それぞれ別の大きさを持ち、最後に1つへまとまる */
export type Bus = 'BGM' | 'SFX' | 'VOICE' | 'CUTIN_VOICE';
export const BUSES: Record<Bus, number> = { BGM: 0.5, SFX: 1, VOICE: 0.75, CUTIN_VOICE: 1 };
/** 声が鳴る間とカットインの間、曲を下げる。to はどこまで、into と out は下げる・戻す速さ（秒） */
export const DUCK = {
  to: 0.35,
  into: 0.04,
  out: 0.35,
  cutin: 1.1,
  /** 決め台詞の出だしと、技が当たる瞬間だけ、さらに深く下げる */ sting: { to: 0.14, sec: 0.38 },
};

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
  // 発動の決め台詞と、奥義・最終奥義。どの声よりも優先する
  cutin: { bus: 'CUTIN_VOICE', gain: 1.05, hold: 0, late: 0.25, duck: true, over: 2 },
};
/** 同時に鳴らす声の上限。超えるときは、いちばん軽い声を譲る */
export const CROWD = 3;
/** 響き。sec は残る長さ、decay は消える速さ、pre は響き始めるまでの間、wet は全体の量 */
export const REVERB = { sec: 0.85, decay: 2.6, pre: 0.018, wet: 0.9 };
/** 決め台詞の響きの増やし方。tail は言い終わりの何割で、throw は何倍まで。land は当たる瞬間の倍率と、戻すまでの秒 */
export const RING = { tail: 0.35, throw: 1.8, land: 2.4, back: 0.3 };

/**
 * 鳴らすときの抑揚。書き出した声の上から、種類ごとに薄くかける
 *   rate は再生の速さの始まりと終わり（高さも一緒に動く）、cents は高さの足し引き（100 で半音）、fade は始めと終わりの秒
 */
export interface Feel {
  rate: [number, number];
  cents: number;
  fade: [number, number];
}
export const FEELS: Record<Slot, Feel> = {
  shout: { rate: [1.02, 0.99], cents: 0, fade: [0, 0.03] },
  line: { rate: [0.99, 1.01], cents: 0, fade: [0.02, 0.08] },
  // 溜め：言い進むほど、わずかに沈む
  chant: { rate: [1.012, 0.985], cents: -20, fade: [0.05, 0.12] },
  // 解放：出だしを引きつけて、言い切りへ上がる
  cutin: { rate: [0.985, 1.025], cents: 20, fade: [0.006, 0.09] },
};
/** 速さの揺らぎ。同じ音源が続いたら again まで揺らし、前と must 以上は変える。ふだんは soft まで */
export const SWAY = { soft: 0.008, again: 0.03, must: 0.012 };

type Gender = 'female' | 'male';
/** 人物の声の設定。元は voice/manifest.json で、書き出しの道具（tools/voice/speak.py）も同じものを読む */
export interface CastVoice {
  gender: Gender;
  /** 鳴らすときの高さ（半音）。速さも一緒に変わる。書き出し直さなくてよい */ pitchSemitones: number;
  /** 鳴らすときの大きさ（dB） */ gainDb: number;
}
type Manifest = Record<string, CastVoice & { slots?: Partial<Record<Slot, Partial<CastVoice>>> }>;
export const CAST = MANIFEST.characters as Manifest;
const PLAIN: CastVoice = { gender: 'male', pitchSemitones: 0, gainDb: 0 };
/** その人の、そのスロットでの声。スロットごとの上書きを重ねる。書いていない人は、そのまま鳴らす */
export const castOf = (who: string, slot: Slot, all: Manifest = CAST): CastVoice => ({
  ...PLAIN,
  ...all[who],
  ...all[who]?.slots?.[slot],
});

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
/** 冒頭と初日の場面で話す、主人公の声の置き場所。使うときだけ読む */
export const SCENE = 'scene';
/** もちゃの声の置き場所 */
export const MEW = 'mocha';
/** 敵の声の種類。文と演技は voice/manifest.json の foes */
export type VoiceKind = keyof typeof MANIFEST.foes;
export const FOES = MANIFEST.foes as Record<
  VoiceKind,
  { lines: Record<'open' | 'yell' | 'big' | 'ouch' | 'down', string[]> }
>;
/** 名のある相手の声。書いていない人は、役回りごとの声（ROLE）になる */
const WHO: Record<string, VoiceKind> = {
  // 女性。ここに書き忘れると、役回りの男の声になる
  mint: 'girl',
  'mall-guide': 'girl',
  'mall-0': 'girl',
  tour2: 'girl',
  reception: 'lady',
  sakura: 'lady',
  morishita: 'lady',
  shiraishi: 'lady',
  'shop-drug': 'lady',
  C: 'empress',
  // 若い重役とリーダー
  M: 'exec',
  mido: 'exec',
  hiruma: 'exec',
  hiruma2: 'exec',
  president: 'exec',
  kawabe: 'exec',
  iiboshi: 'exec',
  nagashima: 'exec',
  G: 'guts',
  noguchi: 'guts',
  'shop-black': 'joker',
  preach: 'elder',
  drunk: 'drunk',
  sake: 'drunk',
  film: 'hype',
  cutin: 'hype',
  champ: 'hype',
  live: 'hype',
};
const ROLE: Partial<Record<EnemyId | 'boss', VoiceKind>> = {
  walker: 'office',
  mate: 'office',
  ghost: 'office',
  ghostPaper: 'office',
  tourist: 'hype',
  pack: 'hype',
  maid: 'girl',
  chief: 'elder',
  boss: 'elder',
  joker: 'joker',
};
export const voiceKind = (who: string | undefined, role: EnemyId | 'boss'): VoiceKind =>
  WHO[who ?? ''] ?? ROLE[role] ?? 'yakara';

/** 鍵の一覧。鍵の最初の言葉で引く */
export const LINES: Record<string, LineDef> = {
  /** 通常攻撃 / 奥義の締め / 被弾 */ atk: shout(1, 2.5, 0.85),
  end: shout(2, 1.5, 1.1, 'atk'),
  hurt: shout(3, 2, 0.65),
  /** 敵。絡んでくるとき（meet-<人>）/ 戦いの始まり */ meet: line(2, 0, 'line'),
  open: line(2, 0, 'line'),
  /** 敵。攻撃 / 大技 / 痛手 / 倒れたとき */ yell: shout(1, 2, 0),
  big: { ...shout(2, 2, 0), reverb: 0.12 },
  ouch: shout(2, 2.5, 0),
  down: shout(3, 0.5, 0),
  /** 場面で話す主人公の言葉。say-<鍵> */ say: line(1, 0, 'line'),
  /** 進行役のもちゃの言葉。tip-<鍵> */ tip: line(1, 0, 'line'),
  /** 勝利ポーズ */ win: line(3, 0.18, 'line'),
  /** 奥義の始めの一言と、放つ瞬間の技名（末尾が -cry）。special-<武器>、最終奥義は arte-<武器> */ special: line(
    3,
    0.26,
    'cutin',
  ),
  arte: line(3, 0.3, 'cutin'),
  /** 変身して構えるときの一言。rise-<番号> */ rise: line(2, 0.26, 'chant'),
  /** 技の前の詠唱。chant-<武器>-<番号> */ chant: line(2, 0.26, 'chant'),
  /** 技の決め台詞。release-<武器>-<番号> */ release: line(3, 0.26, 'cutin', 'end'),
};
/** 奥義の始めの一言は、溜め。放つ瞬間の声より弱い詠唱として扱う */
const OPENING = new Set(['special', 'arte']);
export const lineOf = (key: string): LineDef => {
  const kind = key.split('-')[0],
    d = LINES[kind] ?? LINES.win;
  return OPENING.has(kind) && !key.endsWith('-cry') ? { ...d, slot: 'chant' } : d;
};

/** 奥義・最終奥義の名前 → 鍵 */
export const NAMED = new Map<string, string>([
  ...Object.entries(SPECIALS).map(([id, d]) => [d.name, `special-${id}`] as [string, string]),
  ...Object.entries(ARTES).map(([id, d]) => [d.name, `arte-${id}`] as [string, string]),
]);
