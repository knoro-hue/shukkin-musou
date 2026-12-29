import * as THREE from 'three';
import LOW from '../people/crowd.json';
import { BONES, PARENT } from './motion';
import type { BoneDefs } from './rig';
import { HAIRS, type HairId } from '../config/hairs';
import { HAIR } from '../config/look';
import { graft, root, type Raw } from './hair';
import { isHair, skullOf, strands, type Skull } from './strands';
import { makeCanvas } from './textures';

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
  const [body, hair] = split(name);
  if (hair) return Promise.all([loadLook(body), loadLook(HAIRS[hair].from)]).then(() => {});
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
/** 「素材~髪型」を分ける */
const split = (name: string) => name.split('~') as [string, HairId | undefined];
export const hasLook = (name: string): boolean => {
  const [body, hair] = split(name);
  return hair ? hasLook(body) && hasLook(HAIRS[hair].from) : files.has(name) || `../people/${name}.bin` in BINS;
};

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

/** 素材の中身をほどいたもの */
interface Source {
  raw: Raw;
  bones: Record<string, V3>;
  mark: Mark;
  skull: Skull;
}
const sources = new Map<string, Source>();
function source(name: string): Source {
  const old = sources.get(name);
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
      y = (pos[i * 3 + 1] - hy - 0.045) * 0.3,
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
  const out: Source = {
    raw: { pos, nor, uv, sk, wt, out: out3, blink, talk, index: I.slice(), far: L.slice() },
    bones: h.bones,
    mark: h.mark,
    skull: skullOf(pos, uv, h.bones.head, h.mark.eye),
  };
  sources.set(name, out);
  return out;
}

/** 髪の平均の色（0〜1、画面の値） */
function tone(im: CanvasImageSource, W: number): V3 {
  const [, g] = makeCanvas(24, 48);
  g.drawImage(im, W * 0.75, 0, W * 0.25, W * 0.25, 0, 0, 24, 48);
  const d = g.getImageData(0, 0, 24, 48).data,
    sum: V3 = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] > 200) {
      n++;
      for (let j = 0; j < 3; j++) sum[j] += d[i + j] / 255;
    }
  return sum.map((v) => v / Math.max(1, n)) as V3;
}
/** 借りた髪の貼り絵を、元の髪の色に染めて差し替える */
function dye(body: THREE.Texture, donor: THREE.Texture): THREE.Texture {
  const a = body.image as HTMLImageElement,
    b = donor.image as HTMLImageElement,
    W = a.width,
    w = W / 4,
    h = W / 2,
    [cv, g] = makeCanvas(W, W);
  g.drawImage(a, 0, 0);
  g.clearRect(W * 0.75, 0, w, h);
  g.drawImage(b, b.width * 0.75, 0, b.width / 4, b.width / 2, W * 0.75, 0, w, h);
  const to = tone(a, W),
    from = tone(b, b.width),
    lum = (c: ArrayLike<number>) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11,
    d = g.getImageData(W * 0.75, 0, w, h),
    q = d.data,
    k = 1 / Math.max(0.02, lum(from));
  for (let i = 0; i < q.length; i += 4) {
    // 明暗の模様だけを借りる
    const v = Math.min(2.2, (lum([q[i] / 255, q[i + 1] / 255, q[i + 2] / 255]) * k) ** 0.85),
      over = Math.max(0, v - 1.35) * 0.35;
    for (let j = 0; j < 3; j++) q[i + j] = Math.min(255, (to[j] * Math.min(v, 1.6) + over) * 255);
  }
  g.putImageData(d, W * 0.75, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** 付け替えた姿は、最近の分だけ残す。貼り絵が大きいので、試着のたびに増やさない */
const fitted: string[] = [];

export function person(name: string): Person {
  const old = people.get(name);
  if (old) return old;
  const [base, hair] = split(name),
    q = source(base),
    { skull: k, bones, mark } = q,
    bone = BONES.indexOf('head');
  let r = q.raw,
    map = maps.get(base)!;
  if (hair) {
    const from = source(HAIRS[hair].from);
    r = graft(r, k, from.raw, from.skull);
    map = dye(map, maps.get(HAIRS[hair].from)!);
    fitted.push(name);
    if (fitted.length > 4) {
      const gone = fitted.shift()!;
      people.get(gone)?.map.dispose();
      people.delete(gone);
    }
  } else r = { ...r, pos: r.pos.slice() };
  r = root(r, k, bone);
  const V = r.pos.length / 3,
    geo = new THREE.BufferGeometry(),
    set = (id: string, a: Float32Array | Uint16Array, n: number) =>
      geo.setAttribute(id, new THREE.BufferAttribute(a, n));
  set('position', r.pos, 3);
  set('normal', r.nor, 3);
  set('uv', r.uv, 2);
  set('color', new Float32Array(V * 3).fill(1), 3);
  set('skinIndex', r.sk, 4);
  set('skinWeight', r.wt, 4);
  // 髪の輪郭線は、体の5分の1の細さ。房の重なりに太い線が出て汚れて見えるのを防ぐ
  const thin = r.out.slice();
  for (let i = 0; i < V; i++)
    if (isHair(r.uv[i * 2], r.uv[i * 2 + 1])) for (let j = 0; j < 3; j++) thin[i * 3 + j] *= HAIR.line;
  set('aOut', thin, 3);
  set('aBlink', r.blink, 3);
  set('aTalk', r.talk, 3);
  set('aHair', strands(r.pos, r.uv, r.index, k), 4);
  geo.setIndex(new THREE.BufferAttribute(r.index, 1));
  geo.userData.far = r.far;
  if (SKIRTS.has(base)) {
    const hip = bones.legR1[1];
    map.userData.shorts = [hip - (hip - bones.legR2[1]) * 0.45, hip + 0.08];
  }
  // 口の位置は、話すときに動く頂点の中心から求める
  let my = 0,
    mw = 0;
  for (let i = 0; i < r.talk.length / 3; i++) {
    const w = Math.hypot(r.talk[i * 3], r.talk[i * 3 + 1], r.talk[i * 3 + 2]);
    if (w > 0.002 && r.pos[i * 3 + 2] > mark.nose[2] - 0.05) {
      my += r.pos[i * 3 + 1] * w;
      mw += w;
    }
  }
  map.userData.top = mark.top[1];
  map.userData.face = [mark.eye[0], mark.eye[1], mark.nose[1], mw ? my / mw : mark.nose[1] - 0.027];
  map.userData.nose = mark.nose[2];
  map.userData.skull = [k.c[0], k.eye, k.c[2], k.r[1]];
  map.userData.roots = tone(map.image as CanvasImageSource, (map.image as HTMLImageElement).width);
  const out = { skirt: SKIRTS.has(base), long: LONG.test(base), geo, bones, mark, map };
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

/** 着るものに合わせて外す所。head は首から上の全部、hair は髪だけ */
export type Bare = 'head' | 'hair';
const bared = new WeakMap<THREE.BufferGeometry, Partial<Record<Bare, THREE.BufferGeometry>>>();
/** 頭か髪の面を省いた形 */
export function bareShape(geo: THREE.BufferGeometry, bare: Bare): THREE.BufferGeometry {
  const kept = bared.get(geo) ?? {};
  bared.set(geo, kept);
  if (kept[bare]) return kept[bare];
  const uv = geo.getAttribute('uv'),
    sk = geo.getAttribute('skinIndex'),
    wt = geo.getAttribute('skinWeight'),
    all = geo.index!.array,
    head = BONES.indexOf('head'),
    neck = BONES.indexOf('neck'),
    idx: number[] = [],
    gone = (i: number) => {
      const u = uv.getX(i),
        v = uv.getY(i);
      if (isHair(u, v)) return true;
      if (bare === 'hair') return false;
      let h = 0,
        n = 0;
      for (let k = 0; k < 4; k++) {
        const b = sk.getComponent(i, k);
        if (b === head) h += wt.getComponent(i, k);
        else if (b === neck) n += wt.getComponent(i, k);
      }
      // 首は肌だけを外す。えりは残す
      return h > 0.5 || (h + n > 0.5 && (isSkin(u, v) || (u < 0.25 && v > 0.4375 && v < 0.6875)));
    };
  for (let i = 0; i < all.length; i += 3)
    if (!(gone(all[i]) && gone(all[i + 1]) && gone(all[i + 2]))) idx.push(all[i], all[i + 1], all[i + 2]);
  const g = farShape(geo, all instanceof Uint32Array ? Uint32Array.from(idx) : Uint16Array.from(idx));
  Object.assign(g.userData, { ...geo.userData, shared: true });
  if (geo.getAttribute('aOut')) g.userData.line = lineShape(g);
  return (kept[bare] = g);
}
/** 顔の肌のだいたいの色（sRGB 0〜1） */
export function skinTone(map: THREE.Texture): V3 {
  const im = map.image as HTMLImageElement,
    W = im.width,
    [, g] = makeCanvas(8, 8);
  g.drawImage(im, W * 0.55, W * 0.17, W * 0.08, W * 0.06, 0, 0, 8, 8);
  return mean(g.getImageData(0, 0, 8, 8).data);
}
export const mean = (d: Uint8ClampedArray): V3 => {
  const sum: V3 = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] > 200) {
      n++;
      for (let j = 0; j < 3; j++) sum[j] += d[i + j] / 255;
    }
  return sum.map((v) => v / Math.max(1, n)) as V3;
};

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
