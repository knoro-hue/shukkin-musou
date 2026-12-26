import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
/** line: 輪郭線の太さの倍率（小さな部品は細くする） */
export interface PartOpt {
  p?: V3;
  r?: V3;
  s?: V3;
  line?: number;
}

const m4 = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  e = new THREE.Euler();

/** 基本形状を頂点色つきの1メッシュにまとめる（描画回数を減らすため） */
export class GeoBag {
  private parts: THREE.BufferGeometry[] = [];
  /** round：箱の角を丸める。近くで見る物に使う。lined：輪郭線の形を作るか。街のように線を付けない物では計算を省く */
  constructor(
    private round = false,
    private lined = true,
  ) {}

  add(src: THREE.BufferGeometry, color: number, o: PartOpt = {}, parent?: THREE.Matrix4, bone = 0): this {
    // 使う分だけを写す。丸ごとの複製は、部品が多いと起動を遅らせる
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal'])
      g.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(src.attributes[name].array), 3));
    const N = src.attributes.position.count;
    g.setIndex(
      new THREE.BufferAttribute(
        src.index ? Uint32Array.from(src.index.array) : Uint32Array.from({ length: N }, (_, i) => i),
        1,
      ),
    );
    const p = o.p ?? [0, 0, 0],
      r = o.r ?? [0, 0, 0],
      s = o.s ?? [1, 1, 1];
    m4.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...s));
    if (parent) m4.premultiply(parent);
    g.applyMatrix4(m4);
    const n = g.attributes.position.count;
    const c = new THREE.Color(color),
      col = new Float32Array(n * 3),
      sk = new Uint16Array(n * 4),
      w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      c.toArray(col, i * 3);
      sk[i * 4] = bone;
      w[i * 4] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(sk, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    if (this.lined) {
      const out = smoothNormals(g);
      if (o.line !== undefined) for (let i = 0; i < out.array.length; i++) out.array[i] *= o.line;
      g.setAttribute('aOut', out);
    }
    this.parts.push(g);
    src.dispose();
    return this;
  }
  get empty() {
    return !this.parts.length;
  }
  box(w: number, h: number, d: number, color: number, o?: PartOpt, parent?: THREE.Matrix4, bone?: number) {
    const r = Math.min(w, h, d) * 0.3;
    return this.add(
      this.round && Math.min(w, h, d) > 0.045
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.03, r))
        : new THREE.BoxGeometry(w, h, d),
      color,
      o,
      parent,
      bone,
    );
  }

  build(skinned = false): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!skinned) {
      g.deleteAttribute('skinIndex');
      g.deleteAttribute('skinWeight');
    }
    g.computeBoundingSphere();
    return g;
  }
}

/** 同じ位置の頂点の法線を平均し、角が割れない輪郭線用の方向を作る */
function smoothNormals(g: THREE.BufferGeometry): THREE.BufferAttribute {
  const p = g.attributes.position,
    n = g.attributes.normal,
    map = new Map<number, number>(),
    keys = new Uint32Array(p.count),
    sum = new Float32Array(p.count * 3);
  // 部品の1点目からの差を1mm刻みの整数にし、3つを1つの数にまとめて目印にする
  const S = 2 ** 17,
    at = (i: number, a: number) => Math.round((p.array[i * 3 + a] - p.array[a]) * 1000) + S / 2;
  for (let i = 0; i < p.count; i++) {
    const k = (at(i, 0) * S + at(i, 1)) * S + at(i, 2);
    let v = map.get(k);
    if (v === undefined) map.set(k, (v = map.size));
    keys[i] = v;
    for (let a = 0; a < 3; a++) sum[v * 3 + a] += n.array[i * 3 + a];
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = keys[i] * 3,
      l = Math.hypot(sum[v], sum[v + 1], sum[v + 2]) || 1;
    for (let a = 0; a < 3; a++) out[i * 3 + a] = sum[v + a] / l;
  }
  return new THREE.BufferAttribute(out, 3);
}
