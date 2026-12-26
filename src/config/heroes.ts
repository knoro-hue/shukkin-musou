import type { CatId } from './cats';
import type { ElementId } from './elements';
import type { GearId } from './weapons';

export type HeroId = 'taira' | 'hayase' | 'iwakura' | 'matoba' | 'fumizuki';
export interface HeroDef {
  name: string;
  job: string;
  /** 部署の欧文。名札に添える */ en: string;
  line: string;
  /** はじめに薦める武器。選ぶ画面で替えられる */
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
    line: 'この槍で、定時までの道を貫く。',
    weapon: 'umbrella',
    hp: 0,
    speed: 1,
    power: 1,
  },
  hayase: {
    name: '情野 進一',
    job: '設計・二年目',
    en: 'Design',
    line: '影も残さず、斬り抜けます。',
    weapon: 'rulers',
    hp: -10,
    speed: 1.1,
    power: 1,
  },
  iwakura: {
    name: '藤原 大吾',
    job: '総務・五年目',
    en: 'General affairs',
    line: 'でかい壁ほど、叩き割りがいがある。',
    weapon: 'hammer',
    hp: 30,
    speed: 0.93,
    power: 1.05,
  },
  matoba: {
    name: '野呂 レイ',
    job: '経理・四年目',
    en: 'Accounting',
    line: '一発も、無駄にはしない。',
    weapon: 'stapler',
    hp: -10,
    speed: 1,
    power: 1,
  },
  fumizuki: {
    name: '上間 つかさ',
    job: '広報・新人',
    en: 'Public relations',
    line: '今日の星は、わたしの味方です！',
    weapon: 'cards',
    hp: 0,
    speed: 1.06,
    power: 0.95,
  },
};
export const HERO_IDS = Object.keys(HEROES) as HeroId[];

/** 服装。形と色は tools/people/cast.py、素材は public/people の「主人公-服装」 */
export type OutfitId = 'vest' | 'shirt' | 'hoodie' | 'black';
export interface OutfitDef {
  name: string;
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
  vest: {
    name: 'ベスト',
    hp: 10,
    speed: 1,
    power: 1,
    taken: 1,
    skill: '好印象',
    note: '仕事でもらえる額が2割増え、減らされる額が2割減る',
    value: 0.2,
  },
  shirt: {
    name: '夏服',
    hp: 0,
    speed: 1.12,
    power: 1,
    taken: 1,
    skill: 'クールビズ',
    note: '武器の「技」を、3割早くまた使える',
    value: 0.7,
  },
  hoodie: {
    name: 'パーカー',
    hp: 25,
    speed: 0.96,
    power: 1,
    taken: 0.85,
    skill: 'ひと休み',
    note: '喧嘩が片づくと、体力が15戻る',
    value: 15,
  },
  black: {
    name: '黒服',
    hp: -10,
    speed: 1,
    power: 1.15,
    taken: 1,
    skill: '勝負の日',
    note: '喧嘩の始めに、やる気が30たまる',
    value: 30,
  },
};
export const OUTFIT_IDS = Object.keys(OUTFITS) as OutfitId[];
/** はじめに選べる武器 */
export const STARTERS: GearId[] = [
  'fists',
  'legs',
  'umbrella',
  'rulers',
  'harisen',
  'hammer',
  'stapler',
  'cards',
  'psy',
];
/** 選ぶ画面で決めること */
export interface Choice {
  hero: HeroId;
  weapon: GearId;
  element: ElementId;
  outfit: OutfitId;
  cat: CatId;
}
export const lookName = (hero: HeroId, outfit: OutfitId) => `${hero}-${outfit}`;
