import type { HeroId } from './heroes';

/**
 * 主人公に選べるキャラ（public/models/<id>.vrm と、選ぶ画面の絵 <id>.webp）。すべて VRoid 公式の CC0 サンプル。
 * voice は声、cut は服の型紙（f＝女性用、m＝男性用）、tall は8頭身にするための首から下の伸ばし方（倍率）、
 * hp・speed・power は体力（足し算）と足の速さ・威力（倍率）
 */
export interface AvatarDef {
  name: string;
  /** 名前の読み */ read: string;
  en: string;
  job: string;
  note: string;
  voice: HeroId;
  cut: 'f' | 'm';
  tall: number;
  /** まつ毛と目のふちの線の色。素材の色のままでは困るときだけ書く */ lash?: string;
  /** 毛先の長さと向きのばらつき（0〜1）。切りそろえた短い髪が、1枚の板に見えるのを防ぐ */ tuft?: number;
  /** 素材の太い毛束を、細い束に編み直す */ recut?: boolean;
  /** 編み直すときの切り方。back は頭の真ん中から後ろへ出てよい長さ（m）、eyes は目にかかる前髪を残す割合 */ trim?: {
    back: number;
    eyes: number;
  };
  hp: number;
  speed: number;
  power: number;
}
export const AVATARS = {
  shino: {
    recut: true,
    name: '志乃',
    read: 'シノ',
    en: 'Accounting',
    job: '経理・四年目',
    note: '足が速い',
    voice: 'shino',
    cut: 'f',
    tall: 1.11,
    hp: -10,
    speed: 1.1,
    power: 1,
  },
  shibu: {
    recut: true,
    // 素材の青紫を、くまに見えない深さまで落とす
    lash: '#3b1c66',
    tuft: 0.35,
    name: '紅音',
    read: 'アカネ',
    en: 'Design',
    job: '設計・二年目',
    note: '一撃が重く、足はゆっくり',
    voice: 'shibu',
    cut: 'f',
    tall: 1.11,
    hp: 10,
    speed: 0.96,
    power: 1.05,
  },
  fumiriya: {
    recut: true,
    trim: { back: 0.1, eyes: 0.84 },
    name: '遊助',
    read: 'ユウスケ',
    en: 'General affairs',
    job: '総務・五年目',
    note: '打たれ強い',
    voice: 'fumiriya',
    cut: 'm',
    tall: 1,
    hp: 30,
    speed: 0.95,
    power: 1.03,
  },
} satisfies Record<string, AvatarDef>;
export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];
/** 髪に付いた飾り（リボン・髪留め・耳）。髪の色を替えても染めない */
export const TRIMS = /^(shibu|shino)-.*HAIR_02/;

/** 色を替えられる所。空なら元の色 */
export const DYES = { hair: '髪', eye: '目', coat: '上着', pants: 'ボトムス' } as const;
export type DyeId = keyof typeof DYES;
export const DYE_IDS = Object.keys(DYES) as DyeId[];
export type Colors = Record<DyeId, string>;
/** 選んだキャラの姿。own は服もモデルのもの */
export interface Style {
  who: AvatarId;
  own: boolean;
  /** 髪と目の色。coat と pants は使わない（服の色は dyed に、服ごとに覚える） */ colors: Colors;
  /** 染めた服の色。鍵は dyeKey */ dyed: Record<string, string>;
}
export const PLAIN_STYLE: Style = {
  who: 'shino',
  own: false,
  colors: { hair: '', eye: '', coat: '', pants: '' },
  dyed: {},
};
/** 服の色を覚える鍵。重ねた服ならその服、一式ならその一式の上か下、モデルの服ならそのモデル */
export const dyeKey = (part: 'coat' | 'pants', wear: { item?: string; outfit: string; own?: string }) =>
  wear.own ? `${part}:own-${wear.own}` : wear.item ? `${part}:${wear.item}` : `${part}:set-${wear.outfit}`;
