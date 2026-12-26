import * as THREE from 'three';
import data from '../city/akiba.bin?inline';
import { overlay, painted } from '../render/paint';
import { photoTexture } from '../render/photo';
import { splitByArea } from '../render/materials';
import { makeCanvas } from '../render/textures';
import { facade, HOLES } from './facade';
import { finTower, louver, mirrorGlass } from './landmarks';
import type { Rect } from '../config/hall';
import type { Point } from './collision';

/**
 * 国土交通省 Project PLATEAU の3D都市モデル（千代田区 2025年度）を加工した街の形。
 * tools/city/bake.mjs で作る。建物の配置・高さ・屋根と、車道・歩道の形は実物どおり
 */
export interface Front {
  x: number;
  z: number;
  ry: number;
  w: number;
  h: number;
  style: number;
  id: string;
}
interface Head {
  v: number;
  i: number;
  rv: number;
  ri: number;
  grid: { x0: number; z0: number; w: number; h: number; s: number };
  fronts: [number, number, number, number, number, number, string][];
  bytes: number[];
}
const raw = atob(data.slice(data.indexOf(',') + 1)),
  u8 = new Uint8Array(raw.length);
for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
const HN = new DataView(u8.buffer).getUint32(0, true),
  HEAD = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + HN))) as Head;
const up4 = (n: number) => (n + 3) & ~3,
  PART: ArrayBuffer[] = [];
{
  let o = up4(4 + HN);
  for (const n of HEAD.bytes) {
    PART.push(u8.buffer.slice(o, o + n));
    o += up4(n);
  }
}
export const FRONTS: Front[] = HEAD.fronts.map(([x, z, ry, w, h, style, id]) => ({ x, z, ry, w, h, style, id }));

/** 歩ける場所。壁までの距離を升目で持つ */
export class Ground {
  private d: Float32Array;
  private g: Head['grid'];
  /** rooms は建物の中の歩ける所、rails はその中の低い仕切り */
  constructor(
    rooms: readonly Rect[] = [],
    private rails: readonly Rect[] = [],
  ) {
    // 街の升目の西側に、建物の奥行きの分を継ぎ足す
    const G = HEAD.grid,
      add = 50,
      { h, s } = G,
      w = G.w + add;
    this.g = { x0: G.x0 - add * s, z0: G.z0, w, h, s };
    const b = new Uint8Array(PART[7]),
      d = (this.d = new Float32Array(w * h)),
      D = s,
      X = s * Math.SQRT2,
      edge = add + Math.round((-165 - G.x0) / s);
    for (let k = 0; k < h; k++)
      for (let j = edge; j < w; j++) {
        const i = k * G.w + j - add;
        d[k * w + j] = b[i >> 3] & (1 << (i & 7)) ? 99 : 0;
      }
    for (const [x0, x1, z0, z1] of rooms)
      for (let k = Math.round((z0 - G.z0) / s); k < Math.round((z1 - G.z0) / s); k++)
        for (let j = Math.round((x0 - this.g.x0) / s); j < Math.round((x1 - this.g.x0) / s); j++) d[k * w + j] = 99;
    const f = (i: number, j: number, k: number, c: number) => {
      if (j >= 0 && k >= 0 && j < w && k < h) d[i] = Math.min(d[i], d[k * w + j] + c);
    };
    for (let k = 0; k < h; k++)
      for (let j = 0; j < w; j++) {
        const i = k * w + j;
        f(i, j - 1, k, D);
        f(i, j, k - 1, D);
        f(i, j - 1, k - 1, X);
        f(i, j + 1, k - 1, X);
      }
    for (let k = h - 1; k >= 0; k--)
      for (let j = w - 1; j >= 0; j--) {
        const i = k * w + j;
        f(i, j + 1, k, D);
        f(i, j, k + 1, D);
        f(i, j + 1, k + 1, X);
        f(i, j - 1, k + 1, X);
      }
  }
  /** 壁までのおよその距離。壁の中は 0 */
  dist(x: number, z: number) {
    const { x0, z0, w, h, s } = this.g,
      u = (x - x0) / s - 0.5,
      v = (z - z0) / s - 0.5,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0;
    const a = u - i,
      b = v - j,
      k = j * w + i,
      d = this.d;
    return Math.max(0, (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + w] * (1 - a) + d[k + w + 1] * a) * b - s / 2);
  }
  /** 仕切りも含めた余裕。道案内が近道を指してよいかを見る */
  clear(x: number, z: number) {
    let m = this.dist(x, z);
    for (const [x0, x1, z0, z1] of this.rails)
      m = Math.min(m, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
    return m;
  }
  /** 壁から離す。壁に触れたら true */
  push(p: Point, r: number): boolean {
    let hit = false;
    for (let n = 0; n < 5; n++) {
      const d = this.dist(p.x, p.z);
      if (d >= r) break;
      hit = true;
      const e = 0.4,
        gx = this.dist(p.x + e, p.z) - this.dist(p.x - e, p.z),
        gz = this.dist(p.x, p.z + e) - this.dist(p.x, p.z - e),
        l = Math.hypot(gx, gz);
      if (l < 1e-4) break;
      p.x += (gx / l) * (r - d + 0.01);
      p.z += (gz / l) * (r - d + 0.01);
    }
    return hit;
  }
}

const TINT = [0xffffff, 0xfff0dc, 0xe8ecf4, 0xfbe4d4, 0xe6f0e4, 0xf6f2e2, 0xe2dce8].map((c) => new THREE.Color(c));
/** 外壁の模様。12m 四方・4階分を1枚とし、縦横に繰り返す */
function wallTextures(): THREE.DataArrayTexture {
  const S = 512,
    N = 14,
    out = new Uint8Array(S * S * 4 * N),
    [c, g] = makeCanvas(S, S),
    O = document.createElement('canvas');
  O.width = O.height = S;
  void c;
  const base: [string, 'tile' | 'band' | 'panel' | 'glass'][] = [
    ['#ecdcc0', 'tile'],
    ['#cfcbd4', 'band'],
    ['#f2e8d0', 'panel'],
    ['#9fb4c8', 'glass'],
    ['#d2ac8c', 'tile'],
    ['#cadce4', 'band'],
    ['#f4eee2', 'tile'],
    ['#93a0b4', 'panel'],
  ];
  const draw: ((g: CanvasRenderingContext2D) => void)[] = [
    ...base.map(
      ([b, s], i) =>
        (q: CanvasRenderingContext2D) =>
          facade(q, S, S, b, s, 4, i + 3),
    ),
    (q) => finTower(q, S, S, 8, 4, 3),
    (q) => {
      finTower(q, S, S, 8, 4, 12);
      q.fillStyle = 'rgba(120,170,200,.25)';
      q.fillRect(0, 0, S, S);
    },
    (q) => mirrorGlass(q, S, S, 8, 4),
    (q) => louver(q, S, S, '#5a6484', 10, S / 8),
    (q) => {
      q.fillStyle = '#cfc6b2';
      q.fillRect(0, 0, S, S);
      for (let i = 0; i < 8; i++) {
        q.fillStyle = 'rgba(110,96,96,.35)';
        q.fillRect((i * S) / 8, 0, 3, S);
      }
      for (let i = 0; i < 4; i++) {
        q.fillStyle = 'rgba(90,80,90,.35)';
        q.fillRect(0, (i * S) / 4, S, 5);
        q.fillStyle = 'rgba(255,250,235,.5)';
        q.fillRect(0, (i * S) / 4 + 5, S, 4);
        // 縦長の窓と、通気口を互い違いに
        for (let k = 0; k < 4; k++) {
          const x = (k * S) / 4 + 34,
            y = (i * S) / 4 + 30;
          if ((k + i) % 2) {
            q.fillStyle = k % 3 ? '#5f7c98' : '#3e566e';
            q.fillRect(x, y, 60, 74);
            q.fillStyle = 'rgba(255,255,255,.2)';
            q.fillRect(x, y, 60, 26);
            q.fillStyle = '#e6e2da';
            q.fillRect(x - 5, y + 76, 70, 7);
            HOLES.push([x, y, 28, 74], [x + 32, y, 28, 74]);
          } else {
            q.fillStyle = '#7c7884';
            q.fillRect(x + 6, y + 14, 48, 40);
            q.fillStyle = '#4c4a58';
            for (let n = 0; n < 5; n++) q.fillRect(x + 8, y + 17 + n * 8, 44, 4);
          }
        }
      }
    },
    (q) => {
      q.fillStyle = '#c4c0c0';
      q.fillRect(0, 0, S, S);
    },
  ];
  draw.forEach((f, i) => {
    g.save();
    HOLES.length = 0;
    f(g);
    overlay(g, S, S, 'wall', 0.55);
    g.restore();
    const d = g.getImageData(0, 0, S, S).data;
    // 窓の所は不透明度を 0 にして、奥まった面の印にする
    for (const [x, y, w, h] of HOLES)
      for (let v = Math.max(0, Math.round(y)); v < Math.min(S, y + h); v++)
        for (let u = Math.max(0, Math.round(x)); u < Math.min(S, x + w); u++) d[(v * S + u) * 4 + 3] = 0;
    for (let y = 0; y < S; y++) out.set(d.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), (i * S + y) * S * 4);
  });
  const t = new THREE.DataArrayTexture(out, S, S, N);
  t.format = THREE.RGBAFormat;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** 建物の下の部分を高さ y で切り落とす。1階から中へ入れるビルに使う */
export interface Lift {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
}
export function cityMeshes(cut: Lift): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group(),
    V = HEAD.v,
    P = new Int16Array(PART[0]),
    N = new Int8Array(PART[1]),
    S = new Uint8Array(PART[2]),
    pos = new Float32Array(V * 3),
    nor = new Float32Array(V * 3),
    uv = new Float32Array(V * 3),
    col = new Float32Array(V * 3);
  for (let i = 0; i < V; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = P[i * 5 + k] / 50;
      nor[i * 3 + k] = N[i * 3 + k] / 127;
    }
    uv[i * 3] = P[i * 5 + 3] / 256;
    uv[i * 3 + 1] = P[i * 5 + 4] / 256;
    uv[i * 3 + 2] = S[i * 2];
    const c = TINT[S[i * 2 + 1]],
      m = S[i * 2] >= 8 && S[i * 2] < 12 ? 1 : 0;
    for (const [k, v] of [c.r, c.g, c.b].entries()) col[i * 3 + k] = m ? 1 : v;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aWall', new THREE.BufferAttribute(uv, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(PART[3]), 1));
  const inside = (i: number) =>
    pos[i * 3] > cut.x0 && pos[i * 3] < cut.x1 && pos[i * 3 + 2] > cut.z0 && pos[i * 3 + 2] < cut.z1;
  for (let i = 0; i < V; i++)
    if (inside(i) && pos[i * 3 + 1] < cut.y) {
      uv[i * 3 + 1] += (cut.y - pos[i * 3 + 1]) / 16;
      pos[i * 3 + 1] = cut.y;
    }
  const tex = wallTextures(),
    mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.userData.key = 'city';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWall = { value: tex };
    s.vertexShader =
      'attribute vec3 aWall; varying vec3 vWall;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;');
    s.fragmentShader =
      'precision highp sampler2DArray; uniform sampler2DArray uWall; varying vec3 vWall;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `{ float layer = floor(vWall.z + .5); vec2 gx = dFdx(vWall.xy), gy = dFdy(vWall.xy), w0 = vWall.xy; vec4 c = textureGrad(uWall, vec3(w0, layer), gx, gy);
        // 窓を壁から 0.34m 奥まらせる。視線を奥へ進め、途中で壁に当たれば窓の側面、奥まで届けばガラス
        vec3 wn = normalize(vWn), ray = normalize(vWp - cameraPosition); if (dot(wn, ray) > 0.) wn = -wn; float away = length(vWp - cameraPosition), into = -dot(ray, wn);
        if (abs(wn.y) < .5 && away < 70.) { vec3 tn = normalize(cross(vec3(0., 1., 0.), wn)); float sg = dot(dFdx(vWp), tn) * gx.x + dot(dFdy(vWp), tn) * gy.x < 0. ? -1. : 1., k = smoothstep(70., 45., away);
          vec2 step1 = vec2(dot(ray, tn) * sg, ray.y) / max(into, .22) * .34 / 16. * k / 5.;
          if (c.a < .5) { float side = 0.; vec2 w1 = w0; for (int i = 0; i < 5; i++) { w1 += step1; if (textureGrad(uWall, vec3(w1, layer), gx, gy).a > .5) { side = 1.; break; } }
            vec4 e = textureGrad(uWall, vec3(w1, layer), gx, gy);
            if (side > .5) { c.rgb = e.rgb * mix(.5, .8, step(abs(step1.x), abs(step1.y)) * step(0., -step1.y)); }
            else { c.rgb = e.rgb; vec3 sd = vec3(.32, .88, .27); float facing = dot(sd, wn); vec2 up = vec2(dot(sd, tn) * sg, sd.y) / max(facing, .3) * .34 / 16. * k * .55; if (facing < .02 || textureGrad(uWall, vec3(w1 + up, layer), gx, gy).a > .5) c.rgb *= vec3(.5, .54, .7); } }
          else { // 壁の、窓のふちに入る明るい角と、庇の下の影
            float below = textureGrad(uWall, vec3(w0 + vec2(0., .0045), layer), gx, gy).a, above = textureGrad(uWall, vec3(w0 - vec2(0., .0045), layer), gx, gy).a; c.rgb *= 1. + k * ((1. - below) * .22 - (1. - above) * .2); } }
        diffuseColor.rgb *= c.rgb; }`,
      );
  };
  painted(mat, 0.7, { glass: true });
  for (const g of splitByArea(geo, 60)) {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    m.renderOrder = 1;
    group.add(m);
  }

  // 地面：車道は舗装、歩道は石畳
  const RP = new Int16Array(PART[4]),
    RK = new Uint8Array(PART[5]),
    RI = new Uint32Array(PART[6]);
  const flat = (use: (k: number) => boolean, y: number, k: number, kind: 'asphalt' | 'slabs', color: number) => {
    const p: number[] = [],
      t: number[] = [],
      id: number[] = [],
      map = new Map<number, number>();
    for (let i = 0; i < RI.length; i += 3)
      if (use(RK[RI[i]]))
        for (let j = 0; j < 3; j++) {
          const v = RI[i + j];
          let n = map.get(v);
          if (n === undefined) {
            n = p.length / 3;
            map.set(v, n);
            const x = RP[v * 2] / 50,
              z = RP[v * 2 + 1] / 50;
            p.push(x, y, z);
            t.push(x / k, z / k);
          }
          id.push(n);
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    g.setIndex(id);
    const m = new THREE.Mesh(
      g,
      painted(new THREE.MeshLambertMaterial({ map: photoTexture(kind), color, side: THREE.DoubleSide }), 0.9, {
        relief: kind,
      }),
    );
    m.receiveShadow = true;
    m.renderOrder = 3;
    group.add(m);
  };
  flat((k) => k === 0 || k === 2, 0.012, 3, 'asphalt', 0xffffff);
  flat((k) => k === 1 || k === 3, 0.03, 2.6, 'slabs', 0xf4ecdf);
  return { group, dispose: () => tex.dispose() };
}
