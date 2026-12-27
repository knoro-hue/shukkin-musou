import * as THREE from 'three';
import { ELEMENTS, type Element } from '../config/look';
import { rand } from '../core/math';
import { SPARE, SPARE_GLSL } from './glare';
import type { CharModel } from './rig';
import { makeCanvas } from './textures';

/** 光る演出の部品：火花と炎・斬撃・閃光・衝撃の球・光の柱・稲妻・陣・地割れ・竜巻・残像。すべて使い回す */
const N = 900,
  NOISE = `${SPARE_GLSL}float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return ns(p) * .55 + ns(p * 2.1) * .3 + ns(p * 4.3) * .15; }`;
/** 光は足し算、煙は重ね塗り。どちらも1つの設定で描く（色×濃さを先に掛けておく） */
const BLEND = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquation: THREE.AddEquation,
} as const;
const END = '\ngl_FragColor *= spareAt(gl_FragCoord.xy / uFrame);\n#include <colorspace_fragment>\n';
type Kind =
  'slash' | 'flare' | 'dome' | 'pillar' | 'bolt' | 'circle' | 'crack' | 'twister' | 'beam' | 'streak' | 'halo';
const BILL =
  'vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));';
const SH: Record<
  Kind,
  { vs: string; fs: string; n: number; geo: () => THREE.BufferGeometry; order?: number; front?: boolean }
> = {
  // uP: x=半角 y=内側の半径
  slash: {
    n: 16,
    geo: () => new THREE.PlaneGeometry(2, 1, 40, 1),
    vs: 'float a = position.x * uP.x, w = pow(max(0., 1. - position.x * position.x), .6), r = mix(1. - (1. - uP.y) * w, 1., position.y + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, 0., cos(a) * r, 1.);',
    fs: `float x = v.x, head = uK * 2.1, t = smoothstep(head - 1.15, head - .1, x) * step(x, head) ; float n = fbm(vec2(x * 3. + uS, v.y * 9.)); float e = pow(v.y, 1.6);
      float a = t * (e * (.45 + n) + pow(v.y, 14.) * 2.2) * smoothstep(1., .5, uK) * smoothstep(0., .12, x) * smoothstep(1., .9, x); vec3 c = mix(uA, uB, clamp(pow(v.y, 5.) + n * .25, 0., 1.)); gl_FragColor = vec4(c * a * 1.7, min(a * .75, .9));`,
  },
  flare: {
    n: 14,
    front: true,
    geo: () => new THREE.PlaneGeometry(2, 2),
    order: 6,
    vs: BILL + 'gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x), f = 1. - uK; float ray = pow(abs(sin(a * 3. + uS)), 26.) + .7 * pow(abs(sin(a * 5. + uS * 2.3)), 40.) + .5 * pow(abs(cos(a * 8. - uS)), 60.);
      float core = exp(-r * r * mix(9., 40., uK)) * 2.6, line = exp(-abs(p.y) * 46.) * exp(-abs(p.x) * 2.2) * 1.6, l = (ray * max(0., 1. - r / (.35 + uK * .65)) * 1.6 + core + line) * f; l *= smoothstep(1., .7, r); gl_FragColor = vec4(mix(uA, uB, clamp(core * .7, 0., 1.)) * l * .85, l * .15);`,
  },
  // 相手を貫く細い光の線。uP.x=傾き
  streak: {
    n: 10,
    front: true,
    order: 6,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs:
      BILL +
      'float q = uP.x; mat2 r = mat2(cos(q), sin(q), -sin(q), cos(q)); gl_Position = projectionMatrix * (c + vec4(r * (position.xy * s), 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float head = smoothstep(0., .22, uK) * 2.4 - 1.2, w = (1. - uK) * smoothstep(1., .2, abs(p.x)); float a = exp(-abs(p.y) * mix(10., 60., uK) / (w + .05)) * step(p.x, head) * w; gl_FragColor = vec4(mix(uA, uB, clamp(a * 1.4, 0., 1.)) * a * 2.6, a * .25);`,
  },
  // 強敵の背後で渦を巻く赤い弧
  halo: {
    n: 1,
    order: 3,
    geo: () => new THREE.PlaneGeometry(2, 2),
    vs: BILL + 'gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.));',
    fs: `vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x), n = fbm(vec2(a * 2.5 - uT * 1.6, r * 5. - uT)); float arc = smoothstep(-.1, .9, sin(a - uT * 2.1)) * exp(-pow((r - .68 - n * .16) * 11., 2.)) * 1.5 + smoothstep(.1, .9, sin(a * 2. + uT * 1.3)) * exp(-pow((r - .5 - n * .22) * 15., 2.)) * .7; float haze = smoothstep(1., .1, r) * n * n * .5; float l = (arc * (.35 + n) + haze) * step(r, 1.); gl_FragColor = vec4(mix(uA, uB, clamp(arc * .22, 0., 1.)) * l * 1.1, min(.9, l * .9));`,
  },
  dome: {
    n: 6,
    geo: () => new THREE.SphereGeometry(1, 28, 16),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = pow(1. - abs(dot(normalize(vN), normalize(vE))), 2.2), n = fbm(vec2(v.x * 14. + uS, v.y * 9. - uK * 3.)); float a = f * (.4 + n) * pow(1. - uK, 1.4); gl_FragColor = vec4(mix(uA, uB, f * f) * a * .75, a * .3);`,
  },
  // uP.x=上へ流れる速さ
  pillar: {
    n: 8,
    geo: () => new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).translate(0, 0.5, 0),
    vs: 'vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = pow(abs(dot(normalize(vN), normalize(vE))), 1.6), n = fbm(vec2(v.x * 16., v.y * 3. - uT * uP.x + uS)); float a = f * smoothstep(.25, .8, n + (1. - v.y) * .45) * pow(1. - v.y, .7) * smoothstep(0., .12, uK) * smoothstep(1., .45, uK); gl_FragColor = vec4(mix(uA, uB, clamp(n * f * 1.1, 0., 1.)) * a * 1.5, a * .45);`,
  },
  // uP.x=長さ。渦を巻きながら先へ流れる光線
  beam: {
    n: 4,
    order: 6,
    geo: () => new THREE.CylinderGeometry(1, 0.55, 1, 30, 24, true).translate(0, 0.5, 0),
    vs: 'vec3 q = position; q.xz *= 1. + .1 * sin(q.y * 34. - uT * 46.) ; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float f = abs(dot(normalize(vN), normalize(vE))), y = v.y * uP.x, n = fbm(vec2(v.x * 10. + y * .55 - uT * 3., y * .7 - uT * 20.)); float head = smoothstep(uK * 9., uK * 9. - .15, v.y), k = head * smoothstep(1., .82, uK); float a = (smoothstep(.0, .55, f) * (.35 + n) + pow(f, 5.) * 1.5) * k; gl_FragColor = vec4(mix(uA, uB, pow(f, 3.) * .8 + n * .2) * a * 1.7, a * .55);`,
  },
  bolt: {
    n: 14,
    front: true,
    geo: () => new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0),
    vs: 'vec3 o = modelMatrix[3].xyz, d = normalize(cameraPosition - o); vec3 r = normalize(vec3(d.z, 0., -d.x)); vec3 w = o + r * position.x * length(modelMatrix[0].xyz) + vec3(uP.x * position.y, position.y * length(modelMatrix[1].xyz), 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);',
    fs: `float s = floor(uK * 5.) * 7.3 + uS, y = v.y * 6., x = v.x * 2. - 1.; float o = (fbm(vec2(y, s)) - .5) * 1.3 * smoothstep(0., .12, v.y) + (ns(vec2(y * 4., s * 2.)) - .5) * .28; float d = abs(x - o), d2 = abs(x - o * .3 - (ns(vec2(y * 2., s + 9.)) - .5) * 1.1);
      float a = (.016 / (d + .008) + .005 / (d2 + .012) * step(.3, v.y)) * smoothstep(1., .55, abs(x)) * pow(1. - uK, .7) ; a = min(a, 4.); gl_FragColor = vec4(mix(uA, uB, clamp(a * .8, 0., 1.)) * a * 1.7, 0.);`,
  },
  circle: {
    n: 5,
    order: 2,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `float r = length(v * 2. - 1.), m = texture2D(uM, v).r, a = m * step(r, smoothstep(0., .35, uK) * 1.1) * smoothstep(1., .75, uK) + exp(-abs(r - smoothstep(0., .35, uK)) * 30.) * step(uK, .4); a *= step(r, 1.); gl_FragColor = vec4(mix(uA, uB, m * .5) * a * 2., a * .1);`,
  },
  crack: {
    n: 6,
    order: 1,
    geo: () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    vs: 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);',
    fs: `float r = length(v * 2. - 1.); vec2 m = texture2D(uM, v).rg; float open = step(r, uK * 9.), glow = pow(1. - uK, 3.), fade = smoothstep(1., .7, uK) * smoothstep(1., .8, r); gl_FragColor = vec4(uA * m.g * glow * 3. * open + uB * m.r * glow * 2. * open, (m.r * .8 + m.g * .25) * open * fade);`,
  },
  twister: {
    n: 3,
    geo: () => {
      const g = new THREE.CylinderGeometry(1, 0.25, 1, 30, 14, true).translate(0, 0.5, 0);
      return g;
    },
    vs: 'vec3 q = position; q.x += sin(uT * 5. + q.y * 5.) * .16 * q.y; q.z += cos(uT * 4.2 + q.y * 5.) * .16 * q.y; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;',
    fs: `float n = fbm(vec2(v.x * 9. + uT * 5. + v.y * 5., v.y * 7. - uT * 2.)); float e = .4 + .6 * pow(1. - abs(dot(normalize(vN), normalize(vE))), 1.2); float a = smoothstep(.42, .75, n) * e * smoothstep(0., .12, uK) * smoothstep(1., .8, uK) * smoothstep(1., .75, v.y); gl_FragColor = vec4(mix(uA, uB, n) * a * 1.7, a * .35);`,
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
/** 大きな手裏剣。回りながら降る */
const starShape = () => {
  const s = new THREE.Shape(
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2,
        r = i % 2 ? 0.19 : 0.62;
      return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
    }),
  );
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(Math.PI / 2);
};
export type DropShape = 'spear' | 'needle' | 'card' | 'meteor' | 'arrow';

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
      vertexShader: `attribute vec3 iPos, iVel; attribute vec4 iCol, iDat; varying vec2 v; varying vec4 vC, vD;
      void main(){ v = uv; vC = iCol; vD = iDat; vec4 m = modelViewMatrix * vec4(iPos, 1.); vec2 p = position.xy; if (iDat.z < .5) { vec3 d = (modelViewMatrix * vec4(iVel, 0.)).xyz; float s = length(d.xy) + .001; vec2 a = d.xy / s, b = vec2(-a.y, a.x); m.xy += a * p.x * (iDat.x * 1.5 + s * .055) + b * p.y * iDat.x; } else { float a = iDat.w * 6.28 + iDat.y * (iDat.z > 1.5 ? 9. : 1.4), sq = iDat.z > 1.5 ? .25 + abs(cos(iDat.w * 40. + iDat.y * 11.)) : 1.; m.xy += mat2(cos(a), -sin(a), sin(a), cos(a)) * (p * vec2(sq, 1.)) * iDat.x * (iDat.z > 1.5 ? 1. : .5 + iDat.y * 1.3); } gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 v; varying vec4 vC, vD; ${NOISE} void main(){ vec2 p = v * 2. - 1.; float a; if (vD.z > 1.5) { float e = p.y + .75, f = min(e, 1.3 - abs(p.x) * 2.6 - e * .75); a = smoothstep(0., .06, f) * (.3 + smoothstep(.28, .0, f) * 1.6 + step(p.x, p.y * .3) * .5) * (1. - vD.y * vD.y); } else if (vD.z < .5) { a = pow(max(0., 1. - abs(p.y)), 2.) * smoothstep(1., .1, abs(p.x)) * (1. - vD.y * vD.y); } else { float n = fbm(p * 2.2 + vD.w * 37.); a = smoothstep(vD.y * .75, vD.y * .75 + .3, n * (1.25 - dot(p, p))) * smoothstep(1., .55, length(p)) * (1. - vD.y * .5); } if (a < .004) discard; gl_FragColor = vec4(vC.rgb * a, a * vC.a);${END}}`,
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
          ...BLEND,
          depthTest: !d.front,
          vertexShader: `${vary}void main(){ v = uv; ${d.vs} }`,
          fragmentShader: `${vary}uniform vec3 uA, uB; uniform sampler2D uM;\n${NOISE}\nvoid main(){ ${d.fs}${END}}`,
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
        return { mesh, u: m.uniforms, t: 0, max: 1, grow: [1, 1], base: new THREE.Vector3(1, 1, 1), spin: 0 };
      });
    }
    this.shapes = {
      spear: new THREE.OctahedronGeometry(0.16, 0).scale(1, 9, 1),
      needle: new THREE.BoxGeometry(0.07, 1.5, 0.07),
      card: starShape(),
      arrow: new THREE.CylinderGeometry(0.03, 0.03, 1.7, 6),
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
        dust && i % 2 ? 0xa08c70 : i % 3 ? el.a : el.b,
        dust && i % 2 ? 0.5 : soft ? 0.6 : 1.5,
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
  flare(x: number, y: number, z: number, r: number, el: Element, t = 0.22) {
    this.take('flare', x, y, z, el, t, r, r, r, [0.75, 1.25]);
  }
  /** 画面上の傾き a で相手を貫く線 */
  streak(x: number, y: number, z: number, len: number, a: number, el: Element, t = 0.3) {
    this.take('streak', x, y, z, el, t, len, len * 0.09, 1, [0.9, 1.1]).u.uP.value.set(a, 0);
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
  /** 技が当たったとき */
  hit(x: number, y: number, z: number, heavy: boolean, el: Element) {
    this.flare(x, y, z, heavy ? 2.3 : 1.15, el, heavy ? 0.26 : 0.16);
    this.sparks(x, y, z, heavy ? 26 : 10, el, heavy ? 12 : 8);
    if (el.kind === 'bolt') this.bolt(x, z, heavy ? 6 : 3, el, heavy ? 1.5 : 0.8);
    else this.smoke(x, y, z, heavy ? 9 : 3, el, 0.3, heavy ? 0.9 : 0.5);
    this.shards(x, y, z, heavy ? 16 : 5, el, heavy ? 9 : 5);
    const a = rand(-0.9, 0.9);
    if (!heavy) {
      this.streak(x, y, z, 1.5, a, el, 0.2);
      return;
    }
    this.dome(x, y, z, 1.7, el, 0.3);
    this.streak(x, y, z, 4.6, a, el, 0.36);
    this.streak(x, y, z, 3.4, a + rand(1.1, 1.9), el, 0.3);
    for (let i = 0; i < 3; i++)
      this.puff(
        x + rand(-0.6, 0.6),
        y + rand(-0.4, 0.7),
        z + rand(-0.6, 0.6),
        [rand(-1, 1), rand(0.3, 1.2), rand(-1, 1)],
        rand(0.7, 1.1),
        rand(2.2, 3.4),
        el.a,
        0.34,
        1,
        0.25,
        0,
        1.5,
      );
  }
  /** 床を照らす役。戦いの場がつなぐ */ light: (x: number, z: number, r: number, color: number, k: number) => void =
    () => {};
  /** 地面に叩きつけたとき */
  slam(x: number, z: number, r: number, el: Element) {
    this.light(x, z, r * 1.8 + 1, el.a, 1.8);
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
    d.mat.color.set(el.b).multiplyScalar(shape === 'card' || shape === 'arrow' ? 1.4 : 2.6);
    d.mesh.scale.setScalar(size);
    d.mesh.visible = true;
    d.mesh.position.copy(d.a);
    d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.b.clone().sub(d.a).normalize());
  }
  /** いまの姿勢の、色のない淡い残像を1つ残す */
  ghost(m: CharModel, t = 0.32) {
    const src = m.group.children[0] as THREE.SkinnedMesh;
    m.group.updateMatrixWorld(true);
    src.skeleton.update();
    let g = this.ghosts[this.ghostI % 5];
    if (g && g.mesh.skeleton.bones.length !== src.skeleton.bones.length) return;
    if (!g) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...SPARE, uA: { value: new THREE.Color() }, uO: { value: 0 } },
        vertexShader:
          '#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN, vE; void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvN = normalMatrix * objectNormal; vec4 m = modelViewMatrix * vec4(transformed, 1.); vE = -m.xyz; gl_Position = projectionMatrix * m; }',
        fragmentShader: `${SPARE_GLSL}varying vec3 vN, vE; uniform vec3 uA; uniform float uO; void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vE))), 1.4); gl_FragColor = vec4(uA * (.25 + f * 1.6) * uO, 1.);${END}}`,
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
        // 刃物は煙を引かず、細い光の筋だけを残す
        const fine = d.mesh.geometry === this.shapes.card || d.mesh.geometry === this.shapes.arrow;
        if (d.mesh.geometry === this.shapes.card) d.mesh.rotateY(dt * 18);
        this.puff(
          p.x,
          p.y,
          p.z,
          fine ? [0, 0, 0] : [rand(-0.4, 0.4), rand(0.5, 2), rand(-0.4, 0.4)],
          fine ? 0.12 : rand(0.2, 0.4),
          (fine ? 0.16 : 0.55) * d.mesh.scale.x,
          d.el.a,
          fine ? 1 : 1.6,
          1,
        );
        if (d.t <= 0) {
          d.mesh.visible = false;
          d.land();
        }
      }
  }
  updateReal(dt: number) {
    for (const L of Object.values(this.pools))
      for (const f of L) {
        if (f.t <= 0) continue;
        f.t -= dt;
        const k = 1 - Math.max(0, f.t) / f.max,
          e = 1 - (1 - k) ** 3;
        f.u.uK.value = k;
        f.u.uT.value = this.time;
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
    this.dim += (this.dimTo - this.dim) * (1 - Math.exp(-(this.dimTo ? 9 : 5) * dt));
    if (!this.dimTo && this.dim < 0.01) this.dim = 0;
    this.sky.visible = this.dim > 0;
    this.skyU.uK.value = this.dim * 0.94;
    this.skyU.uT.value += dt;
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

/** 足元の陣。時計の文字盤と、仕事の言葉 */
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
  [...'定時退社・有給取得・残業撲滅・直行直帰・'].forEach((t, i, a) => {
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
  g.font = '900 64px sans-serif';
  g.fillText('退', 0, 4);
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
