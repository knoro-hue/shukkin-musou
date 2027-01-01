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
  /** 右手の刃の、切れる側（刃先）を向ける方向。省くと、握りのまま */ edge?: V3;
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
    edge: side(k.edge),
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

/** 時刻の付け替え。P は [元の時刻, 新しい時刻] の並び。並びの後は、そのままの速さで続く */
const retime = (P: readonly (readonly [number, number])[]) => (t: number) => {
  let [a, b] = P[0];
  for (const [c, d] of P) {
    if (t <= c) return c === a ? d : b + ((t - a) / (c - a)) * (d - b);
    [a, b] = [c, d];
  }
  return b + t - a;
};
/** 溜めを削り、動きを速めた技の、時刻の付け替え。姿勢と台本で同じものを使う */
export const PACE = {
  /** 全体を2倍の速さに。初めの右を打つ前だけ、体をひねり切って0.5秒ためる */
  kaijin: (t: number) => (t <= 0.215 ? t / 2 : t < 0.24 ? 0.1075 + (t - 0.215) * 20.5 : t / 2 + 0.5),
  /** 初めの気の溜めを、1秒長く */
  mumyo: retime([
    [0, 0],
    [0.5, 0.5],
    [0.9, 1.9],
  ]),
  /** 腰で溜める間を0.6秒、光を撃つ間を1.2秒長く */
  tenro: retime([
    [0, 0],
    [2.52, 2.52],
    [3.42, 4.02],
    [3.54, 4.14],
    [4.46, 6.3],
  ]),
  /** カットインが明けたら、溜めずに懐へ飛び込む */
  mikazuki: retime([
    [0, 0],
    [0.62, 0.16],
  ]),
  /** 懐への駆け込みだけを、1.5倍の速さに */
  soei: retime([
    [0, 0],
    [0.12, 0.12],
    [0.38, 0.293],
  ]),
  /** 氷の世界が広がる間を、2秒長く */
  koori: retime([
    [0, 0],
    [0.5, 0.5],
    [1.3, 3.3],
  ]),
  /** 光線の雨と、最後の一発の間を空ける */
  hankyo: retime([
    [0, 0],
    [2.25, 2.25],
    [2.3, 2.9],
  ]),
  /** 全体を2倍の速さに */ yasha: (t: number) => t / 2,
  /** 構えたらすぐに消え、間を置いてから斬る */
  tsukumo: retime([
    [0, 0],
    [0.5, 0.2],
    [0.565, 0.25],
    // 消えてから斬り始めるまで、0.5秒
    [0.567, 0.75],
  ]),
  /** 飛び蹴りの落下を、2倍の速さに */
  zetsu: retime([
    [0, 0],
    [0.68, 0.68],
    [1, 0.84],
  ]),
  /** もやに消えるまでと、現れるまでの間を詰める */
  yuki: retime([
    [0, 0],
    [1.5, 0.95],
    [2.36, 1.75],
  ]),
  /** 飛び立つ前に、顔のカットインを入れる */
  tettsui: retime([
    [0, 0],
    [0.07, 0.69],
  ]),
  /** 溜めを1秒延ばす */
  zero: retime([
    [0, 0],
    [0.3, 0.3],
    [0.94, 1.94],
  ]),
  /** 全体を1.5倍の速さに */ fusatsu: (t: number) => t / 1.5,
  /** 背後への移動は、踏み出しから一気に加速し、中ほどは目に見えない */
  kage: retime([
    [0, 0],
    [0.1, 0.1],
    [0.3, 0.32],
    [0.58, 0.46],
    [0.8, 0.74],
    [1.24, 1.2],
  ]),
  /** カットインが明けてから、狙いを付けて待つ間を長く */
  setsuna: retime([
    [0, 0],
    [1.64, 1.64],
    [1.8, 2.8],
  ]),
  /** 始めに、二丁へ弾を込める */
  senmen: retime([
    [0, 0],
    [0.1, 1.5],
  ]),
  /** 九曜葬の溜めを、半分に */
  kuyo: retime([
    [0, 0],
    // 背後に立つ侍を、1.5秒しっかり見せる
    [0.34, 0.2],
    [1.15, 1.74],
    [1.42, 1.95],
    [1.86, 2.25],
  ]),
  kabuto: retime([
    [0, 0],
    // 先に顔のカットインを見せてから跳ぶ
    [0.2, 0.7],
    [0.62, 1.07],
    [1.42, 1.62],
  ]),
};

/** 時刻を付け替えた姿勢 */
export const haste = (at: (t: number) => number, L: readonly Key[]): Key[] => L.map((k) => ({ ...k, t: at(k.t) }));
