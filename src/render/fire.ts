import { GRAIN_GLSL } from './noise';
import { GLOW } from './tier';
import { CELFX } from '../config/celfx';
import * as THREE from 'three';
import { rand } from '../core/math';
import { GROUND } from './ground';
import { SPARE, SPARE_GLSL } from './glare';

/**
 * 本物寄りの炎。色は温度でなめらかに変わり、形は毎コマ、渦を巻く模様に食われて崩れる。
 * 縁だけは、アニメ調の人物になじむよう、はっきり切る。動きは頂点の計算だけで付ける
 */
type Kind = 'flame' | 'ember' | 'smoke';
interface Lick {
  x: number;
  y: number;
  z: number;
  v: readonly [number, number, number];
  life: number;
  size: number;
  /** 浮き上がる速さ（m/秒²） */ rise?: number;
  /** 色。省くと、本物の火と、すす */ tint?: number;
}
/** 黒い炎。芯は黒く、縁だけが紫に光る */
export const BLACK = -1;
const N: Record<Kind, number> = { flame: 640, ember: 420, smoke: 200 };
const VERT = `attribute vec4 pos, vel; attribute vec3 mis, hue; uniform float uT; varying vec2 v; varying vec3 vC; varying float vA, vS, vT, vG;
void main(){
  float t = uT - pos.w, a = t / vel.w; vA = a; vC = hue; vS = mis.y; vT = t; v = uv * 2. - 1.;
  if (a < 0. || a >= 1.) { gl_Position = vec4(0., 0., 2., 1.); return; }
  // 初めの勢いは空気ですぐ落ち、あとは熱で浮き上がる
  float d = (1. - exp(-3.2 * t)) / 3.2; vec3 p = pos.xyz + vel.xyz * d + vec3(0., mis.z * t * t * .5, 0.), now = vel.xyz * exp(-3.2 * t) + vec3(0., mis.z * t + .9, 0.);
  float w = mis.y * 40.; p.xz += vec2(sin(t * 7. + w), cos(t * 6. + w * 1.7)) * SWAY * a;
  // 炎の根元が、床に切られないようにする
  p.y = max(p.y, .03 + mis.x * GROUND);
  vec4 c = viewMatrix * vec4(p, 1.); vec2 g = (viewMatrix * vec4(now, 0.)).xy; float sp = length(g); g = sp > .001 ? g / sp : vec2(0., 1.);
  SHAPE
  // 床に近い所は薄め、板の切れ目を見せない
  vG = dot(viewMatrix[1].xyz, c.xyz) + cameraPosition.y;
  gl_Position = projectionMatrix * c;
  // 床や段差に、炎の根元を切らせない
  gl_Position.z -= .15 / max(gl_Position.w, .6);
}`;
const HEAD = `${SPARE_GLSL}varying vec2 v; varying vec3 vC; varying float vA, vS, vT, vG;
${GRAIN_GLSL}float fbm(vec2 p){ return ns(p) * .54 + ns(p * 2.1 + 3.7) * .29 + ns(p * 4.4 + 9.1) * .17; }
// 温度の色。赤黒 → 赤 → 橙 → 黄 → 白
vec3 burn(float k){ vec3 c = mix(vec3(.07, .004, .001), vec3(.42, .022, .003), smoothstep(0., .26, k)); c = mix(c, vec3(.95, .15, .008), smoothstep(.22, .52, k)); c = mix(c, vec3(1.35, .5, .045), smoothstep(.48, .78, k)); return mix(c, vec3(1.9, 1.3, .5), smoothstep(.8, 1., k)); }
// 気の炎。その色の暗い所から、色を保ったまま明るくなり、芯だけ白く抜ける
vec3 glow(float k, vec3 q){ vec3 m = q / max(.001, max(q.r, max(q.g, q.b))); vec3 c = mix(m * m * .05, m * .5, smoothstep(0., .3, k)); c = mix(c, m * 1.12, smoothstep(.26, .56, k)); c = mix(c, mix(m, vec3(1.), .42) * 1.45, smoothstep(.52, .82, k)); return mix(c, mix(m, vec3(1.), .8) * 1.9, smoothstep(.82, 1., k)); }
vec3 black(float k){ float rim = mix(.3, 1., smoothstep(.45, .8, fract(vS * 7.3))); vec3 c = mix(vec3(.03, .004, .07), vec3(.4, .1, .82), rim); return mix(c, vec3(.004, .001, .009), smoothstep(.04, mix(.2, .5, rim), k)); }
vec3 warm(float k){ return vC.r < -1.5 ? black(k) : vC.r < 0. ? burn(k) : glow(k, vC); }
`;
const TAIL =
  'gl_FragColor *= spareAt(gl_FragCoord.xy / uFrame) * smoothstep(0., .22, vG);\n#include <colorspace_fragment>\n}';
const LOOK: Record<Kind, { sway: string; shape: string; frag: string }> = {
  flame: {
    sway: '.16',
    shape:
      'float s = mis.x * (.55 + .75 * sqrt(a)), len = s * (1.25 + min(sp, 7.) * .13); c.xy += g * position.y * 2. * len + vec2(g.y, -g.x) * position.x * 2. * s;',
    frag: `void main(){
  // 模様そのものを、別の模様でゆがめて、渦を巻かせる
  vec2 q = vec2(v.x * 1.25, v.y * .95 - vT * 2.6) + vS * 31.; float w = fbm(q * 1.1), n = fbm(q * 1.9 + vec2(w * 2.4 - 1.2, -vT * 2.1 + w));
  // 根元は太く、先は細い
  float wide = mix(.95, .34, smoothstep(-.7, 1., v.y)), r = length(vec2(v.x / wide, v.y * .92)), d = min(1. - r, .62) * 1.15 + (n - .5) * 2.5 - vA * vA * 1.0 - .02;
  d *= smoothstep(1., .8, max(abs(v.x), abs(v.y)));
  float a = smoothstep(.0, vC.r < -1.5 ? .42 : .13, d); if (a < .004) discard;
  float heat = clamp(d * 1.12, 0., 1.) * mix(1.02, .3, vA); vec3 c = warm(heat);
  if (vC.r > -1.5) c = mix(warm(.2), c, smoothstep(.05, .2, d));
  float k = smoothstep(0., .06, vA) * (1. - smoothstep(.6, 1., vA));  gl_FragColor = vec4(c * a * .8, a * (vC.r < -1.5 ? .94 : .66)) * k; ${TAIL}`,
  },
  ember: {
    sway: '.45',
    shape:
      'float s = mis.x * (1. - a * .6), len = s * (1. + min(sp, 9.) * .55); c.xy += g * position.y * 2. * len + vec2(g.y, -g.x) * position.x * 2. * s;',
    frag: `void main(){ float r = length(v), a = smoothstep(1., .35, r), blink = .65 + .35 * sin(vT * 34. + vS * 60.); vec3 c = (vC.r < -1.5 ? vec3(.62, .2, 1.1) : warm(mix(1., .3, vA))) * blink * 1.5; a *= 1. - smoothstep(.7, 1., vA); gl_FragColor = vec4(c * a, a * .5); ${TAIL}`,
  },
  smoke: {
    sway: '.3',
    shape: 'float s = mis.x * (.6 + 1.5 * a); c.xy += position.xy * 2. * s;',
    frag: `void main(){ vec2 q = v * 1.2 + vS * 23.; float w = fbm(q + vT * .25), n = fbm(q * 1.5 + vec2(w * 1.6, -vT * .7)), d = (1. - length(v)) * 1.3 + (n - .55) * 1.3; float a = smoothstep(0., vC.r < 0. ? .5 : .85, d) * (vC.r < 0. ? 1. : 1.15) * smoothstep(0., .25, vA) * (1. - smoothstep(.45, 1., vA)) * .42;
  vec3 c = mix(vec3(.30, .05, .01), vec3(.022, .018, .02), smoothstep(.0, .35, vA + n * .15));
  // 色つきの煙は、上から光を受けた塊に見せる
  if (vC.r >= 0.) { float lit = ns(q * 1.5 + vec2(w * 1.6, -vT * .7) + vec2(-.16, .22)) * .5 + .25; c = min(vC, vec3(.9)) * mix(.42, 1.05, smoothstep(-.12, .16, n - lit + v.y * .1)); a *= .95; }
  gl_FragColor = vec4(c * a, a); ${TAIL}`,
  },
};
const C = new THREE.Color();
/** 1種類の粒の列。古いものから使い回す */
class Flock {
  readonly mesh: THREE.InstancedMesh;
  readonly time = { value: 0 };
  private pos: THREE.InstancedBufferAttribute;
  private vel: THREE.InstancedBufferAttribute;
  private mis: THREE.InstancedBufferAttribute;
  private hue: THREE.InstancedBufferAttribute;
  private i = 0;
  private until = 0;
  constructor(kind: Kind, order: number) {
    const g = new THREE.PlaneGeometry(1, 1),
      n = N[kind],
      make = (k: number, name: string) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      },
      L = LOOK[kind];
    this.pos = make(4, 'pos');
    this.vel = make(4, 'vel');
    this.mis = make(3, 'mis');
    this.hue = make(3, 'hue');
    for (let i = 0; i < n; i++) this.vel.setW(i, 1e-3);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // 重なるほど明るくなり、下の絵も少し隠す
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendEquation: THREE.AddEquation,
        uniforms: { ...SPARE, uT: this.time },
        vertexShader: VERT.replace('SWAY', L.sway)
          .replace('GROUND', kind === 'flame' ? '.95' : kind === 'smoke' ? '.45' : '0.')
          .replace('SHAPE', L.shape),
        fragmentShader: HEAD + L.frag,
      }),
      n,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
  }
  add(p: Lick) {
    const i = this.i++ % this.pos.count,
      t = this.time.value;
    this.pos.setXYZW(i, p.x, p.y, p.z, t);
    this.vel.setXYZW(i, ...p.v, p.life);
    this.mis.setXYZ(i, p.size, Math.random(), p.rise ?? 2.4);
    if (p.tint === undefined) this.hue.setXYZ(i, -1, 0, 0);
    else if (p.tint === BLACK) this.hue.setXYZ(i, -2, 0, 0);
    else {
      C.set(p.tint);
      this.hue.setXYZ(i, C.r, C.g, C.b);
    }
    this.hue.needsUpdate = this.pos.needsUpdate = this.vel.needsUpdate = this.mis.needsUpdate = true;
    this.until = Math.max(this.until, t + p.life);
    this.mesh.visible = true;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.time.value += dt;
    if (this.time.value > this.until) this.mesh.visible = false;
  }
  hide() {
    this.time.value = this.until + 1;
    this.mesh.visible = false;
  }
}
export class Fire {
  readonly group = new THREE.Group();
  /** 粗い絵に描く形 */ readonly soft: THREE.Mesh[];
  private flames = new Flock('flame', 4.6);
  private embers = new Flock('ember', 4.8);
  private soot = new Flock('smoke', 4.4);
  private floor: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private glow = 0;
  /** 熱で空気がゆらぐ所。w は強さ */ readonly heat = new THREE.Vector4();
  /** 粒の量（0〜1）。画質の段に合わせて減らす */ spray = 1;
  constructor() {
    // 床への照り返し
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquation: THREE.AddEquation,
        uniforms: { uK: { value: 0 } },
        vertexShader:
          'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying vec2 v; uniform float uK; void main(){ float d = max(0., 1. - length(v)); gl_FragColor = vec4(vec3(.62, .17, .025) * d * d * uK, 0.); }',
      }),
    );
    this.floor.position.y = GROUND.glow;
    this.floor.scale.setScalar(4.2);
    this.floor.visible = false;
    this.floor.renderOrder = 1;
    this.soft = [this.floor, this.soot.mesh, this.flames.mesh, this.embers.mesh];
    for (const m of this.soft) m.layers.set(GLOW);
    this.group.add(...this.soft);
  }
  /** カメラから見て、体の手前に来る所か。姿を隠さないよう、そこの火は減らす */
  front(x: number, z: number, cam: THREE.Vector3Like, cx: number, cz: number) {
    return (x - cx) * (cam.x - cx) + (z - cz) * (cam.z - cz) > 0;
  }
  /** 暗転の幕の後ろへ下げる。煙と雪は自分では光らないので、暗くなれば見えなくなる */
  dim(on: boolean) {
    this.soot.mesh.renderOrder = on ? 3.4 : 4.4;
  }
  private chance = () => Math.random() < (0.35 + 0.65 * this.spray) * CELFX.dose.flame;
  lick(p: Lick) {
    // 大きな炎は、1つで広い範囲を塗る。重なるほど重いので、大きいほど数を減らす
    if (this.chance() && Math.random() < Math.max(0.35, 0.6 / p.size)) this.flames.add(p);
  }
  spark(p: Lick) {
    if (Math.random() < this.spray * CELFX.dose.grain) this.embers.add(p);
  }
  smoke(p: Lick) {
    if (Math.random() < this.spray * CELFX.dose.smoke) this.soot.add(p);
  }
  /** 技の光が共通で使う、色つきの炎・白い煙・土煙。色と明るさから、燃えるものか、ただようものかを決める */
  wisp(
    x: number,
    y: number,
    z: number,
    v: readonly [number, number, number],
    life: number,
    size: number,
    color: number,
    power: number,
  ) {
    C.set(color);
    // 明るさを落として頼まれたものと、白いものは、煙やもや
    const pale = Math.min(C.r, C.g, C.b) > 0.72 * Math.max(C.r, C.g, C.b);
    if (power < 1 || pale) this.soot.add({ x, y, z, v, life: life * 1.7, size: size * 0.44, rise: 0.8, tint: color });
    else {
      const real = C.r > 0.5 && C.g < C.r * 0.72 && C.b < C.r * 0.16;
      this.flames.add({ x, y, z, v, life, size: size * 0.4, rise: 2.6, tint: real ? undefined : color });
      if (Math.random() < 0.16) this.soot.add({ x, y, z, v, life: life * 2, size: size * 0.42, rise: 1.6 });
    }
  }
  /** 火が触れている所。照り返しと熱を強める */
  warm(x: number, y: number, z: number, k = 1) {
    this.glow = Math.min(1.3, Math.max(this.glow, k / (1 + y * 0.3)));
    this.heat.set(x, y, z, Math.max(this.heat.w, k));
    this.floor.position.set(x, GROUND.glow, z);
  }
  /** 一気に燃え広がる。out は横、up は上への勢い */
  burst(x: number, y: number, z: number, n: number, out: number, up: number, size: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rand(-0.2, 0.2),
        s = out * rand(0.6, 1.1);
      this.lick({
        x: x + Math.cos(a) * 0.2,
        y: y + rand(-0.1, 0.2),
        z: z + Math.sin(a) * 0.2,
        v: [Math.cos(a) * s, up * rand(0.3, 1.1), Math.sin(a) * s],
        life: rand(0.38, 0.7),
        size: size * rand(0.7, 1.2),
        rise: 4,
      });
      this.spark({
        x,
        y,
        z,
        v: [Math.cos(a) * s * 1.7, up * rand(0.8, 2.2), Math.sin(a) * s * 1.7],
        life: rand(0.7, 1.5),
        size: rand(0.014, 0.034),
        rise: 1.4,
      });
    }
    for (let i = 0; i < n / 5; i++)
      this.smoke({
        x: x + rand(-0.4, 0.4),
        y: y + 0.4,
        z: z + rand(-0.4, 0.4),
        v: [rand(-1, 1), rand(1, 2.4), rand(-1, 1)],
        life: rand(0.8, 1.3),
        size: size * rand(0.7, 1.1),
        rise: 1.5,
      });
    this.warm(x, y, z, 1.2);
  }
  clear() {
    for (const f of [this.flames, this.embers, this.soot]) f.hide();
    this.glow = this.heat.w = 0;
    this.floor.visible = false;
  }
  update(dt: number) {
    for (const f of [this.flames, this.embers, this.soot]) f.update(dt);
    this.glow = Math.max(0, this.glow - dt * 1.5);
    this.heat.w = Math.max(0, this.heat.w - dt * 1.1);
    this.floor.visible = this.glow > 0.01;
    this.floor.material.uniforms.uK.value = this.glow * (0.82 + 0.18 * Math.random());
  }
}
