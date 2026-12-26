import * as THREE from 'three';
import { CATS, type BreedId, type CatId } from '../config/cats';
import { GeoBag, type V3 } from './geo';
import { outlineMaterial, toonMaterial } from './materials';

/**
 * 猫の体。太さの違う棒をなめらかに溶け合わせた形を式で決め、その表面を網目にする。継ぎ目や角が出ない。
 * 向きは +z が前。骨の並びは B の順
 */
const B = {
  hip: 0,
  chest: 1,
  head: 2,
  fl: 3,
  fr: 4,
  bl: 5,
  br: 6,
  fl2: 7,
  fr2: 8,
  bl2: 9,
  br2: 10,
  t0: 11,
  t1: 12,
  t2: 13,
  t3: 14,
  eyes: 15,
};
type Rod = [a: V3, b: V3, ra: number, rb: number, bone: number];
const pair = (r: Rod, bone: number): Rod[] => [
  r,
  [[-r[0][0], r[0][1], r[0][2]], [-r[1][0], r[1][1], r[1][2]], r[2], r[3], bone],
];
const TAIL: V3[] = [
  [0, 0.235, -0.18],
  [0, 0.275, -0.26],
  [0, 0.35, -0.315],
  [0, 0.44, -0.32],
  [0, 0.525, -0.285],
];
/** 品種ごとの体つき。長い毛のかたまりも、太さとして含める */
interface Build {
  /** 胴・頭・ほお・口元・襟毛・尻尾の太さ */ trunk: number;
  head: number;
  cheek: number;
  muzzle: number;
  ruff: number;
  tail: number;
  /** 耳の付け根・高さ・開き */ ear: [root: number, up: number, out: number];
  /** 毛束の長さと数 */ fur: number;
  locks: number;
}
type Shape = BreedId | 'plume';
const shape = (id: CatId): Shape => (CATS[id].plume ? 'plume' : CATS[id].breed);
const BUILD: Record<Shape, Build> = {
  siberian: {
    trunk: 0.08,
    head: 0.09,
    cheek: 0.046,
    muzzle: 0.031,
    ruff: 0.074,
    tail: 0.05,
    ear: [0.031, 0.05, 0.026],
    fur: 1,
    locks: 430,
  },
  norwegian: {
    trunk: 0.072,
    head: 0.08,
    cheek: 0.036,
    muzzle: 0.031,
    ruff: 0.068,
    tail: 0.058,
    ear: [0.036, 0.084, 0.026],
    fur: 1.2,
    locks: 460,
  },
  ragamuffin: {
    trunk: 0.078,
    head: 0.092,
    cheek: 0.052,
    muzzle: 0.029,
    ruff: 0.064,
    tail: 0.052,
    ear: [0.032, 0.05, 0.02],
    fur: 0.85,
    locks: 400,
  },
  plume: {
    trunk: 0.084,
    head: 0.092,
    cheek: 0.052,
    muzzle: 0.031,
    ruff: 0.078,
    tail: 0.066,
    ear: [0.033, 0.054, 0.028],
    fur: 1.35,
    locks: 560,
  },
};
const rods = (b: Build): Rod[] => [
  [[0, 0.205, -0.12], [0, 0.215, -0.02], b.trunk + 0.004, b.trunk, B.hip],
  [[0, 0.215, -0.02], [0, 0.215, 0.09], b.trunk, b.trunk, B.chest],
  [[0, 0.185, 0.115], [0, 0.245, 0.135], b.ruff, b.ruff * 0.86, B.chest],
  [[-0.02, 0.33, 0.185], [0.02, 0.33, 0.185], b.head, b.head, B.head],
  ...pair([[0.036, 0.302, 0.215], [0.032, 0.302, 0.228], b.cheek, b.cheek * 0.9, B.head], B.head),
  [[0, 0.297, 0.25], [0, 0.297, 0.262], b.muzzle, b.muzzle * 0.92, B.head],
  ...pair([[0.05, 0.385, 0.175], [0.05 + b.ear[2], 0.385 + b.ear[1] + 0.018, 0.168], b.ear[0], 0.004, B.head], B.head),
  ...pair([[0.046, 0.19, 0.095], [0.047, 0.1, 0.1], 0.038, 0.029, B.fl], B.fr),
  ...pair([[0.047, 0.1, 0.1], [0.047, 0.03, 0.108], 0.029, 0.026, B.fl2], B.fr2),
  ...pair([[0.047, 0.023, 0.11], [0.047, 0.021, 0.13], 0.029, 0.027, B.fl2], B.fr2),
  ...pair([[0.052, 0.18, -0.12], [0.058, 0.108, -0.105], 0.06, 0.044, B.bl], B.br),
  ...pair([[0.058, 0.1, -0.1], [0.057, 0.03, -0.135], 0.031, 0.026, B.bl2], B.br2),
  ...pair([[0.057, 0.023, -0.13], [0.057, 0.021, -0.105], 0.029, 0.027, B.bl2], B.br2),
  ...TAIL.slice(0, 4).map((p, i): Rod => {
    const w = [0.56, 0.84, 1, 0.9, 0.42];
    return [p, TAIL[i + 1], b.tail * w[i], b.tail * w[i + 1], B.t0 + i];
  }),
];
let RODS: Rod[] = [];
const near = (x: number, y: number, z: number, [a, b, ra, rb]: Rod) => {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2],
    k = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))),
    d = Math.hypot(x - a[0] - ux * k, y - a[1] - uy * k, z - a[2] - uz * k);
  return d - ra - (rb - ra) * k;
};
const SOFT = 0.018;
const field = (x: number, y: number, z: number) => {
  let s = 0;
  for (const r of RODS) {
    const d = near(x, y, z, r);
    if (d < 0.14) s += Math.exp(-d / SOFT);
  }
  return s ? -SOFT * Math.log(s) : 0.14;
};

interface Skin {
  pos: number[];
  nor: number[];
  idx: number[];
  si: number[];
  sw: number[];
  /** 毛束の陰影。根元は暗く、先は明るい */ tone: number[];
}
const skins: Partial<Record<Shape, Skin>> = {};
/** 式の値が0になる面を拾って網目にする（品種ごとに最初の1回だけ） */
function surface(breed: Shape): Skin {
  RODS = rods(BUILD[breed]);
  const made = skins[breed];
  if (made) return made;
  const H = 0.0145,
    lo = [-0.166, -0.05, -0.42],
    N = [24, 46, 55],
    at = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k),
    v = new Float32Array(N[0] * N[1] * N[2]),
    cell = new Int32Array(v.length).fill(-1),
    out: Skin = { pos: [], nor: [], idx: [], si: [], sw: [], tone: [] };
  for (let k = 0; k < N[2]; k++)
    for (let j = 0; j < N[1]; j++)
      for (let i = 0; i < N[0]; i++) v[at(i, j, k)] = field(lo[0] + i * H, lo[1] + j * H, lo[2] + k * H);
  const E = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((a) => [1, 2, 4].filter((d) => !(a & d)).map((d) => [a, a | d]));
  for (let k = 0; k < N[2] - 1; k++)
    for (let j = 0; j < N[1] - 1; j++)
      for (let i = 0; i < N[0] - 1; i++) {
        const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => v[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
        let n = 0,
          x = 0,
          y = 0,
          z = 0;
        for (const [a, b] of E)
          if (c[a] < 0 !== c[b] < 0) {
            const t = c[a] / (c[a] - c[b]);
            x += (a & 1) + ((b & 1) - (a & 1)) * t;
            y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
            n++;
          }
        if (!n) continue;
        cell[at(i, j, k)] = out.pos.length / 3;
        const p: V3 = [lo[0] + (i + x / n) * H, lo[1] + (j + y / n) * H, lo[2] + (k + z / n) * H],
          e = 0.003,
          g = new THREE.Vector3(
            field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]),
            field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]),
            field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e),
          ).normalize();
        out.pos.push(...p);
        out.nor.push(g.x, g.y, g.z);
        out.tone.push(1);
        const w = new Map<number, number>();
        for (const r of RODS) {
          const d = near(...p, r);
          if (d < 0.09) w.set(r[4], Math.max(w.get(r[4]) ?? 0, Math.exp(-d / 0.014)));
        }
        const L = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4),
          sum = L.reduce((a, q) => a + q[1], 0) || 1;
        for (let q = 0; q < 4; q++) {
          out.si.push(L[q]?.[0] ?? 0);
          out.sw.push((L[q]?.[1] ?? 0) / sum);
        }
      }
  const quad = (a: number, b: number, c: number, d: number, f: boolean) =>
    out.idx.push(...(f ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  for (let k = 1; k < N[2] - 1; k++)
    for (let j = 1; j < N[1] - 1; j++)
      for (let i = 1; i < N[0] - 1; i++) {
        const o = v[at(i, j, k)] < 0;
        if (o !== v[at(i + 1, j, k)] < 0)
          quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], o);
        if (o !== v[at(i, j + 1, k)] < 0)
          quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], o);
        if (o !== v[at(i, j, k + 1)] < 0)
          quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], o);
      }
  comb(out, BUILD[breed]);
  return (skins[breed] = out);
}
/**
 * 長い毛。表面に、毛の流れに沿った先細りの毛束を植える。
 * 法線は植えた所の表面と同じにするので、束ごとに光がばらつかず、やわらかく見える
 */
function comb(s: Skin, b: Build) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    n = s.pos.length / 3,
    P = new THREE.Vector3(),
    N = new THREE.Vector3(),
    F = new THREE.Vector3(),
    W = new THREE.Vector3(),
    Q = new THREE.Vector3();
  for (let made = 0, tries = 0; made < b.locks && tries < 9000; tries++) {
    const i = Math.floor(rnd() * n);
    P.fromArray(s.pos, i * 3);
    N.fromArray(s.nor, i * 3);
    const { x, y, z } = P,
      side = Math.sign(x) || 1;
    let len = 0,
      keep = 1;
    if (z < -0.19 && y > 0.2) {
      // 尻尾：先へ向かって広がる
      const k = Math.min(3, Math.max(0, Math.floor((y - 0.235) / 0.075)));
      F.set(TAIL[k + 1][0] - TAIL[k][0], TAIL[k + 1][1] - TAIL[k][1], TAIL[k + 1][2] - TAIL[k][2]).normalize();
      F.addScaledVector(N, 0.42);
      len = 0.068;
    } else if (y > 0.385) {
      // 耳の先と内側の飾り毛
      if (y < 0.4 + b.ear[1] * 0.55) continue;
      F.set(0.35 * side, 1, 0.1);
      len = 0.034;
      keep = 0.8;
    } else if (y > 0.262 && z > 0.12) {
      // 顔の正面は短いまま、ほおだけ外へ流す
      if (z > 0.225 || y > 0.35) continue;
      F.set(0.75 * side, -0.55, -0.25);
      len = 0.04;
    } else if (z > 0.06 && y > 0.13) {
      // 襟毛
      F.set(N.x * 0.35, -1, N.z * 0.3);
      len = 0.066;
    } else if (y < 0.075) {
      // 足先は、つま先の間の毛だけ
      if (y > 0.045 || rnd() > 0.12) continue;
      F.set(N.x, -0.2, N.z);
      len = 0.016;
    } else if (y < 0.15) {
      F.set(N.x * 0.3, -1, z < 0 ? -0.55 : -0.3);
      len = z < 0 ? 0.052 : 0.036;
    } else {
      F.set(N.x * 0.2, -0.55, -0.9);
      len = y < 0.19 ? 0.056 : 0.042;
      keep = y > 0.25 ? 0.6 : 1;
    }
    if (rnd() > keep) continue;
    len *= b.fur * (0.75 + rnd() * 0.5);
    // 面に沿わせ、少しだけ浮かせる
    F.addScaledVector(N, -F.dot(N))
      .normalize()
      .addScaledVector(N, 0.2 + rnd() * 0.16);
    if (F.lengthSq() < 0.01) continue;
    F.normalize();
    W.crossVectors(F, N).normalize();
    const w = len * 0.24,
      at = s.pos.length / 3,
      put = (along: number, wide: number, lift: number) => {
        Q.copy(P).addScaledVector(F, along).addScaledVector(W, wide).addScaledVector(N, lift);
        s.pos.push(Q.x, Q.y, Q.z);
        s.nor.push(N.x, N.y, N.z);
        s.tone.push(along < 0 ? 0.8 : along < len ? 0.96 : 1.06);
        for (let q = 0; q < 4; q++) {
          s.si.push(s.si[i * 4 + q]);
          s.sw.push(s.sw[i * 4 + q]);
        }
      };
    // 根元3点・中ほど3点・先1点の、山なりの束
    put(-len * 0.15, -w, -0.007);
    put(-len * 0.15, w, -0.007);
    put(-len * 0.1, 0, 0.002);
    put(len * 0.42, -w * 0.8, -0.003);
    put(len * 0.42, w * 0.8, -0.003);
    put(len * 0.42, 0, 0.007);
    put(len, 0, -0.002);
    for (const f of [0, 2, 5, 0, 5, 3, 2, 1, 4, 2, 4, 5, 3, 5, 6, 5, 4, 6]) s.idx.push(at + f);
    made++;
  }
}

const wave = (x: number, y: number, z: number) =>
  Math.sin(x * 31 + 1.3) + Math.sin(z * 24 + y * 9 + 0.6) + Math.sin(y * 27 - z * 13 + x * 11);
/** 口元から胸・腹・足先の白い所 */
const bib = (x: number, y: number, z: number) =>
  (z > 0.215 && y < 0.318 && Math.abs(x) < 0.055) ||
  (z > 0.09 && y < 0.27 && y > 0.1 && Math.abs(x) < 0.058) ||
  y < 0.055;
/** トラ柄の濃い所。毛の長い品種なので、しま目は太くぼかす */
const tabby = (x: number, y: number, z: number, at = 0.3) => {
  const a = Math.abs(x);
  if (z > 0.19 && y > 0.35) return Math.sin(a * 190 + 0.9) > 0.2;
  return Math.sin((z + a * 0.55 + (z < -0.2 ? y * 1.1 : 0)) * 74 + Math.sin(y * 40) * 0.5) > at && y > 0.07;
};
/** 毛の色。場所ごとに決める */
const COAT: Record<CatId, (x: number, y: number, z: number) => number> = {
  soba: (x, y, z) => (bib(x, y, z) ? 0xf4e2c4 : tabby(x, y, z) ? 0x5e4230 : y > 0.25 ? 0xa87a4c : 0xc49a68),
  gin: (x, y, z) => (bib(x, y, z) ? 0xfafafa : tabby(x, y, z) ? 0x5a616e : y > 0.25 ? 0xb4bcc8 : 0xd4dae2),
  mori: (x, y, z) => {
    if (bib(x, y, z) || (y < 0.14 && z > 0) || (z > 0.24 && Math.abs(x) < 0.02)) return 0xfff8ec;
    return tabby(x, y, z) ? 0xc06a24 : 0xec9c4c;
  },
  sumi: (x, y, z) => {
    const face = z > 0.16 && y < 0.385 - Math.abs(x) * 1.5 && y > 0.2;
    return face || bib(x, y, z) || y < 0.085 ? 0xfffaf2 : 0x2b2a34;
  },
  mochi: (x, y, z) => {
    if (y > 0.4 || (z < -0.24 && y > 0.3)) return 0xe0b48c;
    return z > 0.2 && Math.abs(x) > 0.03 && y > 0.32 ? 0xf0d0ae : bib(x, y, z) ? 0xfffaf2 : 0xfbead2;
  },
  kinako: (x, y, z) => {
    if (z < -0.19 && y > 0.22) return y > 0.45 ? 0xb8a898 : Math.abs(x) < 0.034 ? 0x54494a : 0x94867c;
    if (y > 0.262 && z > 0.1) {
      // 白は鼻筋から片側のほおへ広がり、もう片方の目のまわりは茶のまま
      const edge = x > 0 ? 0.352 - Math.max(0, x - 0.05) * 0.4 : 0.35 + x * 2.6;
      if (z > 0.165 && y < edge) return 0xfffaf4;
      if (y > 0.41) return 0x6a4c34;
      if (Math.abs(x) > 0.066) return 0xb48a5a;
      return Math.sin(Math.abs(x) * 190 + 0.9) > 0.15 ? 0x5c4230 : 0xa67c50;
    }
    if (z > 0.075 || y < 0.06 || (z > 0.02 && y < 0.16)) return 0xfffaf4;
    return tabby(x, y, z, 0.72) ? 0x7c5a38 : y > 0.24 ? 0xb08a58 : 0xcaa670;
  },
  mike: (x, y, z) => {
    if (bib(x, y, z) || y < 0.13) return 0xfff8ee;
    if (z < -0.22) return y > 0.4 ? 0x3a3032 : 0xe0914a;
    const n = wave(x, y, z);
    return n > 0.6 ? 0xe0914a : n < -0.55 ? 0x3a3032 : 0xfff8ee;
  },
};
/** 顔の表面の z。目や鼻をここへ貼る */
const front = (x: number, y: number) => {
  let a = 0.2,
    b = 0.33;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (field(x, y, m) < 0) a = m;
    else b = m;
  }
  return a;
};
/** 目・鼻・ひげ・首輪 */
function details(id: CatId, collar: number) {
  const g = new GeoBag(),
    ball = (r: number) => new THREE.SphereGeometry(r, 16, 12),
    /** out は表面から浮かせる量 */
    put = (
      geo: THREE.BufferGeometry,
      c: number,
      x: number,
      y: number,
      out: number,
      s: V3 = [1, 1, 1],
      r: V3 = [0, 0, 0],
      bone = B.head,
    ) => g.add(geo, c, { p: [x, y, front(x, y) + out], s, r, line: 0 }, undefined, bone),
    dark = id === 'sumi',
    big = CATS[id].breed === 'ragamuffin' ? 1.1 : 1,
    ear = BUILD[shape(id)].ear,
    line = dark ? 0x9090a0 : 0x5a3a3a;
  for (const k of [-1, 1]) {
    const x = 0.044 * k,
      y = 0.337,
      r: V3 = [-0.1, 0.42 * k, 0];
    put(ball(0.024 * big), dark ? 0x08080c : 0x1c1a22, x, y, -0.001, [1, 1.1, 0.3], r, B.eyes);
    put(ball(0.021 * big), CATS[id].eye, x, y, 0.0022 + (big - 1) * 0.006, [1, 1.08, 0.28], r, B.eyes);
    put(ball(0.0125 * big), 0x101018, x * 0.99, y, 0.0056 + (big - 1) * 0.018, [0.8, 1.32, 0.24], r, B.eyes);
    put(ball(0.0058), 0xffffff, x + 0.007, y + 0.0105, 0.0085 + (big - 1) * 0.02, [1, 1, 0.4], r, B.eyes);
    for (const q of [0, 1])
      g.add(
        new THREE.BoxGeometry(0.066, 0.0014, 0.0014),
        dark ? 0xe8e8f0 : 0x9a9088,
        { p: [0.079 * k, 0.303 - q * 0.013, 0.262], r: [0, 0.4 * k, (0.12 - q * 0.26) * k], line: 0 },
        undefined,
        B.head,
      );
    put(
      new THREE.TorusGeometry(0.0085, 0.0014, 5, 10, Math.PI),
      line,
      0.0085 * k,
      0.293,
      0.0006,
      [1, 1, 1],
      [0, 0, Math.PI],
    );
    g.add(
      new THREE.ConeGeometry(0.02, ear[1] + 0.006, 12),
      dark ? 0xc07a80 : 0xf0a8a0,
      {
        p: [(0.052 + ear[2] * 0.45) * k, 0.392 + ear[1] * 0.5, 0.176 + ear[0] * 0.62],
        s: [1, 1, 0.3],
        r: [-0.1, 0, -0.33 * k],
        line: 0,
      },
      undefined,
      B.head,
    );
  }
  put(ball(0.0085), 0xe07884, 0, 0.306, 0.001, [1.2, 0.8, 0.6]);
  g.add(
    new THREE.TorusGeometry(BUILD[shape(id)].ruff + 0.006, 0.0095, 8, 28),
    collar,
    { p: [0, 0.255, 0.142], r: [Math.PI / 2 + 0.5, 0, 0], s: [1, 1, 1], line: 0.4 },
    undefined,
    B.chest,
  );
  g.add(ball(0.0155), 0xf0c840, { p: [0, 0.217, 0.142 + BUILD[shape(id)].ruff], line: 0.4 }, undefined, B.chest);
  return g.build(true);
}
function coat(id: CatId, collar: number) {
  const s = surface(shape(id)),
    g = new THREE.BufferGeometry(),
    col = new Float32Array(s.pos.length),
    c = new THREE.Color();
  for (let i = 0; i < s.pos.length; i += 3)
    c.set(COAT[id](s.pos[i], s.pos[i + 1], s.pos[i + 2]))
      .multiplyScalar(s.tone[i / 3])
      .toArray(col, i);
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(s.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(s.sw, 4));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(s.nor, 3));
  g.setIndex(s.idx);
  return { body: g, face: details(id, collar) };
}

export type CatPose = 'stand' | 'walk' | 'run' | 'sit' | 'leap' | 'swipe' | 'cheer' | 'sleep';
const JOINT: [number, V3][] = [
  [-1, [0, 0.21, -0.11]],
  [0, [0, 0.215, -0.01]],
  [1, [0, 0.275, 0.14]],
  [1, [0.043, 0.19, 0.095]],
  [1, [-0.043, 0.19, 0.095]],
  [0, [0.05, 0.185, -0.12]],
  [0, [-0.05, 0.185, -0.12]],
  [3, [0.045, 0.1, 0.1]],
  [4, [-0.045, 0.1, 0.1]],
  [5, [0.056, 0.103, -0.098]],
  [6, [-0.056, 0.103, -0.098]],
  [0, TAIL[0]],
  [11, TAIL[1]],
  [12, TAIL[2]],
  [13, TAIL[3]],
  [2, [0, 0.337, 0.26]],
];
export class CatModel {
  readonly group = new THREE.Group();
  private bones: THREE.Bone[];
  private now = new Float32Array(JOINT.length * 3);
  private want = new Float32Array(JOINT.length * 3);
  private low = 0;
  private lowWant = 0;
  private parts: THREE.SkinnedMesh[] = [];
  private asleep = false;
  private blink = 0;
  constructor(
    readonly id: CatId,
    readonly collar: number,
  ) {
    this.bones = JOINT.map(() => new THREE.Bone());
    JOINT.forEach(([p, at], i) => {
      const o = p < 0 ? [0, 0, 0] : JOINT[p][1];
      this.bones[i].position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]);
      if (p >= 0) this.bones[p].add(this.bones[i]);
    });
    const { body, face } = coat(id, collar),
      root = new THREE.Group();
    root.scale.setScalar(1.18);
    root.add(this.bones[0]);
    root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(
        this.bones,
        JOINT.map(([, p]) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])),
      ),
      add = (g: THREE.BufferGeometry, m: THREE.Material) => {
        const q = new THREE.SkinnedMesh(g, m);
        q.bind(sk, new THREE.Matrix4());
        q.frustumCulled = false;
        root.add(q);
        this.parts.push(q);
      },
      m = toonMaterial();
    add(body, m);
    add(face, m);
    add(body, outlineMaterial(0.0045));
    this.group.add(root);
    this.pose('stand', 0);
    this.now.set(this.want);
  }
  /** 目標の姿勢を決める。実際の体は update で追いつく */
  pose(p: CatPose, t: number) {
    const w = this.want.fill(0),
      r = (b: number, x: number, y = 0, z = 0) => {
        w[b * 3] += x;
        w[b * 3 + 1] += y;
        w[b * 3 + 2] += z;
      },
      s = Math.sin,
      sway = (k: number, sp: number) => {
        for (let i = 0; i < 4; i++) r(B.t0 + i, 0, 0, s(t * sp - i * 0.7) * k);
      };
    this.lowWant = 0;
    this.asleep = p === 'sleep';
    if (p === 'stand') {
      r(B.chest, s(t * 2) * 0.015);
      r(B.head, s(t * 0.9) * 0.05, s(t * 0.6) * 0.35);
      sway(0.16, 1.8);
    } else if (p === 'walk' || p === 'run') {
      const k = p === 'run' ? 0.85 : 0.5;
      [
        [B.fl, 0],
        [B.br, p === 'run' ? 2.6 : 0.5],
        [B.fr, p === 'run' ? 0.5 : Math.PI],
        [B.bl, p === 'run' ? 3.1 : Math.PI + 0.5],
      ].forEach(([b, o]) => {
        r(b, s(t + o) * k);
        r(b + 4, Math.max(0, Math.cos(t + o)) * (b < B.bl ? -0.9 : 0.8) * k);
      });
      if (p === 'run') {
        r(B.hip, s(t + 0.6) * 0.16);
        r(B.chest, -s(t + 0.6) * 0.26);
      }
      this.lowWant = Math.abs(s(t)) * -0.012;
      r(B.head, 0.05);
      r(B.t0, p === 'run' ? 0.7 : 0.1);
      sway(0.1, 1);
    } else if (p === 'sit' || p === 'cheer') {
      const up = p === 'cheer' ? 0.42 : 0;
      this.lowWant = p === 'cheer' ? 0.075 : 0.112;
      r(B.hip, -0.72 - up);
      r(B.chest, 0.08);
      r(B.bl, -0.62 + up, 0, 0.12);
      r(B.br, -0.62 + up, 0, -0.12);
      r(B.bl2, 1.34);
      r(B.br2, 1.34);
      r(B.head, 0.6 + up * 0.7 + s(t * 0.8) * 0.05, p === 'sit' ? s(t * 0.5) * 0.4 : 0);
      if (p === 'sit') {
        r(B.fl, 0.62);
        r(B.fr, 0.62);
      } else {
        r(B.fl, -0.9 + s(t * 11) * 0.45);
        r(B.fr, -0.9 - s(t * 11) * 0.45);
        r(B.fl2, -0.5);
        r(B.fr2, -0.5);
      }
      r(B.t0, 0.3);
      sway(0.2, p === 'sit' ? 1.6 : 6);
    } else if (p === 'leap') {
      r(B.hip, -0.25);
      r(B.fl, -1.25);
      r(B.fr, -1.1);
      r(B.bl, 0.95);
      r(B.br, 0.8);
      r(B.head, 0.2);
      r(B.t0, 0.7);
    } else if (p === 'swipe') {
      const a = s(t * 24);
      r(B.hip, -0.75);
      this.lowWant = 0.03;
      r(B.bl, 0.5);
      r(B.br, 0.5);
      r(B.fl, -0.8 + a * 0.9, 0, 0.2);
      r(B.fr, -0.8 - a * 0.9, 0, -0.2);
      r(B.head, 0.65);
      r(B.t0, 0.4);
    } else {
      this.lowWant = 0.135;
      r(B.hip, 0, 0.2);
      r(B.chest, 0.1 + s(t * 1.6) * 0.03, 0.3);
      r(B.head, 0.42, 0.2, 0.12);
      for (const b of [B.fl, B.fr]) {
        r(b, -1.35);
        r(b + 4, 1.9);
      }
      for (const b of [B.bl, B.br]) {
        r(b, -1.25);
        r(b + 4, 1.5);
      }
      for (let i = 0; i < 4; i++) r(B.t0 + i, i ? 0.1 : 1.1, 0, 0.5);
    }
  }
  update(dt: number, rate = 16) {
    const k = 1 - Math.exp(-rate * dt);
    for (let i = 0; i < this.now.length; i++) this.now[i] += (this.want[i] - this.now[i]) * k;
    this.low += (this.lowWant - this.low) * k;
    this.bones.forEach((b, i) => b.rotation.set(this.now[i * 3], this.now[i * 3 + 1], this.now[i * 3 + 2]));
    this.blink = (this.blink + dt) % 3.7;
    this.bones[B.eyes].scale.y = this.asleep ? 0.1 : this.blink < 0.13 ? 0.12 : 1;
    this.bones[0].position.y = JOINT[0][1][1] - this.low + 0.012;
  }
  dispose() {
    this.group.removeFromParent();
    for (const g of new Set(this.parts.map((p) => p.geometry))) g.dispose();
    for (const m of new Set(this.parts.map((p) => p.material as THREE.Material))) m.dispose();
    this.parts[0]?.skeleton.dispose();
  }
}
