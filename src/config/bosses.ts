import type { TrackId } from '../audio/tracks';
import type { FoeAct } from './enemies';

export type BossId = 'M' | 'C' | 'G' | 'H';
export interface BossDef {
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
  /** 技の威力の元になる力 */ might: number;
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
    callName: 'エグゼクティブ・オフィサー 松浦',
    ability: '無限会議',
    abilityEn: 'MEETING',
    realName: '松浦 めぐる',
    realTitle: '無限会議の主',
    hp: 1040,
    pace: 1.02,
    radius: 0.46,
    might: 18,
    light: { sky: 0xffb0a0, ground: 0x5a2030, key: 0xffd0b0, bg: 0x3a1018 },
    track: 'boss',
    openLine: 'では、会議のための会議を始める',
    defeat: 'この件は……持ち帰ります……',
    hint: '疾走斬りをかわせば、体勢が崩れる！防御が有効だ',
    accent: '#ff5a3c',
  },
  C: {
    callName: 'エグゼクティブ・オフィサー 尾崎',
    ability: '経費削減',
    abilityEn: 'COST CUT',
    realName: '尾崎 せつ',
    realTitle: '経費削減の鬼',
    hp: 1480,
    pace: 1,
    radius: 0.46,
    might: 19,
    light: { sky: 0xff7c98, ground: 0x641830, key: 0xffc4c8, bg: 0x3a081c },
    track: 'boss',
    openLine: 'その呼吸、経費で落ちません',
    defeat: 'この出費は……認めます……',
    hint: '体力が多い。奥義を惜しまず、押し切れ！',
    accent: '#ff3c78',
  },
  G: {
    callName: 'エグゼクティブ・オフィサー 佐久間',
    ability: '根性論',
    abilityEn: 'GUTS',
    realName: '佐久間 熱斗',
    realTitle: '根性論の獅子',
    hp: 910,
    pace: 1.04,
    radius: 0.46,
    might: 22,
    light: { sky: 0xff7a48, ground: 0x6a1c08, key: 0xffb880, bg: 0x461004 },
    track: 'boss',
    openLine: '朝礼だァ！声が小さい！',
    defeat: '定時で……帰って……よし……',
    hint: '大斧の薪割りは受け流せない。防御で耐えろ！',
    accent: '#ff8a1e',
  },
  H: {
    callName: 'ハンコリオン',
    ability: '稟議大魔神',
    abilityEn: 'HANKO',
    realName: 'ハンコリオン',
    realTitle: '未承認書類の怨念',
    hp: 1680,
    pace: 1,
    radius: 1.5,
    might: 0,
    light: { sky: 0xff6a5a, ground: 0x3a0810, key: 0xffc0a0, bg: 0x2a0408 },
    track: 'last',
    openLine: 'ショウニン……サレテ……イナイ……',
    defeat: 'ショウ……ニン……！',
    hint: '数え上げが終わる前に、体勢を崩せ！',
    accent: '#ff2020',
  },
};
export const BOSS_ORDER: BossId[] = ['M', 'C', 'G', 'H'];

/** ハンコリオンの技。どれも1回だけ当たる。使い分けの決まりは battle/bosses.ts。ほかの幹部は、武器の技（foearms.ts）を使う */
export const BOSS_ACTS = {
  H: {
    slam: { name: '承認印', kind: 'slam', dmg: 18, beats: [1.1], heavy: true },
    slam2: { name: '二重承認', kind: 'slam', dmg: 22, beats: [1.2], heavy: true },
    barrage: { name: '書類の嵐', kind: 'shot', dmg: 20, beats: [1], drain: 30 },
    slam2x: { name: '朱印・天墜', kind: 'slam', dmg: 34, beats: [1.35], heavy: true, cut: 0.5 },
    cage: { name: '朱肉の檻', kind: 'quake', dmg: 0, beats: [1.05], share: 0.4, seal: 'tech' },
    zone: { name: '差し戻し', kind: 'quake', dmg: 18, beats: [1.05], root: true, heavy: true },
    count: { name: '最終承認まで', kind: 'count', dmg: 0, beats: [0.7] },
    final: { name: '最終承認', kind: 'final', dmg: 80, beats: [1.6], heavy: true, pierce: true, cut: 1 },
  },
} satisfies Record<'H', Record<string, FoeAct>>;
export const BOSS_RULE = {
  /** ハンコリオンの段階が変わる体力と、最終承認までの手番 */ phase: 0.5,
  last: 0.15,
  count: 3,
};

/** とどめ：タップ連打の押し返し。1.0で成功、0で一度押し切られる */
export const FINISHER = { start: 0.35, perTap: 0.06, decayPerSec: 0.17, failDmg: 12, easierPerFail: 0.6 };
