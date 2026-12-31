import { GRAIN } from './noise';
import { CELFX } from '../config/celfx';
import * as THREE from 'three';
import { NOISE } from './blaze';
import { rand } from '../core/math';

/**
 * 目に見えない空気の動き。風の刃・衝撃波・刀が切った跡を、色ではなく、向こうの景色のゆがみで見せる。
 * ここに置いた形は画面には直接描かず、ずれの量（赤と緑）と、空気の濃淡（青）だけを別の絵に書き、post.ts が景色をずらす
 */
const mat = (vs: string, fs: string, u: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquation: THREE.AddEquation,
    uniforms: Object.assign(u, GRAIN),
    vertexShader: vs,
    // slope：画面の上で s の増える向き
    fragmentShader: `${NOISE}\nvec2 slope(float s){ vec2 g = vec2(dFdx(s), dFdy(s)); return g / max(length(g), 1e-6); }\n${fs}`,
  });
interface Body {
  mesh: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
  t: number;
  sec: number;
  v: THREE.Vector3;
  from: number;
  to: number;
}
const D = new THREE.Vector3();
export class Air {
  readonly scene = new THREE.Scene();
  private arcs: Body[];
  private shells: Body[];
  private ribs: THREE.Mesh[] = [];
  private hole: Body;
  private time = { value: 0 };
  constructor() {
    const pool = (n: number, g: THREE.BufferGeometry, make: (u: Record<string, THREE.IUniform>) => THREE.Material) =>
      Array.from({ length: n }, (): Body => {
        const u = {
            uK: { value: 0 },
            uS: { value: 0 },
            uP: { value: new THREE.Vector2(1, 0.7) },
            uA: { value: 1 },
            uT: this.time,
          },
          mesh = new THREE.Mesh(g, make(u));
        mesh.visible = false;
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        return { mesh, u, t: 1, sec: 1, v: new THREE.Vector3(), from: 1, to: 1 };
      });
    // 弧と輪。前の縁で空気がぎゅっと縮み、後ろへ細かく乱れる
    this.arcs = pool(9, new THREE.PlaneGeometry(2, 1, 40, 1), (u) =>
      mat(
        'varying vec2 v; uniform vec2 uP; void main(){ v = vec2(position.x, position.y + .5); float a = position.x * uP.x, w = uP.x > 3. ? 1. : pow(max(0., 1. - position.x * position.x), .6), r = mix(1. - (1. - uP.y) * w, 1.04, v.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, 0., cos(a) * r, 1.); }',
        `varying vec2 v; uniform vec2 uP; uniform float uK, uS, uA, uT; void main(){ float y = v.y, n = ns(vec2(v.x * 9. + uS, y * 5. - uT * 9.)) - .5, f = smoothstep(1., .9, y) * exp(-(1. - y) * 5.5), rip = sin((1. - y) * 26. + n * 5.) * exp(-(1. - y) * 3.2) * .5; float ends = uP.x > 3. ? 1. : smoothstep(1., .55, abs(v.x)), k = smoothstep(0., .08, uK) * (1. - smoothstep(.45, 1., uK)) * ends * uA;
        vec2 g = slope(y); gl_FragColor = vec4(g * (f + rip) * .03 * k, (exp(-pow((y - .93) * 22., 2.)) * .5 - exp(-pow((y - .8) * 11., 2.)) * .22 + n * .1 * f) * k, 1.); }`,
        u,
      ),
    );
    // 球の衝撃波。縁だけが強くゆがむ
    this.shells = pool(3, new THREE.SphereGeometry(1, 20, 12), (u) =>
      mat(
        'varying vec3 vN, vE; void main(){ vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
        'varying vec3 vN, vE; uniform float uK, uA; void main(){ if (!gl_FrontFacing) discard; float f = 1. - abs(dot(normalize(vN), normalize(vE))), e = smoothstep(.45, .86, f) * smoothstep(1., .9, f), k = (1. - uK) * (1. - uK) * uA; gl_FragColor = vec4(normalize(vN).xy * e * .05 * k, (smoothstep(.72, .9, f) * smoothstep(1., .93, f) * .42 - smoothstep(.4, .7, f) * smoothstep(.85, .7, f) * .12) * k, 1.); }',
        u,
      ),
    );
    this.hole = pool(1, new THREE.PlaneGeometry(2, 2), (u) =>
      mat(
        'varying vec2 v; void main(){ v = position.xy; vec4 m = viewMatrix * vec4(modelMatrix[3].xyz, 1.); m.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }',
        'varying vec2 v; uniform float uA, uT; void main(){ float r = length(v), k = smoothstep(1., .34, r) * smoothstep(.285, .33, r) * uA; vec2 d = v / max(r, .001), s = vec2(-d.y, d.x); float arm = ns(vec2(atan(v.y, v.x) * 2. + r * 6. - uT * 7., r * 5. + uT * 3.)) - .5; gl_FragColor = vec4((-d * .034 + s * .03) * k * (1. + arm * .8), -smoothstep(.8, .3, r) * smoothstep(.285, .33, r) * .3 * uA + arm * .16 * k, 1.); }',
        u,
      ),
    )[0];
  }
  /** 重力で曲がる光。置いている間だけ、周りの景色が渦を巻いて中心へ引き込まれる */
  lens(x: number, y: number, z: number, r: number, power: number) {
    this.put(this.hole, x, y, z, 0.06, r, r, power);
  }
  /** 刃の軌跡と同じ形で、空気をゆがませる */
  ribbon(of: THREE.Mesh) {
    const m = new THREE.Mesh(
      of.geometry,
      mat(
        'attribute vec3 color; varying vec3 k; void main(){ k = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        'varying vec3 k; void main(){ float a = k.r * (1. - k.b) * smoothstep(0., .5, k.g); gl_FragColor = vec4(slope(k.g) * a * .02, exp(-pow((k.g - .9) * 12., 2.)) * a * .16, 1.); }',
        {},
      ),
    );
    m.frustumCulled = false;
    m.onBeforeRender = () => {};
    m.userData.of = of;
    this.scene.add(m);
    this.ribs.push(m);
  }
  private take(L: Body[]) {
    return L.find((q) => !q.mesh.visible) ?? L.reduce((a, b) => (a.t / a.sec > b.t / b.sec ? a : b));
  }
  private put(b: Body, x: number, y: number, z: number, sec: number, from: number, to: number, power: number) {
    b.t = 0;
    b.sec = sec;
    b.from = from;
    b.to = to;
    b.v.set(0, 0, 0);
    b.mesh.position.set(x, y, z);
    b.mesh.rotation.set(0, 0, 0);
    b.mesh.scale.setScalar(from);
    b.mesh.visible = true;
    b.u.uK.value = 0;
    b.u.uS.value = rand(0, 50);
    b.u.uA.value = power * CELFX.dose.air;
  }
  /** 飛ぶ空気の刃。r は弧の半径、half は半角、tilt は傾き（0 で水平、1.57 で縦） */
  blade(
    p: THREE.Vector3Like,
    dir: number,
    tilt: number,
    r: number,
    half: number,
    speed: number,
    sec: number,
    power = 1,
  ) {
    const b = this.take(this.arcs);
    this.put(b, p.x, p.y, p.z, sec, r, r * 1.15, power);
    b.mesh.rotation.set(0, dir, tilt, 'YXZ');
    b.u.uP.value.set(half, 0.62);
    b.v.set(Math.sin(dir) * speed, 0, Math.cos(dir) * speed);
  }
  /** 立てた輪。面を dir へ向ける。flat は床に寝かせる */
  ring(x: number, y: number, z: number, dir: number, r: number, sec: number, power = 1, flat = false) {
    const b = this.take(this.arcs);
    this.put(b, x, y, z, sec, r * 0.35, r * 1.25, power);
    b.mesh.rotation.set(flat ? 0 : Math.PI / 2, dir, 0, 'YXZ');
    b.u.uP.value.set(3.1416, 0.7);
  }
  /** 四方へ広がる衝撃波 */
  shock(x: number, y: number, z: number, r: number, sec = 0.45, power = 1) {
    this.put(this.take(this.shells), x, y, z, sec, r * 0.12, r * 1.3, power);
  }
  /** 描くものがあるか */
  get on() {
    for (const m of this.ribs) m.visible = (m.userData.of as THREE.Mesh).visible;
    return this.scene.children.some((m) => m.visible);
  }
  update(dt: number) {
    this.time.value = (this.time.value + dt) % 1000;
    for (const L of [this.arcs, this.shells, [this.hole]])
      for (const b of L) {
        if (!b.mesh.visible) continue;
        b.t += dt;
        const k = b.t / b.sec;
        b.u.uK.value = k;
        b.mesh.position.add(D.copy(b.v).multiplyScalar(dt));
        b.mesh.scale.setScalar(b.from + (b.to - b.from) * (1 - (1 - Math.min(1, k)) ** 3));
        if (k >= 1) b.mesh.visible = false;
      }
  }
  clear() {
    for (const L of [this.arcs, this.shells, [this.hole]]) for (const b of L) b.mesh.visible = false;
  }
}
