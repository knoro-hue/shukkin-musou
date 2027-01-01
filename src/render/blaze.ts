import { FIELD, GLOW } from './tier';
import { GRAIN_GLSL } from './noise';
import * as THREE from 'three';
import { CELFX, onTwos } from '../config/celfx';
import { ELEMENTS, GRIT, RUBBLE, type Element } from '../config/look';
import type { Air } from './air';
import { rand } from '../core/math';
import { GROUND, nearer } from './ground';
import { SPARE, SPARE_GLSL } from './glare';
import type { Fire } from './fire';
import type { Sorcery } from './sorcery';
import type { CharModel } from './rig';
import { makeCanvas } from './textures';

/** 光る演出の部品：火花と炎・斬撃・閃光・衝撃の球・光の柱・稲妻・陣・地割れ・竜巻・残像。すべて使い回す */
const N = 1400,
  A = CELFX.alpha,
  f2 = (n: number) => n.toFixed(3);
export const NOISE = `${SPARE_GLSL}${GRAIN_GLSL}float fbm(vec2 p){ return ns(p) * .55 + ns(p * 2.1) * .3 + ns(p * 4.3) * .15; }
// 境目を1画素の幅だけならした段差
float ed(float e, float x){ float w = fwidth(x) * .75 + 1e-4; return smoothstep(e - w, e + w, x); }
// 色の強い成分を1にそろえ、明るくしても色味が飛ばないようにする
vec3 hue(vec3 c){ return c / max(.001, max(c.r, max(c.g, c.b))); }
// 強さ x（0=縁 1=芯）を、熱い光の色へ変える。縁は暗く透け、芯だけが白く抜けてにじむ。a は切り抜きの形
vec3 hot(float x, vec3 lo, vec3 hi){ vec3 m = hue(lo), h = hue(hi); vec3 c = mix(m * m * .22, m * .8, smoothstep(0., .4, x)); c = mix(c, mix(m, h, .55) * 1.25, smoothstep(.34, .7, x)); return mix(c, mix(h, vec3(1.), .65) * 1.9, smoothstep(.68, 1., x)); }
vec4 ink(float x, float a, vec3 lo, vec3 hi){ x = clamp(x, 0., 1.); a *= smoothstep(-.04, .3, x); return vec4(hot(x, lo, hi) * a, a * mix(.5, .86, x)) * ${f2(A.body)}; }
// k が 0→1 で、模様のしきい値に沿って欠けていく
float gone(float n, float k){ return k <= 0. ? 1. : 1. - ed(n * .98 + .01, k); }`;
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
  | 'cage'
  /** 刃や風が床に刻んだ、細い裂け目 */
  | 'gash'
  | 'pit';
/** 床に寝かせる形 */
const FLAT: Kind[] = ['crack', 'circle', 'gash', 'pit', 'under'],
  /** 床に刻む跡 */ CARVED: Kind[] = ['crack', 'gash', 'pit'],
  /** 輪郭がぼやけ、広く塗る形。粗い絵に描く */ SOFT: Kind[] = ['flare', 'dome', 'pillar', 'twister', 'beam', 'halo'],
  /** 刻んだ跡が残る長さの上限（秒） */ SCAR = 2;
const BILL =
  'vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));';
const SH: Record<
  Kind,
  { vs: string; fs: string; n: number; geo: () => THREE.BufferGeometry; order?: number; front?: boolean }
> = {
  // uP: x=半角 y=内側の半径
  slash: {
    n: 20,
    geo: () => new THREE.PlaneGeometry(2, 1, 40, 1),
    vs: 'float a = position.x * uP.x, w = pow(max(0., 1. - position.x * position.x), .6), r = mix(1. - (1. - uP.y) * w, 1., position.y + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, 0., cos(a) * r, 1.);',
    fs: `float x = v.x, head = uK * 3.4, n = fbm(vec2(x * 2.2 + uS, v.y * 11.)), y = v.y + (n - .5) * .5 * (1. - v.y);
      float a = ed(x, head) * ed(head - 1.5 + n * .5, x) * ed(.2, y) * gone(ns(vec2(x * 13. + uS, v.y * 5.)), smoothstep(.45, 1., uK)); gl_FragColor = ink(.12 + smoothstep(.15, .9, y) * .5 + smoothstep(.8, .97, v.y) * .5 + (n - .5) * .3, a, uA, uB);`,
  },
  flare: {
    n: 10,
    front: true,
    geo: () => new THREE.PlaneGeometry(2, 2),
    order: 6,
    vs: BILL + 'gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.));',
    // まぶしい芯と、にじみ、細かく乱れた光条。星形の輪郭は持たせない
    fs: `vec2 p = v * 2. - 1.; float r = length(p), g = atan(p.y, p.x); vec2 q = vec2(cos(g), sin(g));
      float ray = pow(ns(q * 9. + uS), 3.) * 1.5 + pow(ns(q * 23. + uS * 1.7), 5.) * 1.6, life = 1. - smoothstep(.25, 1., uK), edge = smoothstep(1., .55, r);
      float core = exp(-r * r * mix(70., 150., uK)), soft = exp(-r * 5.2) * .7, x = (core * 1.2 + soft + ray * exp(-r * 3.1) * .8) * edge * life; gl_FragColor = vec4(hot(clamp(x * 1.15, 0., 1.), uA, uB) * min(1., x * 1.5), clamp(x * .7, 0., .8));`,
  },
  // 相手を貫く細い光の線。uP.x=傾き
  streak: {
    n: 22,
    front: true,
    order: 6,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs:
      BILL +
      'float q = uP.x; mat2 r = mat2(cos(q), sin(q), -sin(q), cos(q)); gl_Position = projectionMatrix * (c + vec4(r * (position.xy * vec2(s.x, max(s.y, -c.z * .0017))), 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float head = smoothstep(0., .22, uK) * 2.4 - 1.2, w = (1. - uK) * (1. - p.x * p.x) * .75, a = ed(abs(p.y), w) * step(p.x, head); gl_FragColor = ink(1. - abs(p.y) / max(w, .01) * .8, a, uA, uB);`,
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
    n: 3,
    geo: () => new THREE.SphereGeometry(1, 22, 12),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = 1. - abs(dot(normalize(vN), normalize(vE))), n = fbm(vec2(v.x * 14. + uS, v.y * 9. - uK * 3.)), x = f + (n - .5) * .3; float th = mix(.5, .84, uK), a = smoothstep(th, th + .3, x) * (1. - smoothstep(.55, 1., uK)); gl_FragColor = ink((x - th) * 1.7, a, uA, uB);`,
  },
  // uP.x=上へ流れる速さ
  pillar: {
    n: 5,
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).translate(0, 0.5, 0),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = abs(dot(normalize(vN), normalize(vE))), w = fbm(vec2(v.x * 9., v.y * 2.4 - uT * uP.x * .8 + uS)), n = fbm(vec2(v.x * 15. + w * 2.2, v.y * 3.4 - uT * uP.x * 1.5 + uS + w * 1.6)), x = n * 1.05 + (1. - v.y) * .5 + f * .24, th = .82 + smoothstep(.4, 1., uK) * .75 + smoothstep(.12, 0., uK) * .6, a = smoothstep(th, th + .16, x) * smoothstep(1., .8, v.y); gl_FragColor = ink((x - th) * 1.5, a, uA, uB) * .9;`,
  },
  // uP.x=長さ。渦を巻きながら先へ流れる光線
  beam: {
    n: 6,
    order: 6,
    geo: () => new THREE.CylinderGeometry(1, 0.55, 1, 20, 9, true).translate(0, 0.5, 0),
    vs: 'vec3 q = position; q.xz *= (1. + .1 * sin(q.y * 34. - uT * 46.)) * (1. + uP.y * pow(q.y, 1.4)); vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float g = step(.01, uP.y), f = mix(abs(dot(normalize(vN), normalize(vE))), 1., g * .52), y = v.y * uP.x, n = fbm(vec2(v.x * 10. + y * .55 - uT * 3., y * .7 - uT * 20.)), x = f + (n - .5) * .55; float th = .16 + smoothstep(.8, 1., uK) * 1.1, a = ed(v.y, uK * 9.) * smoothstep(th, th + .22, x); gl_FragColor = ink(x * 1.02 - .06 - g * (.34 - .3 * n), a, uA, uB);`,
  },
  bolt: {
    n: 14,
    front: true,
    geo: () => new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0),
    vs: 'vec3 o = modelMatrix[3].xyz, d = normalize(cameraPosition - o); vec3 r = normalize(vec3(d.z, 0., -d.x)); vec3 w = o + r * position.x * length(modelMatrix[0].xyz) + vec3(uP.x * position.y, position.y * length(modelMatrix[1].xyz), 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);',
    fs: `float s = floor(uK * 5.) * 7.3 + uS, y = v.y * 6., x = v.x * 2. - 1.; float o = (fbm(vec2(y, s)) - .5) * 1.3 * smoothstep(0., .12, v.y) + (ns(vec2(y * 4., s * 2.)) - .5) * .28; float d = abs(x - o), d2 = abs(x - o * .3 - (ns(vec2(y * 2., s + 9.)) - .5) * 1.1);
      // 細く白い芯と、空気を焼く光のにじみ。瞬きながら消える
      float e = min(d, d2 / .5 + step(v.y, .3) * 9.), life = (1. - smoothstep(.35, 1., uK)) * (.62 + .38 * h1(vec2(s, 3.))), core = smoothstep(.035, .008, e), aura = exp(-e * 9.) * .55 + exp(-e * 30.) * .6; aura *= smoothstep(1., .7, abs(x)) * smoothstep(0., .03, v.y);
      vec3 c = hue(uA) * aura * 1.1 + mix(hue(uB), vec3(1.), .8) * core * 2.2; gl_FragColor = vec4(c, clamp(aura * .35 + core, 0., 1.)) * life;`,
  },
  circle: {
    n: 5,
    order: 2,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `float r = length(v * 2. - 1.), g = smoothstep(0., .35, uK) * 1.1, m = texture2D(uM, v).r, line = ed(.42, m) * step(r, g) + ed(abs(r - g + .1), .018) * step(uK, .4); line *= step(r, 1.) * gone(ns(v * 34. + uS), smoothstep(.72, 1., uK)); float floor_ = step(r, min(g, 1.)) * smoothstep(1., .8, uK) * .2; gl_FragColor = vec4(mix(hue(uA), vec3(1.), .5) * line, max(line * .95, floor_));`,
  },
  crack: {
    n: 3,
    order: 1,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `float r = length(v * 2. - 1.); vec2 m = texture2D(uM, v).rg; float open = step(r, uK * 9.), left = gone(ns(v * 30. + uS), smoothstep(.65, 1., uK) + smoothstep(.75, 1., r)), hot = (1. - smoothstep(.12, .5, uK)); float seam = ed(.35, m.r) * open * left, glow = ed(mix(.2, .9, uK * 2.), m.g) * open * hot; if (uP.x < .5) { float lip = ed(.16, m.r) * open * left * (1. - seam), a = max(seam * .92, lip * .5); gl_FragColor = vec4(mix(vec3(.62, .58, .51), vec3(.02, .018, .016), seam) * a, a); } else { vec3 c = mix(hue(uA) * .8, mix(hue(uB), vec3(1.), .4), ed(.5, m.r)) * hot; float a = max(seam * .85, glow * .9); gl_FragColor = vec4(c * glow, a); }`,
  },
  twister: {
    n: 3,
    geo: () => {
      const g = new THREE.CylinderGeometry(1, 0.25, 1, 30, 14, true).translate(0, 0.5, 0);
      return g;
    },
    vs: 'vec3 q = position; q.xz *= mix(1., (1.45 - q.y) / (.25 + .75 * q.y), uP.y); q.x += sin(uT * 5. + q.y * 5.) * .16 * q.y; q.z += cos(uT * 4.2 + q.y * 5.) * .16 * q.y; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float n = fbm(vec2(v.x * 9. + uT * 5. + v.y * 5., v.y * 7. - uT * 2.)), e = 1. - abs(dot(normalize(vN), normalize(vE))), x = n + e * .18; float th = .44 + smoothstep(.75, 1., uK) * .5 + smoothstep(.12, 0., uK) * .5 + smoothstep(.75, 1., v.y) * .4, a = smoothstep(th, th + .16, x); if (uP.x > .5) { // 土を含んだ空気。らせんの筋が、薄く重なって流れる
        float f = 1. - e, h = ns(vec2(v.x * 34. + v.y * 19. + uT * 13., v.y * 3. - uT * 2.)) * .6 + ns(vec2(v.x * 88. + v.y * 37. + uT * 21., v.y * 6.)) * .4, on = smoothstep(.12, 0., 1. - uK) > .5 ? (1. - uK) / .12 : smoothstep(0., .12, uK); a = smoothstep(.38, .86, h) * (.22 + .6 * n) * smoothstep(0., .45, f) * smoothstep(1., .55, v.y) * on; vec3 g = mix(vec3(.42, .38, .32), vec3(.92, .89, .83), h); gl_FragColor = vec4(g * a, a) * .62; } else gl_FragColor = ink((x - .5) * 2.4, a, uA, uB) * .85;`,
  },
  // 向きは mesh の +y。uP.x=太さの半分（m） uP.y=鎖の輪の数（0 で線）
  trace: {
    n: 20,
    front: true,
    order: 6,
    geo: () => new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0),
    vs: 'vec3 o = modelMatrix[3].xyz, d = modelMatrix[1].xyz, w = o + d * position.y; gl_Position = projectionMatrix * viewMatrix * vec4(w + normalize(cross(d, cameraPosition - w)) * position.x * max(uP.x, distance(cameraPosition, w) * .0017), 1.);',
    fs: `float x = abs(v.x * 2. - 1.), n = uP.y, a, y = v.y; if (n > .5) { float f = fract(y * n), odd = mod(floor(y * n), 2.), q = length(vec2(x * mix(1., 2.6, odd), (f - .5) * 1.7)); a = ed(.42, q) * ed(q, .8) * step(y, uK * 5.) * gone(ns(vec2(v.x * 4., y * n * 2.) + uS), smoothstep(.75, 1., uK)); }
      else { float w = (1. - uK * uK) * min(1., y * 9. + .25) * mix(1., .55, y); a = ed(x, w) * step(y, uK * 7.); x /= max(w, .01); } gl_FragColor = ink(n > .5 ? .5 : 1. - x * .75, a, uA, uB);`,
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
    geo: () => new THREE.SphereGeometry(1, 24, 14),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `vec2 q = abs(fract(vec2(v.x * 14. + uT * .5, v.y * 9.)) - .5); float rim = 1. - abs(dot(normalize(vN), normalize(vE))), keep = gone(ns(vec2(v.x * 24., v.y * 12.) + uS), smoothstep(.8, 1., uK)), line = max(ed(.462, q.x), ed(.455, q.y)); line = max(line, ed(.86, rim)) * keep; gl_FragColor = vec4(mix(hue(uA), vec3(1.), .5) * line + hue(uA) * .05 * keep, max(line * .95, .3 * keep));`,
  },
  // uP.x=長さと幅の比
  gash: {
    n: 6,
    order: 1,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    // 端から端へ一瞬で開く暗い溝と、めくれて欠けた明るい縁。色の光は持たない
    fs: `float x = v.x * 2. - 1., y = v.y * 2. - 1., w = pow(max(0., 1. - x * x), .7), c = (ns(vec2(x * 3.2 + uS, 1.)) - .5) * .34, j = ns(vec2(x * 14. + uS, 5.)) * .6 + ns(vec2(x * 47. + uS, 9.)) * .4, d = abs(y - c) / max(.001, w * (.16 + j * .2)), side = step(c, y); float open = step(x, uK * 60. - 1.), left = 1. - smoothstep(.72, 1., uK), slit = ed(d, 1.), chip = ed(d, 1.35 + ns(vec2(x * 31. + uS, side * 7.)) * 1.7) * (1. - slit); vec3 k = mix(vec3(.5, .46, .4), vec3(.86, .82, .75), side * j); float a = (slit * .92 + chip * .62) * open * left * step(.02, w); gl_FragColor = vec4(mix(k, vec3(.022, .019, .017), slit) * a, a);`,
  },
  // 丸くえぐれた床。見る角度に合わせて底をずらし、平らな板のまま、深くくぼんで見せる
  pit: {
    n: 4,
    order: 1,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'vec4 w = modelMatrix * vec4(position, 1.); vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w;',
    fs: `vec2 p = (v * 2. - 1.) * vec2(1., -1.), q = p, e = -vE.xz / max(.35, vE.y); float a = atan(p.y, p.x), rim = .74 + (ns(vec2(cos(a), sin(a)) * 3. + uS) - .5) * .2 + (ns(vec2(cos(a), sin(a)) * 11. + uS) - .5) * .1, r = length(p); for (int i = 0; i < 5; i++) { float h = max(0., 1. - dot(q, q) / (rim * rim)) * .34; q = p + e * h; }
float d = length(q) / rim, b = atan(q.y, q.x), in_ = ed(r / rim, 1.), rays = ns(vec2(b * 9., d * 2.5 + uS)), rock = ns(q * 9. + uS) * .6 + ns(q * 27.) * .4, slab = step(.93, fract(b * 2.6 + ns(q * 4.) * .5)) + step(.9, fract(d * 3.2 + ns(q * 5. + uS) * .7)); vec2 n = q / max(.01, length(q)) * d; float lit = clamp(.42 + dot(n, vec2(-.5, .35)) * .75, .06, 1.);
vec3 k = mix(vec3(.13, .115, .1), vec3(.56, .52, .46), rock * .7 + rays * .3) * lit * (1. - slab * .5) * mix(.45, 1., smoothstep(.1, .95, d)); float lip = ed(r / rim, 1.03 + rays * .13) * (1. - in_), open = step(r, uK * 26.), left = 1. - smoothstep(.8, 1., uK); k = mix(k, vec3(.6, .56, .49) * (.35 + rock * .9), lip); float A = max(in_ * .97, lip * .8) * open * left; gl_FragColor = vec4(k * A, A);`,
  },
  // 光の後ろに敷く影。ぎざぎざの形で、下の絵に掛け算する。uP.x=1 で床に寝かせる
  under: {
    n: 3,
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
const GHOSTS = 8;
export type DropShape = 'spear' | 'needle' | 'meteor';

export class Blaze {
  readonly group = new THREE.Group();
  /** 粗い絵に描く形 */ readonly soft: THREE.Mesh[] = [];
  /** 床に刻む跡。床と同じ細かさで描く */ readonly floor = new THREE.Group();
  /** 奥義の間だけ、空と周りを暗くして光を見せる（0〜1） */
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
  private ghosts: { mesh: THREE.SkinnedMesh; mat: THREE.ShaderMaterial; t: number; max: number; k: number }[] = [];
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
      vertexShader: nearer(`attribute vec3 iPos, iVel; attribute vec4 iCol, iDat; varying vec2 v; varying vec4 vC, vD;
      void main(){ v = uv; vC = iCol; vD = iDat; vec4 m = modelViewMatrix * vec4(iPos, 1.); vec2 p = position.xy; if (iDat.z > 2.5) { vec2 d = (modelViewMatrix * vec4(iVel, 0.)).xy; float s = length(d) + .001; vec2 a = d / s; m.xy += a * p.x * (iDat.x + s * .01) + vec2(-a.y, a.x) * p.y * iDat.x; } else if (iDat.z < .5) { vec3 d = (modelViewMatrix * vec4(iVel, 0.)).xyz; float s = length(d.xy) + .001; vec2 a = d.xy / s, b = vec2(-a.y, a.x); m.xy += a * p.x * (iDat.x * 1.5 + s * .055) + b * p.y * iDat.x * .5; } else { float a = iDat.w * 6.28 + iDat.y * (iDat.z > 1.5 ? 9. : 1.4), sq = iDat.z > 1.5 ? .25 + abs(cos(iDat.w * 40. + iDat.y * 11.)) : 1.; m.xy += mat2(cos(a), -sin(a), sin(a), cos(a)) * (p * vec2(sq, 1.)) * iDat.x * (iDat.z > 1.5 ? 1. : .5 + iDat.y * 1.3); } gl_Position = projectionMatrix * m; }`).replace(
        /\}\s*$/,
        ' if (iDat.z > 2.5) gl_Position = projectionMatrix * m; }',
      ),
      fragmentShader: `varying vec2 v; varying vec4 vC, vD; ${NOISE} void main(){ vec2 p = v * 2. - 1.; float a, t = 1., k = floor(vD.y * 8.) / 8.; if (vD.z > 2.5) { a = smoothstep(1., .15, length(p)) * smoothstep(0., .08, vD.y) * (1. - smoothstep(.5, 1., vD.y)) * mix(1., .13, vC.a); t = 1.3; } else if (vD.z > 1.5) { float e = p.y + .75, f = min(e, 1.3 - abs(p.x) * 2.6 - e * .75); a = ed(0., f) * step(k, .86); t = mix(.5, 1.1, step(p.x, p.y * .3)); } else if (vD.z < .5) { float w = (1. - p.x * p.x) * (1. - vD.y * vD.y), q = abs(p.y) / max(w, .01); a = smoothstep(1., .35, q) * smoothstep(0., .15, w); t = mix(.75, 1.9, smoothstep(.6, .0, q) * (1. - vD.y)); } else { float n = fbm(p * 2.2 + vD.w * 37.), m = fbm((p + vec2(-.22, .3)) * 2.2 + vD.w * 37.), q = n * (1.3 - dot(p, p)); a = ed(k * .75 + .12, q) * ed(length(p), 1.); t = mix(.55, 1., ed(m - .02, n)); a *= mix(.5, ${f2(A.smoke)}, vC.a); } if (a < .01) discard; vec3 c = vC.rgb; c /= max(1., max(c.r, max(c.g, c.b))); gl_FragColor = vec4(c * t * a, a);${END}}`,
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
          vertexShader: FLAT.includes(k)
            ? `${vary}void main(){ v = uv; ${d.vs} }`
            : nearer(`${vary}void main(){ v = uv; ${d.vs} }`),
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
        // 写しを作ると切れてしまう、共通の値をつなぎ直す
        Object.assign(m.uniforms, SPARE);
        m.uniforms.uM.value = tex[k] ?? null;
        const mesh = new THREE.Mesh(geo, m);
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = d.order ?? 4;
        if (CARVED.includes(k)) {
          mesh.layers.enable(FIELD);
          this.floor.add(mesh);
        } else this.group.add(mesh);
        if (SOFT.includes(k)) {
          mesh.layers.set(GLOW);
          this.soft.push(mesh);
        }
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
    // 奥義中の空。流れる光の筋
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
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(150, 20, 12), sm);
    this.sky.visible = false;
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -5;
    this.group.add(this.sky);
  }

  // --- 粒 ---
  /** kind 0=筋 1=炎や煙 2=かけら 3=丸くやわらかい雪。体の後ろを通れば、ちゃんと隠れる（solid が 1 なら、薄いもや）。solid は 0 で光、1 で煙 */
  /** 粒の量（0〜1）。画質の段に合わせて減らす */ spray = 1;
  /** 燃えるもの・ただようものを受け持つ */ fire: Fire | null = null;
  /** 霊力の玉を受け持つ */ soul: Sorcery | null = null;
  /** 空気のゆがみを受け持つ */ air: Air | null = null;
  puff(
    x: number,
    y: number,
    z: number,
    v: [number, number, number],
    life: number,
    size: number,
    color: number,
    power = 1.6,
    kind: 0 | 1 | 2 | 3 = 0,
    solid = 0,
    g = 0,
    drag = 1.5,
  ) {
    if (Math.random() > this.spray * CELFX.dose[kind === 1 ? 'smoke' : 'grain']) return;
    if (kind === 1 && this.fire) {
      this.fire.wisp(x, y, z, v, life, size, color, power);
      return;
    }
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
    if (el.kind === 'wind' || el.kind === 'earth') {
      this.grit(x, y, z, Math.ceil(n * 0.7), speed);
      return;
    }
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
  /** 風に飛ばされる土の粒と、小さな欠片。自分では光らない */
  grit(x: number, y: number, z: number, n: number, speed = 7) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.3, 0.9),
        s = speed * rand(0.3, 1.1);
      this.puff(
        x,
        y,
        z,
        [Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s],
        rand(0.25, 0.7),
        rand(0.012, 0.034),
        i % 3 ? GRIT.a : i % 2 ? GRIT.b : 0x6e675c,
        0.8,
        0,
        0.6,
        9,
        2,
      );
    }
  }
  /** 床に刻まれる裂け目。dir の向きに長さ len */
  gash(x: number, z: number, dir: number, len: number, wide = 0.2, t = 3.2) {
    const f = this.take('gash', x, GROUND.circle, z, RUBBLE, t, len / 2, 1, wide);
    f.mesh.rotation.y = dir + Math.PI / 2;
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
        dust ? (i % 2 ? 0xa08c70 : 0x7c6c58) : i % 3 ? el.a : el.b,
        dust ? 0.5 : soft ? 0.6 : 1.5,
        1,
        dust && i % 2 ? 0.7 : 0.45,
        0,
        2.2,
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
    f.t = f.max = CARVED.includes(k) ? Math.min(t, SCAR) : t;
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
    // 振り抜いた外側に、細い残光を少し長く残す
    const g = this.take('slash', x, y, z, el, t * 1.5, r, r, r, [1.06, 1.34]);
    g.mesh.rotation.copy(f.mesh.rotation);
    g.u.uP.value.set(Math.min(half, 3.1), Math.max(0.86, inner));
    return f;
  }
  /** 光の後ろの影。flat は床に寝かせる */
  under(x: number, y: number, z: number, r: number, el: Element, t = 0.35, flat = false) {
    this.take('under', x, y, z, el, t, r, r, r, [0.8, 1.1]).u.uP.value.set(flat ? 1 : 0, 0);
  }
  flare(x: number, y: number, z: number, r: number, el: Element, t = 0.22) {
    // 風は光らない。氷と石は、日を返す程度
    if (el.kind === 'wind' || el.kind === 'earth') return;
    if (el.kind === 'water') r *= 0.55;
    this.take('flare', x, y, z, el, t, r, r, r, [0.75, 1.25]);
  }
  /** 画面上の傾き a で相手を貫く線 */
  streak(x: number, y: number, z: number, len: number, a: number, el: Element, t = 0.3, wide = 0.09) {
    if (el.kind === 'wind') wide *= 0.4;
    this.take('streak', x, y, z, el, t, len, len * wide, 1, [0.9, 1.1]).u.uP.value.set(a, 0);
  }
  /** a から b まで、まっすぐ走る線。links を渡すと鎖になる */
  trace(a: P3, b: P3, el: Element, t = 0.3, wide = 0.03, links = 0) {
    if (el.kind === 'wind' && !links) wide = Math.max(0.008, wide * 0.35);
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
    // 衝撃は、色の球ではなく、空気の圧で見せる。術の光（light）だけは球も描く
    this.air?.shock(x, y, z, r, t);
    if (el.kind !== 'light') return;
    this.take('dome', x, y, z, el, t, r, r, r, [0.15, 1]);
  }
  pillar(x: number, z: number, r: number, h: number, el: Element, t = 0.9) {
    if (el.kind !== 'light' && el.kind !== 'bolt') {
      // 炎・冷気・土煙が、その場から吹き上がる
      const hot = el.kind === 'fire';
      for (let i = 0; i < 16; i++) {
        const a = rand(0, 6.283),
          q = r * rand(0.1, 0.8);
        this.fire?.[hot ? 'lick' : 'smoke']({
          x: x + Math.cos(a) * q,
          y: rand(0.05, 0.4),
          z: z + Math.sin(a) * q,
          v: [Math.cos(a) * 0.4, h * rand(0.5, 1.7), Math.sin(a) * 0.4],
          life: t * rand(0.5, 1),
          size: r * rand(0.35, 0.7),
          rise: 1,
          tint: hot ? undefined : el.kind === 'water' ? 0xb8d2e2 : GRIT.a,
        });
      }
      return;
    }
    const f = this.take('pillar', x, 0, z, el, t, r, h, r, [0.7, 1.15]);
    f.u.uP.value.set(3.2, 0);
  }
  /** 主人公から前へ伸びる光線 */
  /** flare は、先へ行くほど広がる倍率。0 なら広がらない。down は下へ向ける角度（rad） */
  beam(
    x: number,
    y: number,
    z: number,
    dir: number,
    len: number,
    r: number,
    el: Element,
    t: number,
    flare = 0,
    down = 0,
  ) {
    const L = [1, 0.5].map((k) => {
      const f = this.take('beam', x, y, z, el, t, r * k, len, r * k);
      f.mesh.rotation.set(Math.PI / 2 + down, dir, 0, 'YXZ');
      f.u.uP.value.set(len, flare);
      return { f, k };
    });
    /** 撃っている間に、太さと広がりを変える */
    return (r: number, flare: number) => {
      for (const { f, k } of L) {
        f.base.set(r * k, len, r * k);
        f.u.uP.value.y = flare;
      }
    };
  }
  bolt(x: number, z: number, h: number, el: Element, w = 1.6, t = 0.28) {
    const f = this.take('bolt', x, 0, z, el, t, w, h, 1);
    f.u.uP.value.set(rand(-1.5, 1.5), 0);
  }
  circle(x: number, y: number, z: number, r: number, el: Element, t = 1.4, spin = 1) {
    const f = this.take('circle', x, y + GROUND.circle, z, el, t, r, r, r);
    f.spin = spin;
    return f;
  }
  /** 床を、半径 r のくぼみにえぐる */
  pit(x: number, z: number, r: number, t = 3.4) {
    this.take('pit', x, GROUND.crack, z, RUBBLE, t, r, 1, r);
  }
  crack(x: number, z: number, r: number, el: Element, t = 1.6) {
    // 割れ目が光るのは、炎と術だけ。ほかは、床が割れて口を開ける
    const f = this.take(
      'crack',
      x,
      GROUND.crack,
      z,
      el.kind === 'fire' || el.kind === 'light' ? el : RUBBLE,
      t,
      r,
      1,
      r,
    );
    f.u.uP.value.set(el.kind === 'fire' || el.kind === 'light' ? 1 : 0, 0);
    f.mesh.rotation.y = rand(0, 6);
  }
  /** 竜巻。cone は、底が広く上が細い円錐にする */
  twister(x: number, z: number, r: number, h: number, el: Element, t: number, cone = false) {
    this.take('twister', x, 0, z, el, t, r, h, r).u.uP.value.set(el.kind === 'wind' ? 1 : 0, +cone);
  }

  // --- 組み合わせ ---
  /** 当たりの手応え。強い一撃は、影・放射の線・舞い上がる火の粉まで重ねる。技ごとの形は arts.ts が受け持つ */
  hit(x: number, y: number, z: number, heavy: boolean, el: Element, flare = heavy ? 1 : 0.5) {
    this.flare(x, y, z, flare, el, 0.1);
    this.sparks(x, y, z, heavy ? 34 : 9, el, heavy ? 14 : 8);
    if (heavy) {
      this.under(x, y, z, 1.5, el, 0.3);
      const a = rand(0, 3.14);
      for (let i = 0; i < 4; i++)
        this.streak(x, y, z, rand(1.7, 3.1), a + i * 0.785 + rand(-0.2, 0.2), el, rand(0.16, 0.3), rand(0.02, 0.05));
      if (el.kind !== 'wind' && el.kind !== 'earth') this.embers(x, y, z, 14, el);
    }
    if (!heavy && flare >= 0.5) this.streak(x, y, z, 1.6, rand(-0.9, 0.9), el, 0.16, 0.04);
  }
  /** 当たった所から舞い上がり、ゆっくり消える火の粉 */
  private embers(x: number, y: number, z: number, n: number, el: Element) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        s = rand(1.2, 5);
      this.fire?.spark({
        x,
        y,
        z,
        v: [Math.cos(a) * s, rand(0.5, 4.5), Math.sin(a) * s],
        life: rand(0.5, 1.2),
        size: rand(0.012, 0.03),
        rise: 1.6,
        tint: el.kind === 'fire' ? undefined : i % 3 ? el.a : el.b,
      });
    }
  }
  /** 床を照らす役。戦いの場がつなぐ */ light: (x: number, z: number, r: number, color: number, k: number) => void =
    () => {};
  /** 地面に叩きつけたとき */
  slam(x: number, z: number, r: number, el: Element) {
    this.light(x, z, r * 1.8 + 1, el.a, 1.8);
    this.under(x, GROUND.glow, z, r * 1.5, el, 0.9, true);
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
    if (el.kind !== 'light') {
      // 空気の圧の輪
      this.air?.ring(x, y, z, dir, r, t * 1.2);
      return;
    }
    if (seal) {
      const f = this.take('circle', x, y, z, el, t, r, r, r);
      f.mesh.rotation.set(Math.PI / 2, dir, 0, 'YXZ');
      return;
    }
    const f = this.take('slash', x, y, z, el, t, r, r, r, [0.6, 1.25]);
    f.mesh.rotation.set(Math.PI / 2, dir, 0, 'YXZ');
    f.u.uP.value.set(3.14, 0.8);
  }
  /** 周りから1点へ吸い込まれる、霊力の玉 */
  converge(x: number, y: number, z: number, n: number, r: number, el: Element) {
    if (el.kind === 'light') {
      this.soul?.gather(x, y, z, Math.max(1, Math.round(n * 0.4)), r, el, 0.4 + r * 0.1);
      return;
    }
    if (el.kind === 'bolt') {
      // 空気中から、細い放電が集まる。手元や銃口を隠さないよう、短く、まばらに
      if (rand(0, 1) < 0.45) return;
      for (let i = 0; i < Math.max(1, n * 0.2); i++) {
        const a = rand(0, 6.283),
          e = rand(-0.7, 0.9),
          q = r * rand(0.1, 0.24);
        this.soul?.bolt(
          {
            x: x + Math.cos(a) * Math.cos(e) * q,
            y: Math.max(0.06, y + Math.sin(e) * q),
            z: z + Math.sin(a) * Math.cos(e) * q,
          },
          { x, y, z },
          el,
          0.09,
          0.09,
        );
      }
      return;
    }
    // 土・火の粉・氷の粒が、渦を巻いて吸い寄せられる
    for (let i = 0; i < n * 0.8; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.5, 0.9),
        q = r * rand(0.5, 1.1),
        life = rand(0.3, 0.55),
        c = Math.cos(e),
        k = 1.05 / life,
        px = Math.cos(a) * c * q,
        pz = Math.sin(a) * c * q,
        py = Math.max(0.06 - y, Math.sin(e) * q),
        v: [number, number, number] = [-px * k - pz * 1.4, -py * k, -pz * k + px * 1.4];
      if (el.kind === 'fire')
        this.fire?.spark({
          x: x + px,
          y: y + py,
          z: z + pz,
          v: [v[0] * 1.6, v[1] * 1.6, v[2] * 1.6],
          life,
          size: rand(0.012, 0.026),
          rise: 0,
        });
      else
        this.puff(
          x + px,
          y + py,
          z + pz,
          v,
          life,
          rand(0.012, 0.03),
          el.kind === 'water' ? (i % 3 ? 0xffffff : 0xcfe4f0) : i % 3 ? GRIT.a : GRIT.b,
          el.kind === 'water' ? 1.3 : 0.8,
          0,
          0.5,
          0,
          0.2,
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
    // 作るだけで、いっぺんには描かない
    for (const g of this.ghosts) g.mesh.visible = false;
    for (const g of this.ghosts) g.t = 0;
  }
  /** いまの姿勢の、色のない淡い残像を1つ残す。spin を渡すと、その点のまわりへ回した所に置く。k は濃さ（2 以上なら、主人公の手元に重なる所も消さない）、go はそこからのずれ（m） */
  ghost(m: CharModel, t = 0.32, spin?: { x: number; z: number; a: number }, k = 1, go = { x: 0, z: 0 }) {
    const src = m.group.children[0] as THREE.SkinnedMesh;
    m.group.updateMatrixWorld(true);
    src.skeleton.update();
    let g = this.ghosts[this.ghostI % GHOSTS];
    if (g && g.mesh.skeleton.bones.length !== src.skeleton.bones.length) return;
    if (!g) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...SPARE, uA: { value: new THREE.Color() }, uO: { value: 0 }, uD: { value: 0 } },
        vertexShader:
          '#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN, vE; void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvN = normalMatrix * objectNormal; vec4 m = modelViewMatrix * vec4(transformed, 1.); vE = -m.xyz; gl_Position = projectionMatrix * m; }',
        fragmentShader: `${SPARE_GLSL}varying vec3 vN, vE; uniform vec3 uA; uniform float uO, uD; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vE))), a = (.1 + uD * .48 + .5 * f * f) * uO; gl_FragColor = vec4(uA * (1. + f) * a, a * .8); vec4 whole = gl_FragColor;${END} if (uD > .99) gl_FragColor = whole; }`,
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
      g = { mesh, mat, t: 0, max: 1, k: 1 };
      this.ghosts.push(g);
    }
    // 親の拡大も含めた、画面上の姿勢をそのまま写す
    this.ghostI++;
    g.mesh.geometry = m.shape;
    g.mesh.skeleton.boneMatrices!.set(src.skeleton.boneMatrices!.subarray(0, src.skeleton.bones.length * 16));
    g.mesh.skeleton.boneTexture!.needsUpdate = true;
    g.t = g.max = t;
    g.mat.uniforms.uA.value.setRGB(0.2 * k, 0.25 * k, 0.33 * k);
    // 濃い分身は、服の色が分かるくらいに中まで塗る
    g.mat.uniforms.uD.value = Math.min(1, Math.max(0, k - 1));
    g.k = Math.min(1.25, k);
    const a = spin?.a ?? 0,
      c = Math.cos(a),
      s = Math.sin(a),
      { x, z } = spin ?? { x: 0, z: 0 };
    g.mesh.rotation.y = a;
    g.mesh.position.set(x - (x * c + z * s) + go.x, 0, z - (z * c - x * s) + go.z);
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
        g.mat.uniforms.uO.value = Math.max(0, g.t / g.max) * 0.7 * g.k;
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
