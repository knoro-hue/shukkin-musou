import * as THREE from 'three';
import { characterMaterial } from './materials';
import LOW from '../people/crowd.json';
import { PARENT } from './motion';
import type { BoneDefs } from './rig';

/** 人物素材の読み込み。VRoid Studio のサンプルモデル（CC0）から tools/people で作った形・表情・貼り絵を使う */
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
  geo: THREE.BufferGeometry;
  bones: Record<string, V3>;
  mark: Mark;
  map: THREE.Texture;
}

const maps = new Map<string, THREE.Texture>(),
  people = new Map<string, Person>();

/** 貼り絵を先に読み込む。遊び始めてから人物が白く見えるのを防ぐ */
export async function loadPeople() {
  await Promise.all(
    Object.entries(PICS).map(async ([p, src]) => {
      const im = new Image();
      im.src = src;
      await im.decode();
      const t = new THREE.Texture(im);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      maps.set(id(p), t);
    }),
  );
}

export function person(name: string): Person {
  const old = people.get(name);
  if (old) return old;
  const src = BINS[`../people/${name}.bin`];
  if (!src) throw new Error(`人物の素材がありません: ${name}`);
  const s = atob(src.slice(src.indexOf(',') + 1)),
    u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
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
  // 顔の細かい部品には輪郭線を付けない。まばたきと口開きは差分で持つ
  const out3 = nor.slice(),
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
  geo.setIndex(new THREE.BufferAttribute(I.slice(), 1));
  geo.userData.far = L.slice();
  const out = { geo, bones: h.bones, mark: h.mark, map: maps.get(name)! };
  people.set(name, out);
  return out;
}

/** 頂点を共有し、遠くで使う粗い面だけを差し替えた形 */
export function farShape(geo: THREE.BufferGeometry, idx: Uint16Array) {
  const g = new THREE.BufferGeometry();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = geo.boundingSphere;
  g.userData.shared = true;
  return g;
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

export const personMaterial = (map: THREE.Texture) => characterMaterial(map);
