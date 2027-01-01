import type { FlowId, FoeAct } from './enemies';
import type { SwingRef } from './swings';

/**
 * 敵の武器と技。街の敵は、剣・斧・鎖鎌のどれかを片手に持つ。役職者は、1人ずつ違う大型の武器を両手で持つ。どの技も1回だけ当たる。
 * 役職のある相手は、最終奥義も使う。
 */
export type SmallArmId = 'sword' | 'axe' | 'kusari';
/** 役職者の大型武器（形は render/greatarms.ts） */
export type GreatArmId =
  | 'scythe'
  | 'reaper'
  | 'trident'
  | 'buster'
  | 'doom'
  | 'halberd'
  | 'clock'
  | 'hammer'
  | 'moon'
  | 'saw'
  | 'star'
  | 'cleaver';
export type FoeArmId = SmallArmId | GreatArmId;
/**
 * 大型武器の持ち方。guide は左手を添えてよい柄の範囲（主の手からの m）、reach は間合いに足す長さ、
 * cast は柄の尻から鎖を飛ばせるか
 */
export const GREAT: Record<GreatArmId, { guide: [number, number]; reach: number; cast?: boolean }> = {
  scythe: { guide: [-0.55, 0.45], reach: 0.95, cast: true },
  reaper: { guide: [-0.55, 0.45], reach: 1, cast: true },
  trident: { guide: [-0.6, 0.5], reach: 1.2 },
  buster: { guide: [-0.27, -0.05], reach: 1.05 },
  doom: { guide: [-0.3, -0.05], reach: 1.1 },
  halberd: { guide: [-0.6, 0.5], reach: 1.05 },
  clock: { guide: [-0.28, -0.05], reach: 1.15 },
  hammer: { guide: [-0.55, 0.45], reach: 0.85 },
  moon: { guide: [-0.55, 0.45], reach: 1, cast: true },
  saw: { guide: [-0.25, -0.05], reach: 1 },
  star: { guide: [-0.55, 0.45], reach: 0.95 },
  cleaver: { guide: [-0.27, -0.05], reach: 1.05 },
};
export const isGreat = (id: FoeArmId): id is GreatArmId => id in GREAT;

const rush = (name: string, dmg: number): FoeAct => ({ name, kind: 'rush', dmg, beats: [0.42], heavy: true }),
  quake = (name: string, dmg: number): FoeAct => ({ name, kind: 'quake', dmg, beats: [0.5], poses: ['heavy'] }),
  cast = (name: string, dmg: number): FoeAct => ({ name, kind: 'chain', dmg, beats: [0.36], poses: ['chopL'] });
const swing = (name: string, dmg: number, wind: number, pose: SwingRef, heavy = false): FoeAct => ({
  name,
  kind: 'swing',
  dmg,
  beats: [wind],
  poses: [pose],
  heavy,
});
/** 武器ごとの技。動きは FLOW_OF で決まる。dmg は、その敵の力に掛ける倍率、秒は振り上げて見せる長さ */
export const ARM_ACTS: Record<FoeArmId, FoeAct[]> = {
  sword: [
    swing('袈裟斬り', 0.9, 0.24, 'cross'),
    swing('兜割り', 1.1, 0.32, 'heavy', true),
    { name: '疾走斬り', kind: 'rush', dmg: 1.2, beats: [0.42], heavy: true },
  ],
  axe: [
    swing('薪割り', 1.2, 0.36, 'heavy', true),
    swing('袈裟割り', 0.95, 0.28, 'cross'),
    { name: '地割り', kind: 'quake', dmg: 0.9, beats: [0.5], poses: ['heavy'] },
  ],
  kusari: [
    { name: '鎖分銅', kind: 'chain', dmg: 0.85, beats: [0.36], poses: ['chopL'] },
    swing('鎌裂き', 0.95, 0.24, 'cross'),
    swing('首落とし', 1.15, 0.34, 'heavy', true),
  ],
  scythe: [swing('命刈り', 1, 0.3, 'cross'), swing('断頭', 1.2, 0.38, 'heavy', true), cast('鎖の呼び声', 0.85)],
  reaper: [swing('魂刈り', 1, 0.3, 'cross'), swing('死の宣告', 1.2, 0.38, 'heavy', true), cast('冥府の鎖', 0.85)],
  trident: [rush('海割り', 1.2), swing('荒波', 1, 0.3, 'cross'), quake('大渦', 0.9)],
  buster: [swing('大炎断', 1.25, 0.4, 'heavy', true), swing('焼き払い', 1, 0.32, 'cross'), quake('噴火', 0.9)],
  doom: [swing('断罪', 1.25, 0.4, 'heavy', true), swing('処断', 1, 0.32, 'cross'), rush('突き落とし', 1.15)],
  halberd: [swing('王の裁き', 1.25, 0.4, 'heavy', true), swing('玉座払い', 1, 0.32, 'cross'), quake('勅命', 0.9)],
  clock: [swing('時計回り', 1, 0.3, 'cross'), swing('零時', 1.2, 0.38, 'heavy', true), rush('秒針', 1.15)],
  hammer: [swing('捺印', 1.25, 0.42, 'heavy', true), swing('割り印', 1, 0.32, 'cross'), quake('連帯保証', 0.9)],
  moon: [swing('月落とし', 1.15, 0.36, 'heavy', true), swing('三日月', 1, 0.3, 'cross'), cast('言葉の鎖', 0.85)],
  saw: [swing('工程圧縮', 1.2, 0.38, 'heavy', true), swing('納期斬り', 1, 0.3, 'cross'), rush('巻き進行', 1.15)],
  star: [swing('星落とし', 1.2, 0.38, 'heavy', true), swing('星回り', 1, 0.3, 'cross'), quake('凶つ星', 0.9)],
  cleaver: [swing('首切り包丁', 1.2, 0.38, 'heavy', true), swing('なで斬り', 1, 0.3, 'cross'), rush('夜討ち', 1.15)],
};
/** 技の名前ごとの振り付け。同じ武器の3つの技は、必ず違う動きになる */
export const FLOW_OF: Record<string, FlowId> = {
  袈裟斬り: 'flurry',
  兜割り: 'meteor',
  疾走斬り: 'cross',
  薪割り: 'meteor',
  袈裟割り: 'whirl',
  地割り: 'fissure',
  鎖分銅: 'snare',
  鎌裂き: 'flurry',
  首落とし: 'vanish',
  命刈り: 'whirl',
  断頭: 'vanish',
  鎖の呼び声: 'snare',
  魂刈り: 'vanish',
  死の宣告: 'meteor',
  冥府の鎖: 'snare',
  海割り: 'cross',
  荒波: 'whirl',
  大渦: 'fissure',
  大炎断: 'meteor',
  焼き払い: 'whirl',
  噴火: 'fissure',
  断罪: 'meteor',
  処断: 'flurry',
  突き落とし: 'cross',
  王の裁き: 'meteor',
  玉座払い: 'whirl',
  勅命: 'fissure',
  時計回り: 'whirl',
  零時: 'vanish',
  秒針: 'cross',
  捺印: 'meteor',
  割り印: 'flurry',
  連帯保証: 'fissure',
  月落とし: 'meteor',
  三日月: 'flurry',
  言葉の鎖: 'snare',
  工程圧縮: 'flurry',
  納期斬り: 'whirl',
  巻き進行: 'cross',
  星落とし: 'meteor',
  星回り: 'whirl',
  凶つ星: 'fissure',
  首切り包丁: 'vanish',
  なで斬り: 'flurry',
  夜討ち: 'cross',
};
/** 役職者の最終奥義 */
const ARM_ARTE: Record<SmallArmId, FoeAct> = {
  sword: { name: '奥義・天断一文字', kind: 'arte', dmg: 2, beats: [0.34], poses: ['heavy'], heavy: true },
  axe: { name: '奥義・崩山', kind: 'arte', dmg: 2.1, beats: [0.4], poses: ['heavy'], heavy: true },
  kusari: { name: '奥義・縛鎖月輪', kind: 'arte', dmg: 1.9, beats: [0.32], poses: ['cross'], heavy: true },
};
/** 大型武器の、固有の奥義を持たない人の分 */
const GREAT_ARTE: FoeAct = { ...ARM_ARTE.axe, name: '奥義・破山' };
const arteFor = (arm: FoeArmId) => (isGreat(arm) ? GREAT_ARTE : ARM_ARTE[arm]);
/** 最終奥義を初めて使う体力の割合と、その後に使う手番の間隔 */
export const ARTE_AT = { hp: 0.6, every: 5 };

/** 名のある相手の武器 */
export const ARM_OF: Record<string, FoeArmId> = {
  M: 'clock',
  C: 'scythe',
  G: 'buster',
  president: 'halberd',
  mido: 'doom',
  hiruma: 'cleaver',
  hiruma2: 'cleaver',
  kawabe: 'hammer',
  noguchi: 'trident',
  nagashima: 'moon',
  morishita: 'saw',
  iiboshi: 'star',
  joker: 'reaper',
};
/** 最終奥義を使う、役職のある相手か */
export const titled = (name: string) => /オフィサー|リーダー|プレジデント|ジョーカー|社長|上司/.test(name);
/** その敵の力に合わせた技の一覧 */
export const actsOf = (arm: FoeArmId, might: number): FoeAct[] =>
  ARM_ACTS[arm].map((a) => ({ ...a, flow: FLOW_OF[a.name], dmg: Math.round(a.dmg * might * 10) / 10 }));
export const arteOf = (arm: FoeArmId, might: number): FoeAct => ({
  ...arteFor(arm),
  dmg: Math.round(arteFor(arm).dmg * might * 10) / 10,
});
