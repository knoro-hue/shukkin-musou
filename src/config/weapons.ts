import { STYLES, type StyleId } from './moves';

/**
 * 自分の武器。id は保存データに残るので、名前を変えても変えない。
 * fists=拳甲 legs=脚甲 umbrella=槍 rulers=忍者刀2本 harisen=刀 hammer=戦斧 stapler=銃 cards=手裏剣 psy=魔導書 bow=弓
 */
export type GearId =
  'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'legs' | 'psy' | 'bow';
export type WeaponId = GearId;
export interface WeaponDef {
  name: string;
  style: StyleId;
}
const own = (style: GearId): WeaponDef => ({ name: STYLES[style].name, style });

/** 追加するときは moves.ts に技を、render/arsenal.ts の weaponGeometry に形を足す */
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: own('fists'),
  umbrella: own('umbrella'),
  rulers: own('rulers'),
  harisen: own('harisen'),
  hammer: own('hammer'),
  stapler: own('stapler'),
  cards: own('cards'),
  legs: own('legs'),
  psy: own('psy'),
  bow: own('bow'),
};
