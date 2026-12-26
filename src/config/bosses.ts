import type { TrackId } from '../audio/tracks';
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
  speed: number;
  radius: number;
  turn: number;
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
    hp: 740,
    speed: 2.6,
    radius: 0.62,
    turn: 5,
    light: { sky: 0xffb0a0, ground: 0x5a2030, key: 0xffd0b0, bg: 0x3a1018 },
    track: 'boss',
    openLine: 'では、会議のための会議を始める',
    defeat: 'この件は……持ち帰ります……',
    hint: '突進を避けると壁にぶつかる！',
    accent: '#ff5a3c',
  },
  C: {
    letter: 'C',
    callName: '幹部 尾崎',
    ability: '経費削減',
    abilityEn: 'COST CUT',
    realName: '尾崎 せつ',
    realTitle: '経費削減の鬼',
    hp: 690,
    speed: 2.3,
    radius: 0.6,
    turn: 1.5,
    light: { sky: 0xff7c98, ground: 0x641830, key: 0xffc4c8, bg: 0x3a081c },
    track: 'boss',
    openLine: 'その呼吸、経費で落ちません',
    defeat: 'この出費は……認めます……',
    hint: '背後に回るか、長押しで盾を崩せ！',
    accent: '#ff3c78',
  },
  G: {
    letter: 'G',
    callName: '幹部 西村',
    ability: '根性論',
    abilityEn: 'GUTS',
    realName: '西村 熱斗',
    realTitle: '根性論の獅子',
    hp: 650,
    speed: 3.0,
    radius: 0.72,
    turn: 4,
    light: { sky: 0xff7a48, ground: 0x6a1c08, key: 0xffb880, bg: 0x461004 },
    track: 'boss',
    openLine: '朝礼だァ！声が小さい！',
    defeat: '定時で……帰って……よし……',
    hint: '息を吸う間が攻撃の好機！',
    accent: '#ff8a1e',
  },
  H: {
    letter: 'H',
    callName: 'ハンコリオン',
    ability: '稟議大魔神',
    abilityEn: 'HANKO',
    realName: 'ハンコリオン',
    realTitle: '未承認書類の怨念',
    hp: 1200,
    speed: 1.1,
    radius: 1.5,
    turn: 1.6,
    light: { sky: 0xff6a5a, ground: 0x3a0810, key: 0xffc0a0, bg: 0x2a0408 },
    track: 'last',
    openLine: 'ショウニン……サレテ……イナイ……',
    defeat: 'ショウ……ニン……！',
    hint: '腕を叩きつけた直後が好機！',
    accent: '#ff2020',
  },
};
export const BOSS_ORDER: BossId[] = ['M', 'C', 'G', 'H'];

/** ボスの技の数値。windup は全て0.6秒以上 */
export const BOSS_MOVES = {
  M: {
    papers: { windup: 0.8, dmg: 9, speed: 8.5, count: 3, spread: 0.36, recover: 0.8 },
    charge: { windup: 1.0, dmg: 17, speed: 14, width: 1.5, stun: 3.0 },
    meeting: { windup: 0.95, dmg: 5, r: 3.3, root: 1.3, recover: 0.9 },
  },
  C: {
    thrust: { windup: 0.85, gap: 0.38, count: 3, dmg: 9, len: 4.4, width: 0.9, recover: 1.1 },
    tornado: { windup: 0.9, dmg: 9, speed: 3.4, life: 4.5, r: 0.85, count: 2, recover: 0.9 },
    reject: { windup: 1.0, dmg: 5, r: 4.6, half: 0.6, gaugeLoss: 40, recover: 1.0 },
    guardHalf: 1.15,
    guardMul: 0.08,
    breakStun: 2.8,
  },
  G: {
    shout: { windup: 1.5, dmg: 15, speed: 9, range: 11, inhaleMul: 1.5, breakDmg: 48, breakStun: 2.2, recover: 1.0 },
    tackle: { windup: 0.75, dmg: 12, speed: 12, len: 6.2, width: 1.4, count: 3, recover: 1.4 },
    summonAt: [0.72, 0.38],
    summonWindup: 0.9,
    summonCount: 2,
  },
  H: {
    slam: { windup: 1.0, second: 0.65, dmg: 18, r: 2.0, stuck: 1.5 },
    barrage: { windup: 0.9, waves: 3, perWave: 6, gap: 0.55, spread: 1.0, speed: 6.5, dmg: 8, recover: 0.9 },
    zone: { windup: 1.0, r: 1.7, count: 3, life: 5, tick: 0.7, dmg: 5, recover: 0.6 },
    phase2At: 0.5,
    finalAt: 0.15,
    final: { windup: 6.5, dmg: 42, stun: 4.5, armorMul: 0.25 },
  },
};

/** とどめ：タップ連打の押し返し。1.0で成功、0で一度押し切られる */
export const FINISHER = { start: 0.35, perTap: 0.06, decayPerSec: 0.17, failDmg: 12, easierPerFail: 0.6 };
