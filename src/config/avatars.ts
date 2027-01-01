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
    name: '三波レナ',
    read: 'ミナミ レナ',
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

/** モデルの色を替える所。主人公は、いつも元の色（空）のまま */
export type Colors = Record<'hair' | 'eye' | 'coat' | 'pants', string>;
export const PLAIN_COLORS: Colors = { hair: '', eye: '', coat: '', pants: '' };
/** 主人公の姿。own は服もモデルのもの */
export interface Style {
  who: AvatarId;
  own: boolean;
}
export const PLAIN_STYLE: Style = { who: 'hero', own: true };
