import type { HairId } from './hairs';
import type { HeroId } from './heroes';

/**
 * 主人公。モデルは「Quanstella」（もやしちゃん）を、ゲーム用に直したもの（public/models/hero.bin、作り方は tools/vrm/hero.py）。
 * voice は声、cut は服の型紙（f＝女性用、m＝男性用）、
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
  hp: number;
  speed: number;
  power: number;
}
export const AVATARS = {
  hero: {
    name: 'つむぎ',
    read: 'ツムギ',
    en: 'Accounting',
    job: '経理・四年目',
    note: '足が速い',
    voice: 'shino',
    cut: 'f',
    hp: -10,
    speed: 1.1,
    power: 1,
  },
} satisfies Record<string, AvatarDef>;
export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];

/** 色を替えられる所。空なら元の色 */
export const DYES = { hair: '髪', eye: '目', coat: '上着', pants: 'ボトムス' } as const;
export type DyeId = keyof typeof DYES;
export const DYE_IDS = Object.keys(DYES) as DyeId[];
export type Colors = Record<DyeId, string>;
/** 主人公の姿。own は服もモデルのもの */
export interface Style {
  who: AvatarId;
  own: boolean;
  /** 髪型 */ hair: HairId;
  /** 髪と目の色。coat と pants は使わない（服の色は dyed に、服ごとに覚える） */ colors: Colors;
  /** 染めた服の色。鍵は dyeKey */ dyed: Record<string, string>;
}
export const PLAIN_STYLE: Style = {
  who: 'hero',
  own: true,
  hair: 'long',
  colors: { hair: '', eye: '', coat: '', pants: '' },
  dyed: {},
};
/** 服の色を覚える鍵。重ねた服ならその服、一式ならその一式の上か下、モデルの服ならそのモデル */
export const dyeKey = (part: 'coat' | 'pants', wear: { item?: string; outfit: string; own?: string }) =>
  wear.own ? `${part}:own-${wear.own}` : wear.item ? `${part}:${wear.item}` : `${part}:set-${wear.outfit}`;
