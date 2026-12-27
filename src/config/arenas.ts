import type { StageDef } from './stages';

/**
 * 戦う場所。専用の舞台は作らず、歩いている街と18階の、開けた所をそのまま使う。
 * at はその場所での中心 [x, z]。戦いの間は、ここが原点になるように景色のほうをずらす
 */
export type ArenaId = 'street' | 'office';
export interface Site {
  theme: StageDef['theme'];
  x: number;
  z: number;
}
export const ARENA_R = 9;
export const ARENAS: Record<ArenaId, Site> = {
  /** 電気街口を出た広場 */ street: { theme: 'akiba', x: 2, z: -9 },
  /** 幹部の席の前の、広く空いた床 */ office: { theme: 'office', x: 0, z: -26.4 },
};
/** 通行人・社員・机を置かない、中心からの距離 */
export const CLEAR_R = ARENA_R + 1.4;
/** 18階で戦う間だけ、天井を上げる高さ(m)。跳んでも頭が出ない */
export const LOFT = 7.4;
