import * as THREE from 'three';
import LOW from '../people/crowd.json';
import { BONES, PARENT } from './motion';
import type { BoneDefs } from './rig';
import { HAIR } from '../config/look';
import { hasKit, kitIn, kitOf, takeKit } from '../save/kit';
import { stocked } from '../save/stock';
import { decode } from './photo';
import { root, type Raw } from './hair';
import { isHair, skullOf, strands, type Skull } from './strands';
import { makeCanvas } from './textures';
import { baseOf, isLook, isShort, needs, sew, sewing, type Sewn } from './closet';

/** 人物素材の読み込み。VRoid Studio のサンプルモデルから tools/people で作った形・表情・貼り絵を使う */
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
  /** スカートの裾の高さ（着せ替えのスカートだけ） */ hem: number;
  /** 裾の長い上着の人物か */ long: boolean;
  geo: THREE.BufferGeometry;
  bones: Record<string, V3>;
  mark: Mark;
  map: THREE.Texture;
}

/** スカートの人物。蹴りや転倒で足が上がっても困らないよう、下に黒いショートパンツを履かせる */
const SKIRTS = new Set(['mint', 'C', 'maejima']);
/** コートと長いカーディガンの人物。裾が揺れる（tools/people/cast.py） */
/** すそが体から離れて揺れる上着 */
export const JACKET = /^[fm]-(suit|three|double|blazer|tweed)$/;
const LONG = /-(coat|knit)$|^(kuroki|morishita|uncle|walk2|walk3|president|mido)$/;
const maps = new Map<string, THREE.Texture>(),
  people = new Map<string, Person>(),
  files = new Map<string, Uint8Array>(),
  waits = new Map<string, Promise<void>>();

/** 読み込んである人物の貼り絵の全部 */
export const peopleMaps = () => [...maps].filter(([n]) => !isLook(n)).map(([, t]) => t);
function half(im: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = im.width >> 1;
  c.height = im.height >> 1;
  c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
  return c;
}
async function paste(name: string, body: BlobPart) {
  const im = await decode(body);
  // 通りすがりの人は小さくしか映らない。貼り絵を縮めて、メモリを節約する
  const t = new THREE.Texture(/^walk/.test(name) ? half(im) : im);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  maps.set(name, t);
}

/** 着替えの素材は別のファイルに置き、選んだときに読み込む（public/people） */
export function loadLook(name: string): Promise<void> {
  if (hasLook(name)) return Promise.resolve();
  if (isLook(name)) return Promise.all(needs(name).map(loadLook)).then(() => {});
  let w = waits.get(name);
  if (!w) {
    w = (async () => {
      const [bin, pic] = await Promise.all(['bin', 'webp'].map((ext) => stocked(`people/${name}.${ext}`)));
      await paste(name, pic);
      files.set(name, new Uint8Array(bin));
    })();
    waits.set(name, w);
    w.catch(() => waits.delete(name));
  }
  return w;
}
export const hasLook = (name: string): boolean =>
  isLook(name) ? needs(name).every(hasLook) : (files.has(name) && maps.has(name)) || hasKit(`people/${name}.bin`);
/** 着せ替えた姿は1つずつ大きな貼り絵を持つので、新しい順に少しだけ残す */
const LOOKS = 2,
  worn: string[] = [];
/** 型にした一式の絵。1枚で約9MBになるので、いま着ている分と、直前の分だけを残す。また着るときは端末から読み直す */
const BASES = 3,
  used: string[] = [];
function shed(keep: string[]) {
  for (const n of keep) {
    const i = used.indexOf(n);
    if (i >= 0) used.splice(i, 1);
    used.push(n);
  }
  // はじめから読み込んである物と、街の人が着ている物は残す
  const spare = used.filter(
    (n) => !keep.includes(n) && !people.has(n) && !hasKit(`people/${n}.bin`) && !/-suit$/.test(n),
  );
  while (used.length > Math.max(BASES, keep.length) && spare.length) {
    const old = spare.shift()!,
      t = maps.get(old);
    used.splice(used.indexOf(old), 1);
    t?.dispose();
    if (t) (t.image as HTMLImageElement).src = '';
    maps.delete(old);
    files.delete(old);
    waits.delete(old);
  }
}
/** 描画装置が失われて戻ったとき。下絵は手放してあるので、着ている服を仕立て直す */
export function dropLooks() {
  while (worn.length) discard(worn.shift()!);
}
function discard(old: string) {
  const was = maps.get(old);
  was?.dispose();
  // 下絵の紙は大きさを0にして、片づけを待たずにメモリを返す（iPhoneは紙の合計に上限がある）
  if (was) (was.image as HTMLCanvasElement).width = 0;
  maps.delete(old);
  people.get(old)?.geo.dispose();
  people.delete(old);
  for (const f of forget) f(old);
}
/** 捨てるときに、ほかの覚え書きも一緒に消す（figure.ts） */
export const forget: ((name: string) => void)[] = [];
const clothOf = (n: string) => {
  const q = source(n);
  return { raw: q.raw, bones: q.bones, image: maps.get(n)!.image as HTMLImageElement };
};
/** いま着ている服。試着の用意で、これを捨てない */
let wearing = '';
export const nowWearing = (name: string) => void (wearing = name);
/** 仕立てるのに、1コマで使ってよい時間（ms）。コマの遅い端末では、待たせすぎないよう3割まで使う */
const SLICE = 6;
const frame = () =>
  new Promise<void>((ok) => (document.hidden ? setTimeout(ok, 0) : requestAnimationFrame(() => ok())));
/** 次に着る服を、描画の合間に少しずつ仕立てておく。別の服を選んだら（go が false）やめる */
export async function tailor(name: string, go: () => boolean): Promise<boolean> {
  if (people.has(name) || !isLook(name)) return go();
  const g = sewing(name, clothOf);
  let sewn: Sewn | null = null;
  while (!sewn) {
    await frame();
    if (!go()) return false;
    for (const t = performance.now(); performance.now() - t < SLICE;) {
      const r = g.next();
      if (!r.done) continue;
      sewn = r.value;
      break;
    }
  }
  await frame();
  if (!go()) return false;
  person(name, sewn);
  await frame();
  return go();
}
export const isSewn = (name: string) => people.has(name);
function compose(name: string, s: Sewn = sew(name, clothOf)): Source & { hem: number } {
  const t = new THREE.CanvasTexture(s.canvas),
    base = source(baseOf(name));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  maps.set(name, t);
  worn.push(name);
  while (worn.length > LOOKS) {
    const i = worn.findIndex((n) => n !== wearing && n !== name);
    if (i < 0) break;
    discard(worn.splice(i, 1)[0]);
  }
  // 描画装置へ送り終えたら、下絵はもう要らない。同じ絵を二重に持たない
  t.onUpdate = () => {
    skinTone(t);
    for (const q of Object.values(DYED)) shadeAt(t, q[0], q[1], q[2], q[3]);
    s.canvas.width = 0;
    t.onUpdate = null;
  };
  shed(needs(name));
  return { ...base, raw: s.raw, hem: s.hem };
}

/** 貼り絵を先に読み込む。遊び始めてから人物が白く見えるのを防ぐ */
export async function loadPeople() {
  await Promise.all(kitIn('people', '.webp').map((k) => paste(k.slice(7, -5), takeKit(k))));
}

function bytes(name: string): Uint8Array<ArrayBuffer> {
  const file = files.get(name);
  if (file) return file as Uint8Array<ArrayBuffer>;
  return kitOf(`people/${name}.bin`);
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
/** sewn は、先に仕立ててある服 */
export function person(name: string, sewn?: Sewn): Person {
  const old = people.get(name);
  if (old) {
    // 使った物を、いちばん新しい側へ移す。着ている服を先に捨てない
    const i = worn.indexOf(name);
    if (i >= 0) worn.push(...worn.splice(i, 1));
    return old;
  }
  const q: Source & { hem?: number } = isLook(name) ? compose(name, sewn) : source(name),
    base = baseOf(name),
    { skull: k, bones, mark } = q,
    bone = BONES.indexOf('head'),
    map = maps.get(name)!;
  let r: Raw = { ...q.raw, pos: q.raw.pos.slice() };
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
  if (SKIRTS.has(name)) {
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
  // 胸元の陰は、女性の型紙だけ
  if (name[0] === 'f') map.userData.chest = [bones.neck[1], 1];
  map.userData.skull = [k.c[0], k.eye, k.c[2], k.r[1]];
  map.userData.roots = tone(map.image as CanvasImageSource, (map.image as HTMLImageElement).width);
  const out = {
    skirt: SKIRTS.has(name) || !!q.hem,
    hem: q.hem ?? 0,
    long: !isShort(name) && (LONG.test(base) || JACKET.test(base)),
    geo,
    bones,
    mark,
    map,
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

const bared = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** 形を、そこから作った輪郭線用・首なしの形ごと片づける。1つでも残すと、着替えるたびにメモリが増える */
export function freeShape(geo?: THREE.BufferGeometry) {
  if (!geo) return;
  freeShape(bared.get(geo));
  bared.delete(geo);
  (geo.userData.line as THREE.BufferGeometry | undefined)?.dispose();
  geo.dispose();
}
/**
 * 布の落ち感を付ける。体に沿った型紙に、裾へ向かって広がるゆとりと、縦に落ちるしわ、裾と袖口のたまりを足す。
 * at は、立ち姿での関節の場所
 */
function drape(g: THREE.BufferGeometry, at: (name: string) => THREE.Vector3) {
  const pos = (g.getAttribute('position') as THREE.BufferAttribute).clone(),
    nor = (g.getAttribute('normal') as THREE.BufferAttribute).clone(),
    uv = g.getAttribute('uv'),
    sk = g.getAttribute('skinIndex'),
    wt = g.getAttribute('skinWeight'),
    idx = g.index!.array,
    id = (n: string) => BONES.indexOf(n),
    smooth = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1),
    // 布の継ぎ目で頂点が分かれていても、同じ場所の向きをそろえて求める
    first = pos.array.slice(),
    /** 頂点ごとの、同じ場所をまとめた番号 */ weld = (() => {
      const out = new Uint32Array(pos.count),
        seen = new Map<number, number>(),
        q = (v: number) => Math.round(v * 5e3) + 16384;
      for (let i = 0; i < pos.count; i++) {
        const key = (q(first[i * 3]) * 32768 + q(first[i * 3 + 1])) * 32768 + q(first[i * 3 + 2]);
        let k = seen.get(key);
        if (k === undefined) seen.set(key, (k = seen.size));
        out[i] = k;
      }
      return out;
    })(),
    facing = () => {
      const sum = new Float32Array(pos.count * 3),
        A = pos.array;
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3],
          [bx, by, bz] = [A[b] - A[a], A[b + 1] - A[a + 1], A[b + 2] - A[a + 2]],
          [cx, cy, cz] = [A[c] - A[a], A[c + 1] - A[a + 1], A[c + 2] - A[a + 2]];
        for (let k = 0; k < 3; k++) {
          const o = weld[idx[i + k]] * 3;
          sum[o] += by * cz - bz * cy;
          sum[o + 1] += bz * cx - bx * cz;
          sum[o + 2] += bx * cy - by * cx;
        }
      }
      return (i: number) => new THREE.Vector3().fromArray(sum, weld[i] * 3).normalize();
    },
    was = facing(),
    limb = (['L', 'R'] as const)
      .flatMap((s) => [
        { bones: [`leg${s}1`, `leg${s}2`], end: `foot${s}`, leg: true },
        { bones: [`arm${s}1`, `arm${s}2`], end: `hand${s}`, leg: false },
      ])
      .map((q) => ({ ...q, ids: q.bones.map(id), line: [...q.bones, q.end].map(at) })),
    trunk = ['hips', 'spine', 'torso', 'legL1', 'legR1'].map(id),
    waist = at('spine').y + 0.03,
    fall = waist - at('legL1').y + 0.14,
    P = new THREE.Vector3(),
    moved: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i),
      share = (list: number[]) => {
        let w = 0;
        for (let k = 0; k < 4; k++) if (list.includes(sk.getComponent(i, k))) w += wt.getComponent(i, k);
        return w;
      },
      // 上着と、その上に付けた襟やポケット（blouson.ts の布見本）は、同じだけ動かす
      top = (u < 0.4375 && v < 0.4375) || (v > 0.875 && u > 0.4688 && u < 0.9375),
      pants = u > 0.4375 && u < 0.75 && v > 0.328 && v < 0.5625;
    // 着せ替えのスカートは、作るときに形を整えてある
    if (
      isHair(u, v) ||
      isSkin(u, v) ||
      (u < 0.25 && v > 0.4375 && v < 0.6875) ||
      (g.userData.skirt && u > 0.4375 && u < 0.75 && v > 0.3125)
    )
      continue;
    P.fromBufferAttribute(pos, i);
    let dx = 0,
      dz = 0;
    for (const { ids, line, leg } of limb) {
      const w = share(ids);
      if (w < 0.05 || (leg && !pants)) continue;
      const [a, b, c] = line,
        low = P.y < b.y,
        [p, q] = low ? [b, c] : [a, b],
        k = THREE.MathUtils.clamp((p.y - P.y) / (p.y - q.y), 0, 1.15),
        t = (low ? 1 + k : k) / 2,
        x = P.x - THREE.MathUtils.lerp(p.x, q.x, k),
        z = P.z - THREE.MathUtils.lerp(p.z, q.z, k),
        r = Math.hypot(x, z) || 1e-4,
        turn = Math.atan2(x, z),
        // 足はひざから下がまっすぐ落ちて裾が広がり、そではひじから下にゆとりが出る
        wide = leg ? 0.01 + 0.12 * smooth(t * 1.05 - 0.15) : 0.01 + 0.06 * smooth(t * 1.3 - 0.2),
        fold =
          (leg ? 0.0042 : 0.003) * smooth(t * 1.2) * (Math.sin(turn * 4 + a.x * 40) + 0.5 * Math.sin(turn * 7 + t * 5)),
        // 裾と袖口には、余った布が横にたまる
        pool = (leg ? 0.0055 : 0.004) * smooth((t - 0.78) / 0.2) * Math.sin(P.y * (leg ? 150 : 190) + turn * 1.5),
        // 足の内側どうしは、ぶつからないように控える
        inner = leg && x * a.x < 0 ? 0.45 : 1,
        add = (r * wide * inner + fold + pool) * w;
      dx += (x / r) * add;
      dz += (z / r) * add;
    }
    if (top) {
      const w = share(trunk),
        t = THREE.MathUtils.clamp((waist - P.y) / fall, 0, 1.4);
      if (w > 0.05 && t > 0) {
        const r = Math.hypot(P.x, P.z) || 1e-4,
          turn = Math.atan2(P.x, P.z),
          add = (r * 0.03 * t + 0.0042 * t * (Math.sin(turn * 7 + 1) + 0.6 * Math.sin(turn * 11 + 2))) * w;
        dx += (P.x / r) * add;
        dz += (P.z / r) * add;
      }
    }
    if (!dx && !dz) continue;
    pos.setXYZ(i, P.x + dx, P.y, P.z + dz);
    moved.push(i);
  }
  const now = facing(),
    N = new THREE.Vector3();
  for (const i of moved) {
    N.fromBufferAttribute(nor, i)
      .add(now(i).sub(was(i)).multiplyScalar(1.4))
      .normalize();
    nor.setXYZ(i, N.x, N.y, N.z);
  }
  g.setAttribute('position', pos);
  g.setAttribute('normal', nor);
}

/** 首から上の面を省き、布の落ち感を付けた形。服の型紙として使う */
export function bareShape(geo: THREE.BufferGeometry, at: (name: string) => THREE.Vector3): THREE.BufferGeometry {
  const old = bared.get(geo);
  if (old) return old;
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
  drape(g, at);
  if (geo.getAttribute('aOut')) g.userData.line = lineShape(g);
  bared.set(geo, g);
  return g;
}
/** 顔の肌のだいたいの色（sRGB 0〜1） */
export function skinTone(map: THREE.Texture): V3 {
  return (map.userData.skin ??= sampleSkin(map));
}
function sampleSkin(map: THREE.Texture): V3 {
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

/** 色を替える布の、貼り絵の中の見本の場所 */
export const DYED = { coat: [0.05, 0.02, 0.34, 0.28], pants: [0.45, 0.35, 0.28, 0.19] } as const;
/** 貼り絵の一部の、だいたいの明るさ（色を替えるときの基準） */
export function shadeAt(map: THREE.Texture, x: number, y: number, w: number, h: number): number {
  const kept = (map.userData.shade ??= {}) as Record<string, number>,
    key = [x, y, w, h].join();
  return (kept[key] ??= sampleShade(map, x, y, w, h));
}
function sampleShade(map: THREE.Texture, x: number, y: number, w: number, h: number): number {
  const im = map.image as HTMLImageElement,
    [, g] = makeCanvas(12, 12);
  g.drawImage(im, im.width * x, im.height * y, im.width * w, im.height * h, 0, 0, 12, 12);
  const [r, gr, b] = mean(g.getImageData(0, 0, 12, 12).data);
  return luma(new THREE.Color().setRGB(r, gr, b, THREE.SRGBColorSpace));
}
export const luma = (c: THREE.Color) => Math.max(0.004, c.r * 0.3 + c.g * 0.59 + c.b * 0.11);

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
