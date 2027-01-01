/** 仲間の猫。戦いでは自分の番に、覚えた手から気まぐれに1つを使う */
/** いまは「もちゃ」だけ。以前の猫の記録は life/cats.ts が引き継ぐ */
export type CatId = 'kinako';
export type PawId = 'claw' | 'punch' | 'heal' | 'steal' | 'lure' | 'cheer';

export interface PawDef {
  name: string;
  note: string;
  /** 使った後に休む、猫の番の数 */ wait: number;
  /** 効き目：威力、回復量、リミット、秒数など */ value: number;
  color: number;
  /** 選ばれやすさ。回復と手助けを多めにする */ odds: number;
}
export const PAWS: Record<PawId, PawDef> = {
  heal: { name: '癒やしの手', note: '肉球で、体力を戻してくれる', wait: 2, value: 17, color: 0x58c070, odds: 3 },
  cheer: { name: '応援の手', note: '3手番の間、威力を2割上げる', wait: 3, value: 3, color: 0xe86098, odds: 2 },
  lure: { name: 'じゃまする手', note: '相手の番を遅らせる', wait: 2, value: 8, color: 0x3c98e0, odds: 1.5 },
  steal: { name: 'くすねる手', note: '小銭とリミットをくすねる', wait: 2, value: 12, color: 0x8060d0, odds: 1.5 },
  punch: { name: '猫パンチ', note: '重い一発で吹き飛ばす', wait: 1, value: 36, color: 0xf0a020, odds: 0.6 },
  claw: { name: 'ひっかく手', note: '素早く3回ひっかく', wait: 1, value: 17, color: 0xe8502c, odds: 0.6 },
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
  /** 使える手が無く、見守ったときにたまるリミット */ watch: 8,
  /** 体力がこの割合を下回ると、癒やしの手が出やすくなる */ worry: 0.4,
  /** 得意な手の効き目 */ best: 1.3,
  /** 得意な手のほかを覚える段階。はじめから3つ使える */ learn: [1, 1, 3, 5, 8],
  /** 相手を倒したときの経験 */ kill: 2,
  rival: 14,
};
/** 育つと身につく特技 */
export const PERKS = {
  twice: { lv: 5, name: '二度手間', note: '同じ手を、続けて2回使う' },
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
