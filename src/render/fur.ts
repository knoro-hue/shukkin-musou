import * as THREE from 'three';
import { kitOf } from '../save/kit';
import type { V3 } from './geo';

/**
 * 猫「もちゃ」の体と毛。肌の形は src/cat/mocha.bin（作り方は tools/cat/bake.mjs）。
 * 毛は、細い毛の束を描いた小さな帯を、体の流れに沿って何千枚も植える。長さ・流れ・色は場所ごとに式で決める
 */
/** 右目の中心（左右対称） */
export const EYE: V3 = [0.0296, 0.3635, 0.2525];
export const NOSE: V3 = [0, 0.335, 0.2965];
/** 骨の並びのうち、毛の生え方に使う所 */
export const SPINE: V3[] = [
  [0, 0.282, -0.159],
  [0, 0.276, -0.038],
  [0, 0.285, 0.125],
  [0, 0.347, 0.149],
];
export const TAIL: V3[] = [
  [0, 0.295, -0.2],
  [0, 0.335, -0.285],
  [0, 0.41, -0.34],
  [0, 0.5, -0.345],
  [0, 0.585, -0.305],
];
const HEAD = 1,
  PAW = 2,
  EAR = 3,
  TUBE = 4;
const mix = (a: number, b: number, k: number) => a + (b - a) * k,
  step = (a: number, b: number, v: number) => {
    const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  },
  bump = (v: number, at: number, r: number) => Math.exp(-(((v - at) / r) ** 2)),
  wave = (x: number, y: number, z: number) =>
    Math.sin(x * 31 + z * 17) * Math.cos(y * 27 - z * 11) + 0.5 * Math.sin(z * 53 + y * 41 + x * 29);

// ---- 色。写真のもちゃに合わせる：頭と背は灰みの茶〜金茶に黒、額の筋・口元・左の頬・胸・脚は白 ----
const INK = new THREE.Color(0x33261e),
  BARK = new THREE.Color(0x6b513e),
  DUST = new THREE.Color(0x927a66),
  GOLD = new THREE.Color(0xb98d5c),
  SNOW = new THREE.Color(0xebe5dc),
  ROSE = new THREE.Color(0xa98078);
export function dye(c: THREE.Color, x: number, y: number, z: number, kind: number, tail: number) {
  const n = wave(x, y, z);
  if (kind === TUBE) {
    c.copy(BARK)
      .lerp(DUST, 0.7 + n * 0.3)
      .lerp(GOLD, 0.25);
    return c.lerp(INK, 0.4 * step(0.1, 0.9, Math.sin(tail * 26)) + 0.3 * step(0.8, 1, tail));
  }
  if (kind === PAW) return c.copy(SNOW);
  if (kind === EAR) return c.copy(BARK).lerp(INK, step(0.4, 0.42, y) * 0.6);
  if (kind === HEAD) {
    const up = y - EYE[1],
      side = Math.abs(x),
      face = step(0.19, 0.23, z);
    // 額の縦縞と、目じりから流れる縞
    c.copy(BARK)
      .lerp(DUST, 0.45 + n * 0.25)
      .lerp(GOLD, 0.6 * step(0.045, 0.075, side) + 0.25 * step(0.2, 0.15, z));
    c.lerp(INK, 0.85 * step(0.25, 0.75, Math.cos(x * 330)) * step(0.018, 0.035, up) * step(0.042, 0.03, side));
    c.lerp(
      INK,
      0.7 * step(0.35, 0.8, Math.sin(up * 260 + side * 90)) * step(0.034, 0.05, side) * step(-0.05, -0.02, up),
    );
    c.lerp(INK, 0.8 * bump(Math.hypot(side - EYE[0], up * 1.1), 0.021, 0.006) * (x < 0 ? 1 : step(-0.004, 0.008, up)));
    // 白：額の細い筋 → 鼻筋 → 口元と、左の頬
    const streak = mix(0.0125, 0.003, step(-0.005, 0.045, up)),
      blaze = step(streak + 0.004, streak, Math.abs(x - 0.001)) * step(0.055, 0.045, up),
      mouth = step(0.034, 0.024, Math.hypot(side, (up + 0.036) * 1.05)),
      cheek = x > 0 ? step(-0.004, -0.014, up - side * 0.12) * step(0.075, 0.062, side) : 0,
      chin = step(-0.045, -0.056, up + (x < 0 ? Math.max(0, side - 0.02) * 1.6 : 0));
    return c.lerp(SNOW, Math.max(face * Math.max(blaze, mouth, cheek), chin, face * cheek));
  }
  // 胴：背は茶、脇は金茶、黒い大きなむら。胸・腹・脚の先は白
  const low = step(0.17, 0.11, y),
    bib = step(0.055, 0.125, z + (0.26 - y) * 0.35 - Math.abs(x) * 0.5) * step(0.335, 0.3, y - (z - 0.1) * 0.3),
    belly = step(0.215, 0.19, y) * step(-0.12, -0.08, z);
  c.copy(DUST).lerp(GOLD, 0.6 * step(-0.3, 0.8, n) * step(0.33, 0.25, y));
  c.lerp(BARK, 0.7 * step(0.29, 0.33, y));
  c.lerp(INK, 0.8 * step(0.45, 1, Math.sin(z * 62 + n * 1.3)) * step(0.19, 0.25, y));
  c.lerp(INK, 0.7 * bump(z, 0.06, 0.03) * step(0.3, 0.22, y));
  return c.lerp(SNOW, Math.max(low * (z > 0 ? 1 : step(0.1, 0.07, y)), bib, belly));
}

// ---- 毛の長さと流れ ----
/** 毛の長さ（m）と、寝かせ具合（0=寝る 1=立つ） */
function growth(_x: number, y: number, z: number, kind: number): [len: number, lift: number] {
  if (kind === TUBE) return [0.09, 0.5];
  if (kind === PAW) return [0.008, 0.15];
  if (kind === EAR) return [0.013, 0.08];
  if (kind === HEAD) {
    const up = y - EYE[1],
      back = step(0.262, 0.2, z),
      // ほおから後ろは、襟巻きのように長い
      jaw = step(0.0, -0.05, up) * back;
    return [
      mix(0.008, 0.034, back) + 0.074 * jaw + 0.01 * step(0.03, 0.05, up) * back,
      mix(0.16, 0.5, back) + 0.38 * jaw,
    ];
  }
  const leg = step(0.2, 0.12, y),
    front = z > 0.05 && z < 0.2;
  if (y < 0.2 && (front || z < -0.06)) return [mix(front ? 0.05 : 0.062, 0.012, leg), mix(0.4, 0.2, leg)];
  const ruff = step(0.09, 0.17, z);
  return [mix(0.052, 0.085, Math.max(ruff, step(0.24, 0.2, y) * 0.7)), mix(0.36, 0.5, ruff)];
}
const flow = (o: THREE.Vector3, x: number, y: number, z: number, kind: number) => {
  if (kind === HEAD) {
    // 鼻から外へ、放射状に流れて後ろへ寝る
    const d = o.set(x - NOSE[0], y - NOSE[1], (z - NOSE[2]) * 1.6);
    d.normalize();
    d.x *= 1 + 0.8 * step(0.27, 0.2, z);
    d.y -= 0.3 * step(0.26, 0.18, z) + 0.2 * step(0, -0.04, y - EYE[1]);
    return d;
  }
  if (kind === PAW) return o.set(0, -0.6, 0.6);
  if (kind === EAR) return o.set(x * 4, 1, 0);
  const down = step(0.33, 0.24, y);
  if (y < 0.19) return o.set(0, -1, -0.35);
  return o.set(x * 3, -0.2 - down * 1.1, z > 0.12 && y < 0.3 ? 0.1 : -1 + down * 0.45);
};

/** 毛束の絵。4種類を横に並べる。緑=形、赤=1本ごとの明るさ */
let sheet: THREE.DataTexture | null = null;
function tuft(): THREE.DataTexture {
  if (sheet) return sheet;
  const W = 256,
    H = 128,
    px = new Uint8Array(W * H * 4),
    rnd = dice(7);
  for (let k = 0; k < 4; k++)
    for (let n = 0; n < 34; n++) {
      const at = rnd() * 0.76 + 0.12,
        lean = (rnd() - 0.5) * 0.3 + (0.5 - at) * 0.55,
        curl = (rnd() - 0.5) * 0.22,
        end = 0.55 + rnd() * 0.45,
        fat = 0.03 + rnd() * 0.045,
        tone = 70 + rnd() * 170;
      for (let y = 0; y < H * end; y++) {
        const v = y / H,
          u = v / end,
          c = (at + lean * v + curl * v * v) * 64,
          r = Math.max(0.55, fat * 64 * (1 - u * u));
        for (let x = Math.floor(c - r); x <= c + r; x++) {
          if (x < 1 || x > 62) continue;
          const i = (y * W + k * 64 + x) * 4,
            e = 1 - Math.abs(x + 0.5 - c) / (r + 0.5);
          px[i] = tone * (0.72 + 0.4 * e);
          px[i + 1] = Math.max(px[i + 1], Math.min(255, 150 + 260 * e));
        }
      }
    }
  // 何も無い所の明るさが混ざって縁が黒ずまないよう、中くらいで埋める
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 1]) px[i] = 128;
    px[i + 3] = 255;
  }
  sheet = new THREE.DataTexture(px, W, H);
  sheet.magFilter = THREE.LinearFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 4;
  sheet.needsUpdate = true;
  sheet.userData.keep = true;
  return sheet;
}
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

interface Skin {
  p: number[];
  n: number[];
  j: number[];
  w: number[];
  k: number[];
  /** 尻尾の根元から先までの割合 */ s: number[];
  f: number[];
}
function skin(): Skin {
  const raw = kitOf('cat/mocha.bin').slice().buffer,
    [n, m] = new Uint32Array(raw, 0, 2);
  let o = 8;
  const take = <T>(K: new (b: ArrayBuffer, o: number, n: number) => T, len: number, size: number) => {
    const a = new K(raw, o, len);
    o += len * size;
    return a;
  };
  const p = Array.from(take(Int16Array, n * 3, 2), (v) => v / 5e4),
    f = Array.from(take(Uint16Array, m, 2)),
    nor = Array.from(take(Int8Array, n * 3, 1), (v) => v / 127),
    j = Array.from(take(Uint8Array, n * 4, 1)),
    w = Array.from(take(Uint8Array, n * 4, 1), (v) => v / 255),
    k = Array.from(take(Uint8Array, n, 1)),
    s = k.map(() => 0);
  // 尻尾の芯
  const N = 24,
    R = 8,
    base = n,
    curve = new THREE.CatmullRomCurve3(TAIL.map((v) => new THREE.Vector3(...v)));
  for (let i = 0; i <= N; i++) {
    const t = i / N,
      c = curve.getPoint(t),
      d = curve.getTangent(t),
      r = 0.024 * (1 - t * 0.55),
      b = Math.min(3, t * 4 - 0.2),
      lo = Math.max(0, Math.floor(b)),
      hi = Math.min(3, lo + 1),
      q = Math.max(0, b - lo);
    for (let a = 0; a < R; a++) {
      const g = (a / R) * Math.PI * 2,
        nx = Math.cos(g),
        ny = -d.z * Math.sin(g),
        nz = d.y * Math.sin(g);
      p.push(c.x + nx * r, c.y + ny * r, c.z + nz * r);
      nor.push(nx, ny, nz);
      j.push(5 + lo, 5 + hi, 0, 0);
      w.push(1 - q, q, 0, 0);
      k.push(TUBE);
      s.push(t);
      if (i < N) {
        const v = base + i * R + a,
          e = base + i * R + ((a + 1) % R);
        f.push(v, v + R, e, e, v + R, e + R);
      }
    }
  }
  return { p, n: nor, j, w, k, s, f };
}

/** 植える束の数の目安 */
const COUNT = 7800;
let made: { skin: THREE.BufferGeometry; fur: THREE.BufferGeometry; cast: THREE.BufferGeometry } | null = null;
/** 肌・毛・影の形。1匹ぶんを使い回す */
export function coatOf() {
  if (made) return { ...made, tuft: tuft() };
  const s = skin(),
    c = new THREE.Color(),
    at = (a: number[], i: number) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]),
    geo = (p: number[], n: number[], col: number[], j: number[], w: number[], f: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(j, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
      g.setIndex(f);
      return g;
    };
  const base: number[] = [];
  for (let i = 0; i < s.k.length; i++) {
    const [x, y, z] = s.p.slice(i * 3, i * 3 + 3);
    dye(c, x, y, z, s.k[i], s.s[i]);
    // 耳の内側は、うすい桃色
    if (s.k[i] === EAR && s.n[i * 3 + 2] > 0.2) c.copy(ROSE);
    // 長い毛の下は、影になって暗い
    c.multiplyScalar(mix(1, 0.62, step(0.012, 0.05, growth(x, y, z, s.k[i])[0])));
    c.toArray(base, i * 3);
  }
  const p: number[] = [],
    n: number[] = [],
    col: number[] = [],
    uv: number[] = [],
    j: number[] = [],
    w: number[] = [],
    f: number[] = [],
    rnd = dice(20261230),
    // 短い毛ほど、数を多く
    heavy = [];
  let sum = 0;
  for (let i = 0; i < s.f.length; i += 3) {
    const [a, b, d] = [at(s.p, s.f[i]), at(s.p, s.f[i + 1]), at(s.p, s.f[i + 2])],
      area = b.clone().sub(a).cross(d.clone().sub(a)).length() / 2,
      m = a.add(b).add(d).divideScalar(3),
      [len] = growth(m.x, m.y, m.z, s.k[s.f[i]]);
    heavy.push((sum += (area / (len + 0.012) ** 1.15) * (s.k[s.f[i]] === TUBE ? 2.6 : 1)));
  }
  const side = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    q = new THREE.Vector3();
  let t = 0;
  for (let k = 0; k < COUNT; k++) {
    const want = ((k + rnd()) / COUNT) * sum;
    while (heavy[t] < want) t++;
    let u = rnd(),
      v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const v3 = [0, 1, 2].map((e) => s.f[t * 3 + e]),
      bary = [1 - u - v, u, v],
      blend = (a: number[]) => {
        const o = new THREE.Vector3();
        v3.forEach((i, e) => o.addScaledVector(at(a, i), bary[e]));
        return o;
      },
      r = blend(s.p),
      nor = blend(s.n).normalize(),
      kind = s.k[v3[0]],
      along = v3.reduce((a, i, e) => a + s.s[i] * bary[e], 0);
    // 目の前と鼻先には植えない
    if (kind === HEAD) {
      if (Math.hypot(Math.abs(r.x) - EYE[0], r.y - EYE[1]) < 0.0165 && r.z > 0.2) continue;
      if (Math.hypot(r.x, (r.y - NOSE[1]) * 1.3) < 0.011 && r.z > 0.27) continue;
    }
    const inner = kind === EAR && nor.z > 0.2;
    if (inner && rnd() < 0.35) continue;
    let [len, lift] = growth(r.x, r.y, r.z, kind);
    len *= 0.72 + rnd() * 0.5;
    if (inner) [len, lift] = [0.02, 0.2];
    if (kind === TUBE) {
      const e = 0.05,
        a = tailAt(along),
        b = tailAt(Math.min(1, along + e));
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (along > 0.94) dir.set(0, 0.8, 0.5);
      len *= mix(0.6, 1, step(0, 0.25, along));
    } else flow(dir, r.x, r.y, r.z, kind);
    dir.addScaledVector(nor, -dir.dot(nor)).normalize();
    side.crossVectors(dir, nor).normalize();
    dir
      .addScaledVector(side, (rnd() - 0.5) * 0.5)
      .addScaledVector(nor, lift * (0.6 + rnd() * 0.8))
      .normalize();
    // 帯は少しずつ傾けて、どこから見ても厚みが出るようにする
    side.applyAxisAngle(dir, (rnd() - 0.5) * 1.7);
    const wide =
        Math.min(kind === TUBE ? 0.02 : 0.028, 0.006 + len * (kind === EAR ? 0.15 : 0.32)) * (0.8 + rnd() * 0.5),
      cut = len > 0.03 ? 3 : len > 0.014 ? 2 : 1,
      first = p.length / 3,
      col4 = Math.floor(rnd() * 4),
      tone = 0.9 + rnd() * 0.2,
      sag = len > 0.02 ? 0.42 * len : 0;
    dye(c, r.x, r.y, r.z, kind, along).multiplyScalar(tone);
    // 耳の内側は、明るい飾り毛
    if (inner) c.copy(DUST).lerp(ROSE, 0.4).lerp(SNOW, 0.12);
    for (let e = 0; e <= cut; e++) {
      const h = e / cut;
      for (const x of [-0.5, 0.5]) {
        q.copy(r)
          .addScaledVector(nor, kind === EAR ? 0.0008 : -0.002)
          .addScaledVector(dir, len * h)
          .addScaledVector(side, x * wide * (1 - h * 0.15));
        if (kind !== TUBE) q.y -= sag * h * h;
        p.push(q.x, q.y, q.z);
        n.push(nor.x + dir.x * 0.35 * h, nor.y + dir.y * 0.35 * h, nor.z + dir.z * 0.35 * h);
        const l = mix(0.7, 1.12, h);
        col.push(c.r * l, c.g * l, c.b * l);
        uv.push((col4 + 0.5 + x * 0.96) / 4, h * 0.98 + 0.01);
        const top = v3[bary.indexOf(Math.max(...bary))];
        j.push(...s.j.slice(top * 4, top * 4 + 4));
        w.push(...s.w.slice(top * 4, top * 4 + 4));
      }
      if (e) {
        const o = first + e * 2;
        f.push(o - 2, o - 1, o, o, o - 1, o + 1);
      }
    }
  }
  const fur = geo(p, n, col, j, w, f);
  fur.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // 影は、毛の厚みの分だけふくらませた肌で落とす
  const fat = s.p.map((v, i) => {
    const e = Math.floor(i / 3);
    return v + s.n[i] * 0.42 * growth(s.p[e * 3], s.p[e * 3 + 1], s.p[e * 3 + 2], s.k[e])[0];
  });
  made = { skin: geo(s.p, s.n, base, s.j, s.w, s.f), fur, cast: geo(fat, s.n, [], s.j, s.w, s.f) };
  return { ...made, tuft: tuft() };
}
let path: THREE.CatmullRomCurve3 | null = null;
const tailAt = (t: number) =>
  (path ??= new THREE.CatmullRomCurve3(TAIL.map((v) => new THREE.Vector3(...v)))).getPoint(t).toArray();
