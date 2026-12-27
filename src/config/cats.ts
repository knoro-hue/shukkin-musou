/** 仲間の猫。戦いでは自分の番があり、覚えた手から1つを選んで使う */
export type CatId = 'soba' | 'gin' | 'mori' | 'sumi' | 'mochi' | 'mike' | 'kinako';
/** 長毛の3品種。体つきと毛の量は render/cat.ts */
export type BreedId = 'siberian' | 'norwegian' | 'ragamuffin';
export const BREEDS: Record<BreedId, string> = {
  siberian: 'サイベリアン',
  norwegian: 'ノルウェージャン',
  ragamuffin: 'ラガマフィン',
};
export type PawId = 'claw' | 'punch' | 'heal' | 'steal' | 'lure' | 'cheer';

export interface PawDef {
  name: string;
  note: string;
  /** 使った後に休む、猫の番の数 */ wait: number;
  /** 効き目：威力、回復量、やる気、秒数など */ value: number;
  color: number;
}
export const PAWS: Record<PawId, PawDef> = {
  claw: { name: 'ひっかく手', note: '素早く3回ひっかく', wait: 0, value: 9, color: 0xe8502c },
  punch: { name: '猫パンチ', note: '重い一発で吹き飛ばす', wait: 1, value: 30, color: 0xf0a020 },
  heal: { name: '癒やしの手', note: '肉球で、体力を戻してくれる', wait: 2, value: 12, color: 0x58c070 },
  steal: { name: 'くすねる手', note: '小銭とやる気をくすねる', wait: 2, value: 14, color: 0x8060d0 },
  lure: { name: 'じゃまする手', note: '相手の番を遅らせる', wait: 2, value: 6, color: 0x3c98e0 },
  cheer: { name: '応援の手', note: '3手番の間、威力を2割上げる', wait: 3, value: 3, color: 0xe86098 },
};
export const PAW_IDS = Object.keys(PAWS) as PawId[];

export interface CatDef {
  name: string;
  breed: BreedId;
  /** 毛がとくに長く、尻尾が大きい */
  plume?: boolean;
  coat: string;
  nature: string;
  /** 得意な手。はじめから使え、効き目が3割増し */ best: PawId;
  eye: number;
}
export const CATS: Record<CatId, CatDef> = {
  soba: {
    name: 'ソバ',
    breed: 'siberian',
    coat: '茶のトラ柄',
    nature: '力持ちの食いしんぼう。寒さに強い',
    best: 'punch',
    eye: 0xb8c83c,
  },
  gin: {
    name: 'ギン',
    breed: 'siberian',
    coat: '銀のトラ柄',
    nature: '足元が好き。よく踏まれかける',
    best: 'lure',
    eye: 0x70c8a0,
  },
  mori: {
    name: 'モリ',
    breed: 'norwegian',
    coat: '茶トラと白',
    nature: '高い所が得意な、森の狩人',
    best: 'claw',
    eye: 0xe0a828,
  },
  sumi: {
    name: 'スミ',
    breed: 'norwegian',
    coat: '黒と白',
    nature: '夜に強く、財布にくわしい',
    best: 'steal',
    eye: 0xc8d838,
  },
  mochi: {
    name: 'モチ',
    breed: 'ragamuffin',
    coat: 'クリーム',
    nature: 'おっとり。人の疲れが分かる',
    best: 'heal',
    eye: 0x58b0e8,
  },
  mike: {
    name: 'ミケ',
    breed: 'ragamuffin',
    coat: '三毛',
    nature: '社内報の人気者。声が大きい',
    best: 'cheer',
    eye: 0x9ac83c,
  },
  kinako: {
    name: 'キナコ',
    breed: 'siberian',
    coat: '金茶のトラと白',
    nature: 'ソファの主。寝返りひとつで場がなごむ',
    best: 'heal',
    eye: 0xa8b84c,
    plume: true,
  },
};
export const CAT_IDS = Object.keys(CATS) as CatId[];

export const CAT = {
  max: 20,
  /** 次の段階に必要な経験 */ need: (lv: number) => 12 + lv * 7,
  /** 1段階ごとに、効き目が伸びる割合 */ grow: 0.09,
  /** なつき度がこれ以上なら、休む番が1つ減る */ bond: 60,
  /** 番の回る速さ。主人公の標準が1 */ pace: 0.9,
  /** 見守ったときにたまる、やる気 */ watch: 10,
  /** 得意な手の効き目 */ best: 1.3,
  /** 得意な手のほかを覚える段階。どの猫も、はじめから3つ使える */ learn: [1, 1, 3, 6, 9],
  /** 2匹目から迎えるときの費用 */ adopt: 15_000,
  /** 相手を倒したときの経験 */ kill: 2,
  rival: 14,
  /** なでる・遊ぶ。1日1回 */ pat: { bond: 4, xp: 3 },
};
/** 育つと身につく特技 */
export const PERKS = {
  twice: { lv: 5, name: '二度手間', note: '選んだ手を、続けて2回使う' },
  save: { lv: 10, name: '身代わり', note: '1日1回、倒れる寸前の主人公を助ける' },
  join: { lv: 15, name: '合わせ技', note: '必殺技の最後に、全員へ飛びかかる' },
};
export type PerkId = keyof typeof PERKS;
/** ごはん。1日1回 */
export const FOODS = [
  { name: 'カリカリ', cost: 500, xp: 8, bond: 3 },
  { name: '猫缶', cost: 2_000, xp: 24, bond: 7 },
  { name: '特上まぐろ', cost: 8_000, xp: 70, bond: 15 },
];
