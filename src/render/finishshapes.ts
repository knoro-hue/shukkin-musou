import * as THREE from 'three';
import type { Palette } from '../config/finish';
import { BLEND, END, NOISE, UNDER } from './blaze';
import { SPARE } from './glare';

/**
 * 締めの光の形。どれも起動時に1度だけ作り、値を差し替えて使い回す。
 * 1種類は1回で描く（インスタンス描画）。色は足し算せず、影・主・芯の3段と、はっきりした縁で塗る。
 *
 * どのシェーダーも、同じ時計の値だけを見て動く：
 *   uF  放つ段階の進み（0〜1）。1 で相手に届く
 *   uH  当たる瞬間を 0 とした秒
 *   uX  欠けて消える進み（0〜1）
 *   uT  揺らぎ用の時刻（決めたコマ数で刻んである）
 */
export const CLOCK = { uF: { value: 0 }, uH: { value: -9 }, uX: { value: 0 }, uT: { value: 0 } };
const INK = {
  uDeep: { value: new THREE.Color() },
  uMain: { value: new THREE.Color() },
  uCore: { value: new THREE.Color() },
  uRim: { value: new THREE.Color() },
};
export const paint = (p: Palette) => {
  INK.uDeep.value.set(p.deep);
  INK.uMain.value.set(p.main);
  INK.uCore.value.set(p.core);
  INK.uRim.value.set(p.rim);
};
export const HEAD = `varying vec2 v; varying vec3 vN, vE, vB; varying float vS;
uniform float uF, uH, uX, uT; uniform vec3 uDeep, uMain, uCore, uRim;\n`;
const VERT = `attribute vec4 iA, iB, iC; attribute vec3 aB;
float back(float k){ k = clamp(k, 0., 1.) - 1.; return 1. + k * k * (2.7 * k + 1.7); }
vec3 perp(vec3 d){ return normalize(cross(d, abs(d.y) > .95 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))); }
void put(vec3 w, vec3 n){ vec4 m = viewMatrix * vec4(w, 1.); vN = normalize((viewMatrix * vec4(n, 0.)).xyz); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }\n`;
/** x の大きい所ほど芯に近い。芯は白く抜けて、にじむ。rim は縁 */
export const TONE = `vec3 tone(float x){ return mix(mix(uDeep, uMain, smoothstep(.08, .56, x)), uCore * 1.25, smoothstep(.56, .95, x)); }\n`;

export function material(
  vs: string,
  fs: string,
  o: Partial<THREE.ShaderMaterialParameters> & { under?: boolean } = {},
) {
  const { under, uniforms, ...rest } = o;
  return new THREE.ShaderMaterial({
    ...(under ? UNDER : BLEND),
    ...rest,
    uniforms: { ...SPARE, ...CLOCK, ...INK, ...uniforms },
    vertexShader: HEAD + vs,
    fragmentShader: `${HEAD}${NOISE}\n${TONE}void main(){ ${fs}${under ? '' : END}}`,
  });
}
/** 同じ形をまとめて描く層 */
class Layer {
  readonly mesh: THREE.Mesh;
  private g: THREE.InstancedBufferGeometry;
  private L: THREE.InstancedBufferAttribute[];
  constructor(
    base: THREE.BufferGeometry,
    readonly max: number,
    vs: string,
    fs: string,
    order: number,
    o: Parameters<typeof material>[2] = {},
  ) {
    const g = (this.g = new THREE.InstancedBufferGeometry());
    g.index = base.index;
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    if (!g.attributes.aB)
      g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    this.L = ['iA', 'iB', 'iC'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material(`${VERT}void main(){ v = uv; vB = aB; ${vs} }`, fs, o));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }
  add(...q: readonly (readonly [number, number, number, number])[]) {
    const i = this.g.instanceCount;
    if (i >= this.max) return;
    this.L.forEach((a, k) => {
      a.set(q[k] ?? [0, 0, 0, 0], i * 4);
      a.needsUpdate = true;
    });
    this.g.instanceCount = i + 1;
    this.mesh.visible = true;
  }
  clear() {
    this.g.instanceCount = 0;
    this.mesh.visible = false;
  }
}

/** 先のとがった六角柱。aB は、面のふちまでの近さ（0 でふち）。面ごとに向きを持たせて、角張って見せる */
function prism() {
  const P: number[] = [],
    N: number[] = [],
    U: number[] = [],
    B: number[] = [],
    n = new THREE.Vector3(),
    at = (i: number, y: number, r: number) =>
      new THREE.Vector3(Math.cos((i / 6) * 6.28318) * r, y, Math.sin((i / 6) * 6.28318) * r),
    // 先は中心からずらし、結晶らしく片側へ寄せる
    tip = new THREE.Vector3(0.22, 1, 0.12),
    tri = (a: THREE.Vector3[], uv: number[][], b: number[][]) => {
      n.crossVectors(a[2].clone().sub(a[0]), a[1].clone().sub(a[0])).normalize();
      a.forEach((p, i) => {
        P.push(p.x, p.y, p.z);
        N.push(n.x, n.y, n.z);
        U.push(...uv[i]);
        B.push(...b[i]);
      });
    };
  for (let i = 0; i < 6; i++) {
    const [a, b, c, d] = [at(i, 0, 1), at(i + 1, 0, 1), at(i + 1, 0.74, 0.8), at(i, 0.74, 0.8)],
      f = i / 6;
    tri(
      [a, b, c],
      [
        [f, 0],
        [f + 0.16, 0],
        [f + 0.16, 0.74],
      ],
      [
        [0, 1, 1],
        [1, 0, 1],
        [1, 0, 0],
      ],
    );
    tri(
      [a, c, d],
      [
        [f, 0],
        [f + 0.16, 0.74],
        [f, 0.74],
      ],
      [
        [0, 1, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
    );
    tri(
      [d, c, tip],
      [
        [f, 0.74],
        [f + 0.16, 0.74],
        [f + 0.08, 1],
      ],
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    );
  }
  return geometry(P, N, U, B);
}
export function geometry(P: number[], N: number[], U: number[], B: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
  return g;
}
/** 矢。+y が進む向きで、先が 0。四角錐の矢じり・細い軸・2枚の羽。uv.y は、1 矢じり / 0 軸と羽 */
function arrow() {
  const P: number[] = [],
    N: number[] = [],
    U: number[] = [],
    B: number[] = [],
    n = new THREE.Vector3(),
    tri = (
      a: number[],
      b: number[],
      c: number[],
      k: number,
      edge = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    ) => {
      const [p, q, r] = [a, b, c].map((s) => new THREE.Vector3(...s));
      n.crossVectors(q.clone().sub(p), r.clone().sub(p)).normalize();
      [p, q, r].forEach((s, i) => {
        P.push(s.x, s.y, s.z);
        N.push(n.x, n.y, n.z);
        U.push(0, k);
        B.push(...edge[i]);
      });
    },
    R = 0.15;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.28318,
      b = ((i + 1) / 4) * 6.28318,
      A = [Math.sin(a) * R, -0.62, Math.cos(a) * R],
      C = [Math.sin(b) * R, -0.62, Math.cos(b) * R],
      s = 0.17;
    tri(A, C, [0, 0, 0], 1);
    // 後ろへ切れ込む返し
    tri(C, A, [0, -0.44, 0], 1);
    const a1 = [A[0] * s, -0.45, A[2] * s],
      c1 = [C[0] * s, -0.45, C[2] * s],
      a2 = [A[0] * s, -2.1, A[2] * s],
      c2 = [C[0] * s, -2.1, C[2] * s],
      flat = [
        [1, 1, 1],
        [1, 1, 1],
        [1, 1, 1],
      ];
    tri(a2, c2, c1, 0, flat);
    tri(a2, c1, a1, 0, flat);
    // 羽
    tri([0, -1.6, 0], [A[0] * 1.1, -2.3, A[2] * 1.1], [0, -2.05, 0], 0.5);
  }
  return geometry(P, N, U, B);
}
/** 縦に刻んだ帯。x=横（−1〜1） y=長さ（0〜1） */
const strip = (n: number) => new THREE.PlaneGeometry(2, 1, 1, n).translate(0, 0.5, 0);

export type Shapes = ReturnType<typeof shapes>;
/** 全部の形。1度だけ呼ぶ */
export function shapes() {
  const bob = { uR: { value: 1 }, uC: { value: new THREE.Vector3() } },
    /** 氷柱。iA=根元xyz,高さ iB=傾く向き,傾き,遅れ(0〜1),種 iC=太さ */
    pillars = new Layer(
      prism(),
      14,
      `float grow = back((uF * 1.12 - iB.z) / .2), sn = uX * uX; vS = iB.w;
       vec3 p = position * vec3(iC.x, iA.w * max(grow, .001), iC.x), n = normal; p += n * sn * .22 + vec3(0., sn * .1 * fract(iB.w * 7.), 0.);
       vec3 up = normalize(vec3(sin(iB.x) * sin(iB.y), cos(iB.y), cos(iB.x) * sin(iB.y))), sx = perp(up), sz = cross(sx, up);
       vec3 w = iA.xyz + sx * p.x + up * p.y + sz * p.z; if (grow <= 0.) w.y = -50.; put(w, sx * n.x + up * n.y + sz * n.z);`,
      // 透けた氷。奥の青、中を走るひび、根元の霜、縁に集まる光。消えるときは、角張った塊で欠ける
      `float e = min(vB.x, min(vB.y, vB.z)), y = v.y; vec3 n = normalize(vN); float f = pow(1. - abs(dot(n, normalize(vE))), 2.4), l = dot(n, normalize(vec3(-.4, .8, .45)));
       vec2 q = vec2(v.x * 9. + vS * 13., y * 7.); float w = fbm(q * .7), veil = fbm(q + w * 2.2), crack = smoothstep(.05, .0, abs(ns(q * 1.7 + w * 1.6) - .5)) * .8 + smoothstep(.03, .0, abs(ns(q * 4.1 + 5.) - .5)) * .4;
       float keep = uX <= 0. ? 1. : step(uX * 1.08, h1(floor(vec2(v.x * 26., y * 14.) + vS * 9.)) * .75 + y * .25); if (keep < .5) discard;
       vec3 deep = mix(uDeep, uMain, .35), pale = mix(uMain, vec3(1.), .62), c = mix(deep, uMain, smoothstep(.25, .75, veil)); c = mix(c, pale, smoothstep(-.1, .9, l) * .55 + f * .6); c += crack * .34 * pale;
       c = mix(c, vec3(.93, .98, 1.), smoothstep(.34, .0, y + (veil - .5) * .3) * .8); c += vec3(1.) * (smoothstep(.045, .0, e) * .35 + pow(max(0., l), 14.) * .9); gl_FragColor = vec4(c, 1.) * mix(.97, .8, y * (1. - f));`,
      4,
      { side: THREE.FrontSide, depthWrite: true },
    ),
    // 矢の位置。放つ段階の終わり（uF=1）に、最後の1本がちょうど届く
    fly = `float k = (uF * 1.0001 - iB.w) / iC.x; vec3 path = iB.xyz - iA.xyz; float len = length(path); vec3 d = path / len, s = perp(d), t = cross(s, d);`,
    /** 矢。iA=出どころxyz,大きさ iB=着く所xyz,放つ時刻(0〜1) iC=飛ぶ長さ(0〜1),種 */
    arrows = new Layer(
      arrow(),
      18,
      `${fly} vS = iC.y; float in_ = clamp(k, 0., 1.), z = iA.w * step(0., k); vec3 p = position; p.y *= mix(1.7, 1., step(1., k)); vec3 w = iA.xyz + d * (len * in_ + p.y * z) + (s * p.x + t * p.z) * z; put(w, s * normal.x + d * normal.y + t * normal.z);`,
      `float e = min(vB.x, min(vB.y, vB.z)), f = abs(dot(normalize(vN), vec3(.4, .5, .77))), head = step(.75, v.y);
       float keep = uX <= 0. ? 1. : gone(ns(vB.xy * 9. + vS * 7.), uX); vec3 c = head > .5 ? mix(uRim, uCore, ed(.1, e)) : uCore; c = mix(c, uMain, head * step(f, .32) * ed(.1, e)); gl_FragColor = vec4(c, 1.) * keep;`,
      6,
    ),
    /** 矢に巻き付く螺旋の帯。値は矢と同じで、iC.z=巻く半径 iC.w=巻き始め */
    ribbons = new Layer(
      strip(46),
      36,
      `${fly} float y = position.y, u = k * 1. - (1. - y) * .62, on = clamp(u, 0., 1.); vS = (u < 0. || u > 1.) ? 0. : sin(y * 3.1416);
       float a = y * 15. - k * 9. + iC.w, r = iC.z * (1. - y) * (.4 + .6 * y) * 2.4; vec3 o = s * cos(a) + t * sin(a), w = iA.xyz + d * len * on + o * r;
       vec3 side = normalize(cross(d + (t * cos(a) - s * sin(a)) * .8, cameraPosition - w)); put(w + side * position.x * .05 * iA.w * vS, d);`,
      `float x = abs(v.x * 2. - 1.), a = step(.04, vS) * gone(ns(vec2(v.x * 3., v.y * 26.)), max(uX, smoothstep(.75, 0., v.y) * .55)); gl_FragColor = vec4(mix(uCore, uRim, ed(.45, x)), 1.) * a;`,
      5,
    ),
    /** 断絶線。iA=中心xyz,傾き iB=長さ,太さ,遅れ(秒),反り */
    slashes = new Layer(
      new THREE.PlaneGeometry(2, 2, 32, 1),
      14,
      `float a = iA.w, x = position.x; vS = iB.z; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
       vec3 d = r * cos(a) + u * sin(a), n = u * cos(a) - r * sin(a); float t = uH - iB.z, open = t < 0. ? 0. : 1. + .9 * exp(-t * 16.) - .35 * smoothstep(.1, .35, t);
       put(iA.xyz + d * x * iB.x + n * (position.y * iB.y * open + iB.w * (1. - x * x) * iB.x), vec3(0., 0., 1.));`,
      // 端から端へ走り、芯と縁の2色で塗る。消えるときは、線に沿って途切れる
      `float t = uH - vS, x = v.x * 2. - 1., y = abs(v.y * 2. - 1.), w = pow(max(0., 1. - x * x), .8); float jag = (ns(vec2(v.x * 40., 3.)) - .5) * .22 * w, q = y / max(.001, w + jag);
       float a = smoothstep(1., .62, q) * step(x, -1. + t / .055 * 2.) * step(0., t) * gone(ns(vec2(v.x * 22., v.y * 2.) + vS * 9.), uX); gl_FragColor = vec4(mix(uCore * 1.4, uRim, smoothstep(.12, .8, q)), 1.) * a;`,
      7,
      { depthTest: false },
    ),
    /** 輪。iA=中心xyz,半径 iB=面の向きxyz,遅れ(秒) iC=続く秒数,太さ,種,1なら縮む側（虚空の球に付いて回る） */
    rings = new Layer(
      strip(72),
      14,
      `vec3 n = normalize(iB.xyz), s = perp(n), t = cross(n, s); float k = clamp((uH - iB.w) / iC.x, 0., 1.), a = position.y * 6.28318 + iC.z; vS = k;
       float r = iA.w * (1. - pow(1. - k, 3.)), w = iC.y * (1. - k * .75); if (iC.w > .5) { r = uR * iA.w; w = iC.y * uR; vS = uR > .02 ? .2 : 1.; a += uT * (3. + iC.z); r *= 1. + .07 * sin(a * 5. + uT * 9.); }
       if (uH < iB.w && iC.w < .5) r = w = 0.; vec3 o = s * cos(a) + t * sin(a); put(iA.xyz + o * (r + position.x * w), n);`,
      `float x = v.x * 2. - 1., q = abs(x), cut = max(uX, smoothstep(.45, 1., vS) * .95); float a = smoothstep(1., .45, q) * gone(ns(vec2(v.y * 34., v.x * 2.)), cut) * (1. - smoothstep(.6, 1., vS) * .6); vec3 c = mix(uDeep, uMain, smoothstep(-.9, .0, x)); c = mix(c, uCore * 1.35, smoothstep(.4, .0, abs(x - .12))); gl_FragColor = vec4(mix(c, uRim, smoothstep(.4, .95, x)), .85) * a;`,
      5,
    ),
    /** 床の割れ目。iA=中心xyz,半径 iB=向き,遅れ(秒),筋の数 */
    cracks = new Layer(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      2,
      `vS = iB.x; vB = vec3(iB.y, iB.z, 0.); vec3 w = iA.xyz + vec3(position.x, 0., position.z) * iA.w; put(w, vec3(0., 1., 0.));`,
      // 中心から折れながら伸びる筋。黒い芯に、縁の色の細い線
      `vec2 p = v * 2. - 1.; float r = length(p), t = uH - vB.x, n = vB.y, a = atan(p.y, p.x) / 6.28318 + .5 + vS, id = floor(a * n), jag = (ns(vec2(floor(r * 13.), id * 5.)) - .5) * .55;
       float reach = .55 + .45 * h1(vec2(id, 7.)), d = abs(fract(a * n) - .5 + jag * smoothstep(0., .3, r)) / n * 6.28318 * r, w = .034 * (1. - r / reach);
       float on = step(0., t) * step(r, min(reach, t * 9.)) * gone(ns(p * 15.), uX), core = ed(d, w) * on, edge = ed(d, w + .014 * step(.0, w)) * on; gl_FragColor = vec4(mix(uRim, uDeep, core), 1.) * max(core, edge);`,
      1,
    ),
    /** 光を呑む球。uC=中心 uR=半径 */
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(1, 28, 18),
      material(
        `uniform float uR; uniform vec3 uC; void main(){ v = uv; vN = normalize(normalMatrix * normal); vec3 w = uC + normal * uR * (1. + .05 * sin(normal.y * 9. + uT * 11.) * sin(normal.x * 7. - uT * 8.)); vec4 m = viewMatrix * vec4(w, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
        `float f = 1. - abs(dot(normalize(vN), normalize(vE))), n = fbm(vec2(v.x * 12. + uT, v.y * 8. - uT * 1.7)), x = f + (n - .5) * .3; float keep = gone(ns(vec2(v.x * 24., v.y * 13.)), uX); vec3 c = mix(uCore, uMain, smoothstep(.35, .72, x)); c = mix(c, uRim * 1.25, smoothstep(.68, .98, x)); gl_FragColor = vec4(c, 1.) * keep * .97;`,
        { uniforms: bob, side: THREE.FrontSide },
      ),
    ),
    /** 球の周りの影。下の絵へ掛け算する */
    gloom = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      material(
        `uniform float uR; uniform vec3 uC; void main(){ v = uv; vec4 m = viewMatrix * vec4(uC, 1.); m.xy += position.xy * uR * 2.1; gl_Position = projectionMatrix * m; }`,
        `vec2 p = v * 2. - 1.; float r = length(p), g = atan(p.y, p.x), n = ns(vec2(cos(g), sin(g)) * 5. + uT * 1.3); float a = ed(r, .62 + n * .3) * .45 + ed(r, .5 + n * .2) * .3; gl_FragColor = vec4(vec3(1. - a * (1. - uX)), 1.);`,
        { uniforms: bob, under: true },
      ),
    );
  Object.assign((rings.mesh.material as THREE.ShaderMaterial).uniforms, bob);
  const rm = rings.mesh.material as THREE.ShaderMaterial;
  rm.vertexShader = rm.vertexShader.replace('attribute vec4 iA', 'uniform float uR; attribute vec4 iA');
  for (const m of [ball, gloom]) {
    m.frustumCulled = false;
    m.visible = false;
  }
  gloom.renderOrder = 2;
  ball.renderOrder = 4;
  const layers = [pillars, arrows, ribbons, slashes, rings, cracks],
    group = new THREE.Group();
  group.add(...layers.map((l) => l.mesh), ball, gloom);
  return { group, pillars, arrows, ribbons, slashes, rings, cracks, ball, gloom, bob, layers };
}
