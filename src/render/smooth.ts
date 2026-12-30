import * as THREE from 'three';
import { isFace, lineShape } from './people';

/** 辺のふくらみの上限（辺の長さに対する割合）と、効かせる強さ */
const BULGE = 0.16,
  FORCE = 0.6;
let made: WeakRef<THREE.BufferGeometry>[] = [];
/** 細かくした形を GPU から降ろす。戦いが終わったときに呼ぶ。また使うときは自動で送り直す */
export function restShapes() {
  made = made.filter((r) => {
    const g = r.deref();
    g?.dispose();
    (g?.userData.line as THREE.BufferGeometry | undefined)?.dispose();
    return !!g;
  });
}
const done = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * 面を4つに分け、辺の中点を曲面に沿ってふくらませた形。腕や髪、裾の角張りが消える。
 * 継ぎ目で割れないよう、ふくらみは「同じ位置の頂点の面の向きの平均」だけから決める。
 * 顔（絵が貼ってある所）と、角のはっきりした小物はふくらませない
 */
export function smoothShape(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const old = done.get(geo);
  if (old) return old;
  const P = geo.getAttribute('position').array,
    N = geo.getAttribute('normal').array,
    U = geo.getAttribute('uv').array,
    I = geo.index!.array,
    V = P.length / 3;
  // 同じ位置の頂点をまとめる
  const spot = new Int32Array(V),
    seen = new Map<string, number>();
  for (let i = 0; i < V; i++) {
    const k = `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    let s = seen.get(k);
    if (s === undefined) seen.set(k, (s = seen.size));
    spot[i] = s;
  }
  const S = seen.size,
    sum = new Float32Array(S * 3),
    hard = new Uint8Array(S);
  for (let i = 0; i < V; i++) {
    for (let k = 0; k < 3; k++) sum[spot[i] * 3 + k] += N[i * 3 + k];
    if (isFace(U[i * 2], U[i * 2 + 1])) hard[spot[i]] = 1;
  }
  for (let s = 0; s < S; s++) {
    const l = Math.hypot(sum[s * 3], sum[s * 3 + 1], sum[s * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) sum[s * 3 + k] /= l;
  }
  for (let i = 0; i < V; i++) {
    const s = spot[i] * 3;
    if (N[i * 3] * sum[s] + N[i * 3 + 1] * sum[s + 1] + N[i * 3 + 2] * sum[s + 2] < 0.75) hard[spot[i]] = 1;
  }
  // 辺ごとに中点を1つ作る
  const from: number[] = [],
    mids = new Map<number, number>(),
    index = new Uint32Array(I.length * 4);
  const mid = (a: number, b: number) => {
    const k = a < b ? a * V + b : b * V + a;
    let m = mids.get(k);
    if (m === undefined) {
      m = V + from.length / 2;
      from.push(Math.min(a, b), Math.max(a, b));
      mids.set(k, m);
    }
    return m;
  };
  for (let i = 0, o = 0; i < I.length; i += 3) {
    const a = I[i],
      b = I[i + 1],
      c = I[i + 2],
      d = mid(a, b),
      e = mid(b, c),
      f = mid(c, a);
    for (const v of [a, d, f, d, b, e, f, e, c, d, e, f]) index[o++] = v;
  }
  const M = from.length / 2,
    out = new THREE.BufferGeometry();
  for (const [name, at] of Object.entries(geo.attributes)) {
    if (name === 'skinIndex' || name === 'skinWeight') continue;
    const n = at.itemSize,
      src = at.array,
      q = new Float32Array((V + M) * n);
    q.set(src);
    for (let m = 0; m < M; m++)
      for (let k = 0; k < n; k++) q[(V + m) * n + k] = (src[from[m * 2] * n + k] + src[from[m * 2 + 1] * n + k]) / 2;
    if (name === 'normal')
      for (let m = V; m < V + M; m++) {
        const l = Math.hypot(q[m * 3], q[m * 3 + 1], q[m * 3 + 2]) || 1;
        for (let k = 0; k < 3; k++) q[m * 3 + k] /= l;
      }
    if (name === 'position')
      for (let m = 0; m < M; m++) {
        const a = from[m * 2],
          b = from[m * 2 + 1],
          s = spot[a],
          t = spot[b];
        if (hard[s] || hard[t]) continue;
        const e = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]),
          l = Math.hypot(e[0], e[1], e[2]),
          // 両端の接平面からの、中点の沈み
          da = (e[0] * sum[s * 3] + e[1] * sum[s * 3 + 1] + e[2] * sum[s * 3 + 2]) / 4,
          db = -(e[0] * sum[t * 3] + e[1] * sum[t * 3 + 1] + e[2] * sum[t * 3 + 2]) / 4,
          v = [0, 1, 2].map((k) => -(da * sum[s * 3 + k] + db * sum[t * 3 + k]) * FORCE),
          h = Math.hypot(v[0], v[1], v[2]),
          c = h > l * BULGE ? (l * BULGE) / h : 1;
        for (let k = 0; k < 3; k++) q[(V + m) * 3 + k] += v[k] * c;
      }
    out.setAttribute(name, new THREE.BufferAttribute(q, n));
  }
  // 骨の重みは、両端の分を足して重い4本を残す
  const B = geo.getAttribute('skinIndex').array,
    W = geo.getAttribute('skinWeight').array,
    sk = new Uint16Array((V + M) * 4),
    wt = new Float32Array((V + M) * 4);
  sk.set(B);
  wt.set(W);
  for (let m = 0; m < M; m++) {
    const w = new Map<number, number>();
    for (const v of [from[m * 2], from[m * 2 + 1]])
      for (let k = 0; k < 4; k++) w.set(B[v * 4 + k], (w.get(B[v * 4 + k]) ?? 0) + W[v * 4 + k]);
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4),
      all = top.reduce((s, x) => s + x[1], 0) || 1;
    top.forEach(([b, x], k) => {
      sk[(V + m) * 4 + k] = b;
      wt[(V + m) * 4 + k] = x / all;
    });
  }
  out.setAttribute('skinIndex', new THREE.BufferAttribute(sk, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.boundingSphere = geo.boundingSphere;
  out.userData.shared = true;
  out.userData.line = lineShape(out);
  done.set(geo, out);
  made.push(new WeakRef(out));
  return out;
}
