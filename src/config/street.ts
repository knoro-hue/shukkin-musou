export type PartyId = 'tour' | 'pack';
/** 集団がいる確率（朝と夕方で別々に決まる）と、立ちはだかる場所 [x, z, 道の向き] */
export const PARTY = {
  chance: { tour: 0.75, pack: 0.55 } as Record<PartyId, number>,
  spots: [
    [-6, -57, 0],
    [-27, -83, Math.PI / 2],
    [-72, -83, Math.PI / 2],
  ] as [number, number, number][],
  /** 横並びの位置と、前後のずれ。真ん中は人ひとり通れる */
  row: [
    [-2.6, 0.1],
    [-1.15, -0.25],
    [1.15, 0.15],
    [2.55, -0.2],
  ] as [number, number][],
};
