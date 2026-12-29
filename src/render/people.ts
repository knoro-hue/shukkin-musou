import * as THREE from 'three';
import LOW from '../people/crowd.json';
import { BONES, PARENT } from './motion';
import type { BoneDefs } from './rig';
import { isHair, strands } from './strands';

/** 人物素材の読み込み。VRoid Studio のサンプルモデルから tools/people で作った形・表情・貼り絵を使う */
const BINS = import.meta.glob<string>('../people/*.bin', { query: '?inline', import: 'default', eager: true });
const PICS = import.meta.glob<string>('../people/*.webp', { query: '?inline', import: 'default', eager: true });
const id = (p: string) => p.slice(p.lastIndexOf('/') + 1, p.lastIndexOf('.'));
type V3 = [number, number, number];
/** 小物を合わせるための目印（モデル座標） */
export interface Mark {
  eye: V3;
  nose: V3;
  top: V3;
  wide: number;
  back: number;
  chest: V3;
  hand: V3;
  white: [number, number];
}
export interface Person {
  /** スカートの人物か */ skirt: boolean;
  /** 裾の長い上着の人物か */ long: boolean;
  geo: THREE.BufferGeometry;
  bones: Record<string, V3>;
  mark: Mark;
  map: THREE.Texture;
}

/** スカートの人物。蹴りや転倒で足が上がっても困らないよう、下に黒いショートパンツを履かせる */
const SKIRTS = new Set(['mint']);
/** コートと長いカーディガンの人物。裾が揺れる（tools/people/cast.py） */
const LONG = /-(coat|knit)$|^(kuroki|morishita|uncle|walk2|walk3)$/;
const maps = new Map<string, THREE.Texture>(),
  people = new Map<string, Person>(),
  files = new Map<string, Uint8Array>(),
  waits = new Map<string, Promise<void>>();

async function picture(name: string, src: string) {
  const im = new Image();
  im.src = src;
  await im.decode();
  const t = new THREE.Texture(im);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  maps.set(name, t);
}

/** 着替えの素材は別のファイルに置き、選んだときに読み込む（public/people） */
export function loadLook(name: string): Promise<void> {
  if (hasLook(name)) return Promise.resolve();
  let w = waits.get(name);
  if (!w) {
    const url = `${import.meta.env.BASE_URL}people/${name}`;
    w = (async () => {
      const [bin, pic] = await Promise.all(
        ['bin', 'webp'].map(async (ext) => {
          // 電波が途切れることがあるので、だめなら間をおいて2回までやり直す
          for (let n = 0; ; n++)
            try {
              const r = await fetch(`${url}.${ext}`);
              if (!r.ok) throw new Error(`${name}.${ext}: ${r.status}`);
              return await r.arrayBuffer();
            } catch (e) {
              if (n > 1) throw e;
              await new Promise((ok) => setTimeout(ok, 600 * (n + 1)));
            }
        }),
      );
      const src = URL.createObjectURL(new Blob([pic], { type: 'image/webp' }));
      await picture(name, src).finally(() => URL.revokeObjectURL(src));
      files.set(name, new Uint8Array(bin));
    })();
    waits.set(name, w);
    w.catch(() => waits.delete(name));
  }
  return w;
}
export const hasLook = (name: string) => files.has(name) || `../people/${name}.bin` in BINS;

/** 貼り絵を先に読み込む。遊び始めてから人物が白く見えるのを防ぐ */
export async function loadPeople() {
  await Promise.all(Object.entries(PICS).map(([p, src]) => picture(id(p), src)));
}

function bytes(name: string): Uint8Array<ArrayBuffer> {
  const file = files.get(name);
  if (file) return file as Uint8Array<ArrayBuffer>;
  const src = BINS[`../people/${name}.bin`];
  if (!src) throw new Error(`人物の素材がありません: ${name}`);
  return Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0));
}

/** 貼り絵の中で、顔の肌と、目や口などの部品が置いてある所か */
const isSkin = (u: number, v: number) => u > 0.4375 && u < 0.75 && v < 0.3125,
  isPart = (u: number, v: number) =>
    v > 0.5 &&
    (v < 0.875 || (u > 0.9375 && v > 0.9375)) &&
    !(u > 0.4375 && u < 0.75 && v < 0.6875) &&
    !(u < 0.4375 && v < 0.625) &&
    !(u < 0.25 && v < 0.6875);
export const isFace = (u: number, v: number) => isSkin(u, v) || isPart(u, v);

/**
 * 関節の骨の重みを、隣の頂点とならす。肘と膝の折れ目が1本の線に集まらず、丸く曲がる。
 * 胴は、重ね着の内側が突き抜けるので触らない
 */
const JOINTS = new Set(
  ['armL1', 'armL2', 'armR1', 'armR2', 'legL1', 'legL2', 'legR1', 'legR2'].map((n) => BONES.indexOf(n)),
);
function soften(pos: Float32Array, uv: Float32Array, I: Uint16Array, sk: Uint16Array, wt: Float32Array, times = 3) {
  const V = pos.length / 3,
    spot = new Int32Array(V),
    seen = new Map<string, number>();
  for (let i = 0; i < V; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
    let s = seen.get(k);
    if (s === undefined) seen.set(k, (s = seen.size));
    spot[i] = s;
  }
  const S = seen.size,
    N = BONES.length,
    free = new Uint8Array(S).fill(1),
    near: Set<number>[] = Array.from({ length: S }, () => new Set());
  let now = new Float32Array(S * N);
  for (let i = 0; i < V; i++) {
    const s = spot[i];
    if (isHair(uv[i * 2], uv[i * 2 + 1]) || isFace(uv[i * 2], uv[i * 2 + 1])) free[s] = 0;
    now.fill(0, s * N, s * N + N);
    for (let k = 0; k < 4; k++) {
      const w = wt[i * 4 + k];
      if (w > 0.004) {
        now[s * N + sk[i * 4 + k]] += w;
        if (!JOINTS.has(sk[i * 4 + k])) free[s] = 0;
      }
    }
  }
  for (let i = 0; i < I.length; i += 3)
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const p = spot[I[i + a]],
        q = spot[I[i + b]];
      if (p !== q) {
        near[p].add(q);
        near[q].add(p);
      }
    }
  for (let t = 0; t < times; t++) {
    const next = now.slice();
    for (let s = 0; s < S; s++) {
      if (!free[s] || !near[s].size) continue;
      for (let b = 0; b < N; b++) {
        let v = 0;
        for (const q of near[s]) v += now[q * N + b];
        next[s * N + b] = now[s * N + b] * 0.5 + (v / near[s].size) * 0.5;
      }
    }
    now = next;
  }
  for (let i = 0; i < V; i++) {
    const s = spot[i];
    if (!free[s]) continue;
    const top = Array.from({ length: N }, (_, b) => [b, now[s * N + b]] as const)
        .filter(([, w]) => w > 0.004)
        .sort((p, q) => q[1] - p[1])
        .slice(0, 4),
      all = top.reduce((n, [, w]) => n + w, 0) || 1;
    for (let k = 0; k < 4; k++) {
      sk[i * 4 + k] = top[k]?.[0] ?? 0;
      wt[i * 4 + k] = (top[k]?.[1] ?? 0) / all;
    }
  }
}

export function person(name: string): Person {
  const old = people.get(name);
  if (old) return old;
  const u8 = bytes(name);
  const n = new DataView(u8.buffer).getUint32(0, true),
    h = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))) as {
      v: number;
      i: number;
      l: number;
      f: number;
      bones: Record<string, V3>;
      mark: Mark;
    },
    V = h.v,
    b = u8.buffer;
  let o = 4 + n;
  const P = new Int16Array(b, o, V * 3);
  o += V * 6;
  const T = new Uint16Array(b, o, V * 2);
  o += V * 4;
  const I = new Uint16Array(b, o, h.i);
  o += h.i * 2;
  const L = new Uint16Array(b, o, h.l);
  o += h.l * 2;
  const N = new Int8Array(b, o, V * 3);
  o += V * 3;
  const B = u8.subarray(o, o + V * 4);
  o += V * 4;
  const W = u8.subarray(o, o + V * 3);
  o += V * 3;
  const flat = u8.subarray(o, o + V);
  o += V;
  const M = new Int8Array(b, o, h.f * 6);
  const pos = new Float32Array(V * 3),
    nor = new Float32Array(V * 3),
    uv = new Float32Array(V * 2),
    sk = new Uint16Array(V * 4),
    wt = new Float32Array(V * 4);
  for (let i = 0; i < V * 3; i++) {
    pos[i] = P[i] / 10000;
    nor[i] = N[i] / 127;
  }
  for (let i = 0; i < V * 2; i++) uv[i] = T[i] / 65535;
  // 顔の面の向きを、頭を包む丸みに寄せる。鼻や頬の細かい起伏で影がまだらにならず、絵の顔の塗りになる
  const [, hy, hz] = h.bones.head;
  for (let i = 0; i < V; i++) {
    const u = uv[i * 2],
      v = uv[i * 2 + 1],
      skin = isSkin(u, v);
    if (!skin && !isPart(u, v)) continue;
    const x = pos[i * 3],
      y = (pos[i * 3 + 1] - hy - 0.07) * 0.55,
      z = Math.max(0, pos[i * 3 + 2] - hz + 0.02),
      l = Math.hypot(x, y, z) || 1,
      k = skin ? 0.85 : 1,
      n = [x / l, y / l, z / l].map((q, j) => q * k + nor[i * 3 + j] * (1 - k)),
      m = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let j = 0; j < 3; j++) nor[i * 3 + j] = n[j] / m;
  }
  // 顔の細かい部品には輪郭線を付けない。まばたきと口開きは差分で持つ
  const out3 = Float32Array.from(N, (q) => q / 127),
    blink = new Float32Array(V * 3),
    talk = new Float32Array(V * 3);
  for (let i = 0; i < V; i++) if (flat[i]) out3.fill(0, i * 3, i * 3 + 3);
  for (let i = 0; i < h.f; i++)
    for (let k = 0; k < 3; k++) {
      blink[i * 3 + k] = M[i * 6 + k] / 4000;
      talk[i * 3 + k] = M[i * 6 + 3 + k] / 4000;
    }
  for (let i = 0; i < V; i++) {
    const w = [W[i * 3] / 255, W[i * 3 + 1] / 255, W[i * 3 + 2] / 255];
    sk.set(B.subarray(i * 4, i * 4 + 4), i * 4);
    wt.set([...w, Math.max(0, 1 - w[0] - w[1] - w[2])], i * 4);
  }
  soften(pos, uv, I, sk, wt);
  // 上着の下のベルトを少し内側へ寄せ、動いたときに表へ突き抜けないようにする
  for (let i = 0; i < V; i++)
    if (uv[i * 2] > 0.4375 && uv[i * 2] < 0.75 && uv[i * 2 + 1] > 0.3125 && uv[i * 2 + 1] < 0.327)
      for (const j of [0, 2]) pos[i * 3 + j] -= nor[i * 3 + j] * 0.009;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 3).fill(1), 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(sk, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
  geo.setAttribute('aOut', new THREE.BufferAttribute(out3, 3));
  geo.setAttribute('aBlink', new THREE.BufferAttribute(blink, 3));
  geo.setAttribute('aTalk', new THREE.BufferAttribute(talk, 3));
  geo.setAttribute('aHair', new THREE.BufferAttribute(strands(pos, uv, I), 4));
  geo.setIndex(new THREE.BufferAttribute(I.slice(), 1));
  geo.userData.far = L.slice();
  if (SKIRTS.has(name)) {
    const hip = h.bones.legR1[1];
    maps.get(name)!.userData.shorts = [hip - (hip - h.bones.legR2[1]) * 0.45, hip + 0.08];
  }
  maps.get(name)!.userData.top = h.mark.top[1];
  const out = {
    skirt: SKIRTS.has(name),
    long: LONG.test(name),
    geo,
    bones: h.bones,
    mark: h.mark,
    map: maps.get(name)!,
  };
  people.set(name, out);
  return out;
}

/** 頂点を共有し、遠くで使う粗い面だけを差し替えた形 */
export function farShape(geo: THREE.BufferGeometry, idx: Uint16Array | Uint32Array) {
  const g = new THREE.BufferGeometry();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = geo.boundingSphere;
  g.userData.shared = true;
  return g;
}

/** 輪郭線用。線を出さない部品（目・細い毛束など）の面を省いた形 */
export function lineShape(geo: THREE.BufferGeometry) {
  const o = geo.getAttribute('aOut'),
    all = geo.index!.array,
    idx: number[] = [],
    has = (i: number) => o.getX(i) !== 0 || o.getY(i) !== 0 || o.getZ(i) !== 0;
  for (let i = 0; i < all.length; i += 3)
    if (has(all[i]) || has(all[i + 1]) || has(all[i + 2])) idx.push(all[i], all[i + 1], all[i + 2]);
  return farShape(geo, all instanceof Uint32Array ? Uint32Array.from(idx) : Uint16Array.from(idx));
}

/** 大勢を遠くに描くときの、いちばん粗い形。無い人物は遠くの形を使う */
export function lowShape(geo: THREE.BufferGeometry, key: string) {
  const t = (LOW as Record<string, string>)[key];
  if (!t) return geo;
  const s = atob(t),
    u8 = Uint8Array.from(s, (c) => c.charCodeAt(0));
  return farShape(geo, new Uint16Array(u8.buffer));
}

/** 関節の絶対位置から、親からの差で骨を作る */
export function personBones(p: Person): BoneDefs {
  const d: BoneDefs = {};
  for (const [n, q] of Object.entries(p.bones)) {
    const a = PARENT[n],
      o = a ? p.bones[a] : [0, 0, 0];
    d[n] = { parent: a, p: [q[0] - o[0], q[1] - o[1], q[2] - o[2]] };
  }
  return d;
}
