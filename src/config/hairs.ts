import type { HeroId, OutfitId } from './heroes';

/** 髪型。素材の人物から髪だけを借りるか、毛束から新しく作り、主人公の髪の色にする */
export type HairId =
  'own' | 'messy' | 'wild' | 'wolf' | 'back' | 'sleek' | 'parted' | 'mash' | 'bob' | 'blunt' | 'long' | 'pony';
/** 毛束から作る髪型（render/sculpt.ts）と、結い上げる髪型（render/hair.ts） */
export type HairCut = 'wild' | 'wolf' | 'back' | 'loose' | 'pony';
export interface HairDef {
  name: string;
  note: string;
  /** 髪を借りる人物の素材 */ from: string;
  cut?: HairCut;
}
export const HAIRS: Record<HairId, HairDef> = {
  own: { name: 'いつもの', note: '生まれつきの髪型', from: '' },
  messy: { name: '手ぐし', note: 'ざっくり動かした、軽い短髪', from: 'noguchi', cut: 'loose' },
  wild: { name: 'ワイルド', note: '毛先をはねさせた、力強い短髪', from: 'G', cut: 'wild' },
  wolf: { name: 'ウルフ', note: '頭は立て、襟足は長く流す', from: 'noguchi', cut: 'wolf' },
  back: { name: '後ろ流し', note: '額を出して、全部後ろへなで付ける', from: 'noguchi', cut: 'back' },
  sleek: { name: 'さらさら', note: '目にかかる、軽い直毛', from: 'hayase-suit' },
  parted: { name: '分け目', note: '前髪を分けた、すっきりした短髪', from: 'iwakura-suit' },
  mash: { name: 'マッシュ', note: '丸く整えた、重めの前髪', from: 'matoba-suit' },
  bob: { name: 'ボブ', note: 'あごの下でそろえた髪', from: 'taira-suit' },
  blunt: { name: '切りそろえ', note: 'まっすぐ切った前髪と、短い後ろ髪', from: 'morishita' },
  long: { name: 'ロング', note: '背中まで届く直毛。風によくなびく', from: 'ichinose' },
  pony: { name: 'ひとつ結び', note: '後ろで高く結び、毛先が大きく揺れる', from: 'ichinose', cut: 'pony' },
};
export const HAIR_IDS = Object.keys(HAIRS) as HairId[];
/** 素材の名前。髪型を替えたときは「主人公-服装~髪型」 */
export const lookName = (hero: HeroId, outfit: OutfitId, hair: HairId = 'own') =>
  `${hero}-${outfit}${hair === 'own' || HAIRS[hair].from.startsWith(`${hero}-`) ? '' : `~${hair}`}`;
