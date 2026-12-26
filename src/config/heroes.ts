import type { GearId } from './weapons';

export type HeroId = 'taira' | 'hayase' | 'iwakura' | 'matoba' | 'fumizuki';
export interface HeroDef {
  name: string;
  job: string;
  line: string;
  /** src/people の素材名 */
  look: string;
  weapon: GearId;
  /** 最大体力（足し算）、足の速さと威力（倍率） */
  hp: number;
  speed: number;
  power: number;
}
/** 最初に選ぶ主人公。全員が架空の人物 */
export const HEROES: Record<HeroId, HeroDef> = {
  taira: {
    name: '吉田 進一',
    job: '営業・三年目',
    line: '傘は、降らなくても役に立つ。',
    look: 'hero',
    weapon: 'umbrella',
    hp: 0,
    speed: 1,
    power: 1,
  },
  hayase: {
    name: '情野 つむぎ',
    job: '設計・二年目',
    line: '1ミリも、ずらしません。',
    look: 'heroHayase',
    weapon: 'rulers',
    hp: -10,
    speed: 1.1,
    power: 1,
  },
  iwakura: {
    name: '藤原 大吾',
    job: '総務・五年目',
    line: '備品は、だいたい武器になる。',
    look: 'heroIwakura',
    weapon: 'hammer',
    hp: 30,
    speed: 0.93,
    power: 1.05,
  },
  matoba: {
    name: '野呂 レイ',
    job: '経理・四年目',
    line: '書類も敵も、角をそろえて留める。',
    look: 'heroMatoba',
    weapon: 'stapler',
    hp: -10,
    speed: 1,
    power: 1,
  },
  fumizuki: {
    name: '上間 ひなた',
    job: '広報・新人',
    line: '名刺なら、一万枚あります！',
    look: 'heroFumizuki',
    weapon: 'cards',
    hp: 0,
    speed: 1.06,
    power: 0.95,
  },
};
export const HERO_IDS = Object.keys(HEROES) as HeroId[];
