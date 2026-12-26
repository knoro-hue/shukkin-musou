import * as THREE from 'three';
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

  add(src: THREE.BufferGeometry, color: number, o: PartOpt = {}, parent?: THREE.Matrix4, bone = 0): this {
    const g = src.clone();
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); // 頂点を共有して計算量を抑える
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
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
    const out = smoothNormals(g);
    if (o.line !== undefined) for (let i = 0; i < out.array.length; i++) out.array[i] *= o.line;
    g.setAttribute('aOut', out);
    this.parts.push(g);
    src.dispose();
    return this;
  }
  get empty() {
    return !this.parts.length;
  }
  box(w: number, h: number, d: number, color: number, o?: PartOpt, parent?: THREE.Matrix4, bone?: number) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, o, parent, bone);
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
    map = new Map<string, THREE.Vector3>(),
    keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 1000)},${Math.round(p.getY(i) * 1000)},${Math.round(p.getZ(i) * 1000)}`;
    keys.push(k);
    const v = map.get(k) ?? new THREE.Vector3();
    v.x += n.getX(i);
    v.y += n.getY(i);
    v.z += n.getZ(i);
    map.set(k, v);
  }
  for (const v of map.values()) v.normalize();
  const out = new Float32Array(p.count * 3);
  keys.forEach((k, i) => map.get(k)!.toArray(out, i * 3));
  return new THREE.BufferAttribute(out, 3);
}
