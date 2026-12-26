import { STYLES, type StyleId } from './moves';

/**
 * fists〜psy は自分の武器。chair 以降はその場で拾う物。
 * id は保存データに残るので、名前を変えても変えない。
 * fists=拳甲 legs=脚甲 umbrella=槍 rulers=双剣 harisen=大剣 hammer=戦斧 stapler=銃 cards=星札 psy=念晶
 */
export type GearId = 'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'legs' | 'psy';
export type WeaponId = GearId | 'chair' | 'keyboard' | 'monitor' | 'cone';
export interface WeaponDef {
  name: string;
  style: StyleId;
  dmgMul: number;
  reachAdd: number;
  /** 拾った物が壊れるまでの回数。自分の武器は壊れない（0） */
  durability: number;
  /** 壊したときの弁償額 */
  cost: number;
}
const own = (style: GearId, dmgMul = 1): WeaponDef => ({
  name: STYLES[style].name,
  style,
  dmgMul,
  reachAdd: 0,
  durability: 0,
  cost: 0,
});

/** 追加するときは moves.ts に技を、render/models.ts の weaponGeometry に形を足す */
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: own('fists'),
  umbrella: own('umbrella'),
  rulers: own('rulers'),
  harisen: own('harisen', 1.1),
  hammer: own('hammer'),
  stapler: own('stapler'),
  cards: own('cards'),
  legs: own('legs'),
  psy: own('psy'),
  chair: { name: 'オフィスチェア', style: 'bulky', dmgMul: 1, reachAdd: 0.3, durability: 9, cost: 18000 },
  monitor: { name: 'モニター', style: 'bulky', dmgMul: 1.15, reachAdd: 0, durability: 7, cost: 32000 },
  keyboard: { name: 'キーボード', style: 'bat', dmgMul: 1, reachAdd: 0, durability: 14, cost: 6800 },
  cone: { name: '三角コーン', style: 'bat', dmgMul: 1.1, reachAdd: 0.2, durability: 12, cost: 1200 },
};
