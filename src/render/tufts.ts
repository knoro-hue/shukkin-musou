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
/** 植える毛束の数と、1束の節の数 */
const LOCKS = 2900,
  ROWS = 5;
type Zone = [head: number, tail: number, ear: number];
/** その場所の毛の長さ（m）、立ち具合、太さ（長さに対する比）。長さ0は植えない */
function growth(x: number, y: number, z: number, [head, tail, ear]: Zone): [len: number, lift: number, wide: number] {
  if (ear > 0.3) return [0, 0, 0];
  if (tail > 0.5) return [0.092, 0.3, 0.1];
  if (head > 0.5) {
    // 耳の間は、後ろへ流れる短い房。耳そのものには植えない
    if (y > 0.45) return Math.abs(x) < 0.04 && z < 0.235 ? [0.04, 0.14, 0.15] : [0, 0, 0];
    // 顔の正面は、目と口の絵を隠さないよう植えない。ほおと頭の後ろへ行くほど長い
    const back = Math.max(step(0.235, 0.195, z), step(0.092, 0.112, Math.abs(x)));
    return back < 0.06 ? [0, 0, 0] : [0.02 + 0.05 * back * step(0.46, 0.36, y), 0.05 + 0.2 * back, 0.14];
  }
  if (y < 0.11 && z > 0.02) return [0, 0, 0];
  if (y < 0.085) return [0, 0, 0];
  if (y < 0.16 && z > 0.06 && Math.abs(x) > 0.02) return [0.034, 0.12, 0.16];
  // 胸の襟毛は長くふさふさ。腰から腿も長め
  const ruff = step(0.07, 0.13, z),
    hip = step(-0.06, -0.14, z) * step(0.28, 0.2, y);
  return [0.058 + 0.034 * ruff + 0.018 * hip, 0.17 + 0.1 * ruff, 0.135];
}
/** 毛の流れる向き */
function flow(o: THREE.Vector3, x: number, y: number, z: number, [head, tail]: Zone) {
  // 尻尾は、根元から先へ
  if (tail > 0.5) return y > 0.57 ? o.set(0, 0.9, 0.5) : o.set(0, 0.5 + y, y < 0.42 ? -0.9 + y : 0.1);
  if (head > 0.5) {
    // 鼻から外へ、放射状に
    if (y > 0.45) return o.set(x * 3, 0.25, -1);
    o.set(x, (y - 0.343) * 0.7, (z - 0.29) * 1.2).normalize();
    o.x *= 1.2;
    o.y -= 0.7 * step(0.42, 0.33, y) + 0.25;
    return o;
  }
  if (z > 0.1) return o.set(x * 2.4, -1, 0.1);
  const down = step(0.33, 0.24, y);
  return o.set(x * 2.4, -0.12 - down * 1.1, -1 + down * 0.45);
}
/**
 * 主人公の髪と同じ作りの毛束を、体の表面に植える。1束は、根元が太く先の細い、ゆるく反った帯。
 * 色は生え際のものを束ごとに使い、濃淡とつやは束の根元から先への位置（aLock）で塗る
 */
export function plant(body: THREE.BufferGeometry): THREE.BufferGeometry {
  const array = (k: string) => body.attributes[k].array,
    [P, N, Z, J, W] = ['position', 'normal', 'aZone', 'skinIndex', 'skinWeight'].map(array),
    I = body.index!.array,
    zoneOf = (i: number): Zone => [Z[i * 4] / 255, Z[i * 4 + 1] / 255, Z[i * 4 + 2] / 255],
    [a, b, c, n, d, s, q, m] = Array.from({ length: 8 }, () => new THREE.Vector3()),
    heavy: number[] = [];
  let sum = 0;
  for (let i = 0; i < I.length; i += 3) {
    a.fromArray(P, I[i] * 3);
    b.fromArray(P, I[i + 1] * 3);
    c.fromArray(P, I[i + 2] * 3);
    const [len] = growth((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, zoneOf(I[i])),
      area = b.sub(a).cross(c.sub(a)).length();
    heavy.push((sum += len ? area / (len + 0.02) : 0));
  }
  const pos: number[] = [],
    nor: number[] = [],
    rest: number[] = [],
    lock: number[] = [],
    zone4: number[] = [],
    out: number[] = [],
    ji: number[] = [],
    jw: number[] = [],
    f: number[] = [],
    rnd = dice(77);
  let t = 0;
  for (let k = 0; k < LOCKS; k++) {
    const want = ((k + rnd()) / LOCKS) * sum;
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
    let [len, lift, fat] = growth(a.x, a.y, a.z, zone);
    if (!len) continue;
    len *= 0.78 + rnd() * 0.44;
    lift *= 0.7 + rnd() * 0.6;
    fat *= 0.85 + rnd() * 0.3;
    flow(d, a.x, a.y, a.z, zone);
    d.addScaledVector(n, -d.dot(n)).normalize();
    s.crossVectors(d, n).normalize();
    d.addScaledVector(s, (rnd() - 0.5) * 0.34).normalize();
    s.crossVectors(d, n).normalize();
    // 帯を左右へ少し傾け、横から見ても厚みを残す
    s.addScaledVector(n, (rnd() - 0.5) * 0.6).normalize();
    const wide = len * fat,
      o = pos.length / 3,
      sway = (rnd() - 0.5) * 0.5 * len,
      hue = rnd(),
      put = (h: number, x: number, r: number) => {
        q.copy(a)
          .addScaledVector(n, -0.004 + len * lift * Math.sin(h * 2.3))
          .addScaledVector(d, len * h)
          .addScaledVector(s, x * r * wide + sway * h * h);
        pos.push(q.x, q.y, q.z);
        // 束の左右で光を受ける向きを変え、丸い房に見せる
        m.copy(n)
          .addScaledVector(s, x * 0.42)
          .addScaledVector(d, (h - 0.35) * 0.35)
          .normalize();
        nor.push(m.x, m.y, m.z);
        rest.push(a.x, a.y, a.z);
        lock.push(h, x, hue);
        zone4.push(Z[top * 4], Z[top * 4 + 1], Z[top * 4 + 2], 0);
        out.push(...(x ? q.copy(s).multiplyScalar(x) : d).toArray());
        for (let e = 0; e < 4; e++) {
          ji.push(J[top * 4 + e]);
          jw.push(W[top * 4 + e]);
        }
      };
    for (let i = 0; i < ROWS; i++) {
      const h = i / ROWS,
        r = Math.sin(Math.PI * (0.3 + 0.7 * h ** 0.8));
      put(h, -1, r);
      put(h, 1, r);
      const e = o + i * 2;
      if (i < ROWS - 1) f.push(e, e + 1, e + 2, e + 2, e + 1, e + 3);
      else f.push(e, e + 1, e + 2);
    }
    put(1, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute('aLock', new THREE.Float32BufferAttribute(lock, 3));
  g.setAttribute('aZone', new THREE.Uint8BufferAttribute(zone4, 4, true));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw, 4));
  g.setIndex(f);
  return g;
}
