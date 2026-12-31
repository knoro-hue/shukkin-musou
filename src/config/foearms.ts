import type { FoeAct } from './enemies';
import type { SwingRef } from './swings';

/**
 * 敵の武器と技。敵は全員、剣・斧・鎖鎌のどれかを持って戦う。どの技も1回だけ当たる。
 * 役職のある相手は、最終奥義も使う。
 */
export type FoeArmId = 'sword' | 'axe' | 'kusari';

const swing = (name: string, dmg: number, wind: number, pose: SwingRef, heavy = false): FoeAct => ({
  name,
  kind: 'swing',
  dmg,
  beats: [wind],
  poses: [pose],
  heavy,
});
/** 武器ごとの技。dmg は、その敵の力に掛ける倍率 */
export const ARM_ACTS: Record<FoeArmId, FoeAct[]> = {
  sword: [
    swing('袈裟斬り', 0.9, 0.8, 'slashA'),
    swing('胴薙ぎ', 1, 0.95, 'back'),
    { name: '疾走斬り', kind: 'rush', dmg: 1.25, beats: [1], heavy: true },
  ],
  axe: [
    swing('薪割り', 1.2, 1.1, 'heavy', true),
    swing('横薙ぎ', 0.95, 0.9, 'flat'),
    { name: '地割り', kind: 'quake', dmg: 0.9, beats: [1.05], poses: ['down'] },
  ],
  kusari: [
    { name: '鎖分銅', kind: 'chain', dmg: 0.85, beats: [0.85], poses: ['chopL'] },
    swing('鎌裂き', 0.95, 0.8, 'slashB'),
    swing('大回し', 1.15, 1.05, 'sweepA', true),
  ],
};
/** 役職者の最終奥義 */
const ARM_ARTE: Record<FoeArmId, FoeAct> = {
  sword: { name: '奥義・天断一文字', kind: 'arte', dmg: 2, beats: [0.95], poses: ['heavy'], heavy: true },
  axe: { name: '奥義・崩山', kind: 'arte', dmg: 2.1, beats: [1.1], poses: ['down'], heavy: true },
  kusari: { name: '奥義・縛鎖月輪', kind: 'arte', dmg: 1.9, beats: [0.9], poses: ['sweepA'], heavy: true },
};
/** 最終奥義を初めて使う体力の割合と、その後に使う手番の間隔 */
export const ARTE_AT = { hp: 0.6, every: 5 };

/** 名のある相手の武器 */
export const ARM_OF: Record<string, FoeArmId> = {
  M: 'sword',
  C: 'kusari',
  G: 'axe',
  president: 'sword',
  mido: 'axe',
  hiruma: 'kusari',
  hiruma2: 'kusari',
  kawabe: 'axe',
  noguchi: 'sword',
  nagashima: 'kusari',
  morishita: 'axe',
};
/** 最終奥義を使う、役職のある相手か */
export const titled = (name: string) => /オフィサー|リーダー|プレジデント|ジョーカー|社長|上司/.test(name);
/** その敵の力に合わせた技の一覧 */
export const actsOf = (arm: FoeArmId, might: number): FoeAct[] =>
  ARM_ACTS[arm].map((a) => ({ ...a, dmg: Math.round(a.dmg * might * 10) / 10 }));
export const arteOf = (arm: FoeArmId, might: number): FoeAct => ({
  ...ARM_ARTE[arm],
  dmg: Math.round(ARM_ARTE[arm].dmg * might * 10) / 10,
});
