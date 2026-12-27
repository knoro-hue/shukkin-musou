import { STYLES, type StyleId } from './moves';

/**
 * 自分の武器。id は保存データに残るので、名前を変えても変えない。
 * fists=拳甲 legs=脚甲 umbrella=槍 rulers=忍者刀2本 harisen=大太刀 hammer=戦斧 stapler=銃 cards=星札 psy=念晶
 */
export type GearId = 'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'legs' | 'psy';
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
};
