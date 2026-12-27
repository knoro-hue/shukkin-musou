import * as THREE from 'three';
import { ARENA_R, ARENAS, type ArenaId, type ArenaLook } from '../config/arenas';
import { BACKDROP } from '../config/look';
import { GeoBag } from '../render/geo';
import { toonMaterial } from '../render/materials';
import { photoTexture } from '../render/photo';
import { overlay } from '../render/paint';
import { Atlas, fitText, makeCanvas, verticalText } from '../render/textures';
import { disposeGroup, Panels } from './panels';
import { CAST, caster, castUniforms } from '../render/shade';
import type { Scenery } from './scenery';

const PI = Math.PI,
  HAZE = '\n#include <colorspace_fragment>\n',
  NOISE =
    'float h(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }';
/** 床が照り返す光。強い一撃ほど明るく、すぐ消える */
const GLOWS = 4;
interface Glow {
  at: THREE.Vector4;
  color: THREE.Color;
}
/** 戦いの場の床。技の光で照らされる */
export interface Lit {
  glow(x: number, z: number, r: number, color: number, k: number): void;
}

/** 背景の色を整える。人物と技の光は、これを通らないので浮き立つ */
const RECEDE = `gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(.3, .59, .11))), gl_FragColor.rgb, ${BACKDROP.sat.toFixed(2)}) * ${BACKDROP.light.toFixed(2)};\n`;
function recede<M extends THREE.Material>(m: M): M {
  const before = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${RECEDE}`);
  };
  m.customProgramCacheKey = () => `${key}|recede`;
  return m;
}

function sky(L: ArenaLook) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(120, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uT: { value: 0 },
        uZ: { value: new THREE.Color(L.zenith) },
        uH: { value: new THREE.Color(L.horizon) },
        uS: { value: new THREE.Color(L.spark) },
      },
      vertexShader:
        'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // 床の映り込みにも使うので、地平から下は上の景色を裏返して見せる
      fragmentShader: `varying vec3 p; uniform float uT; uniform vec3 uZ, uH, uS; ${NOISE}
      void main(){ vec3 d = normalize(p); d.y = abs(d.y); float a = atan(d.x, d.z);
      float c = n(vec2(a * 2.6 + uT * .02, d.y * 7.)) * .6 + n(vec2(a * 7. - uT * .03, d.y * 17.)) * .4;
      vec3 col = mix(uZ, uH, pow(1. - d.y, 5.) * .95) + uH * smoothstep(.5, .95, c) * .45 * (1. - d.y);
      vec2 g = vec2(a * 60., d.y * 90.); float s = step(.988, h(floor(g))) * smoothstep(.5, .05, length(fract(g) - .5)) * (.5 + .5 * sin(uT * 2. + h(floor(g) + 3.) * 40.));
      col += uS * s * smoothstep(.12, .4, d.y) * 1.6; gl_FragColor = vec4(col, 1.);
      ${RECEDE}${HAZE}}`,
    }),
  );
  m.renderOrder = -8;
  m.frustumCulled = false;
  return m;
}

/** 濡れた床。下に置いた景色と人物の逆さの姿が透けて、映り込みに見える */
function floor(L: ArenaLook, decal: THREE.Texture, tile: THREE.Texture | null, glows: Glow[]) {
  const cast: Record<string, THREE.IUniform> = {};
  castUniforms(cast);
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(60, 48).rotateX(-PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uT: { value: 0 },
        uMap: { value: decal },
        uTile: { value: tile },
        uTiled: { value: tile ? 1 : 0 },
        uTint: { value: new THREE.Color(L.floor) },
        uPool: { value: new THREE.Color(L.pool) },
        uEdge: { value: new THREE.Color(L.edge) },
        uFog: { value: new THREE.Color(L.horizon).lerp(new THREE.Color(L.zenith), 0.45) },
        uWet: { value: L.wet },
        uGlow: { value: glows.map((g) => g.at) },
        uGlowC: { value: glows.map((g) => g.color) },
        ...cast,
      },
      vertexShader:
        'varying vec3 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 p; uniform float uT, uWet, uTiled; uniform sampler2D uMap, uTile; uniform vec3 uTint, uPool, uEdge, uFog; uniform vec4 uGlow[${GLOWS}]; uniform vec3 uGlowC[${GLOWS}]; ${NOISE} ${CAST}
      void main(){
        float r = length(p.xz), sun = castAt(p, vec3(0., 1., 0.)); vec3 base = uTint * mix(vec3(1.), texture2D(uTile, p.xz * .22).rgb * 1.9, uTiled);
        vec2 u = p.xz / 26. + .5; vec4 dec = texture2D(uMap, vec2(u.x, 1. - u.y)) * step(abs(u.x - .5), .5) * step(abs(u.y - .5), .5);
        base = mix(base, dec.rgb, dec.a);
        float puddle = smoothstep(.34, .66, n(p.xz * .42) * .65 + n(p.xz * 1.3 + 7.) * .35);
        vec3 col = base * (.12 + uPool * ((.95 * exp(-r * r / 95.) + .5 * exp(-r * r / 40.)) * mix(.16, 1., sun)));
        for (int i = 0; i < ${GLOWS}; i++) { vec2 q = p.xz - uGlow[i].xy; col += uGlowC[i] * uGlow[i].w * exp(-dot(q, q) / (uGlow[i].z * uGlow[i].z)) * (base * 1.6 + .1); }
        float edge = exp(-abs(r - ${(ARENA_R + 0.25).toFixed(2)}) * 7.), run = .55 + .45 * sin(atan(p.x, p.z) * 6. - uT * 2.4);
        col += uEdge * edge * run * 1.5 + uEdge * exp(-max(r - ${ARENA_R.toFixed(1)}, 0.) * .5) * step(${ARENA_R.toFixed(1)}, r) * .07;
        vec3 v = normalize(cameraPosition - p); float f = pow(1. - clamp(v.y, 0., 1.), 2.);
        float a = 1. - uWet * (.3 + .7 * puddle) * (.3 + .7 * f) * .85 * mix(.35, 1., sun), fog = smoothstep(16., 46., r);
        gl_FragColor = vec4(mix(col, uFog, fog), mix(a, 1., fog));
        ${RECEDE}${HAZE}}`,
    }),
  );
  m.renderOrder = -5;
  m.frustumCulled = false;
  return m;
}

/** 光の粒。頂点側で動かすので、毎フレームの計算はいらない */
function motes(L: ArenaLook) {
  const N = 170,
    g = new THREE.BufferGeometry(),
    a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 1.5 + Math.sqrt(Math.random()) * 15,
      q = Math.random() * PI * 2;
    a.set([Math.sin(q) * r, Math.random() * 7, Math.cos(q) * r], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(L.mote) }, uD: { value: L.drift } },
      vertexShader: `varying float k; uniform float uT, uD; void main(){ vec3 q = position; float s = fract(q.x * 7.13 + q.z * 3.7); q.y = mod(q.y + uT * uD * (.25 + s * .5), 7.); q.x += sin(uT * .7 + s * 20.) * .5; k = (.35 + .65 * abs(sin(uT * (1. + s) + s * 30.))) * smoothstep(0., .8, q.y) * smoothstep(7., 5.5, q.y); vec4 m = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp((26. + s * 34.) / -m.z, 1.5, 11.); }`,
      fragmentShader: `varying float k; uniform vec3 uC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uC * k * smoothstep(.5, .0, d) * 1.5, 1.); ${HAZE}}`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}

type G = CanvasRenderingContext2D;
/** 明かりのともった窓が並ぶ外壁。階ごとの帯、窓枠、室内の明かり、1階の店先まで描く */
const facade = (wall: string, seed: number, warm: number) => (g: G, w: number, h: number) => {
  const R = (i: number) => {
      const s = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453;
      return s - Math.floor(s);
    },
    fall = (c: [number, string][], y0: number, y1: number) => {
      const f = g.createLinearGradient(0, y0, 0, y1);
      for (const [k, q] of c) f.addColorStop(k, q);
      return f;
    };
  g.fillStyle = wall;
  g.fillRect(0, 0, w, h);
  overlay(g, w, h, 'wall', 0.7, 150);
  const nx = 4 + (seed % 2),
    ny = 12,
    fh = (h * 0.86) / ny,
    fw = w / nx;
  for (let y = 0; y < ny; y++) {
    g.fillStyle = 'rgba(160,180,240,.14)';
    g.fillRect(0, y * fh, w, 3);
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(0, y * fh + 3, w, 4);
    // 同じ階の明かりは、まとまってつく
    const busy = R(y * 31 + 5);
    for (let x = 0; x < nx; x++) {
      const q = R(y * nx + x),
        lit = q < busy * 0.75,
        x0 = x * fw + fw * 0.09,
        y0 = y * fh + fh * 0.28,
        ww = fw * 0.82,
        hh = fh * 0.56;
      if (lit) {
        const hot = R(y * 7 + 3) < warm;
        g.globalAlpha = 0.55 + R(q * 7) * 0.45;
        g.fillStyle = hot
          ? fall(
              [
                [0, '#fff0cc'],
                [0.35, '#ffcb80'],
                [1, '#8a5030'],
              ],
              y0,
              y0 + hh,
            )
          : fall(
              [
                [0, '#e8f6ff'],
                [0.35, '#94c4f0'],
                [1, '#33507e'],
              ],
              y0,
              y0 + hh,
            );
        g.fillRect(x0, y0, ww, hh);
        g.fillStyle = 'rgba(16,14,34,.5)';
        // 棚・人影・ブラインド
        if (q * 50 - Math.floor(q * 50) < 0.35) for (let j = 0; j < 4; j++) g.fillRect(x0, y0 + (hh * j) / 7, ww, 1.6);
        else {
          g.fillRect(x0 + ww * R(q * 13) * 0.7, y0 + hh * 0.5, ww * 0.24, hh * 0.5);
          g.fillRect(x0, y0 + hh * 0.8, ww, hh * 0.2);
        }
      } else {
        g.globalAlpha = 1;
        g.fillStyle = fall(
          [
            [0, 'rgba(120,140,220,.42)'],
            [1, 'rgba(24,26,56,.75)'],
          ],
          y0,
          y0 + hh,
        );
        g.fillRect(x0, y0, ww, hh);
      }
      g.globalAlpha = 1;
      g.fillStyle = '#0a0c1a';
      g.fillRect(x0 + ww / 2 - 1.2, y0, 2.4, hh);
      g.strokeStyle = '#0a0c1a';
      g.lineWidth = 2.4;
      g.strokeRect(x0, y0, ww, hh);
      g.fillStyle = 'rgba(170,185,240,.25)';
      g.fillRect(x0 - 2, y0 + hh + 1, ww + 4, 2);
    }
  }
  // 1階の店先
  const y0 = h * 0.87,
    col = ['#ffd9a0', '#bfe6ff', '#ffc0dc', '#fff0c0'][seed % 4];
  g.fillStyle = '#0b0a16';
  g.fillRect(0, y0, w, h - y0);
  g.fillStyle = fall(
    [
      [0, col],
      [1, 'rgba(120,70,60,.9)'],
    ],
    y0 + 8,
    h,
  );
  g.fillRect(w * 0.05, y0 + 9, w * 0.9, h - y0 - 10);
  // 棚に並ぶ品物と、店内の人影
  const top = y0 + 14,
    row = (h - top) / 4;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 26; i++) {
      const q = R(i + j * 40 + 60);
      g.fillStyle = ['#7a3b52', '#2f5a86', '#d9824a', '#3f7d6a', '#efe3c8', '#4a3a6e'][Math.floor(q * 6)];
      g.globalAlpha = 0.75;
      const ph = row * (0.35 + q * 0.35);
      g.fillRect(w * (0.065 + i * 0.0335), top + row * (j + 0.85) - ph, w * 0.026, ph);
    }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(50,26,34,.8)';
    g.fillRect(w * 0.05, top + row * (j + 0.85), w * 0.9, 2);
  }
  g.fillStyle = 'rgba(18,12,28,.85)';
  for (const k of [0.2 + R(3) * 0.1, 0.72 + R(4) * 0.12]) {
    g.beginPath();
    g.arc(w * k, y0 + (h - y0) * 0.36, w * 0.024, 0, 7);
    g.fill();
    g.beginPath();
    g.ellipse(w * k, h, w * 0.05, (h - y0) * 0.54, 0, Math.PI, 0);
    g.fill();
  }
  g.fillStyle = '#0b0a16';
  for (const k of [0.05, 0.35, 0.65, 0.94]) g.fillRect(w * k - 2, y0, 4, h - y0);
};
/** 光る看板。縦書きと横書き */
const neon =
  (text: string, color: string, tall: boolean, fill = false) =>
  (g: G, w: number, h: number) => {
    g.fillStyle = fill ? color : '#0a0816';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fill ? '#fff' : color;
    g.lineWidth = 7;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.shadowColor = color;
    g.shadowBlur = fill ? 0 : 20;
    g.fillStyle = fill ? '#fff' : color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < (fill ? 1 : 2); i++)
      if (tall) verticalText(g, text, w / 2, h * 0.07, h * 0.86, w * 0.62);
      else fitText(g, text, w / 2, h / 2 + 3, w * 0.84, h * 0.6);
  };

/** 組み立ての道具：塗りの物、光る板、薄い光 */
class Kit {
  readonly solid = new GeoBag(false, false);
  readonly lit = new Panels();
  readonly soft = new Panels();
  constructor(readonly atlas: Atlas) {}
  /** 中心を向いて円周に並べる */
  around(n: number, r: number, each: (x: number, z: number, ry: number, i: number) => void, from = 0) {
    for (let i = 0; i < n; i++) {
      const a = from + (i / n) * PI * 2;
      each(Math.sin(a) * r, Math.cos(a) * r, a + PI, i);
    }
  }
}
/** 天から差す光の筋 */
const shaft = (color: number) => (g: G, w: number, h: number) => {
  const f = g.createLinearGradient(0, 0, 0, h),
    c = new THREE.Color(color),
    q = (a: number) => `rgba(${[c.r, c.g, c.b].map((v) => Math.round(v ** 0.45 * 255)).join()},${a})`;
  f.addColorStop(0, q(0.55));
  f.addColorStop(1, q(0));
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = f;
  for (let i = 0; i < 12; i++) {
    g.globalAlpha = 0.14;
    const k = i / 24;
    g.beginPath();
    g.moveTo(w * (0.36 + k * 0.2), 0);
    g.lineTo(w * (0.64 - k * 0.2), 0);
    g.lineTo(w * (1 - k), h);
    g.lineTo(w * k, h);
    g.fill();
  }
  g.globalAlpha = 1;
};

type Draw = (g: G, s: number) => void;
/** 場ごとの飾りと床の模様 */
const DRESS: Record<ArenaId, { tile: 'asphalt' | 'slabs' | null; decal: Draw; build: (k: Kit, L: ArenaLook) => void }> =
  {
    street: {
      tile: 'asphalt',
      decal: (g, s) => {
        // 四方の横断歩道と、停止線
        g.fillStyle = 'rgba(214,222,240,.82)';
        for (let q = 0; q < 4; q++) {
          g.save();
          g.translate(s / 2, s / 2);
          g.rotate((q * PI) / 2);
          for (let i = -5; i <= 5; i++) g.fillRect(i * s * 0.058 - s * 0.016, s * 0.35, s * 0.032, s * 0.11);
          g.restore();
        }
        g.strokeStyle = 'rgba(255,206,90,.75)';
        g.lineWidth = s * 0.006;
        g.beginPath();
        g.arc(s / 2, s / 2, s * 0.2, 0, 7);
        g.stroke();
      },
      build: (k, L) => {
        const A = k.atlas,
          walls = [
            facade('#141a34', 1, 0.7),
            facade('#1c1530', 2, 0.35),
            facade('#10202e', 3, 0.5),
            facade('#22182a', 4, 0.8),
          ].map((d) => A.add(250, 480, d)),
          tall = [
            ['電子部品', '#48d8ff'],
            ['中古基板', '#ff5ab0'],
            ['真空管', '#ffb038'],
            ['定食', '#ff5a3c'],
            ['模型', '#8affa0'],
            ['喫茶', '#c890ff'],
            ['古書', '#ffe070'],
            ['遊技場', '#ff70d0'],
          ].map(([t, c], i) => A.add(96, 330, neon(t, c, true, i % 3 === 1))),
          wide = [
            ['深夜営業', '#ffd23c'],
            ['無線とラジオ', '#4ce0ff'],
            ['カレーの国', '#ff8a2c'],
            ['買取強化中', '#ff4a6c'],
          ].map(([t, c], i) => A.add(420, 110, neon(t, c, false, i % 2 === 0))),
          ray = A.add(120, 330, shaft(L.pool));
        k.around(16, 19, (x, z, ry, i) => {
          const h = 11 + ((i * 5) % 7) * 1.7,
            w = 7.2;
          k.lit.add(x, h / 2, z, w, h, walls[i % 4], ry, 0.95);
          k.solid.box(w, 0.35, 0.8, 0x2a3050, { p: [x, h, z], r: [0, ry, 0] });
          // 張り出した縦の看板と、店先の横の看板
          const s = Math.sin(ry),
            c = Math.cos(ry),
            side = i % 2 ? 2.5 : -2.5;
          k.lit.add(x + s * 0.5 + c * side, 5.6 + (i % 3), z + c * 0.5 - s * side, 1.25, 4.3, tall[i % 8], ry, 2.1);
          k.lit.add(
            x + s * 0.35 - c * side * 0.3,
            3.1,
            z + c * 0.35 + s * side * 0.3,
            4.4,
            1.15,
            wide[(i * 3) % 4],
            ry,
            1.7,
          );
        });
        k.around(13, 34, (x, z, ry, i) =>
          k.lit.add(x, 11 + (i % 4) * 2, z, 15, 24 + (i % 4) * 4, walls[(i + 1) % 4], ry, 0.5),
        );
        k.around(
          6,
          11.6,
          (x, z, ry) => {
            const s = Math.sin(ry),
              c = Math.cos(ry);
            k.solid
              .add(new THREE.CylinderGeometry(0.07, 0.11, 5.4, 8), 0x20283c, { p: [x, 2.7, z] })
              .box(0.16, 0.12, 1.5, 0x20283c, { p: [x + s * 0.7, 5.35, z + c * 0.7], r: [0, ry, 0] })
              .box(0.34, 0.07, 0.7, 0xfff6e0, { p: [x + s * 1.2, 5.26, z + c * 1.2], r: [0, ry, 0] });
            k.soft.add(x + s * 1.2, 2.7, z + c * 1.2, 3.4, 5.2, ray, ry, 0.8);
          },
          PI / 6,
        );
        // 渡した電線と、ちょうちん
        k.around(12, 13.4, (x, z, ry, i) =>
          k.solid.add(new THREE.SphereGeometry(0.26, 10, 8), i % 2 ? 0xff6a4a : 0xffd070, {
            p: [x, 6.4 + (i % 3) * 0.3, z],
            s: [1, 1.25, 1],
            r: [0, ry, 0],
          }),
        );
      },
    },
    office: {
      tile: 'slabs',
      decal: (g, s) => {
        g.strokeStyle = 'rgba(130,200,240,.35)';
        g.lineWidth = s * 0.003;
        for (let i = 0; i <= 13; i++) {
          g.beginPath();
          g.moveTo((i / 13) * s, 0);
          g.lineTo((i / 13) * s, s);
          g.moveTo(0, (i / 13) * s);
          g.lineTo(s, (i / 13) * s);
          g.stroke();
        }
      },
      build: (k, L) => {
        const A = k.atlas,
          city = A.add(500, 480, (g, w, h) => {
            // 大きな窓の外に広がる夜の街
            const f = g.createLinearGradient(0, 0, 0, h);
            f.addColorStop(0, '#071426');
            f.addColorStop(1, '#2a5c86');
            g.fillStyle = f;
            g.fillRect(0, 0, w, h);
            for (let i = 0; i < 26; i++) {
              const bw = 26 + ((i * 37) % 40),
                bh = h * (0.25 + ((i * 53) % 100) / 190),
                x = (i * 61) % w;
              g.fillStyle = i % 2 ? '#0c1c30' : '#122640';
              g.fillRect(x, h - bh, bw, bh);
              for (let j = 0; j < 22; j++) {
                g.fillStyle = j % 3 ? '#ffd890' : '#a8dcff';
                if ((i * 7 + j * 13) % 5 < 2)
                  g.fillRect(x + 4 + ((j * 9) % (bw - 8)), h - bh + 6 + ((j * 17) % (bh - 12)), 4, 5);
              }
            }
            g.fillStyle = '#0a121e';
            for (const x of [0, w / 2 - 6, w - 12]) g.fillRect(x, 0, 12, h);
            g.fillRect(0, h * 0.3, w, 8);
          }),
          panel = A.add(120, 60, (g, w, h) => {
            g.fillStyle = '#dff2ff';
            g.fillRect(0, 0, w, h);
          }),
          screen = A.add(160, 100, (g, w, h) => {
            g.fillStyle = '#0c3c62';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#8fe0ff';
            for (let i = 0; i < 6; i++) g.fillRect(12, 12 + i * 14, 40 + ((i * 47) % 90), 6);
          }),
          ray = A.add(120, 330, shaft(L.pool));
        k.around(14, 16.5, (x, z, ry) => {
          k.lit.add(x, 4.2, z, 7.6, 8.4, city, ry, 1.15);
          k.solid.box(0.5, 8.6, 0.5, 0x223044, {
            p: [x + Math.cos(ry) * 3.7, 4.3, z - Math.sin(ry) * 3.7],
            r: [0, ry, 0],
          });
        });
        k.around(
          12,
          12.2,
          (x, z, ry, i) => {
            const s = Math.sin(ry),
              c = Math.cos(ry);
            k.solid
              .box(2.7, 0.08, 0.9, 0x8a9cb4, { p: [x, 0.74, z], r: [0, ry, 0] })
              .box(2.5, 0.66, 0.08, 0x33445c, { p: [x + s * 0.35, 0.36, z + c * 0.35], r: [0, ry, 0] })
              .box(2.7, 0.7, 0.06, 0x4c6078, { p: [x - s * 0.45, 1.1, z - c * 0.45], r: [0, ry, 0] });
            for (const d of [-0.65, 0.65]) {
              const a = x + c * d - s * 0.2,
                b = z - s * d - c * 0.2;
              k.solid.box(0.72, 0.46, 0.05, 0x141a24, { p: [a, 1.1, b], r: [0, ry, 0] });
              if ((i + (d > 0 ? 1 : 0)) % 3) k.lit.add(a + s * 0.04, 1.1, b + c * 0.04, 0.64, 0.38, screen, ry, 1.5);
            }
          },
          PI / 12,
        );
        k.around(10, 11, (x, z, ry) => {
          k.lit.quad(...tile(x, 6.6, z, 2.6, 0.5, ry), panel, 2.2);
          k.soft.add(x, 3.4, z, 3.6, 6.4, ray, ry, 0.45);
        });
      },
    },
    cafe: {
      tile: null,
      decal: (g, s) => {
        const n = 26;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            g.fillStyle = (x + y) % 2 ? 'rgba(255,214,230,.9)' : 'rgba(150,74,116,.9)';
            g.fillRect((x / n) * s, (y / n) * s, s / n + 1, s / n + 1);
          }
        g.translate(s / 2, s / 2);
        g.strokeStyle = '#fff0f6';
        g.lineWidth = s * 0.008;
        g.beginPath();
        g.arc(0, 0, s * 0.2, 0, 7);
        g.stroke();
        g.fillStyle = 'rgba(255,240,246,.9)';
        heart(g, 0, 0, s * 0.11);
      },
      build: (k, L) => {
        const A = k.atlas,
          drape = A.add(250, 400, (g, w, h) => {
            for (let i = 0; i < 10; i++) {
              const f = g.createLinearGradient((i / 10) * w, 0, ((i + 1) / 10) * w, 0);
              f.addColorStop(0, '#5a1c44');
              f.addColorStop(0.5, '#b04a80');
              f.addColorStop(1, '#5a1c44');
              g.fillStyle = f;
              g.fillRect((i / 10) * w, 0, w / 10 + 1, h);
            }
            g.fillStyle = '#ffe0ee';
            for (let i = 0; i < 9; i++) {
              g.beginPath();
              g.arc(((i + 0.5) / 9) * w, 0, w / 13, 0, 7);
              g.fill();
            }
            g.fillStyle = '#ffd070';
            g.fillRect(0, h - 14, w, 8);
          }),
          signs = [
            ['お給仕の時間です', '#ff7ac0'],
            ['おかえりなさいませ', '#ffd070'],
            ['本日の特製オムライス', '#8ae0ff'],
          ].map(([t, c]) => A.add(440, 110, neon(t, c, false))),
          love = A.add(120, 120, (g, w, h) => {
            g.shadowColor = '#ff4aa0';
            g.shadowBlur = 14;
            g.fillStyle = '#ff9ccc';
            heart(g, w / 2, h / 2, w * 0.36);
          }),
          ray = A.add(120, 330, shaft(L.pool));
        k.around(16, 15, (x, z, ry, i) => {
          k.lit.add(x, 3.6, z, 6.2, 7.2, drape, ry, 0.9);
          if (i % 3 === 0)
            k.lit.add(x + Math.sin(ry) * 0.3, 5.2, z + Math.cos(ry) * 0.3, 5, 1.25, signs[(i / 3) % 3], ry, 1.9);
        });
        k.around(20, 13.2, (x, z, ry, i) => {
          k.soft.add(x, 5.4 + Math.sin(i * 2.1) * 0.8, z, 0.9, 0.9, love, ry, 1.6);
          k.solid.add(new THREE.SphereGeometry(0.13, 8, 6), 0xfff0c0, {
            p: [x * 0.93, 6.6 + (i % 2) * 0.35, z * 0.93],
          });
        });
        k.around(
          10,
          11.6,
          (x, z, ry, i) => {
            k.solid
              .add(new THREE.CylinderGeometry(0.75, 0.75, 0.07, 20), 0xfff4f8, { p: [x, 0.78, z] })
              .add(new THREE.CylinderGeometry(0.86, 0.95, 0.5, 20, 1, true), 0xf0a8c8, { p: [x, 0.5, z] })
              .add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), 0x9a5a7c, { p: [x, 0.4, z] })
              .add(new THREE.CylinderGeometry(0.1, 0.07, 0.13, 10), 0xffffff, { p: [x + 0.25, 0.88, z] })
              .add(new THREE.SphereGeometry(0.2, 10, 6), 0xffc84a, { p: [x - 0.2, 0.84, z], s: [1, 0.45, 0.7] });
            for (const d of [-1.2, 1.2])
              k.solid.box(0.5, 0.95, 0.5, i % 2 ? 0xc86a98 : 0xe8dce4, {
                p: [x + Math.cos(ry) * d, 0.48, z - Math.sin(ry) * d],
                r: [0, ry, 0],
              });
          },
          PI / 10,
        );
        k.around(5, 10.6, (x, z, ry) => k.soft.add(x, 3.4, z, 3.8, 6.8, ray, ry, 0.55), 0.4);
      },
    },
    top: {
      tile: null,
      decal: (g, s) => {
        g.translate(s / 2, s / 2);
        g.fillStyle = '#6a1c20';
        g.beginPath();
        g.arc(0, 0, s * 0.37, 0, 7);
        g.fill();
        g.strokeStyle = '#e0a848';
        for (const [r, w] of [
          [0.37, 0.009],
          [0.35, 0.003],
          [0.2, 0.005],
        ]) {
          g.lineWidth = s * w;
          g.beginPath();
          g.arc(0, 0, s * r, 0, 7);
          g.stroke();
        }
        g.fillStyle = '#e0a848';
        for (let i = 0; i < 24; i++) {
          g.rotate(PI / 12);
          g.beginPath();
          g.moveTo(0, -s * 0.34);
          g.lineTo(s * 0.012, -s * (i % 2 ? 0.3 : 0.23));
          g.lineTo(-s * 0.012, -s * (i % 2 ? 0.3 : 0.23));
          g.fill();
        }
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        fitText(g, '承認', 0, 0, s * 0.3, s * 0.13);
      },
      build: (k, L) => {
        const A = k.atlas,
          wall = A.add(250, 480, (g, w, h) => {
            g.fillStyle = '#2c0d12';
            g.fillRect(0, 0, w, h);
            g.strokeStyle = '#8a5c28';
            g.lineWidth = 6;
            g.strokeRect(18, 18, w - 36, h * 0.6);
            g.strokeRect(18, h * 0.68, w - 36, h * 0.28);
            g.fillStyle = 'rgba(255,170,80,.2)';
            g.fillRect(30, 30, w - 60, h * 0.57);
          }),
          flags = ['承認', '服従', '残業', '忠誠'].map((t) =>
            A.add(120, 380, (g, w, h) => {
              g.fillStyle = '#a02024';
              g.beginPath();
              g.moveTo(0, 0);
              g.lineTo(w, 0);
              g.lineTo(w, h * 0.92);
              g.lineTo(w / 2, h);
              g.lineTo(0, h * 0.92);
              g.fill();
              g.strokeStyle = '#ffc860';
              g.lineWidth = 5;
              g.strokeRect(8, 6, w - 16, h * 0.86);
              g.fillStyle = '#ffd880';
              g.textAlign = 'center';
              g.textBaseline = 'middle';
              verticalText(g, t, w / 2, h * 0.14, h * 0.6, w * 0.66);
            }),
          ),
          ray = A.add(120, 330, shaft(L.pool));
        k.around(16, 17, (x, z, ry, i) => {
          k.lit.add(x, 6, z, 6.9, 12, wall, ry, 1);
          if (i % 2)
            k.lit.add(x + Math.sin(ry) * 0.3, 6, z + Math.cos(ry) * 0.3, 1.9, 6, flags[(i >> 1) % 4], ry, 1.25);
        });
        k.around(
          12,
          12.4,
          (x, z) => {
            k.solid
              .add(new THREE.CylinderGeometry(0.42, 0.5, 9, 14), 0x7c3a34, { p: [x, 4.5, z] })
              .add(new THREE.CylinderGeometry(0.66, 0.72, 0.5, 14), 0xd8a040, { p: [x, 0.25, z] })
              .add(new THREE.CylinderGeometry(0.7, 0.5, 0.6, 14), 0xd8a040, { p: [x, 8.6, z] });
          },
          PI / 12,
        );
        k.around(12, 10.9, (x, z) => {
          k.solid
            .add(new THREE.CylinderGeometry(0.05, 0.08, 1.4, 8), 0xc89040, { p: [x, 0.7, z] })
            .add(new THREE.CylinderGeometry(0.26, 0.12, 0.22, 10), 0xe0b050, { p: [x, 1.45, z] })
            .add(new THREE.SphereGeometry(0.17, 8, 8), 0xfff0b0, { p: [x, 1.66, z], s: [1, 1.7, 1] });
        });
        k.around(6, 11.4, (x, z, ry) => k.soft.add(x, 4.2, z, 4, 8.4, ray, ry, 0.6));
      },
    },
    void: {
      tile: null,
      decal: (g, s) => {
        g.translate(s / 2, s / 2);
        g.strokeStyle = g.fillStyle = 'rgba(200,170,255,.85)';
        for (const r of [0.36, 0.34, 0.16]) {
          g.lineWidth = s * 0.004;
          g.beginPath();
          g.arc(0, 0, s * r, 0, 7);
          g.stroke();
        }
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `${s * 0.09}px serif`;
        for (let i = 0; i < 8; i++) {
          g.fillText('♠♥♦♣'[i % 4], 0, -s * 0.25);
          g.rotate(PI / 4);
        }
        g.font = `900 ${s * 0.2}px serif`;
        g.fillText('J', 0, s * 0.01);
      },
      build: (k, L) => {
        const A = k.atlas,
          faces = ['♠', '♥', '♦', '♣'].map((t, i) =>
            A.add(170, 250, (g, w, h) => {
              g.fillStyle = '#1c1240';
              g.fillRect(0, 0, w, h);
              g.strokeStyle = '#c8a8ff';
              g.lineWidth = 6;
              g.strokeRect(9, 9, w - 18, h - 18);
              g.fillStyle = i % 3 ? '#ff6aa8' : '#d8c8ff';
              g.textAlign = 'center';
              g.textBaseline = 'middle';
              g.font = `${w * 0.7}px serif`;
              g.fillText(t, w / 2, h * 0.52);
              g.font = `${w * 0.2}px serif`;
              g.fillText(t, w * 0.18, h * 0.13);
            }),
          ),
          ray = A.add(120, 330, shaft(L.pool));
        for (let q = 0; q < 3; q++)
          k.around(
            10 + q * 4,
            14 + q * 7,
            (x, z, ry, i) =>
              k.lit.add(
                x,
                3 + q * 4 + Math.sin(i * 2.7) * 1.6,
                z,
                2.6 + q,
                3.8 + q * 1.4,
                faces[(i + q) % 4],
                ry,
                1.5 - q * 0.35,
              ),
            q * 0.4,
          );
        k.around(8, 11.5, (x, z, ry) => {
          k.solid.add(new THREE.OctahedronGeometry(0.5), 0xc09cff, { p: [x, 1.5, z], s: [0.7, 2.4, 0.7] });
          k.soft.add(x, 4.4, z, 3, 8.8, ray, ry, 0.7);
        });
      },
    },
  };
/** 水平に置く板の4隅（下向き） */
function tile(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  ry: number,
): [number[], number[], number[], number[]] {
  const c = Math.cos(ry),
    s = Math.sin(ry),
    at = (a: number, b: number) => [x + c * a + s * b, y, z - s * a + c * b];
  return [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)];
}
function heart(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - r * 1.9, y - r * 0.35, x - r * 0.9, y - r * 1.4, x, y - r * 0.45);
  g.bezierCurveTo(x + r * 0.9, y - r * 1.4, x + r * 1.9, y - r * 0.35, x, y + r);
  g.fill();
}

/** 絵は作るのに時間がかかるので、場ごとに1度だけ描いて使い回す */
const ART = new Map<
  ArenaId,
  { atlas: THREE.Texture; decal: THREE.Texture; meshes: THREE.Mesh[]; cast: THREE.Mesh; blur: THREE.Material }
>();
function art(id: ArenaId) {
  const old = ART.get(id);
  if (old) return old;
  const d = DRESS[id],
    kit = new Kit(new Atlas(1024, 1536)),
    [cv, g] = makeCanvas(1024, 1024);
  d.decal(g, 1024);
  const decal = new THREE.CanvasTexture(cv);
  decal.colorSpace = THREE.SRGBColorSpace;
  decal.anisotropy = 8;
  d.build(kit, ARENAS[id].look);
  const atlas = kit.atlas.texture(),
    lit = kit.lit.mesh(atlas),
    soft = kit.soft.mesh(atlas, true),
    solid = new THREE.Mesh(kit.solid.build(), toonMaterial()),
    m = soft.material as THREE.MeshBasicMaterial;
  (lit.material as THREE.Material).side = THREE.DoubleSide;
  m.blending = THREE.AdditiveBlending;
  m.side = THREE.DoubleSide;
  m.fog = false;
  soft.renderOrder = 4;
  // 床に映る看板と窓は、濡れた路面らしくにじませる
  const blur = (lit.material as THREE.MeshBasicMaterial).clone();
  blur.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      'diffuseColor *= (texture2D(map, vMapUv, 3.6) + texture2D(map, vMapUv + vec2(0., .012), 3.) + texture2D(map, vMapUv - vec2(0., .012), 3.)) / 3.;',
    );
  };
  blur.customProgramCacheKey = () => 'wet-mirror';
  for (const q of [blur, lit.material, solid.material, m]) recede(q as THREE.Material);
  const a = { blur, atlas, decal, meshes: [lit, solid, soft], cast: caster(new THREE.Mesh(solid.geometry)) };
  ART.set(id, a);
  return a;
}

/** 戦いの場。景色は使い回し、床と粒だけを毎回作る */
export function arena(id: ArenaId): Scenery & { lit: Lit } {
  const L = ARENAS[id].look,
    d = DRESS[id],
    a = art(id),
    group = new THREE.Group(),
    under = new THREE.Group(),
    glows: Glow[] = Array.from({ length: GLOWS }, () => ({
      at: new THREE.Vector4(0, 0, 1, 0),
      color: new THREE.Color(),
    })),
    back = sky(L),
    base = floor(L, a.decal, d.tile && photoTexture(d.tile), glows),
    dust = motes(L),
    own = new THREE.Group();
  let next = 0;
  // 逆さの景色を床の下に置き、床を透かして見せる
  under.add(new THREE.Mesh(a.meshes[0].geometry, a.blur), new THREE.Mesh(a.meshes[1].geometry, a.meshes[1].material));
  under.scale.y = -1;
  own.add(back, base, dust);
  group.add(own, under, ...a.meshes, a.cast);
  for (const m of under.children) m.frustumCulled = false;
  return {
    group,
    boxes: [],
    lit: {
      glow(x, z, r, color, k) {
        const g = glows[(next = (next + 1) % GLOWS)];
        g.at.set(x, z, r, k);
        g.color.set(color);
      },
    },
    update(t, dt) {
      for (const g of glows) g.at.w *= Math.exp(-4.2 * dt);
      for (const m of [back, base, dust]) (m.material as THREE.ShaderMaterial).uniforms.uT.value = t;
    },
    dispose() {
      // 使い回す景色は残す
      group.remove(under, ...a.meshes, a.cast);
      disposeGroup(own);
    },
  };
}
