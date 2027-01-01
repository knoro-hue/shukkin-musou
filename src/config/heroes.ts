import type { ElementId } from './elements';
import type { GearId } from './weapons';

export type HeroId = 'shino' | 'shibu' | 'fumiriya';
export interface HeroDef {
  line: string;
  /** 勝った姿と一緒に見せる決め台詞。声の鍵は win-<番号> */ win: string[];
  /** はじめに薦める武器。全員が超能力（魔導書）。選ぶ画面で替えられる */
  weapon: GearId;
}
/** キャラごとの台詞。体力や足の速さは config/avatars.ts */
export const HEROES: Record<HeroId, HeroDef> = {
  shino: {
    line: '静かに、終わらせます。',
    win: ['お前達に、二度目の夜明けはない', '眠りなさい。永遠の時の底で', '我が名を、冥府への土産にしなさい'],
    weapon: 'psy',
  },
  shibu: {
    line: '一発も、無駄にはしないわ。',
    win: ['闇に抱かれて、堕ちていきなさい', 'あなたの絶望、とても甘かったわ', '深淵の口づけは、いかがだったかしら'],
    weapon: 'psy',
  },
  fumiriya: {
    line: 'さっさと片付けて、帰るぞ。',
    win: ['俺の中の獣が、まだ足りぬと吠えている', '神に祈れ。俺が、その神も喰らう', '終焉とは、俺の名だ。刻んでおけ'],
    weapon: 'psy',
  },
};
export const HERO_IDS = Object.keys(HEROES) as HeroId[];

/** 服装。形と色は tools/people/cast.py、素材は public/people の「型紙-服装」 */
export type OutfitId = 'suit' | 'three' | 'double' | 'blazer' | 'tweed' | 'knit' | 'vest' | 'coat';
export interface OutfitDef {
  name: string;
  /** 素材と形の説明 */ cloth: string;
  /** 最大体力（足し算）、足の速さ・威力・受けるダメージ（倍率） */
  hp: number;
  speed: number;
  power: number;
  taken: number;
  /** 着ている間だけ働く能力と、その強さ */
  skill: string;
  note: string;
  value: number;
}
export const OUTFITS: Record<OutfitId, OutfitDef> = {
  suit: {
    name: 'スーツ',
    cloth: '濃い無地の毛織り。体に沿う細身の2つボタン',
    hp: 10,
    speed: 1,
    power: 1,
    taken: 1,
    skill: '好印象',
    note: '仕事でもらえる額が2割増え、減らされる額が2割減る',
    value: 0.2,
  },
  three: {
    name: '三つ揃い',
    cloth: '縦縞の毛織り。張った肩と剣先の襟',
    hp: 10,
    speed: 1,
    power: 1.3,
    taken: 1,
    skill: '勝負の日',
    note: '喧嘩の始めに、やる気が40たまる',
    value: 40,
  },
  double: {
    name: 'ダブル',
    cloth: '格子柄。四角い肩と広い襟の4つボタン',
    hp: 70,
    speed: 0.94,
    power: 1.15,
    taken: 0.78,
    skill: '貫禄',
    note: '体勢を崩す力が3割増える',
    value: 1.3,
  },
  blazer: {
    name: 'ブレザー',
    cloth: '起毛の紺に金ボタン。明るい綿のズボン',
    hp: 25,
    speed: 1.15,
    power: 1.1,
    taken: 1,
    skill: '社交上手',
    note: '喧嘩でもらえるお金が4割増える',
    value: 1.4,
  },
  tweed: {
    name: 'ツイード',
    cloth: 'ざっくりした毛織りに、縄編みのタートル',
    hp: 70,
    speed: 0.97,
    power: 1,
    taken: 0.78,
    skill: '温もり',
    note: '喧嘩が片づくと、体力が30戻る',
    value: 30,
  },
  knit: {
    name: 'ニット',
    cloth: '長い編みのカーディガン。落ちた肩とゆるい袖',
    hp: 45,
    speed: 1.12,
    power: 1,
    taken: 1,
    skill: 'ひと休み',
    note: '喧嘩で拾うカケラが40％増える',
    value: 1.4,
  },
  vest: {
    name: 'ベスト',
    cloth: '杉綾のベスト。縞のシャツの袖を見せる',
    hp: 10,
    speed: 1.25,
    power: 1.08,
    taken: 1,
    skill: '身軽',
    note: '「技」で使うやる気が3割減る',
    value: 0.7,
  },
  coat: {
    name: 'コート',
    cloth: 'ひざ丈の起毛。大きな襟と揺れる裾',
    hp: 45,
    speed: 1,
    power: 1.2,
    taken: 0.88,
    skill: '冷静',
    note: '会心の出やすさが15％増える',
    value: 0.15,
  },
};
export const OUTFIT_IDS = Object.keys(OUTFITS) as OutfitId[];
/** はじめに選べる武器 */
export const STARTERS: GearId[] = ['psy', 'fists', 'rulers', 'harisen', 'stapler'];
/** 選ぶ画面で決めること */
export interface Choice {
  hero: HeroId;
  weapon: GearId;
  element: ElementId;
  outfit: OutfitId;
  /** 強くてニューゲーム */ plus?: boolean;
}
