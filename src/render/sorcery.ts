import * as THREE from 'three';
import { rand } from '../core/math';
import { GROUND, nearer } from './ground';
import { SPARE, SPARE_GLSL } from './glare';

/**
 * 術と大技の、大きな光。霊力の球・火球・太陽・光の矢・次元の穴・氷・ブリザード・風・稲妻・飛ぶ斬撃・こげ跡・包帯。
 * 1つの形につき描画は1回で済ませ、動きは頂点の計算で付ける。画像の素材は使わない
 */
interface P3 {
  x: number;
  y: number;
  z: number;
}
interface Hue {
  a: number;
  b: number;
}
const NOISE = `${SPARE_GLSL}float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return ns(p) * .54 + ns(p * 2.1 + 3.7) * .29 + ns(p * 4.4 + 9.1) * .17; }
float h3(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 113.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(1., 0.);
  return mix(mix(mix(h3(i), h3(i + e.xyy), f.x), mix(h3(i + e.yxy), h3(i + e.xxy), f.x), f.y), mix(mix(h3(i + e.yyx), h3(i + e.xyx), f.x), mix(h3(i + e.yxx), h3(i + e.xxx), f.x), f.y), f.z); }
float f3(vec3 p){ return n3(p) * .56 + n3(p * 2.2 + 3.1) * .29 + n3(p * 4.7 + 7.3) * .15; }
vec3 pure(vec3 c){ return c / max(.001, max(c.r, max(c.g, c.b))); }
vec3 burn(float k){ vec3 c = mix(vec3(.07, .004, .001), vec3(.42, .022, .003), smoothstep(0., .26, k)); c = mix(c, vec3(.95, .15, .008), smoothstep(.22, .52, k)); c = mix(c, vec3(1.35, .5, .045), smoothstep(.48, .78, k)); return mix(c, vec3(1.9, 1.3, .5), smoothstep(.8, 1., k)); }
// 白くにごった氷。白い霜の層の奥に、青が沈む
vec4 icy(vec3 n, vec3 e, vec2 q, float root){ float f = pow(1. - abs(dot(n, e)), 2.), l = dot(n, normalize(vec3(-.4, .8, .45))), w = fbm(q * .8), crust = fbm(q * vec2(2.6, 1.5) + w * 1.6), grain = ns(q * 19.) * .6 + ns(q * 43.) * .4;
  // 奥にだけ青を残し、表は白く粉を吹いた霜と、細かい空気の粒でにごらせる
  vec3 c = mix(vec3(.12, .32, .52), vec3(.36, .62, .8), smoothstep(.2, .75, w + l * .25)); float rime = smoothstep(.36, .7, crust + l * .22 + root * .5 + (grain - .5) * .34);
  c = mix(c, vec3(.74, .87, .95) * (.72 + .3 * smoothstep(-.4, .7, l)), rime * .85); c += (grain - .5) * .1; c += f * .2; c += step(.93, ns(q * 37. + e.xy * 9.)) * smoothstep(.1, .8, l) * .5;
  return vec4(c, clamp(.7 + rime * .3 + f * .2, 0., 1.)); }
`,
  TAIL = 'gl_FragColor *= spareAt(gl_FragCoord.xy / uFrame);\n#include <colorspace_fragment>\n}',
  /** 重なるほど明るくなり、下の絵も少し隠す */
  GLOW = {
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
  } as const,
  C = new THREE.Color(),
  V = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  Q = new THREE.Quaternion();
type U = Record<string, { value: unknown }>;
const mat = (uniforms: U, vs: string, fs: string, more: object = GLOW) =>
  new THREE.ShaderMaterial({
    ...more,
    uniforms: { ...SPARE, ...uniforms },
    vertexShader: vs,
    fragmentShader: NOISE + fs,
  });
const show = (m: THREE.Mesh, order: number) => {
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = order;
  return m;
};
/** 種の付いた、使い回しの列 */
function many(base: THREE.BufferGeometry, n: number, names: string[]) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
  const L = names.map((k) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, a);
    return a;
  });
  g.instanceCount = n;
  return { g, L };
}
const seeds = (a: THREE.InstancedBufferAttribute) => {
  for (let i = 0; i < a.count; i++) a.setXYZW(i, Math.random(), Math.random(), Math.random(), Math.random());
  a.needsUpdate = true;
};

/** 光る玉の種類。0 霊力、1 黒い火球、2 太陽、3 光を呑む重力の核 */
export type OrbKind = 0 | 1 | 2 | 3;
interface Orb {
  mesh: THREE.Mesh;
  u: { uK: { value: number }; uS: { value: number }; uE: { value: number }; uA: { value: THREE.Color } };
  /** 残り時間。毎コマ置き直す間だけ見える */ left: number;
}
const MOTES = 300,
  ARROWS = 340,
  GATES = 18,
  BLADES = 26,
  FLAKES = 620,
  ARCS = 40;

export class Sorcery {
  readonly group = new THREE.Group();
  private time = { value: 0 };
  /** 粒の量（0〜1） */ spray = 1;
  // --- 霊力の粒 ---
  private mote;
  private moteMesh: THREE.Mesh;
  private moteI = 0;
  private moteEnd = 0;
  // --- 玉 ---
  private orbs: Orb[] = [];
  // --- 光の矢 ---
  private arrowU = { uT: { value: 0 }, uFire: { value: 1 }, uR: { value: 5 }, uA: { value: new THREE.Color() } };
  private arrows: THREE.Mesh;
  private arrowEnd = 0;
  // --- 次元の穴 ---
  private gateU = {
    uT: { value: 0 },
    uFire: { value: 1 },
    uEnd: { value: 2 },
    uAim: { value: new THREE.Vector3() },
    uA: { value: new THREE.Color() },
  };
  private gates: THREE.Mesh;
  private rays: THREE.Mesh;
  // --- 氷 ---
  private domes: {
    mesh: THREE.Mesh;
    u: Record<'uK' | 'uX' | 'uS' | 'uW', { value: number }>;
    t: number;
    sec: number;
    grow: number;
  }[];
  private blade;
  private bladeMesh: THREE.Mesh;
  private bladeU = { uT: this.time, uX: { value: 0 } };
  private bladeI = 0;
  private bladeCut = 99;
  // --- ブリザードと風 ---
  private stormU = {
    uT: this.time,
    uC: { value: new THREE.Vector4() },
    uV: { value: new THREE.Vector4() },
    uK: { value: new THREE.Vector4() },
    uA: { value: new THREE.Color() },
    uB: { value: new THREE.Color() },
    /** 濃さ */ uO: { value: 1 },
  };
  private flakes: THREE.Mesh;
  private stormEnd = 0;
  // --- 稲妻 ---
  private arcU = { uT: this.time, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } };
  private arc;
  private arcMesh: THREE.Mesh;
  private arcI = 0;
  private arcEnd = 0;
  // --- 飛ぶ斬撃 ---
  private moons: { mesh: THREE.Mesh; u: Record<string, { value: any }>; t: number; sec: number; v: THREE.Vector3 }[];
  private moonI = 0;
  // --- こげ跡・重力の柱・包帯 ---
  private scorchU = { uK: { value: 0 }, uX: { value: 0 }, uT: this.time };
  private scorchMesh: THREE.Mesh;
  private scorchT = 0;
  private scorchSec = 0;
  private weightU = { uK: { value: 0 }, uX: { value: 0 }, uT: this.time };
  private weightMesh: THREE.Mesh;
  private weightT = 0;
  private weightSec = 0;
  private wrapU = { uK: { value: 0 }, uT: this.time };
  private wrapMesh: THREE.Mesh;

  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2);
    // 霊力の粒。丸い光の玉が、渦を巻いて1点へ吸い寄せられる
    this.mote = many(quad, MOTES, ['iA', 'iB', 'iC']);
    for (let i = 0; i < MOTES; i++) this.mote.L[1].setW(i, 1e-3);
    this.moteMesh = show(
      new THREE.Mesh(
        this.mote.g,
        mat(
          { uT: this.time },
          `attribute vec4 iA, iB, iC; uniform float uT; varying vec2 v; varying vec3 vC; varying float vA, vZ;
void main(){ float k = (uT - iA.w) / iB.w; vA = k; v = position.xy; vC = iC.rgb; if (k < 0. || k >= 1.) { gl_Position = vec4(0., 0., 2., 1.); return; }
  float e = k * k * (1.6 - .6 * k), a = (iC.w - .5) * 5. * e, c = cos(a), s = sin(a); vec3 o = iB.xyz * (1. - e); o.xz = mat2(c, -s, s, c) * o.xz; o.y += sin(k * 3.14) * .16 * (iC.w - .3);
  float r = (.02 + iC.w * iC.w * .04) * smoothstep(0., .22, k) * (1. - .55 * smoothstep(.72, 1., k)); vec4 m = viewMatrix * vec4(iA.xyz + o, 1.); vZ = smoothstep(1.3, 3., -m.z); m.xy += position.xy * r * 3.2; gl_Position = projectionMatrix * m; }`,
          `varying vec2 v; varying vec3 vC; varying float vA, vZ; void main(){ float r = length(v) * 3.2; if (r > 3.2) discard; float ball = smoothstep(1.05, .75, r), halo = exp(-r * 1.7) * .5 * smoothstep(3.2, 2., r), hi = smoothstep(.75, .0, length(v * 3.2 - vec2(-.28, .34)));
  vec3 m = pure(vC), c = m * halo * 1.1 + mix(m, vec3(1.), .35 + hi * .65) * ball * 1.35; float k = smoothstep(0., .15, vA) * (1. - smoothstep(.93, 1., vA)) * vZ; gl_FragColor = vec4(c, ball * .75 + halo * .2) * k; ${TAIL}`,
        ),
      ),
      4.7,
    );
    // 玉。板の上に球の丸みを計算し、表面の模様を立体の中で動かす
    for (let i = 0; i < 5; i++) {
      const u = {
          uT: this.time,
          uK: { value: 0 },
          uS: { value: i * 3.7 },
          uE: { value: 1 },
          uA: { value: new THREE.Color() },
        },
        mesh = show(
          new THREE.Mesh(
            quad,
            mat(
              u,
              `varying vec2 v; void main(){ v = position.xy * 2.1; vec4 m = viewMatrix * vec4(modelMatrix[3].xyz, 1.); m.xy += position.xy * 2.1 * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }`,
              `varying vec2 v; uniform float uT, uK, uS, uE; uniform vec3 uA;
void main(){ float r = length(v), a = atan(v.y, v.x); if (r > 2.1) discard; vec3 n = vec3(v, sqrt(max(0., 1. - r * r))); float s = uT * .5, co = cos(s), si = sin(s); vec3 p = n; p.xz = mat2(co, -si, si, co) * p.xz; p += uS;
  float inside = smoothstep(1.01, .97, r), mu = n.z, out1 = max(0., r - .98); vec2 dir = v / max(r, .001); vec3 m = pure(uA); vec3 c; float al;
  if (uK < .5) { // 霊力。透き通った芯のまわりを、光の筋が巡る
    float f = f3(p * 2.6 + vec3(0., uT * 1.4, 0.)), vein = smoothstep(.09, 0., abs(f - .5)); c = mix(m * .55, m * 1.2, f) + vein * mix(m, vec3(1.), .7) * .9 + pow(mu, 3.) * vec3(1.1); c += m * pow(1. - mu, 2.) * .8; c *= inside; float h = exp(-out1 * 4.2) * (1. - inside) * smoothstep(2.1, 1.3, r); c += m * h * .85; al = inside * .82 + h * .25; }
  else if (uK < 1.5) { // 黒い火球。芯は黒く、縁だけが燃える
    float f = f3(p * 2.2 + vec3(0., -uT * 2.4, uT)), g = f3(p * 5. - uT * 1.7), edge = pow(1. - mu, 1.7), hot = smoothstep(.52, .78, f * .72 + g * .2 + edge * .42); c = mix(vec3(.004, .001, .008), m * 1.05, hot); c = mix(c, mix(m, vec3(1.), .62) * 1.7, smoothstep(.75, 1.05, hot * .8 + edge * .35)); c *= inside;
    float t1 = fbm(vec2(a * 2.2 + uS, r * 2.2 - uT * 3.4)) + .22 * dir.y, fl = smoothstep(.34 + out1 * .62, .62 + out1 * .5, t1) * (1. - inside) * smoothstep(2.1, 1.5, r), lip = smoothstep(.34 + out1 * .62, .46 + out1 * .6, t1) - smoothstep(.5 + out1 * .58, .72 + out1 * .5, t1); c += (1. - inside) * smoothstep(2.1, 1.4, r) * max(0., lip) * m * 1.15; al = max(inside, fl * .92); }
  else if (uK < 2.5) { // 太陽。粒の立つ表面と黒点、吹き上がる縁
    float f = f3(p * 3.4 + uT * .35), g = f3(p * 9. - uT * .8), spot = smoothstep(.36, .24, f3(p * 1.7 + 4.)), h = .52 + f * .42 + (g - .5) * .55 - spot * .5 + pow(mu, .6) * .12; c = burn(clamp(h, .2, 1.)) * (1.05 + pow(1. - mu, 2.) * .8); c *= inside;
    float t1 = fbm(vec2(a * 3.1 + uS, r * 1.8 - uT * 1.5)), t2 = fbm(vec2(a * 7. - uS, r * 3. - uT * 2.2)), fl = smoothstep(.3 + out1 * 1.05, .64 + out1 * .9, t1 * .7 + t2 * .3); float cor = exp(-out1 * 3.4) * smoothstep(2.1, 1.1, r); c += (1. - inside) * (burn(clamp(fl * .95, 0., 1.)) * fl * 1.1 + vec3(1.1, .36, .06) * cor * .55); al = max(inside, (1. - inside) * (fl * .75 + cor * .18)); }
  else { // 重力の核。光は入ったきり戻らず、縁に細い輪だけが残る
    float ring = exp(-abs(r - 1.04) * 26.), swirl = fbm(vec2(a * 2. + r * 5. - uT * 3., r * 4. + uT)), el = length(vec2(v.x + v.y * .16, (v.y + v.x * .16) * 5.)), disc = smoothstep(1.08, 1.25, el + swirl * .1) * smoothstep(2.05, 1.35, el + swirl * .2) * max(step(v.y + v.x * .16, 0.), 1. - inside); c = vec3(0.) * inside + mix(m, vec3(1.), .7) * ring * 1.5; c += (swirl * 1.5) * disc * mix(m, vec3(1.), .4) * 1.4; float shade = (1. - inside) * exp(-out1 * 2.6) * smoothstep(2.1, 1.3, r); c += m * shade * swirl * .35; al = max(max(inside, ring), shade * .8); al = max(al, disc * .7); }
  gl_FragColor = vec4(c, clamp(al, 0., 1.)) * uE; ${TAIL}`,
            ),
          ),
          4.65,
        );
      this.orbs.push({ mesh, u, left: 0 });
      this.group.add(mesh);
    }
    // 光の矢。相手を包む球の面に、順に現れて止まり、一斉に中心へ走る
    const shaft = new THREE.CylinderGeometry(1, 1, 1, 4, 6, true);
    {
      const p = shaft.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) + 0.5,
          // 先は鋭いやじり、後ろは細く長い軸
          r = y > 0.99 ? 0 : y > 0.8 ? 1 : y > 0.64 ? 0.35 : 0.24 * (y / 0.64);
        p.setXYZ(i, p.getX(i) * r, y, p.getZ(i) * r);
      }
    }
    const ar = many(shaft, ARROWS, ['iA']);
    seeds(ar.L[0]);
    this.arrows = show(
      new THREE.Mesh(
        ar.g,
        mat(
          this.arrowU,
          `attribute vec4 iA; uniform float uT, uFire, uR; varying float vY, vK, vS;
void main(){ float born = iA.z * uFire * .72, k = clamp((uT - born) / .2, 0., 1.), go = clamp((uT - uFire - iA.w * .3) / .13, 0., 1.); vK = k * (1. - step(1., go)); vY = position.y; vS = iA.w;
  float el = asin(mix(.02, .98, iA.y)), a = iA.x * 6.2832, R = uR * mix(.82, 1.2, iA.w); vec3 d = vec3(cos(el) * sin(a), sin(el), cos(el) * cos(a)); vec3 to = -d, x = normalize(cross(to, vec3(0., 1., .013))), z = cross(x, to);
  float back = (1. - k) * 1.2 + smoothstep(uFire - .22, uFire, uT) * .35 * (1. - step(.001, go)), len = mix(.85, 1.45, iA.w) * (1. + go * 2.2), wide = .05 * (1. - go * .35);
  vec3 c = d * mix(R + back, .15, go * go); c.y += sin(uT * 3. + iA.x * 40.) * .05 * (1. - go); vec3 w = (modelMatrix * vec4(c + x * position.x * wide + z * position.z * wide + to * position.y * len, 1.)).xyz; w.y = max(w.y, .04); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (vK <= 0.) gl_Position = vec4(0., 0., 2., 1.); }`,
          `varying float vY, vK, vS; uniform vec3 uA; uniform float uT; void main(){ vec3 m = pure(uA); float tip = smoothstep(.5, 1., vY), pulse = .8 + .2 * sin(uT * 18. + vS * 30.); vec3 c = mix(m * 1.05, mix(m, vec3(1.), .85) * 2.2, tip) * pulse; float a = smoothstep(0., .5, vY) * .7 + tip * .3; gl_FragColor = vec4(c * a, a * .75) * vK; ${TAIL}`,
        ),
      ),
      4.7,
    );
    // 次元の穴と、そこから走る光線。どちらも同じ種から場所を決める
    const place = `attribute vec4 iA; uniform float uT, uFire, uEnd; uniform vec3 uAim;
vec3 gate(){ float a = iA.x * 6.2832, el = mix(.04, 1.25, iA.y), R = mix(3.6, 5.6, iA.z); return uAim + vec3(cos(el) * sin(a), sin(el) * .95, cos(el) * cos(a)) * R; }
float opened(){ float b = iA.w * uFire * .7; return smoothstep(b, b + .24, uT) * (1. - smoothstep(uEnd + iA.w * .2, uEnd + .3 + iA.w * .2, uT)); }\n`,
      gt = many(quad, GATES, ['iA']);
    seeds(gt.L[0]);
    this.gates = show(
      new THREE.Mesh(
        gt.g,
        mat(
          this.gateU,
          `${place}varying vec2 v; varying float vS, vO; void main(){ v = position.xy * 1.35; vS = iA.w; float o = opened(); vO = o; vec3 g = gate(), d = normalize(uAim - g), x = normalize(cross(vec3(0., 1., .01), d)), y = cross(d, x); float r = mix(.6, 1.05, iA.z) * o; vec3 w = g + (x * position.x + y * position.y * .92) * 1.35 * r; w.y = max(w.y, .03); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
          `varying vec2 v; varying float vS, vO; uniform vec3 uA; uniform float uT; void main(){ float r = length(v), a = atan(v.y, v.x); vec3 m = pure(uA); float w = fbm(vec2(a * 1.6 + r * 4. - uT * 2.4 + vS * 20., r * 3.)), torn = .92 + (fbm(vec2(a * 3. + vS * 9., uT * 1.8)) - .5) * .34, d = r - torn; float hole = smoothstep(.02, -.03, d), rim = exp(-abs(d) * 17.), wisp = smoothstep(.5, .8, w) * hole * smoothstep(.12, .9, r), halo = exp(-max(0., d) * 8.) * (1. - hole) * smoothstep(1.35, 1.1, r);
  float star = step(.988, h1(floor(v * 24. + vS * 50.))) * hole; vec3 c = vec3(.006, .0, .016) * hole + m * wisp * .75 + mix(m, vec3(1.), .55) * rim * 1.5 + m * halo * .5 + star * .9; float al = max(hole * .97, clamp(rim * .9 + halo * .2, 0., 1.)) * smoothstep(1.35, 1.15, r); gl_FragColor = vec4(c * smoothstep(1.35, 1.15, r), al) * step(.01, vO); ${TAIL}`,
        ),
      ),
      4.5,
    );
    const rq = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0),
      ry = many(rq, GATES, ['iA']);
    ry.g.setAttribute('iA', gt.L[0]);
    this.rays = show(
      new THREE.Mesh(
        ry.g,
        mat(
          this.gateU,
          `${place}varying vec2 v; varying float vK, vS; void main(){ v = vec2(position.x, position.y); vS = iA.w; float t = uT - uFire, per = .3, ph = fract(t / per + iA.x * 3.7), last = smoothstep(uEnd - .34, uEnd - .26, uT); vK = step(0., t) * step(uT, uEnd) * max(smoothstep(0., .1, ph) * smoothstep(.62, .3, ph), last) * step(.02, opened());
  vec3 g = gate(), d = normalize(uAim - g); float L = distance(uAim, g) + mix(1.6, .2, last); vec3 q = g + d * position.y * L, s = normalize(cross(d, cameraPosition - q)); float wd = mix(.16, .3, last) * mix(.7, 1.2, iA.z); vec3 w = q + s * position.x * wd; w.y = max(w.y, .03); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
          `varying vec2 v; varying float vK, vS; uniform vec3 uA; uniform float uT; void main(){ vec3 m = pure(uA); float x = abs(v.x), n = fbm(vec2(v.y * 9. - uT * 26., vS * 30.)), core = smoothstep(.26 + n * .08, .08, x), aura = exp(-x * 4.4) * smoothstep(1., .6, x) * (.7 + n * .5); vec3 c = m * aura * 1.2 + mix(m, vec3(1.), .85) * core * 2.4; gl_FragColor = vec4(c, clamp(core * .9 + aura * .3, 0., 1.)) * vK; ${TAIL}`,
        ),
      ),
      4.75,
    );
    // 氷のドーム。角張った面が下から順に張り、砕けると、面ごとに飛び散る。2つ目は、相手を閉じこめる氷
    const ico = new THREE.IcosahedronGeometry(1, 3).toNonIndexed(),
      ip = ico.attributes.position,
      mid = new Float32Array(ip.count * 4);
    for (let i = 0; i < ip.count; i += 3) {
      const c = [0, 1, 2].map(
          (k) => (ip.getComponent(i, k) + ip.getComponent(i + 1, k) + ip.getComponent(i + 2, k)) / 3,
        ),
        s = Math.random();
      for (let k = 0; k < 3; k++) mid.set([...c, s], (i + k) * 4);
    }
    ico.setAttribute('mid', new THREE.BufferAttribute(mid, 4));
    this.domes = [0, 1].map((k) => {
      const u = { uT: this.time, uK: { value: 0 }, uX: { value: 0 }, uS: { value: k }, uW: { value: 1 } },
        mesh = show(
          new THREE.Mesh(
            ico,
            mat(
              u,
              `attribute vec4 mid; uniform float uK, uX, uS, uW; varying vec3 vN, vE, vP; varying float vS, vG;
void main(){ vS = mid.w; float bump = 1. + (mid.w - .5) * mix(.0, .16, uS); vec3 c = mid.xyz * bump, p = position * bump; float late = clamp((uK * 1.5 - (mid.y * .5 + .5) - mid.w * .12) * 6., 0., 1.); vG = late; p = c + (p - c) * late * (1. - uX * .75);
  p += (normalize(mid.xyz + .001) * mix(.5, 1.6, mid.w) * uX + vec3(0., -uX * uX * 1.1, 0.)) * mix(.7, 1.6, uS); vec4 w = modelMatrix * vec4(p, 1.); if (uS < .5) w.y = max(w.y, .02); vP = position * uW; vN = normalize((viewMatrix * vec4(normalize(mix(position, mid.xyz, smoothstep(0., .1, uX)) + (h3v(mid.w) - .5) * .08), 0.)).xyz); vec4 m = viewMatrix * w; vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; if (late <= 0. || (uS < .5 && mid.y < -.02)) gl_Position = vec4(0., 0., 2., 1.); }`.replace(
                'void main()',
                'vec3 h3v(float n){ return fract(sin(vec3(n * 91.7, n * 53.1 + 2., n * 27.3 + 5.)) * 4375.85); }\nvoid main()',
              ),
              `varying vec3 vN, vE, vP; varying float vS, vG; uniform float uX, uS, uT; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec2 q = vec2(atan(vP.x, vP.z) * 3., vP.y * 2.4) + step(.001, uX) * vS * 2.; vec4 c = icy(n, normalize(vE), q, 0.);
  // 羽の形に育った霜と、薄く白くにごった所のむら。上ほど薄い
  float fern = fbm(vec2(q.x * 3.4 + fbm(q * 1.7) * 3., q.y * 8.)), thick = smoothstep(.34, .72, fern + (.35 - vP.y * .16) * (1. - uS)); float a = mix(mix(.16, .62, thick), mix(.4, .8, thick), uS); c.rgb = mix(c.rgb * .6, vec3(.6, .77, .88), thick * .6); a *= (1. - smoothstep(.55, 1., uX)) * vG; gl_FragColor = vec4(c.rgb * a, a); ${TAIL}`,
              { ...GLOW, side: uSide(k) },
            ),
          ),
          k ? 3.2 : 3,
        );
      this.group.add(mesh);
      return { mesh, u, t: 0, sec: 1, grow: 1 };
    });
    // 巨大な氷の刃。つららのように細り、縁は欠けて、こぶが連なる
    const bg = new THREE.CylinderGeometry(1, 1, 1, 7, 9),
      bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i) + 0.5,
        a = Math.atan2(bp.getX(i), bp.getZ(i)),
        lump = 1 + 0.16 * Math.sin(y * 21 + a * 2) + 0.11 * Math.sin(y * 47 + a * 5),
        r = Math.hypot(bp.getX(i), bp.getZ(i)) && (1 - y) ** 0.62 * lump * (0.86 + 0.14 * Math.cos(a * 3));
      bp.setXYZ(i, Math.sin(a) * r + Math.sin(y * 9) * 0.07, y, Math.cos(a) * r * 0.46);
    }
    bg.computeVertexNormals();
    this.blade = many(bg, BLADES, ['iA', 'iB', 'iC']);
    for (let i = 0; i < BLADES; i++) this.blade.L[0].setW(i, -99);
    this.bladeMesh = show(
      new THREE.Mesh(
        this.blade.g,
        mat(
          this.bladeU,
          // iA 根元と生まれる時刻、iB 向きと長さ、iC 太さ・進む距離・ねじり・進む秒数
          `attribute vec4 iA, iB, iC; uniform float uT, uX; varying vec3 vN, vE; varying vec2 vQ; varying float vY, vS;
void main(){ float t = uT - iA.w, k = clamp(t / iC.w, 0., 1.), g = iC.y > 0. ? smoothstep(0., .12, t) : 1. - pow(1. - k, 3.); vec3 d = iB.xyz, x = normalize(cross(d, abs(d.y) > .95 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), z = cross(x, d); float c = cos(iC.z), s = sin(iC.z); vec3 X = x * c + z * s, Z = z * c - x * s;
  float L = iB.w * (iC.y > 0. ? g : g * (1. + .08 * sin(k * 3.14))), e = k * k * (3. - 2. * k); vec3 o = iA.xyz + d * iC.y * e, w = o + X * position.x * iC.x * g + Z * position.z * iC.x * g + d * position.y * L; float fall = max(0., uX); w += (fract(sin(vec3(iC.z * 7., iC.z * 13., iC.z * 5.)) * 437.) - .5) * fall * 3. - vec3(0., fall * fall * 2., 0.);
  vN = normalize((viewMatrix * vec4(X * normal.x + d * normal.y + Z * normal.z * 1.6, 0.)).xyz); vec4 m = viewMatrix * vec4(w, 1.); vE = normalize(-m.xyz); vY = position.y; vS = fract(iC.z * 3.7); vQ = vec2(position.x * 1.6 + vS * 13., position.y * iB.w * 1.5); gl_Position = projectionMatrix * m; if (t < 0. || fall >= 1.) gl_Position = vec4(0., 0., 2., 1.); }`,
          `varying vec3 vN, vE; varying vec2 vQ; varying float vY, vS; uniform float uX; void main(){ if (uX > 0. && h1(floor(vQ * vec2(5., 4.)) + vS) < uX * 1.1) discard; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec4 c = icy(n, normalize(vE), vQ, smoothstep(.22, 0., vY) * .7); gl_FragColor = vec4(c.rgb * 1.04, mix(1., .9, vY)); gl_FragColor.rgb *= gl_FragColor.a; ${TAIL}`,
          { ...GLOW, depthWrite: true },
        ),
      ),
      3.4,
    );
    // ブリザードと風。粒が中心のまわりを巻きながら流れ、速いほど長く伸びる
    const fl = many(quad, FLAKES, ['iA']);
    seeds(fl.L[0]);
    this.flakes = show(
      new THREE.Mesh(
        fl.g,
        mat(
          this.stormU,
          // uC 中心と半径、uV 高さ・回る速さ・上下の速さ・粒の大きさ、uK 始まり・終わり・細長さ・横風
          `attribute vec4 iA; uniform float uT; uniform vec4 uC, uV, uK; varying vec2 v; varying float vO, vS;
vec3 at(float t){ float r = uC.w * sqrt(mix(.02, 1., iA.x)) * (1. + .16 * sin(t * 2. + iA.w * 40.)), a = iA.y * 6.2832 + t * uV.y * mix(1.7, .7, iA.x), y = fract(iA.z + t * uV.z * mix(.7, 1.3, iA.w) / uV.x) * uV.x; return uC.xyz + vec3(sin(a) * r, y, cos(a) * r) + vec3(sin(t * 5. + iA.w * 30.) * .18 + fract(t * .5 + iA.z) * uK.w, sin(t * 4. + iA.x * 50.) * .1, 0.); }
void main(){ v = position.xy; vS = iA.w; float t = uT - uK.x; vO = smoothstep(0., .25, t - iA.z * .25) * (1. - smoothstep(uK.y - .4, uK.y, t)); vec3 p = at(t), d = at(t + .02) - p; d.y = uV.z * mix(.7, 1.3, iA.w) * .02; vec4 m = viewMatrix * vec4(p, 1.); vec2 g = (viewMatrix * vec4(d, 0.)).xy; float sp = length(g); g = sp > 1e-5 ? g / sp : vec2(0., 1.); float s = uV.w * mix(.4, 1.5, iA.w * iA.w); vO *= smoothstep(.5, 1.6, -m.z); m.xy += g * position.y * s * (1. + uK.z * sp * 18.) + vec2(g.y, -g.x) * position.x * s; gl_Position = projectionMatrix * m; if (vO <= 0. || p.y < .02) gl_Position = vec4(0., 0., 2., 1.); }`,
          `varying vec2 v; varying float vO, vS; uniform vec3 uA, uB; uniform float uO; void main(){ float r = length(v), a = smoothstep(1., .25, r) * vO * mix(.55, 1., vS) * uO; vec3 c = mix(uA, uB, step(.45, vS)); gl_FragColor = vec4(c * a, a * .8); ${TAIL}`,
        ),
      ),
      4.68,
    );
    // 稲妻。2点の間を、折れながら走る。瞬くたびに道が変わる
    this.arc = many(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), ARCS, ['iA', 'iB', 'iC']);
    for (let i = 0; i < ARCS; i++) this.arc.L[0].setW(i, -99);
    this.arcMesh = show(
      new THREE.Mesh(
        this.arc.g,
        mat(
          this.arcU,
          nearer(
            `attribute vec4 iA, iB, iC; uniform float uT; varying vec2 v; varying float vK, vS, vL, vW; void main(){ vW = iC.x; float k = (uT - iA.w) / iB.w; vK = k; v = position.xy; vS = iC.y + floor(k * 5.) * 7.3; vec3 d = iB.xyz - iA.xyz; vL = length(d); d /= max(vL, .001); vec3 p = iA.xyz + d * position.y * vL, s = normalize(cross(d, cameraPosition - p)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * iC.x, 1.); if (k < 0. || k >= 1.) gl_Position = vec4(0., 0., 2., 1.); }`,
          ),
          `varying vec2 v; varying float vK, vS, vL, vW; uniform vec3 uA, uB; void main(){ float y = v.y * max(3., vL * 1.6), ends = smoothstep(0., .1, v.y) * smoothstep(1., .9, v.y), o = ((fbm(vec2(y, vS)) - .5) * 1.7 + (ns(vec2(y * 4., vS * 2.)) - .5) * .35) * ends, o2 = ((fbm(vec2(y * 1.3, vS + 40.)) - .5) * 2.6) * ends; float d = abs(v.x - o), e = min(d, abs(v.x - o2) * 2.2 + .02), life = (1. - smoothstep(.45, 1., vK)) * (.6 + .4 * h1(vec2(vS, 3.))), w = e * vW, core = smoothstep(.034, .008, w), aura = (exp(-w * 22.) * .5 + exp(-e * 5.) * .07) * smoothstep(1., .6, abs(v.x)); vec3 c = pure(uA) * aura * 1.25 + mix(uB, vec3(1.), .7) * core * 2.3; gl_FragColor = vec4(c, clamp(core + aura * .3, 0., 1.)) * life; ${TAIL}`,
        ),
      ),
      4.74,
    );
    // 飛ぶ斬撃。刃の通った弧が、そのまま三日月の形で走る
    const arc = new THREE.PlaneGeometry(2, 1, 48, 6).translate(0, 0.5, 0);
    this.moons = Array.from({ length: 4 }, () => {
      const u = {
          uT: this.time,
          uK: { value: 0 },
          uB: { value: 1 },
          /** 風の刃は、ほぼ透けて、縁の1本だけが光る */ uW: { value: 0 },
          uA: { value: new THREE.Color() },
          uC: { value: new THREE.Color() },
        },
        mesh = show(
          new THREE.Mesh(
            arc,
            mat(
              u,
              // 板の x を弧の角度、y を外の刃から内への深さに使う
              `varying vec2 v; uniform float uK, uB; void main(){ v = vec2(position.x, position.y); float a = position.x * 1.32 * min(1., .35 + uK * 5.), thin = (1. - position.x * position.x), r = 1. - position.y * .5 * thin; vec3 p = vec3(sin(a) * r, 0., cos(a) * r - .55); p.y = (position.y - .3) * .05 * sin(position.x * 3.); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
              `varying vec2 v; uniform vec3 uA, uC; uniform float uT, uK, uB, uW; void main(){ vec3 m = pure(uA), h = pure(uC); float fine = max(.022, fwidth(v.y) * 1.1), edge = mix(exp(-v.y * 13.), exp(-v.y / fine) * min(1., .03 / fine), uW), body = pow(max(0., 1. - v.y), 1.6) * mix(1., .2, uW), n = fbm(vec2(v.x * 3. + uT, v.y * 7. - uT * 5.)), st = ns(vec2(v.x * 26., v.y * 2. - uT * 6.)); float a = body * (.35 + n * .6 + st * .22) * smoothstep(1., .8, abs(v.x)); a = max(a, edge); a *= smoothstep(0., .06, uK) * (1. - smoothstep(.7, 1., uK)); a *= smoothstep(1., .93, abs(v.x));
  vec3 c = mix(m * .55, m * 1.15, n) * body * uB + mix(h, vec3(1.), .7) * edge * mix(2.3, 1.15, uW); gl_FragColor = vec4(c, 1.) * a; gl_FragColor.a = a * .86; ${TAIL}`,
            ),
          ),
          4.72,
        );
      this.group.add(mesh);
      return { mesh, u, t: 0, sec: 1, v: new THREE.Vector3() };
    });
    // 焼けこげた床。真っ黒になり、割れ目に火が残る
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.scorchMesh = show(
      new THREE.Mesh(
        flat,
        mat(
          this.scorchU,
          'varying vec2 v; varying vec2 vW; void main(){ v = uv * 2. - 1.; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
          `varying vec2 v; varying vec2 vW; uniform float uK, uX, uT; void main(){ float r = length(v), n = fbm(vW * .7), g = fbm(vW * 2.3 + n * 2.), e = uK * (.86 + n * .22); float on = smoothstep(e, e - .2, r + (g - .5) * .16) * (1. - uX); float vein = smoothstep(.055, .0, abs(ns(vW * 1.3 + g * 1.5) - .5)) + smoothstep(.04, .0, abs(ns(vW * 3.4 + 7.) - .5)) * .6, hot = vein * (.55 + .45 * sin(uT * 3. + n * 20.)) * smoothstep(1.1, .1, r) * (1. - uX), front = smoothstep(.16, 0., abs(r - e + .06)) * step(uK, .985);
  vec3 c = vec3(.018, .014, .013) * (.6 + g) + burn(clamp(hot * .85, 0., 1.)) * hot + burn(.8) * front * .8; float a = on * mix(.9, .74, g); gl_FragColor = vec4(c * a + burn(.7) * front * .5, a); ${TAIL}`,
        ),
      ),
      0.9,
    );
    this.scorchMesh.position.y = GROUND.crack;
    // 重力の柱。暗い空気が、筋になって床へ落ち続ける
    const tube = new THREE.CylinderGeometry(1, 1.12, 1, 40, 1, true).translate(0, 0.5, 0);
    this.weightMesh = show(
      new THREE.Mesh(
        tube,
        mat(
          this.weightU,
          'varying vec2 v; varying vec3 vN, vE; void main(){ v = uv; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
          `varying vec2 v; varying vec3 vN, vE; uniform float uK, uX, uT; void main(){ float f = abs(dot(normalize(vN), normalize(vE))), y = v.y + uT * 2.6, s = ns(vec2(v.x * 90., y * 1.3)) * .6 + ns(vec2(v.x * 210., y * 2.6)) * .4, line = smoothstep(.66, .86, s), dark = smoothstep(.0, .5, fbm(vec2(v.x * 22., y * .8))); float on = uK * (1. - uX) * smoothstep(1., .55, v.y) * smoothstep(0., .4, f); vec3 c = vec3(.012, .004, .03) * dark + vec3(.5, .28, 1.) * line * .85 + vec3(.32, .12, .8) * smoothstep(.2, .0, v.y) * .5; gl_FragColor = vec4(c, clamp(dark * .34 + line * .3, 0., 1.)) * on; ${TAIL}`,
        ),
      ),
      4.3,
    );
    // 右腕の包帯。手首の側からほどけ、らせんを描いて宙へ流れる
    const TURNS = 11,
      band = new THREE.PlaneGeometry(1, 1, 260, 1).translate(0.5, 0, 0);
    this.wrapMesh = show(
      new THREE.Mesh(
        band,
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: this.wrapU,
          vertexShader: `uniform float uK, uT; varying vec2 v; varying vec3 vN; varying float vD;
vec3 on(float s, float w){ float a = s * ${TURNS.toFixed(1)} * 6.2832, y = mix(-.27, -.015, s) + w * .034, r = mix(.044, .058, s) + .003 * sin(s * 40.); return vec3(sin(a) * r, y, cos(a) * r); }
vec3 at(float s, float w){ vec3 p = on(s, w); float free = max(0., uK * 1.12 - s); if (free <= 0.) return p; vec3 q = on(uK * 1.12, w); float k = free * 2.6, a = s * 38. + uT * 2.5; vec3 fly = q + vec3(-.35 * k + sin(a) * .11 * min(1., k * 3.), .1 * sin(k * 5. + uT * 4.) - .22 * k * k, .28 * k + cos(a) * .11 * min(1., k * 3.)); return mix(p, fly, smoothstep(0., .05, free)); }
void main(){ float s = position.x, w = position.y; vec3 p = at(s, w), d = normalize(at(s + .003, w) - p + vec3(1e-5)), b = at(s, w + .5) - p; vN = normalize(normalMatrix * normalize(cross(d, b + vec3(1e-5)))); v = vec2(s * 260., w + .5); vD = max(0., uK * 1.12 - s); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
          fragmentShader: `varying vec2 v; varying vec3 vN; varying float vD; void main(){ if (vD > .62 + .2 * sin(v.x)) discard; float l = .62 + .38 * abs(dot(normalize(vN), normalize(vec3(-.3, .8, .5)))), weave = .94 + .06 * sin(v.x * 6.) * sin(v.y * 60.), hem = smoothstep(.0, .1, v.y) * smoothstep(1., .9, v.y); gl_FragColor = vec4(vec3(.86, .83, .76) * l * weave * mix(.72, 1., hem), 1.);\n#include <colorspace_fragment>\n}`,
        }),
      ),
      0,
    );
    this.group.add(
      this.flakes,
      this.arcMesh,
      this.moteMesh,
      this.arrows,
      this.gates,
      this.rays,
      this.bladeMesh,
      this.scorchMesh,
      this.weightMesh,
    );
  }

  /** 霊力の玉を n 個、半径 r の外から1点へ集める */
  gather(x: number, y: number, z: number, n: number, r: number, el: Hue, sec = 0.62) {
    const t = this.time.value,
      [A, B, D] = this.mote.L;
    for (let i = 0; i < n; i++) {
      if (Math.random() > 0.4 + 0.6 * this.spray) continue;
      const k = this.moteI++ % MOTES,
        a = rand(0, 6.283),
        e = rand(-0.85, 0.95),
        c = Math.sqrt(1 - e * e) * r * rand(0.75, 1.15),
        life = sec * rand(0.75, 1.3);
      A.setXYZW(k, x, y, z, t);
      B.setXYZW(k, Math.cos(a) * c, Math.max(0.1 - y, e * r), Math.sin(a) * c, life);
      C.set(i % 3 ? el.a : el.b);
      D.setXYZW(k, C.r, C.g, C.b, Math.random());
      this.moteEnd = Math.max(this.moteEnd, t + life);
    }
    for (const q of [A, B, D]) q.needsUpdate = true;
    this.moteMesh.visible = true;
  }
  /** 玉を置く。毎コマ呼ぶ間だけ見え、呼ばなくなると消える。i は使う玉の番号 */
  orb(i: number, kind: OrbKind, x: number, y: number, z: number, r: number, color: number, power = 1) {
    const o = this.orbs[i];
    o.mesh.position.set(x, y, z);
    o.mesh.scale.setScalar(Math.max(0.001, r));
    o.u.uK.value = kind;
    o.u.uE.value = power;
    o.u.uA.value.set(color);
    o.left = 0.05;
    o.mesh.visible = true;
  }
  /** 無数の光の矢で囲み、fire 秒後に一斉に放つ */
  siege(p: P3, r: number, fire: number, color: number) {
    this.arrows.position.set(p.x, p.y, p.z);
    this.arrowU.uT.value = 0;
    this.arrowU.uFire.value = fire;
    this.arrowU.uR.value = r;
    this.arrowU.uA.value.set(color);
    (this.arrows.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(
      ARROWS * (0.5 + 0.5 * this.spray),
    );
    this.arrowEnd = fire + 0.5;
    this.arrows.visible = true;
  }
  /** 次元の穴を開き、fire 秒後から end 秒まで、光線を撃ち込む */
  rift(p: P3, fire: number, end: number, color: number) {
    this.gateU.uT.value = 0;
    this.gateU.uFire.value = fire;
    this.gateU.uEnd.value = end;
    this.gateU.uAim.value.set(p.x, p.y, p.z);
    this.gateU.uA.value.set(color);
    this.gates.visible = this.rays.visible = true;
  }
  /** 氷で覆う。i=0 は半径 r のドーム、1 は高さ h の相手を閉じこめる氷。sec 秒で砕ける */
  dome(i: 0 | 1, x: number, z: number, r: number, h: number, sec: number, grow = i ? 0.4 : 0.95) {
    const d = this.domes[i];
    d.grow = grow;
    d.mesh.position.set(x, i ? h / 2 : 0, z);
    d.mesh.scale.set(r, i ? h / 2 : h, r);
    d.u.uW.value = i ? 0.7 : 1.7;
    d.t = 0;
    d.sec = sec;
    d.mesh.visible = true;
  }
  /** 氷の刃を1本。床から突き出すときは far を 0、宙を走らせるときは進む距離 */
  spear(p: P3, dir: P3, len: number, wide: number, late: number, far = 0, sec = 0.16) {
    const [A, B, D] = this.blade.L,
      k = this.bladeI++ % BLADES;
    V.set(dir.x, dir.y, dir.z).normalize();
    A.setXYZW(k, p.x, p.y, p.z, this.time.value + late);
    B.setXYZW(k, V.x, V.y, V.z, len);
    D.setXYZW(k, wide, far, rand(0, 6.28), sec);
    for (const q of [A, B, D]) q.needsUpdate = true;
    this.bladeCut = 99;
    this.bladeU.uX.value = 0;
    this.bladeMesh.visible = true;
  }
  /** 氷を、まとめて砕く */
  shatter() {
    for (const d of this.domes) d.sec = Math.min(d.sec, d.t);
    this.bladeCut = 0;
  }
  /**
   * 飛ぶ斬撃。dir は走る向き、roll は刃の傾き（0 で水平、1.57 で縦）、size は弧の半径。
   * dark を小さくすると、縁だけが光る黒い刃になる
   */
  slash(
    p: P3,
    dir: THREE.Vector3Like,
    roll: number,
    size: number,
    speed: number,
    sec: number,
    el: Hue,
    dark = 1,
    clear = 0,
  ) {
    const m = this.moons[this.moonI++ % this.moons.length];
    V.set(dir.x, dir.y, dir.z).normalize();
    m.v.copy(V).multiplyScalar(speed);
    m.mesh.position.set(p.x, p.y, p.z);
    m.mesh.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3().crossVectors(UP, V).normalize(),
        new THREE.Vector3().crossVectors(V, new THREE.Vector3().crossVectors(UP, V)).normalize(),
        V,
      ),
    );
    m.mesh.quaternion.multiply(Q.setFromAxisAngle(V.set(0, 0, 1), roll));
    m.mesh.scale.setScalar(size);
    m.u.uA.value.set(el.a);
    m.u.uC.value.set(el.b);
    m.u.uB.value = dark;
    m.u.uW.value = clear;
    m.u.uK.value = 0;
    m.t = 0;
    m.sec = sec;
    m.mesh.visible = true;
  }
  /** 半径 r の床を、sec 秒のあいだこがす */
  scorch(x: number, z: number, r: number, sec: number) {
    this.scorchMesh.position.set(x, GROUND.crack, z);
    this.scorchMesh.scale.set(r, 1, r);
    this.scorchT = 0;
    this.scorchSec = sec;
    this.scorchMesh.visible = true;
  }
  /** 重力の柱を、sec 秒立てる */
  weight(x: number, z: number, r: number, h: number, sec: number) {
    this.weightMesh.position.set(x, 0, z);
    this.weightMesh.scale.set(r, h, r);
    this.weightT = 0;
    this.weightSec = sec;
    this.weightMesh.visible = true;
  }
  /** 右の前腕に包帯を巻く。k はほどけた量（0〜1）。null で外す */
  wrap(bone: THREE.Object3D | null, k = 0) {
    if (!bone) {
      this.wrapMesh.visible = false;
      this.wrapMesh.removeFromParent();
      return;
    }
    if (this.wrapMesh.parent !== bone) {
      bone.add(this.wrapMesh);
      // 前腕の長さに合わせ、手の甲まで巻く
      const hand = bone.children.find((q) => (q as THREE.Bone).isBone);
      this.wrapMesh.scale.y = ((hand ? -hand.position.y : 0.25) / 0.25) * 1.14;
    }
    this.wrapU.uK.value = k;
    this.wrapMesh.visible = k < 1.7;
  }
  /**
   * ブリザードや風。中心のまわりを巻く粒を、sec 秒流す。
   * spin は回る速さ、rise は上へ（負なら降る）、size は粒の大きさ、long は速さで伸びる度合い、side は横風
   */
  storm(
    p: P3,
    r: number,
    h: number,
    sec: number,
    el: Hue,
    { spin = 3, rise = -1.6, size = 0.035, long = 1, side = 0, solid = 1 } = {},
  ) {
    const u = this.stormU,
      t = this.time.value;
    u.uC.value.set(p.x, p.y, p.z, r);
    u.uV.value.set(h, spin, rise, size);
    u.uK.value.set(t, sec, long, side);
    u.uA.value.set(el.a);
    u.uB.value.set(el.b);
    u.uO.value = solid;
    this.stormEnd = t + sec;
    (this.flakes.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(
      FLAKES * (0.4 + 0.6 * this.spray),
    );
    this.flakes.visible = true;
  }
  /** 暗転の幕の後ろへ、吹雪を下げる */
  dim(on: boolean) {
    this.snowOrder ??= this.flakes.renderOrder;
    this.flakes.renderOrder = on ? 3.4 : this.snowOrder;
  }
  private snowOrder?: number;
  /** ブリザードの中心を動かす */
  stormAt(x: number, y: number, z: number) {
    this.stormU.uC.value.set(x, y, z, this.stormU.uC.value.w);
  }
  /** a から b へ走る稲妻。wide は揺れ幅（m） */
  bolt(a: P3, b: P3, el: Hue, wide = 0.3, sec = 0.2) {
    const [A, B, D] = this.arc.L,
      k = this.arcI++ % ARCS,
      t = this.time.value;
    A.setXYZW(k, a.x, a.y, a.z, t);
    B.setXYZW(k, b.x, b.y, b.z, sec);
    D.setXYZW(k, wide, rand(0, 90), 0, 0);
    for (const q of [A, B, D]) q.needsUpdate = true;
    this.arcU.uA.value.set(el.a);
    this.arcU.uB.value.set(el.b);
    this.arcEnd = Math.max(this.arcEnd, t + sec);
    this.arcMesh.visible = true;
  }
  /** 1点から四方へ弾ける稲妻 */
  crackle(p: P3, n: number, r: number, el: Hue, sec = 0.22) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.6, 1.1),
        l = r * rand(0.55, 1.1);
      this.bolt(
        p,
        {
          x: p.x + Math.cos(a) * Math.cos(e) * l,
          y: Math.max(0.05, p.y + Math.sin(e) * l),
          z: p.z + Math.sin(a) * Math.cos(e) * l,
        },
        el,
        l * 0.22,
        sec * rand(0.7, 1.2),
      );
    }
  }
  clear() {
    for (const o of this.orbs) o.mesh.visible = false;
    for (const d of this.domes) d.mesh.visible = false;
    for (const m of this.moons) m.mesh.visible = false;
    for (const m of [
      this.moteMesh,
      this.arrows,
      this.gates,
      this.rays,
      this.bladeMesh,
      this.scorchMesh,
      this.weightMesh,
      this.flakes,
      this.arcMesh,
    ])
      m.visible = false;
    for (let i = 0; i < BLADES; i++) this.blade.L[0].setW(i, 1e6);
    this.blade.L[0].needsUpdate = true;
    this.wrap(null);
  }
  update(dt: number) {
    const t = (this.time.value += dt);
    if (this.moteMesh.visible && t > this.moteEnd) this.moteMesh.visible = false;
    for (const o of this.orbs) if (o.mesh.visible && (o.left -= dt) < 0) o.mesh.visible = false;
    if (this.arrows.visible && (this.arrowU.uT.value += dt) > this.arrowEnd) this.arrows.visible = false;
    if (this.gates.visible && (this.gateU.uT.value += dt) > this.gateU.uEnd.value + 0.6)
      this.gates.visible = this.rays.visible = false;
    if (this.flakes.visible && t > this.stormEnd) this.flakes.visible = false;
    if (this.arcMesh.visible && t > this.arcEnd) this.arcMesh.visible = false;
    for (const d of this.domes) {
      if (!d.mesh.visible) continue;
      d.t += dt;
      d.u.uK.value = Math.min(1, d.t / d.grow) * 1.2;
      d.u.uX.value = Math.max(0, (d.t - d.sec) / 0.9);
      if (d.u.uX.value > 1) d.mesh.visible = false;
    }
    if (this.bladeMesh.visible && this.bladeCut < 99) {
      this.bladeCut += dt;
      this.bladeU.uX.value = this.bladeCut / 0.7;
      if (this.bladeCut > 0.7) {
        this.bladeMesh.visible = false;
        for (let i = 0; i < BLADES; i++) this.blade.L[0].setW(i, 1e6);
        this.blade.L[0].needsUpdate = true;
      }
    }
    for (const m of this.moons) {
      if (!m.mesh.visible) continue;
      m.t += dt;
      m.u.uK.value = m.t / m.sec;
      m.mesh.position.addScaledVector(m.v, dt);
      if (m.t > m.sec) m.mesh.visible = false;
    }
    if (this.scorchMesh.visible) {
      this.scorchT += dt;
      this.scorchU.uK.value = 1 - (1 - Math.min(1, this.scorchT / 0.7)) ** 2;
      this.scorchU.uX.value = Math.max(0, (this.scorchT - this.scorchSec) / 0.8);
      if (this.scorchU.uX.value > 1) this.scorchMesh.visible = false;
    }
    if (this.weightMesh.visible) {
      this.weightT += dt;
      this.weightU.uK.value = Math.min(1, this.weightT / 0.3);
      this.weightU.uX.value = Math.max(0, (this.weightT - this.weightSec) / 0.25);
      if (this.weightU.uX.value > 1) this.weightMesh.visible = false;
    }
  }
}
/** ドームは内側だけを描き、中の2人を隠さない */
function uSide(k: number) {
  return k ? THREE.DoubleSide : THREE.BackSide;
}
