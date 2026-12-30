import { STYLES, type StyleId } from './moves';

/**
 * 自分の武器。id は保存データに残るので、名前を変えても変えない。
 * fists=革の手袋 rulers=忍者刀2本 harisen=刀 stapler=銃 psy=魔導書
 */
export type GearId = 'fists' | 'rulers' | 'harisen' | 'stapler' | 'psy';
export type WeaponId = GearId;
export interface WeaponDef {
  name: string;
  style: StyleId;
}
const own = (style: GearId): WeaponDef => ({ name: STYLES[style].name, style });

/** 追加するときは moves.ts に技を、render/arsenal.ts の weaponGeometry に形を足す */
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: own('fists'),
  rulers: own('rulers'),
  harisen: own('harisen'),
  stapler: own('stapler'),
  psy: own('psy'),
};
