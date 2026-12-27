import type { CatId } from './cats';
import type { ElementId } from './elements';
import type { GearId } from './weapons';

export type HeroId = 'taira' | 'hayase' | 'iwakura' | 'matoba' | 'fumizuki';
export interface HeroDef {
  name: string;
  job: string;
  /** 部署の欧文。名札に添える */ en: string;
  line: string;
  /** 勝ったときの一言（声だけ）。声の鍵は win-<番号> */ win: string[];
  /** はじめに薦める武器。全員が超能力（魔導書）。選ぶ画面で替えられる */
  weapon: GearId;
  /** 最大体力（足し算）、足の速さと威力（倍率） */
  hp: number;
  speed: number;
  power: number;
}
/** 最初に選ぶ主人公。全員が架空の人物 */
export const HEROES: Record<HeroId, HeroDef> = {
  taira: {
    name: '吉田 つむぎ',
    job: '営業・三年目',
    en: 'Sales',
    line: 'この一頁で、定時までの道を開く。',
    win: ['今日の頁は、ここで閉じます', '見えました。定時の光が'],
    weapon: 'psy',
    hp: 0,
    speed: 1,
    power: 1,
  },
  hayase: {
    name: '情野 進一',
    job: '設計・二年目',
    en: 'Design',
    line: '影も残さず、終わらせます。',
    win: ['影は、影に還れ', 'これで、済みました'],
    weapon: 'psy',
    hp: -10,
    speed: 1.1,
    power: 1,
  },
  iwakura: {
    name: '藤原 大吾',
    job: '総務・五年目',
    en: 'General affairs',
    line: 'でかい壁ほど、崩しがいがある。',
    win: ['また一つ、壁を越えたな', 'いい勝負だった。胸が、熱い'],
    weapon: 'psy',
    hp: 30,
    speed: 0.93,
    power: 1.05,
  },
  matoba: {
    name: '野呂 レイ',
    job: '経理・四年目',
    en: 'Accounting',
    line: '一発も、無駄にはしない。',
    win: ['計算どおりの幕切れだ', '一手も、無駄は無い'],
    weapon: 'psy',
    hp: -10,
    speed: 1,
    power: 1,
  },
  fumizuki: {
    name: '上間 つかさ',
    job: '広報・新人',
    en: 'Public relations',
    line: '今日の星は、わたしの味方です！',
    win: ['星が、味方してくれました！', '今日のわたし、輝いてます！'],
    weapon: 'psy',
    hp: 0,
    speed: 1.06,
    power: 0.95,
  },
};
export const HERO_IDS = Object.keys(HEROES) as HeroId[];

/** 服装。形と色は tools/people/cast.py、素材は public/people の「主人公-服装」 */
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
    hp: -10,
    speed: 1,
    power: 1.15,
    taken: 1,
    skill: '勝負の日',
    note: '喧嘩の始めに、やる気が30たまる',
    value: 30,
  },
  double: {
    name: 'ダブル',
    cloth: '格子柄。四角い肩と広い襟の4つボタン',
    hp: 30,
    speed: 0.94,
    power: 1.05,
    taken: 0.88,
    skill: '貫禄',
    note: '体勢を崩す力が2割増える',
    value: 1.2,
  },
  blazer: {
    name: 'ブレザー',
    cloth: '起毛の紺に金ボタン。明るい綿のズボン',
    hp: 5,
    speed: 1.06,
    power: 1,
    taken: 1,
    skill: '社交上手',
    note: '喧嘩でもらえるお金が2割増える',
    value: 1.2,
  },
  tweed: {
    name: 'ツイード',
    cloth: 'ざっくりした毛織りに、縄編みのタートル',
    hp: 25,
    speed: 0.97,
    power: 1,
    taken: 0.88,
    skill: '温もり',
    note: '喧嘩が片づくと、体力が15戻る',
    value: 15,
  },
  knit: {
    name: 'ニット',
    cloth: '長い編みのカーディガン。落ちた肩とゆるい袖',
    hp: 15,
    speed: 1.04,
    power: 1,
    taken: 1,
    skill: 'ひと休み',
    note: '喧嘩の経験値が15％増える',
    value: 1.15,
  },
  vest: {
    name: 'ベスト',
    cloth: '杉綾のベスト。縞のシャツの袖を見せる',
    hp: 0,
    speed: 1.12,
    power: 1,
    taken: 1,
    skill: '身軽',
    note: '「技」で使うやる気が3割減る',
    value: 0.7,
  },
  coat: {
    name: 'コート',
    cloth: 'ひざ丈の起毛。大きな襟と揺れる裾',
    hp: 20,
    speed: 0.98,
    power: 1.08,
    taken: 0.94,
    skill: '冷静',
    note: '会心の出やすさが8％増える',
    value: 0.08,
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
  cat: CatId;
  /** 強くてニューゲーム */ plus?: boolean;
}
export const lookName = (hero: HeroId, outfit: OutfitId) => `${hero}-${outfit}`;
