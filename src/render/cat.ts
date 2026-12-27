import * as THREE from 'three';
import GAIT from '../motion/gait.json';
import { CATS, type BreedId, type CatId } from '../config/cats';
import { GeoBag, type V3 } from './geo';
import { outlineMaterial, toonMaterial } from './materials';
import { caster } from './shade';

/**
 * 猫の体。太さの違う棒をなめらかに溶け合わせた形を式で決め、その表面を網目にする。継ぎ目や角が出ない。
 * 向きは +z が前。骨の並びは B の順
 */
const B = {
  hip: 0,
  chest: 1,
  neck: 2,
  head: 3,
  eyes: 4,
  t0: 5,
  // 脚は付け根から先へ4本ずつ（前脚は3本）
  fl: 9,
  fr: 13,
  bl: 17,
  br: 21,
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
/** 脚の節の長さと、立っているときの向き（度。真下が0で前が正） */
const LEG = {
  front: {
    at: [0.046, 0.185, 0.1] as V3,
    len: [0.1, 0.115, 0.04],
    rest: [-20, 6, 62],
    r: [0.036, 0.028, 0.024, 0.023],
  },
  back: {
    at: [0.052, 0.18, -0.115] as V3,
    len: [0.09, 0.095, 0.07, 0.035],
    rest: [30, -42, 4, 78],
    r: [0.056, 0.036, 0.022, 0.024, 0.023],
  },
};
const RAD = Math.PI / 180;
/** 付け根から先までの節の位置 */
const chain = (l: (typeof LEG)['front' | 'back']): V3[] => {
  const out: V3[] = [l.at];
  l.len.forEach((n, i) => {
    const [x, y, z] = out[i],
      a = l.rest[i] * RAD;
    out.push([x, y - Math.cos(a) * n, z + Math.sin(a) * n]);
  });
  return out;
};
const legRods = (l: (typeof LEG)['front' | 'back'], left: number, right: number) => {
  const c = chain(l);
  return l.len.flatMap((_, i) => pair([c[i], c[i + 1], l.r[i], l.r[i + 1], left + i], right + i));
};
/** 脚の高さを、足先0から付け根0.15までの割合に直す。毛の色と長さを決めるのに使う */
const tall = (y: number) => (y < 0.15 ? 0.15 - (0.15 - y) * 0.7 : y);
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
  [[0, 0.19, 0.115], [0, 0.245, 0.135], b.ruff * 0.94, b.ruff * 0.86, B.neck],
  [[-0.02, 0.33, 0.185], [0.02, 0.33, 0.185], b.head, b.head, B.head],
  ...pair([[0.036, 0.302, 0.215], [0.032, 0.302, 0.228], b.cheek, b.cheek * 0.9, B.head], B.head),
  [[0, 0.297, 0.25], [0, 0.297, 0.273], b.muzzle, b.muzzle * 0.92, B.head],
  ...pair([[0.05, 0.385, 0.175], [0.05 + b.ear[2], 0.385 + b.ear[1] + 0.018, 0.168], b.ear[0], 0.004, B.head], B.head),
  ...legRods(LEG.front, B.fl, B.fr),
  ...legRods(LEG.back, B.bl, B.br),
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
const skins: Record<string, Skin | undefined> = {};
/** 式の値が0になる面を拾って網目にする（品種ごとに最初の1回だけ） */
function surface(breed: Shape, rough = false): Skin {
  RODS = rods(BUILD[breed]);
  const key = breed + (rough ? '~' : ''),
    made = skins[key];
  if (made) return made;
  const K = rough ? 1.7 : 1,
    H = 0.0145 * K,
    lo = [-0.166, -0.095, -0.42],
    N = [24, 49, 55].map((n) => Math.ceil(n / K) + (rough ? 1 : 0)),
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
  return (skins[key] = out);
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
    const { x, z } = P,
      y = tall(P.y),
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
    B.neck,
  );
  g.add(ball(0.0155), 0xf0c840, { p: [0, 0.217, 0.142 + BUILD[shape(id)].ruff], line: 0.4 }, undefined, B.neck);
  return g.build(true);
}
function coat(id: CatId, collar: number) {
  const s = surface(shape(id)),
    g = new THREE.BufferGeometry(),
    col = new Float32Array(s.pos.length),
    c = new THREE.Color();
  for (let i = 0; i < s.pos.length; i += 3)
    c.set(COAT[id](s.pos[i], tall(s.pos[i + 1]), s.pos[i + 2]))
      .multiplyScalar(s.tone[i / 3])
      .toArray(col, i);
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(s.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(s.sw, 4));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(s.nor, 3));
  g.setIndex(s.idx);
  const q = surface(shape(id), true),
    cast = new THREE.BufferGeometry();
  cast.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3));
  cast.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(q.si, 4));
  cast.setAttribute('skinWeight', new THREE.Float32BufferAttribute(q.sw, 4));
  cast.setIndex(q.idx);
  return { cast, body: g, face: details(id, collar) };
}

export type CatPose = 'stand' | 'walk' | 'run' | 'sit' | 'leap' | 'swipe' | 'cheer' | 'sleep';
const FRONT = chain(LEG.front),
  BACK = chain(LEG.back),
  flip = ([x, y, z]: V3): V3 => [-x, y, z];
const limb = (c: V3[], root: number, first: number, right: boolean): [number, V3][] =>
  [0, 1, 2, 3].map((i) => [i ? first + i - 1 : root, right ? flip(c[Math.min(i, 3)]) : c[Math.min(i, 3)]]);
const JOINT: [number, V3][] = [
  [-1, [0, 0.21, -0.11]],
  [B.hip, [0, 0.215, -0.01]],
  [B.chest, [0, 0.235, 0.085]],
  [B.neck, [0, 0.275, 0.14]],
  [B.head, [0, 0.337, 0.26]],
  [B.hip, TAIL[0]],
  [B.t0, TAIL[1]],
  [B.t0 + 1, TAIL[2]],
  [B.t0 + 2, TAIL[3]],
  ...limb(FRONT, B.chest, B.fl, false),
  ...limb(FRONT, B.chest, B.fr, true),
  ...limb(BACK, B.hip, B.bl, false),
  ...limb(BACK, B.hip, B.br, true),
];
/** 節の先（足先） */
const TIP: [bone: number, y: number, z: number][] = [
  ...[B.fl, B.fr].map((b): [number, number, number] => [b + 2, FRONT[3][1] - FRONT[2][1], FRONT[3][2] - FRONT[2][2]]),
  ...[B.bl, B.br].map((b): [number, number, number] => [b + 3, BACK[4][1] - BACK[3][1], BACK[4][2] - BACK[3][2]]),
];
const SOLE = 0.022;

type Angles = [front: number[][], back: number[][]];
type GaitId = 'walk' | 'run';
const LEGS = ['fl', 'fr', 'bl', 'br'] as const;
const frame = (rows: number[][], t: number) => {
  const f = (((t % 1) + 1) % 1) * rows.length,
    i = Math.floor(f),
    a = rows[i % rows.length],
    b = rows[(i + 1) % rows.length];
  return a.map((v, k) => {
    const d = ((b[k] - v + 540) % 360) - 180;
    return v + d * (f - i);
  });
};
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const REST = {
  walk: { body: GAIT.walk.body[0].map((_, k) => mean(GAIT.walk.body.map((r) => r[k]))), up: mean(GAIT.walk.up) },
  run: { body: GAIT.run.body[0].map((_, k) => mean(GAIT.run.body.map((r) => r[k]))), up: mean(GAIT.run.up) },
};
/** 体の節の、横から見た傾き（上向きが正の度）と脚の向きを、骨の回転に直す */
class Rig {
  /** 骨ごとの、世界から見た x まわりの回転 */ readonly x = new Float32Array(JOINT.length);
  readonly y = new Float32Array(JOINT.length);
  readonly z = new Float32Array(JOINT.length);
  clear() {
    this.x.fill(0);
    this.y.fill(0);
    this.z.fill(0);
  }
  body(hip: number, chest: number, neck: number, head: number) {
    [hip, chest, neck, head].forEach((a, i) => (this.x[i] = -a * RAD));
  }
  legs(...[front, back]: Angles) {
    const put = (b: number, a: number[], rest: number[]) => a.forEach((v, i) => (this.x[b + i] = -(v - rest[i]) * RAD));
    put(B.fl, front[0], LEG.front.rest);
    put(B.fr, front[1] ?? front[0], LEG.front.rest);
    put(B.bl, back[0], LEG.back.rest);
    put(B.br, back[1] ?? back[0], LEG.back.rest);
  }
  gait(id: GaitId, t: number) {
    const G = GAIT[id],
      b = frame(G.body, t).map((v, k) => v - REST[id].body[k]);
    // 頭は揺らさず、獲物を見すえたまま進む
    this.body(b[0] * 0.9, b[1] * 0.8, b[2] * 0.35, b[3] * 0.25);
    const [fl, fr, bl, br] = LEGS.map((k) => frame(G.legs[k], t));
    this.legs([fl, fr], [bl, br]);
    return b;
  }
  /** 足先と腹のうち、いちばん低い所の高さ。腰の骨を0とする */
  lowest(belly = true) {
    let low = belly ? Math.min(-0.075, this.point(B.neck, 0, 0)[0] - 0.07) : 0;
    for (const [b, y, z] of TIP) low = Math.min(low, this.point(b, y, z)[0] - SOLE);
    return low;
  }
  /** 骨 b の先にある点の [高さ, 前後] */
  point(b: number, y: number, z: number): [number, number] {
    let h = 0,
      f = 0;
    const add = (a: number, y: number, z: number) => {
      h += y * Math.cos(a) - z * Math.sin(a);
      f += y * Math.sin(a) + z * Math.cos(a);
    };
    add(this.x[b], y, z);
    for (let i = b; i > 0; i = JOINT[i][0]) {
      const o = JOINT[JOINT[i][0]][1],
        q = JOINT[i][1];
      add(this.x[JOINT[i][0]], q[1] - o[1], q[2] - o[2]);
    }
    return [h, f];
  }
}
/** 1周で進む距離。地面に着いている足が後ろへ流れる速さから求める */
const pace = (id: GaitId) => {
  const N = 48,
    r = new Rig(),
    at = Array.from({ length: N }, (_, i) => {
      r.clear();
      r.gait(id, i / N);
      const up =
        (frame(
          GAIT[id].up.map((v) => [v]),
          i / N,
        )[0] -
          REST[id].up) *
        LIFT;
      return TIP.map(([b, y, z]) => r.point(b, y, z)).map(([h, f]) => [h + up, f]);
    });
  const v: number[] = [];
  TIP.forEach((_, k) => {
    const floor = Math.min(...at.map((p) => p[k][0]));
    at.forEach((p, i) => {
      const q = at[(i + 1) % N];
      if (p[k][0] < floor + 0.014 && q[k][0] < floor + 0.014 && q[k][1] < p[k][1]) v.push(p[k][1] - q[k][1]);
    });
  });
  return { stride: mean(v) * N * SIZE, floor: Math.min(...at.flat().map((p) => p[0])) - SOLE };
};
/** 元の動きの腰の上下を、猫の大きさへ直す倍率 */
const LIFT = 0.0056;
/** 画面での大きさ */
const SIZE = 1.18;
const PACE = { walk: pace('walk'), run: pace('run') };
/** 歩き・走りの1周で進む距離（m）。走りは、着地した足が画面で滑らないよう実測で0.72倍に直す */
export const STRIDE = { walk: PACE.walk.stride, run: PACE.run.stride * 0.72 };

export class CatModel {
  readonly group = new THREE.Group();
  private bones: THREE.Bone[];
  private rig = new Rig();
  /** 姿勢を変えた瞬間のずれ。だんだん消えるので、足の振りは小さくならない */
  private off = new Float32Array(JOINT.length * 3 + 1);
  private now = new Float32Array(JOINT.length * 3 + 1);
  private last: CatPose | null = null;
  private height = 0.21;
  private parts: THREE.SkinnedMesh[] = [];
  private asleep = false;
  private blink = 0;
  private yaw = 0;
  private bend = 0;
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
    const { body, face, cast } = coat(id, collar),
      root = new THREE.Group();
    root.scale.setScalar(SIZE);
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
    add(body, outlineMaterial(0.005));
    add(cast, m);
    caster(this.parts.pop()!);
    this.group.add(root);
    this.pose('stand', 0);
    this.update(0);
  }
  /** 姿勢を決める。t は秒。歩きと走りだけは、足運びの回数（1で1周） */
  pose(p: CatPose, t: number) {
    const r = this.rig,
      s = Math.sin,
      T = B.t0,
      tail = (x: number, k: number, sp: number) => {
        for (let i = 0; i < 4; i++) {
          r.x[T + i] = x * (i ? 0.55 : 1);
          r.z[T + i] = s(t * sp - i * 0.7) * k;
        }
      };
    r.clear();
    this.asleep = p === 'sleep';
    let free = true;
    if (p === 'walk' || p === 'run') {
      const b = r.gait(p, t),
        q = t * Math.PI * 2;
      for (let i = 0; i < 4; i++) {
        r.x[T + i] =
          (p === 'run' ? [-0.75, -0.42, -0.5, -0.4][i] : [-0.1, 0, 0, 0][i]) + (b[4 + Math.min(i, 2)] / 57) * 0.12;
        r.z[T + i] = s(q * (p === 'run' ? 1 : 0.5) - i * 0.8) * (p === 'run' ? 0.1 : 0.17);
      }
      // 肩と腰は、出した足の側へ振れる
      const w = p === 'run' ? 0.03 : 0.1;
      r.y[B.hip] = s(q + 0.4) * w;
      r.y[B.chest] = -s(q + 0.4) * w * 1.8;
      r.y[B.head] = s(q + 0.4) * w * 0.8;
      r.z[B.hip] = s(q) * w * 0.5;
      const up =
        (frame(
          GAIT[p].up.map((v) => [v]),
          t,
        )[0] -
          REST[p].up) *
        LIFT;
      this.height = p === 'run' ? up - PACE.run.floor : -r.lowest(false);
      free = false;
    } else if (p === 'stand') {
      r.body(0, s(t * 2) * 1.2, 0, s(t * 0.9) * 4);
      r.y[B.head] = s(t * 0.6) * 0.4;
      r.y[B.neck] = s(t * 0.6 - 0.3) * 0.15;
      tail(0, 0.17, 1.8);
    } else if (p === 'sit') {
      r.body(46, 40 + s(t * 1.7) * 0.8, 14, s(t * 0.8) * 3 - 2);
      r.legs([[-14, 2, 74]], [[84, -76, 84, 88]]);
      r.z[B.bl] = 0.2;
      r.z[B.br] = -0.2;
      r.y[B.head] = s(t * 0.5) * 0.45;
      tail(-0.5, 0.24, 1.6);
    } else if (p === 'cheer') {
      const a = s(t * 11) * 26;
      r.body(66, 62, 30, 2);
      r.legs(
        [
          [62 + a, 112 + a, 140],
          [62 - a, 112 - a, 140],
        ],
        [[72, -58, 76, 86]],
      );
      tail(-0.6, 0.26, 6);
    } else if (p === 'leap') {
      r.body(14, 6, 4, -2);
      r.legs(
        [
          [58, 78, 92],
          [44, 66, 82],
        ],
        [
          [-34, -66, -34, 12],
          [-22, -56, -26, 18],
        ],
      );
      tail(-0.55, 0.1, 5);
      free = false;
    } else if (p === 'swipe') {
      const a = s(t * 24);
      r.body(48, 50, 26, 4);
      r.legs(
        [
          [40 + a * 46, 84 + a * 52, 110 + a * 40],
          [40 - a * 46, 84 - a * 52, 110 - a * 40],
        ],
        [[46, -44, 20, 82]],
      );
      r.y[B.chest] = a * 0.2;
      tail(-0.3, 0.2, 9);
    } else {
      r.body(0, s(t * 1.6) * 1.6, -14, -22);
      r.legs([[-48, 82, 90]], [[84, -78, 84, 88]]);
      r.y[B.hip] = 0.2;
      r.y[B.chest] = 0.35;
      r.y[B.head] = 0.3;
      r.z[B.head] = 0.12;
      for (let i = 0; i < 4; i++) {
        r.x[T + i] = i ? -0.1 : -0.75;
        r.y[T + i] = -0.55;
      }
    }
    if (free) this.height = -r.lowest();
    else if (p === 'leap') this.height = 0.2;
    if (p !== this.last) {
      this.solve();
      if (this.last) this.goal.forEach((v, i) => (this.off[i] = this.now[i] - v));
      this.last = p;
    }
  }
  private goal = new Float32Array(JOINT.length * 3 + 1);
  /** 世界から見た向きを、親の骨から見た回転に直す */
  private solve() {
    const g = this.goal,
      r = this.rig;
    JOINT.forEach(([p], i) => {
      // 尻尾と目は、親から見た向きのまま
      const own = i >= B.eyes && i < B.fl;
      g[i * 3] = r.x[i] - (p < 0 || own ? 0 : r.x[p]);
      g[i * 3 + 1] = r.y[i];
      g[i * 3 + 2] = r.z[i];
    });
    g[g.length - 1] = this.height;
  }
  update(dt: number, rate = 11) {
    this.solve();
    const k = Math.exp(-rate * dt),
      n = this.now;
    for (let i = 0; i < n.length; i++) n[i] = this.goal[i] + (this.off[i] *= k);
    // 曲がるときは、頭から先に体をひねる
    const y = this.group.rotation.y,
      d = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw));
    this.yaw = y;
    if (dt > 0) this.bend += (Math.max(-0.45, Math.min(0.45, (d / dt) * 0.07)) - this.bend) * (1 - Math.exp(-9 * dt));
    this.bones.forEach((b, i) => b.rotation.set(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]));
    this.bones[B.chest].rotation.y += this.bend * 0.5;
    this.bones[B.head].rotation.y += this.bend * 0.8;
    this.bones[B.t0].rotation.y += this.bend * 0.7;
    this.blink = (this.blink + dt) % 3.7;
    this.bones[B.eyes].scale.y = this.asleep ? 0.1 : this.blink < 0.13 ? 0.12 : 1;
    this.bones[0].position.y = n[n.length - 1] + 0.004;
  }
  dispose() {
    this.group.removeFromParent();
    for (const g of new Set(this.parts.map((p) => p.geometry))) g.dispose();
    for (const m of new Set(this.parts.map((p) => p.material as THREE.Material))) m.dispose();
    this.parts[0]?.skeleton.dispose();
  }
}
