import * as THREE from 'three';

/** 種つきの乱数。毎回同じ毛並みになる */
const dice = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  },
  step = (a: number, b: number, v: number) => {
    const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
/** 植える毛束の数 */
const TUFTS = 4800;
type Zone = [head: number, tail: number, ear: number];
/** その場所の毛の長さ（m）と、立ち具合。長さ0は植えない */
function growth(x: number, y: number, z: number, [head, tail, ear]: Zone): [len: number, lift: number] {
  if (ear > 0.3) return [0, 0];
  if (tail > 0.5) return [0.044, 0.5];
  if (head > 0.5) {
    if (y > 0.445) return [0, 0];
    // 顔の正面は、目と口の絵を隠さないよう植えない。ほおと頭の後ろへ行くほど長い
    const back = Math.max(step(0.262, 0.215, z), step(0.078, 0.096, Math.abs(x)));
    return back < 0.12 ? [0, 0] : [0.018 + 0.024 * back * step(0.44, 0.36, y), 0.3 + 0.18 * back];
  }
  if (y < 0.1 && (z > 0.02 || y < 0.075)) return [0, 0];
  if (y < 0.15 && z > 0.05) return [0.016, 0.2];
  return [0.033 + 0.014 * step(0.08, 0.16, z), 0.42];
}
/** 毛の流れる向き */
function flow(o: THREE.Vector3, x: number, y: number, z: number, [head, tail]: Zone) {
  // 尻尾は、根元から先へ
  if (tail > 0.5) return y > 0.57 ? o.set(0, 0.9, 0.5) : o.set(0, 0.5 + y, y < 0.42 ? -0.9 + y : 0.1);
  if (head > 0.5) {
    // 鼻から外へ、放射状に
    o.set(x, (y - 0.343) * 0.7, (z - 0.29) * 1.2).normalize();
    o.x *= 1.3;
    o.y -= 0.55 * step(0.4, 0.33, y) + 0.2;
    return o;
  }
  if (z > 0.1) return o.set(x * 4, -1, 0.15);
  const down = step(0.33, 0.24, y);
  return o.set(x * 3, -0.15 - down * 1.1, -1 + down * 0.4);
}
/**
 * 小さな毛束を、体の表面に植える。1束は、先のとがった曲がった帯。
 * 色と影は生え際のものを束ごとに使うので、塗り分けの境目と体の縁が、毛先の形に細かくほどける
 */
export function plant(body: THREE.BufferGeometry): THREE.BufferGeometry {
  const array = (k: string) => body.attributes[k].array,
    [P, N, Z, J, W] = ['position', 'normal', 'aZone', 'skinIndex', 'skinWeight'].map(array),
    I = body.index!.array,
    zoneOf = (i: number): Zone => [Z[i * 4] / 255, Z[i * 4 + 1] / 255, Z[i * 4 + 2] / 255],
    [a, b, c, n, d, s, q] = Array.from({ length: 7 }, () => new THREE.Vector3()),
    heavy: number[] = [];
  let sum = 0;
  for (let i = 0; i < I.length; i += 3) {
    a.fromArray(P, I[i] * 3);
    b.fromArray(P, I[i + 1] * 3);
    c.fromArray(P, I[i + 2] * 3);
    const [len] = growth((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, zoneOf(I[i])),
      area = b.sub(a).cross(c.sub(a)).length();
    heavy.push((sum += len ? area / (len + 0.01) : 0));
  }
  const pos: number[] = [],
    nor: number[] = [],
    rest: number[] = [],
    zone4: number[] = [],
    out: number[] = [],
    ji: number[] = [],
    jw: number[] = [],
    f: number[] = [],
    rnd = dice(77);
  let t = 0;
  for (let k = 0; k < TUFTS; k++) {
    // 前半だけで全身をひととおり覆う。輪郭線は前半の束にだけ付ける
    const half = TUFTS / 2,
      want = (((k % half) + rnd()) / half) * sum;
    if (k === half) t = 0;
    while (heavy[t] < want) t++;
    let u = rnd(),
      v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const w = [1 - u - v, u, v],
      at = [0, 1, 2].map((e) => I[t * 3 + e]),
      blend = (o: THREE.Vector3, src: ArrayLike<number>) => {
        o.set(0, 0, 0);
        at.forEach((i, e) => o.addScaledVector(q.fromArray(src, i * 3), w[e]));
        return o;
      },
      top = at[w.indexOf(Math.max(...w))],
      zone = zoneOf(top);
    blend(a, P);
    blend(n, N).normalize();
    let [len, lift] = growth(a.x, a.y, a.z, zone);
    if (!len) continue;
    len *= 0.7 + rnd() * 0.55;
    lift *= 0.6 + rnd() * 0.7;
    flow(d, a.x, a.y, a.z, zone);
    d.addScaledVector(n, -d.dot(n)).normalize();
    s.crossVectors(d, n).normalize();
    d.addScaledVector(s, (rnd() - 0.5) * 0.55).normalize();
    s.crossVectors(d, n).normalize();
    // 帯を左右へ傾け、横から見ても厚みを残す
    s.addScaledVector(n, (rnd() - 0.5) * 1.1).normalize();
    const wide = len * (0.135 + rnd() * 0.055),
      o = pos.length / 3,
      sway = (rnd() - 0.5) * 0.3 * len;
    for (const [h, x] of [
      [0, -0.8],
      [0, 0.8],
      [0.5, -0.85],
      [0.5, 0.85],
      [1, 0],
    ]) {
      q.copy(a)
        .addScaledVector(n, -0.003 + len * lift * (h * 1.25 - h * h * 0.35))
        .addScaledVector(d, len * h)
        .addScaledVector(s, x * wide + sway * h * h);
      pos.push(q.x, q.y, q.z);
      nor.push(n.x, n.y, n.z);
      rest.push(a.x, a.y, a.z);
      zone4.push(Z[top * 4], Z[top * 4 + 1], Z[top * 4 + 2], h ? 0 : Z[top * 4 + 3]);
      out.push(...(h === 1 ? d : q.copy(s).multiplyScalar(Math.sign(x))).toArray());
      for (let e = 0; e < 4; e++) {
        ji.push(J[top * 4 + e]);
        jw.push(W[top * 4 + e]);
      }
    }
    f.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute('aZone', new THREE.Uint8BufferAttribute(zone4, 4, true));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0.32), 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw, 4));
  g.setIndex(f);
  return g;
}
