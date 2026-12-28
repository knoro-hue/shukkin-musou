/** 手付けの姿勢の、要所1つ。使い方は keys.ts */
export type V3 = readonly [number, number, number];
export interface Key {
  /** 時刻（秒） */ t: number;
  /** 腰の、立ち姿からのずれ */ hip: V3;
  /** 腰の向き */ turn: V3;
  /** 腰から上に、さらに足す向き。背骨と胸で半分ずつ受け持つ */ chest: V3;
  /** 頭の向き。体がどちらを向いていても、この向きになる */ head: V3;
  /** 左右の拳の場所（床の中心から） */ L: V3;
  R: V3;
  /** 左右の足。[左右, 前後, かかとを上げる角度] と、床からの高さ */ fL: V3;
  fR: V3;
  up?: number;
  /** 左右の足の、床からの高さと、外へ開く向き */ lift?: readonly [number, number];
  toe?: readonly [number, number];
  /** 左右の刃を向ける方向。省くと、握りのまま */ bL?: V3;
  bR?: V3;
  /** 出来上がった姿勢を、腰を中心に丸ごと回す。[前へ倒す, 体の軸まわりに回す] */ tilt?: readonly [number, number];
  /** ひじを逃がす向き。左右とも、外側を +x と書く */ eL?: V3;
  eR?: V3;
  /**
   *  この姿勢へ入る速さのくせ。1 で均等、大きいほど終わりに加速（打つ）、負なら終わりに減速（残る）。
   *  'spring' は、行き過ぎてから戻って落ち着く
   */
  e?: number | 'spring';
}
export const DOWN: V3 = [0.5, -1, -0.35],
  OUT: V3 = [1, -0.25, -0.35];
/** 書いていない所は、1つ前の姿勢のまま。速さのくせだけは引き継がない */
export const chain = (first: Key, ...rest: (Partial<Key> & { t: number })[]): Key[] =>
  rest.reduce<Key[]>((L, k) => [...L, { ...L[L.length - 1], e: undefined, ...k }], [first]);

/** 時刻を除いた、姿勢の一部 */
export type Part = Omit<Partial<Key>, 't' | 'e'>;
const side = (v?: V3): V3 | undefined => v && [-v[0], v[1], v[2]],
  spin = (v?: V3): V3 | undefined => v && [-v[0], v[1], -v[2]],
  pair = (v?: readonly [number, number]) => v && ([v[1], v[0]] as const);
/** 左右を入れ替えた形 */
export const flip = (k: Part): Part => {
  const q: Record<string, unknown> = {
    ...k,
    hip: side(k.hip),
    turn: spin(k.turn),
    chest: spin(k.chest),
    head: spin(k.head),
    L: side(k.R),
    R: side(k.L),
    bL: side(k.bR),
    bR: side(k.bL),
    fL: side(k.fR),
    fR: side(k.fL),
    eL: k.eR,
    eR: k.eL,
    lift: pair(k.lift),
    toe: pair(k.toe),
  };
  for (const n of Object.keys(q)) if (q[n] === undefined) delete q[n];
  return q as Part;
};
/** ひじを下げて締める向き */
export const UNDER: V3 = [0.7, -0.8, -0.3];
/** 時刻 t の要所。k の形に、more を上書きする */
export const K = (t: number, k: Part, e?: Key['e'], more: Part = {}) => ({ ...k, ...more, t, e });
