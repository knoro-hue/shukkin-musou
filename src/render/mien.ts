import * as THREE from 'three';

/** 決め顔。値はどれも 0〜1（gaze は度）。left・right は、本人から見た左右の口の端 */
export interface Mien {
  /** 眉を寄せて吊り上げる */ brow: number;
  /** 目つきを鋭くする */ glare: number;
  /** 口の両端を上げる */ grin: number;
  /** 片方の口の端だけを、さらに上げる */ left: number;
  right: number;
  /** 下まぶたを持ち上げて、目を細める */ narrow: number;
  /** あごを引く角度（rad）。上目づかいでにらむ */ chin: number;
  /** 首をかしげる角度（rad） */ tilt: number;
  /** 片目を細める */ squintL: number;
  squintR: number;
  /** 眉の内側を上げて、眉尻を下げる */ ease?: number;
  /** 目もとの力を抜く */ calm?: number;
  /** 口を結ぶ */ press?: number;
  /** 瞳を小さくする */ small?: number;
  /** 眉を目のすぐ上まで下げる */ low?: number;
  /** 殺気（0〜1）。目もとに影を落とし、瞳の光を消して、虹彩だけを光らせる */ kill?: number;
  /** 瞳の向き [左へ, 上へ]（度） */ gaze: readonly [number, number];
}
/** 表情の部品の名前の終わり → 使う値 */
const PARTS: [RegExp, (m: Mien) => number][] = [
  [/_BRW_Angry$/, (m) => m.brow],
  [/_EYE_Angry$/, (m) => m.glare],
  [/_EYE_Joy$/, (m) => m.narrow],
  [/_MTH_Fun$/, (m) => m.grin],
  [/_BRW_Sorrow$/, (m) => m.ease ?? 0],
  [/_EYE_Sorrow$/, (m) => m.calm ?? 0],
  [/_MTH_Down$/, (m) => m.press ?? 0],
  [/_EYE_Small$/, (m) => m.small ?? 0],
  [/_BRW_Low$/, (m) => m.low ?? 0],
];
/**
 * 眉・目・口を別々に動かして、顔を作る。モデルに入っている部品を使い、
 * 片方だけ上げる口は、笑った口の形を左右に分けて足す
 */
export class Face {
  private sets: [number[], number, (m: Mien) => number][] = [];
  constructor(root: THREE.Object3D, front: number) {
    const made = new Map<THREE.BufferGeometry, [number, number]>();
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh,
        names = m.morphTargetDictionary,
        inf = m.morphTargetInfluences,
        list = m.geometry?.morphAttributes?.position;
      if (!names || !inf || !list) return;
      const find = (r: RegExp) => Object.keys(names).find((n) => r.test(n));
      for (const [r, f] of PARTS) {
        const n = find(r);
        if (n) this.sets.push([inf, names[n], f]);
      }
      const fun = find(/_MTH_Fun$/);
      if (!fun) return;
      const g = m.geometry;
      if (!made.has(g)) made.set(g, [this.half(g, names[fun], front), this.half(g, names[fun], -front)]);
      const [l, r] = made.get(g)!;
      while (inf.length < list.length) inf.push(0);
      this.sets.push([inf, l, (q) => q.left], [inf, r, (q) => q.right]);
    });
  }
  /** 眉・目・口を別々に動かせるモデルか */
  get able() {
    return this.sets.length > 0;
  }
  /** i 番目の形の、side の側だけを残した形を足す。真ん中は、なだらかにつなぐ */
  private half(g: THREE.BufferGeometry, i: number, side: number): number {
    const p = g.getAttribute('position');
    for (const k of Object.keys(g.morphAttributes) as (keyof typeof g.morphAttributes)[]) {
      const from = g.morphAttributes[k]![i],
        to = new Float32Array(p.count * 3);
      for (let v = 0; v < p.count; v++) {
        const w = THREE.MathUtils.smoothstep(p.getX(v) * side, -0.006, 0.014);
        to[v * 3] = from.getX(v) * w;
        to[v * 3 + 1] = from.getY(v) * w;
        to[v * 3 + 2] = from.getZ(v) * w;
      }
      g.morphAttributes[k]!.push(new THREE.BufferAttribute(to, 3));
    }
    return g.morphAttributes.position!.length - 1;
  }
  set(m: Mien | null) {
    for (const [inf, i, f] of this.sets) inf[i] = m ? f(m) : 0;
  }
}
