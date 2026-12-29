import type { HeroId } from './heroes';

/**
 * 主人公に選べるキャラ（public/models/<id>.vrm と、選ぶ画面の絵 <id>.webp）。すべて VRoid 公式の CC0 サンプル。
 * voice は声、cut は服の型紙（f＝女性用、m＝男性用）、tall は8頭身にするための首から下の伸ばし方（倍率）、
 * hp・speed・power は体力（足し算）と足の速さ・威力（倍率）
 */
export interface AvatarDef {
  name: string;
  en: string;
  job: string;
  note: string;
  voice: HeroId;
  cut: 'f' | 'm';
  tall: number;
  hp: number;
  speed: number;
  power: number;
}
const lady = { voice: 'taira', cut: 'f' } as const;
export const AVATARS = {
  victoria: {
    name: 'ビクトリア',
    en: 'Sales',
    job: '営業・三年目',
    note: 'つり合いの取れた力',
    ...lady,
    tall: 1.19,
    hp: 0,
    speed: 1,
    power: 1,
  },
  shino: {
    name: 'シノ',
    en: 'Accounting',
    job: '経理・四年目',
    note: '足が速い',
    ...lady,
    tall: 1.11,
    hp: -10,
    speed: 1.1,
    power: 1,
  },
  vivi: {
    name: 'ヴィヴィ',
    en: 'Public relations',
    job: '広報・新人',
    note: '身軽で、少し速い',
    ...lady,
    tall: 1.35,
    hp: 0,
    speed: 1.06,
    power: 0.95,
  },
  vita: {
    name: 'ヴィータ',
    en: 'Systems',
    job: '情報・二年目',
    note: '一撃が重い',
    ...lady,
    tall: 1.1,
    hp: -10,
    speed: 1,
    power: 1.06,
  },
  shibu: {
    name: 'シブ',
    en: 'Design',
    job: '設計・二年目',
    note: '一撃が重く、足はゆっくり',
    ...lady,
    tall: 1.11,
    hp: 10,
    speed: 0.96,
    power: 1.05,
  },
  fumiriya: {
    name: 'フミリヤ',
    en: 'General affairs',
    job: '総務・五年目',
    note: '打たれ強い',
    voice: 'hayase',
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
export const TRIMS = /^(shibu|shino)-.*HAIR_02|^(victoria|vita|vivi)-.*HAIR_03/;

/** 色を替えられる所。空なら元の色 */
export const DYES = { hair: '髪', eye: '目', coat: '上着', pants: 'ボトムス' } as const;
export type DyeId = keyof typeof DYES;
export const DYE_IDS = Object.keys(DYES) as DyeId[];
export type Colors = Record<DyeId, string>;
/** 選んだキャラの姿。own は服もモデルのもの */
export interface Style {
  who: AvatarId;
  own: boolean;
  colors: Colors;
}
export const PLAIN_STYLE: Style = { who: 'victoria', own: false, colors: { hair: '', eye: '', coat: '', pants: '' } };
