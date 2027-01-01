/** 仲間の猫。戦いでは自分の番があり、覚えた手から1つを選んで使う */
/** いまは「もちゃ」だけ。以前の猫の記録は life/cats.ts が引き継ぐ */
export type CatId = 'kinako';
export type PawId = 'claw' | 'punch' | 'heal' | 'steal' | 'lure' | 'cheer';

export interface PawDef {
  name: string;
  note: string;
  /** 使った後に休む、猫の番の数 */ wait: number;
  /** 効き目：威力、回復量、気力、秒数など */ value: number;
  color: number;
}
export const PAWS: Record<PawId, PawDef> = {
  claw: { name: 'ひっかく手', note: '素早く3回ひっかく', wait: 1, value: 17, color: 0xe8502c },
  punch: { name: '猫パンチ', note: '通常攻撃。いつでも使える', wait: 0, value: 36, color: 0xf0a020 },
  heal: { name: '癒やしの手', note: '肉球で、体力を戻してくれる', wait: 2, value: 17, color: 0x58c070 },
  steal: { name: 'くすねる手', note: '小銭と気力をくすねる', wait: 2, value: 20, color: 0x8060d0 },
  lure: { name: 'じゃまする手', note: '相手の番を遅らせる', wait: 2, value: 8, color: 0x3c98e0 },
  cheer: { name: '応援の手', note: '3手番の間、威力を2割上げる', wait: 3, value: 3, color: 0xe86098 },
};
export const PAW_IDS = Object.keys(PAWS) as PawId[];

export interface CatDef {
  name: string;
  coat: string;
  nature: string;
  /** 得意な手。はじめから使え、効き目が3割増し */ best: PawId;
}
export const CATS: Record<CatId, CatDef> = {
  kinako: {
    name: 'もちゃ',
    coat: '長毛・茶のトラと白',
    nature: 'ソファの主。寝返りひとつで場がなごむ',
    best: 'heal',
  },
};
export const CAT_IDS = Object.keys(CATS) as CatId[];

export const CAT = {
  max: 20,
  /** 次の段階に必要な経験 */ need: (lv: number) => 12 + lv * 7,
  /** 1段階ごとに、効き目が伸びる割合 */ grow: 0.09,
  /** なつき度がこれ以上なら、休む番が1つ減る */ bond: 60,
  /** 番の回る速さ。主人公の標準が1 */ pace: 1,
  /** 見守ったときにたまる、気力 */ watch: 14,
  /** 得意な手の効き目 */ best: 1.3,
  /** 得意な手のほかを覚える段階。はじめから3つ使える */ learn: [1, 1, 3, 6, 9],
  /** 相手を倒したときの経験 */ kill: 2,
  rival: 14,
};
/** 育つと身につく特技 */
export const PERKS = {
  twice: { lv: 5, name: '二度手間', note: '選んだ手を、続けて2回使う' },
  save: { lv: 10, name: '身代わり', note: '1日1回、倒れる寸前の主人公を助ける' },
  join: { lv: 15, name: '合わせ技', note: '最後の技と最終奥義の締めに、全員へ飛びかかる' },
};
export type PerkId = keyof typeof PERKS;
/** 世話。どれも1日1回。ごはんは FOODS から選ぶ */
export type CareId = 'feed' | 'play' | 'brush';
export const CARES: Record<
  Exclude<CareId, 'feed'>,
  { name: string; /** 札に出す短い名前 */ short: string; note: string; xp: number; bond: number }
> = {
  play: { name: 'じゃらして遊ぶ', short: '遊ぶ', note: '経験が多め', xp: 18, bond: 4 },
  brush: { name: 'ブラッシング', short: 'ブラシ', note: 'なつきが多め', xp: 10, bond: 9 },
};
/** ごはん。1日1回 */
export const FOODS = [
  { name: 'カリカリ', cost: 500, xp: 14, bond: 3 },
  { name: '猫缶', cost: 2_000, xp: 24, bond: 7 },
  { name: '特上まぐろ', cost: 8_000, xp: 70, bond: 15 },
];
