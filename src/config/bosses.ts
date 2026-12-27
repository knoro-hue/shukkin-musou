import type { TrackId } from '../audio/tracks';
import type { FoeAct } from './enemies';

export type BossId = 'M' | 'C' | 'G' | 'H';
export interface BossDef {
  letter: BossId;
  /** 登場時に縦書きで出す能力名 */
  ability: string;
  abilityEn: string;
  /** 撃破時に明かす */
  /** 画面に出す呼び名 */ callName: string;
  realName: string;
  realTitle: string;
  hp: number;
  /** 主人公を1としたときの、番の回る速さ */ pace: number;
  radius: number;
  /** ボス戦の環境光 */
  light: { sky: number; ground: number; key: number; bg: number };
  track: TrackId;
  openLine: string;
  defeat: string;
  hint: string;
  accent: string;
}

export const BOSSES: Record<BossId, BossDef> = {
  M: {
    letter: 'M',
    callName: '幹部 長田',
    ability: '無限会議',
    abilityEn: 'MEETING',
    realName: '長田 めぐる',
    realTitle: '無限会議部長',
    hp: 1040,
    pace: 0.82,
    radius: 0.62,
    light: { sky: 0xffb0a0, ground: 0x5a2030, key: 0xffd0b0, bg: 0x3a1018 },
    track: 'boss',
    openLine: 'では、会議のための会議を始める',
    defeat: 'この件は……持ち帰ります……',
    hint: '突進をかわせば、壁にぶつかる！防御が有効だ',
    accent: '#ff5a3c',
  },
  C: {
    letter: 'C',
    callName: '幹部 尾崎',
    ability: '経費削減',
    abilityEn: 'COST CUT',
    realName: '尾崎 せつ',
    realTitle: '経費削減の鬼',
    hp: 970,
    pace: 0.8,
    radius: 0.6,
    light: { sky: 0xff7c98, ground: 0x641830, key: 0xffc4c8, bg: 0x3a081c },
    track: 'boss',
    openLine: 'その呼吸、経費で落ちません',
    defeat: 'この出費は……認めます……',
    hint: '盾は、崩しの力が大きい技で割れ！',
    accent: '#ff3c78',
  },
  G: {
    letter: 'G',
    callName: '幹部 西村',
    ability: '根性論',
    abilityEn: 'GUTS',
    realName: '西村 熱斗',
    realTitle: '根性論の獅子',
    hp: 910,
    pace: 0.88,
    radius: 0.72,
    light: { sky: 0xff7a48, ground: 0x6a1c08, key: 0xffb880, bg: 0x461004 },
    track: 'boss',
    openLine: '朝礼だァ！声が小さい！',
    defeat: '定時で……帰って……よし……',
    hint: '息を吸ったら、体勢を崩して止めろ！',
    accent: '#ff8a1e',
  },
  H: {
    letter: 'H',
    callName: 'ハンコリオン',
    ability: '稟議大魔神',
    abilityEn: 'HANKO',
    realName: 'ハンコリオン',
    realTitle: '未承認書類の怨念',
    hp: 1680,
    pace: 0.8,
    radius: 1.5,
    light: { sky: 0xff6a5a, ground: 0x3a0810, key: 0xffc0a0, bg: 0x2a0408 },
    track: 'last',
    openLine: 'ショウニン……サレテ……イナイ……',
    defeat: 'ショウ……ニン……！',
    hint: '数え上げが終わる前に、体勢を崩せ！',
    accent: '#ff2020',
  },
};
export const BOSS_ORDER: BossId[] = ['M', 'C', 'G', 'H'];

/** 幹部の技。使い分けの決まりは battle/bosses.ts */
export const BOSS_ACTS = {
  M: {
    papers: { name: '資料の山', kind: 'shot', dmg: 7, beats: [0.85, 0.42, 0.7] },
    charge: { name: '議題の突進', kind: 'rush', dmg: 17, beats: [1.05], heavy: true },
    meeting: { name: '緊急招集', kind: 'quake', dmg: 6, beats: [1, 0.6], root: true },
  },
  C: {
    thrust: { name: '三段削減', kind: 'swing', dmg: 8, beats: [0.85, 0.45, 0.8], poses: ['stab', 'stabB', 'stabDeep'] },
    tornado: { name: '経費の竜巻', kind: 'quake', dmg: 9, beats: [0.95, 0.75], heavy: true },
    reject: { name: '却下', kind: 'beam', dmg: 6, beats: [1.15], drain: 40, heavy: true },
  },
  G: {
    breath: { name: '大きく息を吸った', kind: 'breath', dmg: 0, beats: [0.6] },
    shout: { name: '朝礼の雄叫び', kind: 'shout', dmg: 34, beats: [1.2], heavy: true },
    tackle: { name: '根性三連', kind: 'swing', dmg: 9, beats: [0.8, 0.55, 0.95], poses: ['lunge', 'chopL', 'dive'] },
    call: { name: '全員集合', kind: 'call', dmg: 0, beats: [0.9] },
  },
  H: {
    slam: { name: '承認印', kind: 'slam', dmg: 18, beats: [1.1], heavy: true },
    slam2: { name: '二重承認', kind: 'slam', dmg: 13, beats: [1, 0.75], heavy: true },
    barrage: { name: '書類の嵐', kind: 'shot', dmg: 6, beats: [0.9, 0.4, 0.4, 0.75] },
    zone: { name: '差し戻し', kind: 'quake', dmg: 9, beats: [1, 0.55], root: true, heavy: true },
    count: { name: '最終承認まで', kind: 'count', dmg: 0, beats: [0.7] },
    final: { name: '最終承認', kind: 'final', dmg: 62, beats: [1.6], heavy: true },
  },
} satisfies Record<BossId, Record<string, FoeAct>>;
export const BOSS_RULE = {
  /** 尾崎の盾：防ぐ割合と、割れるまでに締めの1撃を受ける数。崩し大の技は heavy 回分 */ shield: {
    mul: 0.3,
    need: 7,
    heavy: 3,
    /** 崩し大とみなす、合計の崩しの力 */ strong: 5,
  },
  /** 西村が仲間を呼ぶ体力と、その人数 */ call: { at: [0.72, 0.38], n: 2 },
  /** ハンコリオンの段階が変わる体力と、最終承認までの手番 */ phase: 0.5,
  last: 0.15,
  count: 3,
};

/** とどめ：タップ連打の押し返し。1.0で成功、0で一度押し切られる */
export const FINISHER = { start: 0.35, perTap: 0.06, decayPerSec: 0.17, failDmg: 12, easierPerFail: 0.6 };
