import * as THREE from 'three';
import { CELFX, onTwos } from '../config/celfx';
import { ELEMENTS, type Element } from '../config/look';
import { rand } from '../core/math';
import { SPARE, SPARE_GLSL } from './glare';
import { HEAT, LICK } from './heat';
import type { CharModel } from './rig';
import { makeCanvas } from './textures';

/** 光る演出の部品：火花と炎・斬撃・閃光・衝撃の球・光の柱・稲妻・陣・地割れ・竜巻・残像。すべて使い回す */
const N = 900,
  A = CELFX.alpha,
  f2 = (n: number) => n.toFixed(3);
export const NOISE = `${SPARE_GLSL}float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return ns(p) * .55 + ns(p * 2.1) * .3 + ns(p * 4.3) * .15; }
// 境目を1画素の幅だけならした段差
float ed(float e, float x){ float w = fwidth(x) * .75 + 1e-4; return smoothstep(e - w, e + w, x); }
// 色の強い成分を1にそろえ、明るくしても色味が飛ばないようにする
vec3 hue(vec3 c){ return c / max(.001, max(c.r, max(c.g, c.b))); }
${HEAT}// 強さ x を、冷えた縁から白く光る芯まで塗る。a は切り抜きの形
vec4 ink(float x, float a, vec3 lo, vec3 hi){ float k = clamp(x * 1.05 + .08, 0., 1.); return vec4(heat(k, hue(mix(lo, hi, .12))) * a, a * mix(.5, .85, smoothstep(.05, .6, k))) * ${f2(A.body)}; }
// k が 0→1 で、模様のしきい値に沿って欠けていく
float gone(float n, float k){ return k <= 0. ? 1. : 1. - ed(n * .98 + .01, k); }
${LICK}`;
/** 重ね塗り。色×濃さを先に掛けておく */
export const BLEND = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquation: THREE.AddEquation,
} as const;
/** 影の層。下の絵に色を掛けて沈ませる */
export const UNDER = { ...BLEND, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor } as const;
export const END = '\ngl_FragColor *= spareAt(gl_FragCoord.xy / uFrame);\n#include <colorspace_fragment>\n';
type Kind =
  | 'slash'
  | 'flare'
  | 'dome'
  | 'pillar'
  | 'bolt'
  | 'circle'
  | 'crack'
  | 'twister'
  | 'beam'
  | 'streak'
  | 'halo'
  | 'under'
  /** 2点を結ぶ線。弾道・拳の軌跡・重力の線・鎖 */
  | 'trace'
  /** 線画の多角形。盾・結晶板・小さな術式 */
  | 'sign'
  /** 線画の球体 */
  | 'cage';
const BILL =
  'vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));';
const SH: Record<
  Kind,
  { vs: string; fs: string; n: number; geo: () => THREE.BufferGeometry; order?: number; front?: boolean }
> = {
  // uP: x=半角 y=内側の半径
  slash: {
    n: 22,
    geo: () => new THREE.PlaneGeometry(2, 1, 40, 1),
    vs: 'float a = position.x * uP.x, w = pow(max(0., 1. - position.x * position.x), .6), r = mix(1. - (1. - uP.y) * w, 1., position.y + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, 0., cos(a) * r, 1.);',
    fs: `float x = v.x, head = uK * 3.4, n = fbm(vec2(x * 2.2 + uS, v.y * 11.)), wisp = fbm(vec2(x * 3.4 + uS * 2. - uK * 2., v.y * 26.)), y = v.y + (n - .5) * .5 * (1. - v.y);
      // 刃の側ほど熱く、内側は、弧に沿った筋になって薄れる
      float tail = smoothstep(head - 1.7 + n * .5, head - .5, x), p = pow(clamp(y, 0., 1.), 1.7) * mix(.5, 1.25, smoothstep(.3, .75, wisp)) * mix(.45, 1., tail), a = ed(x, head) * smoothstep(.06, .34, p) * tail * gone(ns(vec2(x * 13. + uS, v.y * 5.)), smoothstep(.55, 1., uK) * .98); gl_FragColor = ink(p * 1.05 + smoothstep(.9, 1., v.y) * .3 - uK * .22, a, uA, uB);`,
  },
  flare: {
    n: 14,
    front: true,
    geo: () => new THREE.PlaneGeometry(2, 2),
    order: 6,
    vs: BILL + 'gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float r = length(p), g = atan(p.y, p.x), o = 1. - uK, rays = pow(ns(vec2(cos(g), sin(g)) * 7. + uS), 3.) * exp(-r * 3.4);
      float cross_ = exp(-abs(p.y) * mix(46., 90., uK)) * exp(-abs(p.x) * 2.4) + exp(-abs(p.x) * mix(46., 90., uK)) * exp(-abs(p.y) * 3.6) * .6, l = (exp(-r * r * mix(34., 16., uK)) * 1.35 + exp(-r * 5.5) * .5 + rays * 1.5 + cross_ * .8) * o * (1. - smoothstep(.72, 1., r));
      gl_FragColor = vec4(heat(clamp(l, 0., 1.), hue(uA)) * min(l, 1.1), clamp(l, 0., 1.) * .3);`,
  },
  // 相手を貫く細い光の線。uP.x=傾き
  streak: {
    n: 18,
    front: true,
    order: 6,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs:
      BILL +
      'float q = uP.x; mat2 r = mat2(cos(q), sin(q), -sin(q), cos(q)); gl_Position = projectionMatrix * (c + vec4(r * (position.xy * s), 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float head = smoothstep(0., .22, uK) * 2.4 - 1.2, w = max(.002, (1. - uK) * (1. - p.x * p.x) * .5), d = min(abs(p.y) / w, 5.), l = (exp(-d * d * 2.6) + exp(-d * 1.5) * .4) * step(p.x, head) * (1. - smoothstep(.8, 1., abs(p.y))) * (1. - uK * uK); gl_FragColor = vec4(heat(clamp(l * 1.05, 0., 1.), hue(uA)) * l, l * .5);`,
  },
  // 強敵の背後で渦を巻く赤い弧
  halo: {
    n: 1,
    order: 3,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs: BILL + 'gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x), n = fbm(vec2(a * 2.5 - uT * 1.6, r * 5. - uT)); float arc = smoothstep(-.1, .9, sin(a - uT * 2.1)) * exp(-pow((r - .68 - n * .16) * 11., 2.)) * 1.5 + smoothstep(.1, .9, sin(a * 2. + uT * 1.3)) * exp(-pow((r - .5 - n * .22) * 15., 2.)) * .7; float l = arc * (.35 + n); vec3 c = hue(uA); gl_FragColor = vec4(mix(c * .5, c, ed(.5, l)), 1.) * ed(.2, l) * step(r, 1.) * .8;`,
  },
  dome: {
    n: 6,
    geo: () => new THREE.SphereGeometry(1, 28, 16),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = 1. - abs(dot(normalize(vN), normalize(vE))), w = fbm(vec2(v.x * 12. + uS, v.y * 8. - uK * 2.)), n = fbm(vec2(v.x * 20. + w * 3. + uS, v.y * 13. + w * 2. - uK * 4.)), wisp = pow(1. - abs(n * 2. - 1.), 5.);
      // 縁に圧縮された空気の壁、内側に、ちぎれていく炎の筋
      float rim = pow(f, mix(2.4, 5., uK)), x = rim * 1.05 + wisp * (.35 + f * .5) * (1. - uK) , a = clamp(rim * 1.1 + wisp * .7 * (1. - uK * .6), 0., 1.) * gone(ns(vec2(v.x * 26. + uS, v.y * 14.) + w), smoothstep(.4, 1., uK) * .98) * (1. - uK * .5); gl_FragColor = ink(x, a, uA, uB) * .72;`,
  },
  // uP.x=上へ流れる速さ
  pillar: {
    n: 8,
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).translate(0, 0.5, 0),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = abs(dot(normalize(vN), normalize(vE))), t = uT * uP.x, w = fbm(vec2(v.x * 9. + uS, v.y * 2.2 - t * .8)), n = fbm(vec2(v.x * 15. + w * 2.6, v.y * 3.4 - t * 1.5 + w)), x = (n - .5) * 2.1 + (1. - v.y) * .72 - smoothstep(.4, 1., uK) * 1.1 - (1. - smoothstep(0., .1, uK)) * .8;
      float a = smoothstep(0., .22, x) * smoothstep(.02, .5, f) * smoothstep(0., .04, v.y + .02); gl_FragColor = ink(x * .92, a, uA, uB) * .84;`,
  },
  // uP.x=長さ。渦を巻きながら先へ流れる光線
  beam: {
    n: 4,
    order: 6,
    geo: () => new THREE.CylinderGeometry(1, 0.55, 1, 30, 24, true).translate(0, 0.5, 0),
    vs: 'vec3 q = position; q.xz *= 1. + .1 * sin(q.y * 34. - uT * 46.) ; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = abs(dot(normalize(vN), normalize(vE))), y = v.y * uP.x, w = fbm(vec2(v.x * 8. + y * .6 - uT * 2.4, y * .5 - uT * 9.)), n = fbm(vec2(v.x * 12. + w * 2.4 + y * .9 - uT * 4., y * .8 - uT * 17. + w)), x = f * f * 1.02 + (n - .5) * .85;
      float out_ = smoothstep(.75, 1., uK), a = ed(v.y, uK * 9.) * smoothstep(.02, .3, x - out_ * 1.1) * (1. - smoothstep(.9, 1., v.y + (n - .5) * .16)); gl_FragColor = ink(x * 1.12 - out_ * .5, a, uA, uB);`,
  },
  bolt: {
    n: 14,
    front: true,
    geo: () => new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0),
    vs: 'vec3 o = modelMatrix[3].xyz, d = normalize(cameraPosition - o); vec3 r = normalize(vec3(d.z, 0., -d.x)); vec3 w = o + r * position.x * length(modelMatrix[0].xyz) + vec3(uP.x * position.y, position.y * length(modelMatrix[1].xyz), 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);',
    fs: `float s = floor(uK * 9.) * 7.3 + uS, y = v.y * 6., x = v.x * 2. - 1.; float o = (fbm(vec2(y, s)) - .5) * 1.3 * smoothstep(0., .12, v.y) + (ns(vec2(y * 4., s * 2.)) - .5) * .28 + (ns(vec2(y * 13., s * 3.)) - .5) * .09, side = x - o * .3 - (ns(vec2(y * 2., s + 9.)) - .5) * 1.1 - (ns(vec2(y * 9., s)) - .5) * .12;
      // 白く細い芯と、まわりの空気が光る帯。途中で消える
      float d = abs(x - o), e = abs(side), fork = step(.3, v.y) * (1. - smoothstep(.4, .95, v.y)) * step(.35, h1(vec2(s, floor(y * .7)))), blink = mix(1., .35, step(.55, fract(uK * 4.5))) * (1. - uK * uK);
      float l = (exp(-min(d * d * 2600., 40.)) * 1.5 + exp(-d * 30.) * .4 + (exp(-min(e * e * 5200., 40.)) * .9 + exp(-e * 40.) * .22) * fork) * blink * (1. - smoothstep(.8, 1., abs(x))); gl_FragColor = vec4(heat(clamp(l, 0., 1.), hue(uA)) * min(l * 1.3, 1.6), clamp(l, 0., 1.) * .35);`,
  },
  circle: {
    n: 9,
    order: 2,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `float r = length(v * 2. - 1.), g = smoothstep(0., .35, uK) * 1.1, m = texture2D(uM, v).r, line = ed(.42, m) * step(r, g) + ed(abs(r - g + .1), .018) * step(uK, .4); line *= step(r, 1.) * gone(ns(v * 34. + uS), smoothstep(.72, 1., uK)); float floor_ = step(r, min(g, 1.)) * (1. - smoothstep(.8, 1., uK)) * .2; gl_FragColor = vec4(mix(hue(uA), vec3(1.), .4) * line * 1.35, max(line * .8, floor_));`,
  },
  crack: {
    n: 6,
    order: 1,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `float r = length(v * 2. - 1.); vec2 m = texture2D(uM, v).rg; float open = step(r, uK * 9.), left = gone(ns(v * 30. + uS), smoothstep(.65, 1., uK) + smoothstep(.75, 1., r)), hot = (1. - smoothstep(.12, .5, uK)); float seam = ed(.35, m.r) * open * left, pulse = .75 + .5 * ns(v * 18. + uK * 6. + uS), glow = smoothstep(mix(.05, .8, uK * 2.), mix(.75, 1.1, uK * 2.), m.g) * open * hot * pulse; vec3 c = heat(clamp(m.r * .62 * hot + glow * .5, 0., 1.), hue(uA)) * hot; gl_FragColor = vec4(c * max(glow, seam * hot), max(seam * .85, glow * .45));`,
  },
  twister: {
    n: 3,
    geo: () => {
      const g = new THREE.CylinderGeometry(1, 0.25, 1, 30, 14, true).translate(0, 0.5, 0);
      return g;
    },
    vs: 'vec3 q = position; q.x += sin(uT * 5. + q.y * 5.) * .16 * q.y; q.z += cos(uT * 4.2 + q.y * 5.) * .16 * q.y; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float t = uT, w = fbm(vec2(v.x * 6. + t * 3.4 + v.y * 4., v.y * 4. - t * 1.6)), n = fbm(vec2(v.x * 11. + w * 2.4 + t * 5.6 + v.y * 6., v.y * 8. - t * 2.4 + w)), e = 1. - abs(dot(normalize(vN), normalize(vE))), x = (n - .5) * 2. + e * .3 + .34 - smoothstep(.72, 1., uK) - (1. - smoothstep(0., .12, uK)) - smoothstep(.72, 1., v.y) * .8;
      gl_FragColor = ink(x * .85, smoothstep(0., .25, x), uA, uB) * .8;`,
  },
  // 向きは mesh の +y。uP.x=太さの半分（m） uP.y=鎖の輪の数（0 で線）
  trace: {
    n: 20,
    front: true,
    order: 6,
    geo: () => new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0),
    vs: 'vec3 o = modelMatrix[3].xyz, d = modelMatrix[1].xyz, w = o + d * position.y; gl_Position = projectionMatrix * viewMatrix * vec4(w + normalize(cross(d, cameraPosition - w)) * position.x * uP.x, 1.);',
    fs: `float x = abs(v.x * 2. - 1.), n = uP.y, a, y = v.y; if (n > .5) { float f = fract(y * n), odd = mod(floor(y * n), 2.), q = length(vec2(x * mix(1., 2.6, odd), (f - .5) * 1.7)); a = ed(.42, q) * ed(q, .8) * step(y, uK * 5.) * gone(ns(vec2(v.x * 4., y * n * 2.) + uS), smoothstep(.75, 1., uK)); }
      else { float w = (1. - uK * uK) * min(1., y * 9. + .25) * mix(1., .55, y); float d = min(x / max(w * .6, .01), 5.), l = (exp(-d * d * 2.2) + exp(-d * 1.4) * .35) * step(y, uK * 7.) * (1. - smoothstep(.8, 1., x)) * step(.001, w); gl_FragColor = vec4(heat(clamp(l * 1.05, 0., 1.), hue(uA)) * l, l * .5); } if (n > .5) gl_FragColor = ink(.5, a, uA, uB);`,
  },
  // uP.x=角の数
  sign: {
    n: 10,
    front: true,
    order: 6,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `vec2 p = v * 2. - 1.; float g = atan(p.x, p.y), s = 6.28318 / uP.x, d = cos(floor(.5 + g / s) * s - g) * length(p), R = cos(s * .5) * .96, k = min(1., uK * 7.), rib = abs(sin(g * uP.x * .5)) * length(p);
      float line = max(ed(abs(d - R * k), .035), ed(abs(d - R * .62 * k), .016)); line = max(line, ed(rib, .014) * step(d, R * k) * step(R * .3, d)); line = max(line, ed(abs(d - R * .3 * k), .02)); float keep = gone(ns(p * 7. + uS), smoothstep(.65, 1., uK)); line *= keep; gl_FragColor = vec4(mix(hue(uA), vec3(1.), .6) * line + hue(uA) * .12 * step(d, R * k) * keep, max(line, step(d, R * k) * .26 * keep));`,
  },
  cage: {
    n: 2,
    geo: () => new THREE.SphereGeometry(1, 32, 18),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `vec2 q = abs(fract(vec2(v.x * 14. + uT * .5, v.y * 9.)) - .5); float rim = 1. - abs(dot(normalize(vN), normalize(vE))), keep = gone(ns(vec2(v.x * 24., v.y * 12.) + uS), smoothstep(.8, 1., uK)), line = max(ed(.462, q.x), ed(.455, q.y)); line = max(line, ed(.86, rim)) * keep; gl_FragColor = vec4(mix(hue(uA), vec3(1.), .5) * line + hue(uA) * .05 * keep, max(line * .95, .3 * keep));`,
  },
  // 光の後ろに敷く影。ぎざぎざの形で、下の絵に掛け算する。uP.x=1 で床に寝かせる
  under: {
    n: 5,
    order: 1,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs:
      BILL +
      'gl_Position = projectionMatrix * (uP.x > .5 ? modelViewMatrix * vec4(position.x, 0., -position.y, 1.) : c + vec4(position.xy * s, 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float r = length(p), g = atan(p.y, p.x), R = .62 + .38 * ns(vec2(cos(g), sin(g)) * 4.5 + uS), a = ed(r, R * smoothstep(0., .2, uK)) * gone(ns(p * 6. + uS), smoothstep(.4, 1., uK)); gl_FragColor = vec4(mix(vec3(1.), hue(uA) * .22 + .3, a * ${f2(CELFX.under)}), 1.);`,
  },
};
interface Fx {
  mesh: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
  t: number;
  max: number;
  grow: [number, number];
  base: THREE.Vector3;
  spin: number;
  /** 速い弧や線は、細かい拍子で動かす */ sweep: boolean;
}
interface Drop {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  max: number;
  a: THREE.Vector3;
  b: THREE.Vector3;
  el: Element;
  land: () => void;
}
export interface P3 {
  x: number;
  y: number;
  z: number;
}
const AIM = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
/** 残像の数 */
const GHOSTS = 5;
export type DropShape = 'spear' | 'needle' | 'meteor';

export class Blaze {
  readonly group = new THREE.Group();
  /** 必殺技の間だけ、空と周りを暗くして光を見せる（0〜1） */
  dim = 0;
  private dimTo = 0;
  private sky: THREE.Mesh;
  private skyU: Record<string, THREE.IUniform>;
  private pools = {} as Record<Kind, Fx[]>;
  private time = 0;
  // 粒
  private pos = new Float32Array(N * 3);
  private vel = new Float32Array(N * 3);
  private col = new Float32Array(N * 4);
  private dat = new Float32Array(N * 4);
  private life = new Float32Array(N);
  private span = new Float32Array(N).fill(1);
  private grav = new Float32Array(N);
  private drag = new Float32Array(N);
  private geo = new THREE.InstancedBufferGeometry();
  private cur = 0;
  private c = new THREE.Color();
  private drops: Drop[] = [];
  private shapes: Record<DropShape, THREE.BufferGeometry>;
  private ghosts: { mesh: THREE.SkinnedMesh; mat: THREE.ShaderMaterial; t: number; max: number }[] = [];
  private ghostI = 0;

  constructor() {
    const q = new THREE.PlaneGeometry(1, 1),
      g = this.geo;
    g.index = q.index;
    g.attributes.position = q.attributes.position;
    g.attributes.uv = q.attributes.uv;
    for (const [n, a, k] of [
      ['iPos', this.pos, 3],
      ['iVel', this.vel, 3],
      ['iCol', this.col, 4],
      ['iDat', this.dat, 4],
    ] as const)
      g.setAttribute(n, new THREE.InstancedBufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const pm = new THREE.ShaderMaterial({
      ...BLEND,
      uniforms: { ...SPARE },
      vertexShader: `attribute vec3 iPos, iVel; attribute vec4 iCol, iDat; varying vec2 v; varying vec4 vC, vD; varying float vF, vY;
      void main(){ v = uv; vC = iCol; vD = iDat; vec4 m = modelViewMatrix * vec4(iPos, 1.); vec2 p = position.xy; vF = iDat.z > .5 && iDat.z < 1.5 ? step(1.05, max(iCol.r, max(iCol.g, iCol.b))) : 0.;
        if (iDat.z < .5) { vec3 d = (modelViewMatrix * vec4(iVel, 0.)).xyz; float s = length(d.xy) + .001; vec2 a = d.xy / s, b = vec2(-a.y, a.x); m.xy += a * p.x * (iDat.x * 1.5 + s * .055) + b * p.y * iDat.x; }
        else if (vF > .5) { vec2 d = (modelViewMatrix * vec4(iVel + vec3(0., 1.4, 0.), 0.)).xy; float s = length(d) + .001; d /= s; float w = iDat.x * (.75 + .85 * sqrt(iDat.y)); m.xy += d * p.y * w * (1.25 + min(s, 7.) * .11) + vec2(d.y, -d.x) * p.x * w; }
        else { float a = iDat.w * 6.28 + iDat.y * (iDat.z > 1.5 ? 9. : .9), sq = iDat.z > 1.5 ? .25 + abs(cos(iDat.w * 40. + iDat.y * 11.)) : 1.; m.xy += mat2(cos(a), -sin(a), sin(a), cos(a)) * (p * vec2(sq, 1.)) * iDat.x * (iDat.z > 1.5 ? 1. : .8 + iDat.y * 1.7); }
        vY = dot(viewMatrix[1].xyz, m.xyz) + cameraPosition.y; gl_Position = projectionMatrix * m; }`,
      // かけら・火花・火・煙
      fragmentShader: `varying vec2 v; varying vec4 vC, vD; varying float vF, vY; ${NOISE} void main(){ vec2 p = v * 2. - 1.; float k = vD.y, top = max(vC.r, max(vC.g, vC.b)); vec3 h = hue(vC.rgb);
        if (vD.z > 1.5) { float e = p.y + .75, f = min(e, 1.3 - abs(p.x) * 2.6 - e * .75), a = ed(0., f) * (1. - smoothstep(.8, 1., k)); if (a < .01) discard; gl_FragColor = vec4(vC.rgb / max(1., top) * mix(.4, 1.25, smoothstep(-.3, .3, p.x - p.y * .3 + sin(vD.w * 40. + k * 22.) * .4)) * a, a); }
        else if (vD.z < .5) { float w = max(.002, (1. - p.x * p.x) * (1. - k * k)), d = min(abs(p.y) / w, 5.), l = (exp(-d * d * 3.) + exp(-d * 2.) * .3) * (1. - smoothstep(.75, 1., abs(p.y))); if (l < .01) discard; gl_FragColor = vec4(heat(clamp(1.02 - k * .7 - d * .22, 0., 1.), h) * l * 1.1, l * .55); }
        else if (vF > .5) { vec2 q = lick(p, k * .6, k, vD.w, clamp(vD.x * 1.7, 1., 2.8)); float a = q.x * smoothstep(0., .07, k) * smoothstep(0., .4, vY) * (1. - smoothstep(.82, 1., k)); if (a < .004) discard; gl_FragColor = vec4(heat(q.y, h) * a * .8, a * .62); }
        else { vec2 q = p * 1.15 + vD.w * 37.; float w = fbm(q + k * .3), n = fbm(q * 1.5 + vec2(w * 1.7, -k * .6)), up = fbm(q * 1.5 + vec2(w * 1.7 - .2, .28 - k * .6)), d = (1. - length(p)) * 1.35 + (n - .55) * 1.4, a = smoothstep(0., .55, d) * smoothstep(0., .12, k) * smoothstep(0., .3, vY) * (1. - smoothstep(.35, 1., k)) * mix(.42, ${f2(A.smoke)}, vC.a); if (a < .004) discard; gl_FragColor = vec4(vC.rgb * mix(.55, 1.3, smoothstep(-.12, .16, n - up)) * a, a); }${END}}`,
    });
    const parts = new THREE.Mesh(g, pm);
    parts.frustumCulled = false;
    parts.renderOrder = 5;
    this.group.add(parts);
    const tex = { circle: seal(), crack: cracks() } as Partial<Record<Kind, THREE.Texture>>;
    for (const [k, d] of Object.entries(SH) as [Kind, (typeof SH)[Kind]][]) {
      const geo = d.geo(),
        vary = 'varying vec2 v; varying vec3 vN, vE; uniform vec2 uP; uniform float uK, uT, uS;\n',
        mat = new THREE.ShaderMaterial({
          ...(k === 'under' ? UNDER : BLEND),
          depthTest: !d.front,
          vertexShader: `${vary}void main(){ v = uv; ${d.vs} }`,
          fragmentShader: `${vary}uniform vec3 uA, uB; uniform sampler2D uM;\n${NOISE}\nvoid main(){ ${d.fs}${k === 'under' ? '' : END}}`,
          uniforms: {
            ...SPARE,
            uK: { value: 0 },
            uT: { value: 0 },
            uS: { value: 0 },
            uP: { value: new THREE.Vector2(1, 0.4) },
            uA: { value: new THREE.Color() },
            uB: { value: new THREE.Color() },
            uM: { value: tex[k] ?? null },
          },
        });
      this.pools[k] = Array.from({ length: d.n }, () => {
        const m = mat.clone();
        m.uniforms.uM.value = tex[k] ?? null;
        const mesh = new THREE.Mesh(geo, m);
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = d.order ?? 4;
        this.group.add(mesh);
        return {
          mesh,
          u: m.uniforms,
          t: 0,
          max: 1,
          grow: [1, 1],
          base: new THREE.Vector3(1, 1, 1),
          spin: 0,
          sweep: k === 'slash' || k === 'streak' || k === 'trace',
        };
      });
    }
    this.shapes = {
      spear: new THREE.OctahedronGeometry(0.16, 0).scale(1, 9, 1),
      needle: new THREE.BoxGeometry(0.07, 1.5, 0.07),
      meteor: new THREE.IcosahedronGeometry(0.42, 1),
    };
    for (let i = 0; i < 30; i++) {
      const mat = new THREE.MeshBasicMaterial(),
        mesh = new THREE.Mesh(this.shapes.spear, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.drops.push({
        mesh,
        mat,
        t: 0,
        max: 0,
        a: new THREE.Vector3(),
        b: new THREE.Vector3(),
        el: ELEMENTS.fists,
        land: () => {},
      });
    }
    // 必殺中の空。流れる光の筋
    const sm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: { ...SPARE, uK: { value: 0 }, uT: { value: 0 }, uA: { value: new THREE.Color() } },
      vertexShader:
        'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 p; uniform float uK, uT; uniform vec3 uA; ${NOISE} void main(){ vec3 d = normalize(p); float a = atan(d.x, d.z) * 3.; float n = fbm(vec2(a * 2. + d.y * 3., d.y * 4. - uT * 1.4)), s = pow(ns(vec2(a * 14., d.y * 1.5 - uT * 5.)), 9.); vec3 c = mix(vec3(.012, .01, .035), uA * .32, smoothstep(.35, .85, n) * smoothstep(-.1, .7, 1. - d.y)) + uA * s * 1.6; gl_FragColor = vec4(c, uK);${END}}`,
    });
    this.skyU = sm.uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), sm);
    this.sky.visible = false;
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -5;
    this.group.add(this.sky);
  }

  // --- 粒 ---
  /** kind 0=筋 1=炎や煙。solid は 0 で光、1 で煙 */
  /** 粒の量（0〜1）。画質の段に合わせて減らす */ spray = 1;
  puff(
    x: number,
    y: number,
    z: number,
    v: [number, number, number],
    life: number,
    size: number,
    color: number,
    power = 1.6,
    kind: 0 | 1 | 2 = 0,
    solid = 0,
    g = 0,
    drag = 1.5,
  ) {
    if (this.spray < 1 && Math.random() > this.spray) return;
    const i = this.cur,
      a = i * 3,
      b = i * 4;
    this.cur = (i + 1) % N;
    this.pos.set([x, y, z], a);
    this.vel.set(v, a);
    this.c.set(color).multiplyScalar(power);
    this.col.set([this.c.r, this.c.g, this.c.b, solid], b);
    this.dat.set([size, 0, kind, Math.random()], b);
    this.life[i] = this.span[i] = life;
    this.grav[i] = g;
    this.drag[i] = drag;
  }
  /** 四方へ飛ぶ火花 */
  sparks(x: number, y: number, z: number, n: number, el: Element, speed = 9, up = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.4, 1.2) * up,
        s = speed * rand(0.35, 1.15);
      this.puff(
        x,
        y,
        z,
        [Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s],
        rand(0.2, 0.55),
        rand(0.035, 0.09),
        i % 3 ? el.a : el.b,
        i % 3 ? 3.4 : 2.6,
        0,
        0,
        9,
        2.4,
      );
    }
  }
  /** 砕けて飛ぶ光の破片 */
  shards(x: number, y: number, z: number, n: number, el: Element, speed = 6) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.3, 1.1),
        s = speed * rand(0.3, 1.1);
      this.puff(
        x,
        y,
        z,
        [Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s],
        rand(0.35, 0.85),
        rand(0.07, 0.24),
        i % 3 ? el.a : el.b,
        i % 3 ? 1.9 : 1.5,
        2,
        0.35,
        5,
        2.6,
      );
    }
  }
  /** 炎・水しぶき・風・土煙 */
  smoke(x: number, y: number, z: number, n: number, el: Element, r = 0.5, size = 0.9, rise = 1.6) {
    const dust = el.kind === 'earth',
      soft = el.kind === 'wind' || el.kind === 'water';
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        s = rand(0.5, 2.4) * (0.6 + r);
      this.puff(
        x + Math.cos(a) * r * rand(0, 1),
        y + rand(-0.2, 0.4),
        z + Math.sin(a) * r * rand(0, 1),
        [Math.cos(a) * s, rand(0.3, 1) * rise, Math.sin(a) * s],
        rand(0.35, 0.8),
        size * rand(0.7, 1.3),
        dust && i % 2 ? 0xa08c70 : el.a,
        dust && i % 2 ? 0.5 : soft ? 0.6 : 1.5,
        1,
        dust && i % 2 ? 0.7 : 0.45,
        0,
        2.2,
      );
      // 燃えた後に残る、黒っぽい煙
      if (!dust && !soft && i % 4 === 0)
        this.puff(
          x + Math.cos(a) * r * 0.6,
          y + rand(0.1, 0.6),
          z + Math.sin(a) * r * 0.6,
          [Math.cos(a) * s * 0.6, rand(0.7, 1.4) * rise, Math.sin(a) * s * 0.6],
          rand(0.8, 1.4),
          size * rand(0.8, 1.3),
          0x4a4442,
          0.55,
          1,
          0.5,
          -0.5,
          2,
        );
    }
  }
  /** 足元から立ち上る気 */
  aura(x: number, y: number, z: number, el: Element, r = 0.6, n = 2) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283);
      this.puff(
        x + Math.cos(a) * r,
        y + rand(0, 0.8),
        z + Math.sin(a) * r,
        [0, rand(2, 5.5), 0],
        rand(0.3, 0.6),
        rand(0.03, 0.07),
        Math.random() < 0.4 ? el.b : el.a,
        3,
      );
    }
  }

  // --- 大きな形 ---
  private take(
    k: Kind,
    x: number,
    y: number,
    z: number,
    el: Element,
    t: number,
    w: number,
    h: number,
    d: number,
    grow: [number, number] = [1, 1],
  ): Fx {
    const L = this.pools[k],
      f = L.find((q) => q.t <= 0) ?? L.reduce((a, b) => (a.t < b.t ? a : b));
    f.t = f.max = t;
    f.grow = grow;
    f.spin = 0;
    f.base.set(w, h, d);
    f.mesh.position.set(x, y, z);
    f.mesh.rotation.set(0, 0, 0);
    f.mesh.scale.copy(f.base).multiplyScalar(grow[0]);
    f.mesh.visible = true;
    f.u.uK.value = 0;
    f.u.uS.value = Math.random() * 50;
    f.u.uA.value.set(el.a);
    f.u.uB.value.set(el.b);
    f.u.uP.value.set(1, 0.4);
    return f;
  }
  /** 斬撃の光。half は半角、tilt は傾き（0 で水平、1.57 で縦） */
  slash(
    x: number,
    y: number,
    z: number,
    dir: number,
    r: number,
    half: number,
    tilt: number,
    el: Element,
    t = 0.3,
    inner = 0.45,
  ) {
    const f = this.take('slash', x, y, z, el, t, r, r, r, [0.92, 1.12]);
    f.mesh.rotation.set(0, dir, tilt, 'YXZ');
    f.u.uP.value.set(Math.min(half, 3.1), inner);
    return f;
  }
  /** 光の後ろの影。flat は床に寝かせる */
  under(x: number, y: number, z: number, r: number, el: Element, t = 0.35, flat = false) {
    this.take('under', x, y, z, el, t, r, r, r, [0.8, 1.1]).u.uP.value.set(flat ? 1 : 0, 0);
  }
  flare(x: number, y: number, z: number, r: number, el: Element, t = 0.22) {
    this.take('flare', x, y, z, el, t, r, r, r, [0.75, 1.25]);
  }
  /** 画面上の傾き a で相手を貫く線 */
  streak(x: number, y: number, z: number, len: number, a: number, el: Element, t = 0.3, wide = 0.09) {
    this.take('streak', x, y, z, el, t, len, len * wide, 1, [0.9, 1.1]).u.uP.value.set(a, 0);
  }
  /** a から b まで、まっすぐ走る線。links を渡すと鎖になる */
  trace(a: P3, b: P3, el: Element, t = 0.3, wide = 0.03, links = 0) {
    const f = this.take('trace', a.x, a.y, a.z, el, t, 1, 1, 1);
    AIM.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = Math.max(0.01, AIM.length());
    f.base.set(1, len, 1);
    f.mesh.scale.copy(f.base);
    f.mesh.quaternion.setFromUnitVectors(UP, AIM.divideScalar(len));
    f.u.uP.value.set(wide, links);
  }
  /** 線画の多角形。n は角の数、dir は面の向き、tilt は面の中での傾き */
  sign(p: P3, r: number, n: number, dir: number, el: Element, t = 0.4, tilt = 0, grow: [number, number] = [1, 1]) {
    const f = this.take('sign', p.x, p.y, p.z, el, t, r, r, r, grow);
    f.mesh.rotation.set(0, dir, tilt, 'YXZ');
    f.u.uP.value.set(n, 0);
  }
  /** 線画の球体 */
  cage(p: P3, r: number, el: Element, t: number, grow: [number, number]) {
    this.take('cage', p.x, p.y, p.z, el, t, r, r, r, grow);
  }
  /** 宙に浮く術式の輪。lean は床からの傾き（0 で水平、1.57 で立てる） */
  wheel(p: P3, r: number, dir: number, lean: number, el: Element, t: number, spin: number, grow: [number, number]) {
    const f = this.take('circle', p.x, p.y, p.z, el, t, r, r, r, grow);
    f.mesh.rotation.set(lean, dir, 0, 'YXZ');
    f.spin = lean ? 0 : spin;
  }
  /** 強敵の背後に毎コマ置く */
  halo(x: number, y: number, z: number, r: number, el: Element) {
    const f = this.pools.halo[0];
    if (f.t <= 0) {
      this.take('halo', x, y, z, el, 0.15, r, r, r);
      f.u.uS.value = 0;
    }
    f.t = 0.15;
    f.mesh.position.set(x, y, z);
  }
  dome(x: number, y: number, z: number, r: number, el: Element, t = 0.45) {
    this.take('dome', x, y, z, el, t, r, r, r, [0.15, 1]);
  }
  pillar(x: number, z: number, r: number, h: number, el: Element, t = 0.9) {
    const f = this.take('pillar', x, 0, z, el, t, r, h, r, [0.7, 1.15]);
    f.u.uP.value.set(3.2, 0);
  }
  /** 主人公から前へ伸びる光線 */
  beam(x: number, y: number, z: number, dir: number, len: number, r: number, el: Element, t: number) {
    for (const k of [1, 0.5]) {
      const f = this.take('beam', x, y, z, el, t, r * k, len, r * k);
      f.mesh.rotation.set(Math.PI / 2, dir, 0, 'YXZ');
      f.u.uP.value.set(len, 0);
    }
  }
  bolt(x: number, z: number, h: number, el: Element, w = 1.6, t = 0.28) {
    const f = this.take('bolt', x, 0, z, el, t, w, h, 1);
    f.u.uP.value.set(rand(-1.5, 1.5), 0);
  }
  circle(x: number, y: number, z: number, r: number, el: Element, t = 1.4, spin = 1) {
    const f = this.take('circle', x, y + 0.05, z, el, t, r, r, r);
    f.spin = spin;
    return f;
  }
  crack(x: number, z: number, r: number, el: Element, t = 1.6) {
    const f = this.take('crack', x, 0.045, z, el, t, r, 1, r);
    f.mesh.rotation.y = rand(0, 6);
  }
  twister(x: number, z: number, r: number, h: number, el: Element, t: number) {
    this.take('twister', x, 0, z, el, t, r, h, r);
  }

  // --- 組み合わせ ---
  /** 当たりの手応え。小さな火花と細い線だけで、煙も爆発も出さない。技ごとの形は arts.ts が受け持つ */
  hit(x: number, y: number, z: number, heavy: boolean, el: Element, flare = heavy ? 1 : 0.5) {
    this.flare(x, y, z, flare, el, 0.1);
    this.sparks(x, y, z, heavy ? 18 : 6, el, heavy ? 11 : 7);
    if (!heavy && flare >= 0.5) this.streak(x, y, z, 1.6, rand(-0.9, 0.9), el, 0.16, 0.04);
  }
  /** 床を照らす役。戦いの場がつなぐ */ light: (x: number, z: number, r: number, color: number, k: number) => void =
    () => {};
  /** 地面に叩きつけたとき */
  slam(x: number, z: number, r: number, el: Element) {
    this.light(x, z, r * 1.8 + 1, el.a, 1.8);
    this.under(x, 0.03, z, r * 1.5, el, 0.9, true);
    this.crack(x, z, r * 1.05, el, 1.8);
    this.dome(x, 0.1, z, r, el, 0.45);
    this.pillar(x, z, r * 0.42, 2.2 + r, el, 0.6);
    this.smoke(x, 0.2, z, 12, el, r * 0.6, 1.1, 1.2);
    this.sparks(x, 0.3, z, 26, el, 9 + r * 1.5, 1.2);
    if (el.kind === 'bolt')
      for (let i = 0; i < 3; i++) this.bolt(x + rand(-r, r) * 0.6, z + rand(-r, r) * 0.6, 7, el, 1.6, 0.35);
  }
  /** 立てた輪。dir の向きへ面を向ける。seal は、中に陣の模様を入れる */
  ring(x: number, y: number, z: number, dir: number, r: number, el: Element, t = 0.35, seal = false) {
    if (seal) {
      const f = this.take('circle', x, y, z, el, t, r, r, r);
      f.mesh.rotation.set(Math.PI / 2, dir, 0, 'YXZ');
      return;
    }
    const f = this.take('slash', x, y, z, el, t, r, r, r, [0.6, 1.25]);
    f.mesh.rotation.set(Math.PI / 2, dir, 0, 'YXZ');
    f.u.uP.value.set(3.14, 0.8);
  }
  /** 周りから1点へ吸い込まれる光 */
  converge(x: number, y: number, z: number, n: number, r: number, el: Element) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28),
        e = rand(-0.9, 0.9),
        k = Math.sqrt(1 - e * e) * r,
        v = 3.4;
      this.puff(
        x + Math.cos(a) * k,
        y + e * r,
        z + Math.sin(a) * k,
        [-Math.cos(a) * k * v, -e * r * v, -Math.sin(a) * k * v],
        0.28,
        rand(0.03, 0.06),
        i % 3 ? el.a : el.b,
        3,
        0,
        0,
        0,
        0,
      );
    }
  }
  /** 上から降ってくる弾。着いたら land を呼ぶ */
  drop(
    shape: DropShape,
    from: THREE.Vector3Tuple,
    to: THREE.Vector3Tuple,
    sec: number,
    size: number,
    el: Element,
    land: () => void,
  ) {
    const d = this.drops.find((q) => q.t <= 0);
    if (!d) {
      land();
      return;
    }
    d.t = d.max = sec;
    d.a.set(...from);
    d.b.set(...to);
    d.el = el;
    d.land = land;
    d.mesh.geometry = this.shapes[shape];
    d.mat.color.set(el.b).multiplyScalar(2.6);
    d.mesh.scale.setScalar(size);
    d.mesh.visible = true;
    d.mesh.position.copy(d.a);
    d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.b.clone().sub(d.a).normalize());
  }
  /** 残像の入れ物を、戦いの前に全部作っておく。戦いの間は、使い回すだけで新しく作らない */
  ready(m: CharModel) {
    for (let i = 0; i < GHOSTS; i++) this.ghost(m, 0.01);
  }
  /** いまの姿勢の、色のない淡い残像を1つ残す */
  ghost(m: CharModel, t = 0.32) {
    const src = m.group.children[0] as THREE.SkinnedMesh;
    m.group.updateMatrixWorld(true);
    src.skeleton.update();
    let g = this.ghosts[this.ghostI % GHOSTS];
    if (g && g.mesh.skeleton.bones.length !== src.skeleton.bones.length) return;
    if (!g) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...SPARE, uA: { value: new THREE.Color() }, uO: { value: 0 } },
        vertexShader:
          '#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN, vE; void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvN = normalMatrix * objectNormal; vec4 m = modelViewMatrix * vec4(transformed, 1.); vE = -m.xyz; gl_Position = projectionMatrix * m; }',
        fragmentShader: `${SPARE_GLSL}varying vec3 vN, vE; uniform vec3 uA; uniform float uO; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vE))); vec2 g = floor(gl_FragCoord.xy / max(2., uFrame.y / 160.)); if (fract(sin(dot(g, vec2(41.3, 289.1))) * 43758.5453) > uO * 1.4) discard; gl_FragColor = vec4(uA * mix(1., 2.4, step(.55, f)), ${f2(A.ghost)});${END}}`,
      });
      const mesh = new THREE.SkinnedMesh(m.shape, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      const sk = new THREE.Skeleton(src.skeleton.bones.map(() => new THREE.Bone()));
      sk.computeBoneTexture();
      sk.update = () => {};
      mesh.bindMode = 'detached';
      mesh.bind(sk, new THREE.Matrix4());
      this.group.add(mesh);
      g = { mesh, mat, t: 0, max: 1 };
      this.ghosts.push(g);
    }
    // 親の拡大も含めた、画面上の姿勢をそのまま写す
    this.ghostI++;
    g.mesh.geometry = m.shape;
    g.mesh.skeleton.boneMatrices!.set(src.skeleton.boneMatrices!.subarray(0, src.skeleton.bones.length * 16));
    g.mesh.skeleton.boneTexture!.needsUpdate = true;
    g.t = g.max = t;
    g.mat.uniforms.uA.value.setRGB(0.2, 0.23, 0.28);
    g.mesh.visible = true;
  }

  /** 周りを暗くする。tint は空の色 */
  mood(on: boolean, tint?: number) {
    this.dimTo = on ? 1 : 0;
    if (tint !== undefined) this.skyU.uA.value.set(tint);
  }
  /** real は止まらない時間、dt はゲーム内の時間 */
  update(dt: number) {
    this.time += dt;
    let n = 0;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) {
        this.dat[i * 4] = 0;
        continue;
      }
      n = i + 1;
      const a = i * 3,
        f = Math.exp(-this.drag[i] * dt);
      this.life[i] -= dt;
      this.vel[a] *= f;
      this.vel[a + 1] = this.vel[a + 1] * f - this.grav[i] * dt;
      this.vel[a + 2] *= f;
      for (let j = 0; j < 3; j++) this.pos[a + j] += this.vel[a + j] * dt;
      if (this.pos[a + 1] < 0.05 && this.grav[i]) {
        this.pos[a + 1] = 0.05;
        this.vel[a + 1] *= -0.4;
      }
      this.dat[i * 4 + 1] = Math.min(1, 1 - this.life[i] / this.span[i]);
      if (this.life[i] <= 0) this.dat[i * 4] = 0;
    }
    this.geo.instanceCount = n;
    if (n) for (const k of ['iPos', 'iVel', 'iCol', 'iDat']) this.geo.attributes[k].needsUpdate = true;
    for (const d of this.drops)
      if (d.t > 0) {
        d.t -= dt;
        const k = 1 - Math.max(0, d.t) / d.max;
        d.mesh.position.lerpVectors(d.a, d.b, k);
        const p = d.mesh.position;
        this.puff(
          p.x,
          p.y,
          p.z,
          [rand(-0.4, 0.4), rand(0.5, 2), rand(-0.4, 0.4)],
          rand(0.2, 0.4),
          0.55 * d.mesh.scale.x,
          d.el.a,
          1.6,
          1,
        );
        if (d.t <= 0) {
          d.mesh.visible = false;
          d.land();
        }
      }
  }
  /** いま出ている形と残像の数 */
  get active() {
    let n = this.ghosts.filter((g) => g.t > 0).length;
    for (const L of Object.values(this.pools)) for (const f of L) if (f.t > 0) n++;
    return n;
  }
  /** real は画面の時間（空の暗さ）、dt は体と同じ時計の時間（形と残像） */
  updateReal(real: number, dt: number) {
    for (const L of Object.values(this.pools))
      for (const f of L) {
        if (f.t <= 0) continue;
        f.t -= dt;
        const k = 1 - Math.max(0, f.t) / f.max,
          e = 1 - (1 - k) ** 3;
        const fps = f.sweep ? CELFX.stepFps.sweep : CELFX.stepFps.shape;
        // 出だしの1コマ目から形が見えるよう、半コマ先を描く
        f.u.uK.value = fps ? Math.min(1, onTwos(f.max - Math.max(0, f.t), fps) / f.max + 0.5 / (fps * f.max)) : k;
        f.u.uT.value = onTwos(this.time, fps);
        f.mesh.scale.copy(f.base).multiplyScalar(f.grow[0] + (f.grow[1] - f.grow[0]) * e);
        if (f.spin) f.mesh.rotation.y += f.spin * dt;
        if (f.t <= 0) f.mesh.visible = false;
      }
    for (const g of this.ghosts)
      if (g.t > 0) {
        g.t -= dt;
        g.mat.uniforms.uO.value = Math.max(0, g.t / g.max) * 0.7;
        if (g.t <= 0) g.mesh.visible = false;
      }
    this.dim += (this.dimTo - this.dim) * (1 - Math.exp(-(this.dimTo ? 9 : 5) * real));
    if (!this.dimTo && this.dim < 0.01) this.dim = 0;
    this.sky.visible = this.dim > 0;
    this.skyU.uK.value = this.dim * 0.94;
    this.skyU.uT.value += real;
  }
  /** 空の中心をカメラに合わせる */
  follow(x: number, z: number) {
    this.sky.position.set(x, 0, z);
  }
  clear() {
    this.life.fill(0);
    this.dat.fill(0);
    this.geo.instanceCount = 0;
    for (const L of Object.values(this.pools))
      for (const f of L) {
        f.t = 0;
        f.mesh.visible = false;
      }
    for (const d of this.drops) {
      d.t = 0;
      d.mesh.visible = false;
    }
    for (const g of this.ghosts) {
      g.t = 0;
      g.mesh.visible = false;
    }
    this.dim = this.dimTo = 0;
    this.sky.visible = false;
  }
}

/** 術式の輪。目盛りと三角と、詠唱の言葉 */
function seal() {
  const S = 512,
    [cv, g] = makeCanvas(S, S),
    c = S / 2;
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = g.fillStyle = '#fff';
  g.translate(c, c);
  const ring = (r: number, w: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
  };
  ring(248, 7);
  ring(200, 3);
  ring(150, 5);
  ring(62, 4);
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate((i / 60) * Math.PI * 2);
    g.fillRect(-1.5, -150, i % 5 ? 2 : 6, i % 5 ? 9 : 24);
    g.restore();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 34px sans-serif';
  [...'虚空・因果・深淵・終焉・刹那・無明・境界・'].forEach((t, i, a) => {
    g.save();
    g.rotate((i / a.length) * Math.PI * 2);
    g.fillText(t, 0, -224);
    g.restore();
  });
  for (const o of [0, Math.PI]) {
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = o + (i / 3) * Math.PI * 2;
      g.lineTo(Math.sin(a) * 148, -Math.cos(a) * 148);
    }
    g.stroke();
  }
  ring(26, 5);
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}
/** 地割れ。R=割れ目 G=周りの光 */
function cracks() {
  const S = 512,
    [cv, g] = makeCanvas(S, S);
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  let s = 5;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const run = (x: number, y: number, a: number, l: number, w: number) => {
    while (l > 0 && w > 0.6) {
      const q = 14 + r() * 22,
        nx = x + Math.cos(a) * q,
        ny = y + Math.sin(a) * q;
      for (const [c, k] of [
        ['rgba(0,50,0,1)', 5],
        ['rgba(0,90,0,1)', 2.6],
        ['rgba(255,120,0,1)', 1],
      ] as const) {
        g.strokeStyle = c;
        g.lineWidth = w * k;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
      }
      if (r() < 0.24) run(nx, ny, a + (r() < 0.5 ? 0.7 : -0.7), l * 0.5, w * 0.6);
      x = nx;
      y = ny;
      a += (r() - 0.5) * 0.9;
      l -= q;
      w *= 0.93;
    }
  };
  for (let i = 0; i < 11; i++) run(S / 2, S / 2, (i / 11) * 6.283 + r() * 0.4, 180 + r() * 70, 9);
  return new THREE.CanvasTexture(cv);
}
