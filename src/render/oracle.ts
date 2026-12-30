import * as THREE from 'three';
import { KINDS } from '../config/arms';
import type { GearId } from '../config/weapons';
import type { Prize } from '../life/gacha';
import { crystalShape, dial } from './cosmos';
import { disposeModel, weaponModel } from './showcase';
import { GLOW, heavens, rand, UV } from './space';

/**
 * 福引の演出。星の門に力が集まり、★の色へ染まって割れ、当たりの数だけ流星が飛ぶ。
 * そのあと1つずつ、封じた結晶が砕けて中の武器が現れる。★5だけは、間を取ってから金の光で割る
 */
export const STAR_HUE: Record<3 | 4 | 5, string> = { 3: '#58a8ff', 4: '#b67cff', 5: '#ffc23c' };
/** 場面の長さ（秒）：力を集める、飛ぶ、封印（★3・★4・★5） */
const CHARGE = 2.3,
  WARP = 1.5,
  SEAL: Record<3 | 4 | 5, number> = { 3: 0.42, 4: 0.75, 5: 1.9 },
  /** 集めている途中で、色が1段上がる時刻 */ RISE = [1, 1.6],
  TAU = Math.PI * 2,
  SHARDS = 90,
  STREAKS = 160;
type Scene = 'idle' | 'charge' | 'warp' | 'seal' | 'shown' | 'end';
/** 画面と音に伝える合図 */
export type Cue = 'start' | 'rise' | 'burst' | 'seal' | 'crack' | 'show' | 'end';

const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export class Oracle {
  on = false;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(46, 0.5, 0.1, 260);
  private time = { value: 0 };
  private hue = { value: new THREE.Color(STAR_HUE[3]) };
  private hueTo = new THREE.Color(STAR_HUE[3]);
  private px = { value: 800 };
  private size = new THREE.Vector2(1, 1);
  private state: Scene = 'idle';
  private t = 0;
  private prizes: Prize[] = [];
  private i = 0;
  private step = 0;
  private cue: (c: Cue, i: number) => void = () => undefined;
  private built = false;
  private sky!: THREE.Mesh;
  private galaxy!: THREE.Group;
  private gate: THREE.Mesh[] = [];
  private gateK = { value: 1 };
  private floor!: THREE.Mesh;
  private seal!: THREE.Mesh;
  private crack = { value: 0 };
  private pull = { value: 0 };
  private rays!: THREE.Mesh;
  private rayK = { value: 0 };
  private rich = { value: 0 };
  private shards!: THREE.InstancedMesh;
  private shardK = { value: 2 };
  private wave!: THREE.Mesh;
  private streaks!: THREE.InstancedMesh;
  private rush = { value: 0 };
  private comets: THREE.Mesh[] = [];
  private flashK = { value: 0 };
  private white = { value: new THREE.Color(1, 1, 1) };
  private model: THREE.Group | null = null;
  private lure = -1;
  private lureT = 0;
  private shake = 0;

  private build() {
    this.built = true;
    const u = { uT: this.time, uHue: this.hue },
      { scene } = this,
      add = <T extends THREE.Object3D>(m: T, order: number): T => {
        m.renderOrder = order;
        m.frustumCulled = false;
        scene.add(m);
        return m;
      },
      H = heavens(u, this.px);
    this.sky = H.sky;
    this.galaxy = H.galaxy;
    scene.add(H.sky, H.stars, H.galaxy);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6),
      back = new THREE.DirectionalLight(0x9fd0ff, 1.6);
    sun.position.set(-2, 3, 4);
    back.position.set(3, -1, 2);
    scene.add(sun, back, new THREE.HemisphereLight(0xffffff, 0x8090b0, 1.8));
    // --- 星の門：正面を向いた環を奥へ重ねる。床にも1枚
    const tex = dial(),
      ring = () =>
        new THREE.ShaderMaterial({
          ...GLOW,
          side: THREE.DoubleSide,
          uniforms: { ...u, map: { value: tex }, uK: this.gateK },
          vertexShader: UV,
          fragmentShader: `uniform sampler2D map; uniform vec3 uHue; uniform float uK, uT; varying vec2 v; void main() { vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x), s = pow(fract(a / 6.2832 - uT * .12), 5.);
            float k = texture2D(map, v).a * (.1 + .5 * s) + exp(-abs(r - .96) * 40.) * .1; gl_FragColor = vec4((uHue * .9 + .06) * k * uK, 1.);
            #include <colorspace_fragment>
          }`,
        });
    for (let i = 0; i < 4; i++) {
      const m = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ring()), 1);
      m.position.z = -2.6 - i * 1.3;
      this.gate.push(m);
    }
    this.floor = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ring()), 1);
    this.floor.position.y = -1.9;
    this.floor.scale.setScalar(6.4);
    // --- 後光：当たりの後ろから射す光の筋
    this.rays = add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(15, 15),
        new THREE.ShaderMaterial({
          ...GLOW,
          uniforms: { ...u, uK: this.rayK, uRich: this.rich },
          vertexShader: UV,
          fragmentShader: `uniform vec3 uHue; uniform float uK, uT, uRich; varying vec2 v; void main() { vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x);
            float s = pow(.5 + .5 * sin(a * 9. + uT * .5), 5.) * .8 + pow(.5 + .5 * sin(a * 17. - uT * .8), 9.) + pow(.5 + .5 * sin(a * 5. - uT * .3 + 1.), 14.) * 1.2;
            vec3 bow = .5 + .5 * cos(6.2832 * (a / 6.2832 * 2. + r * .8 - uT * .15 + vec3(0., .33, .67)));
            vec3 c = mix(uHue, bow, uRich * .5 * smoothstep(.12, .5, r));
            float k = s * exp(-r * 4.2) * smoothstep(.02, .12, r) * .55 + exp(-r * r * 20.) * .34;
            gl_FragColor = vec4(c * k * uK * smoothstep(1., .6, r), 1.);
            #include <colorspace_fragment>
          }`,
        }),
      ),
      2,
    );
    this.rays.position.z = -2.4;
    // --- 封じた結晶
    this.seal = add(
      new THREE.Mesh(
        crystalShape(),
        new THREE.ShaderMaterial({
          transparent: true,
          uniforms: { ...u, uCrack: this.crack },
          vertexShader:
            'attribute vec3 aBar; varying vec3 n, e, b, o; void main() { b = aBar; o = position; vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * normal); e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform vec3 uHue; uniform float uT, uCrack; varying vec3 n, e, b, o;
            float facet(vec3 r) { return pow(.5 + .5 * sin(r.x * 6. + r.y * 4.) * sin(r.z * 6. - r.y * 3.), 3.); }
            float cell(vec3 q) { vec3 f = abs(fract(q + .3 * sin(q.yzx * 2.3)) - .5); return min(f.x, min(f.y, f.z)); }
            void main() { vec3 N = normalize(n), V = normalize(e); float f = pow(1. - max(dot(N, V), 0.), 2.2), ed = min(b.x, min(b.y, b.z)), aa = fwidth(ed), line = 1. - smoothstep(aa * .5, aa * 1.6 + .012, ed);
              vec3 R = refract(-V, N, .68); float in1 = facet(R + o * .6 + uT * .1), sp = pow(max(dot(reflect(-V, N), normalize(vec3(-.5, .8, .4))), 0.), 22.);
              float cr = (1. - smoothstep(.0, .035, cell(o * 2.1))) * step(length(o) * .9, uCrack * 1.3);
              vec3 c = uHue * uHue * (.03 + 1.1 * in1) + uHue * (.05 + f * .8 + line * .8) + sp * .9 + (uHue * .5 + .9) * cr * 1.6 + uHue * pow(max(dot(N, V), 0.), 4.) * uCrack * .8;
              gl_FragColor = vec4(c, .94);
              #include <colorspace_fragment>
            }`,
        }),
      ),
      3,
    );
    // --- 吸い込まれていく光
    const N = 420,
      p = new Float32Array(N * 3),
      q = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const a = rand() * TAU,
        r = 2.4 + rand() * 6;
      p.set([Math.cos(a) * r, Math.sin(a) * r, (rand() - 0.5) * 6], i * 3);
      q.set([0.03 + rand() * 0.07, rand(), rand(), 0.5 + rand() * 0.8], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aQ', new THREE.BufferAttribute(q, 4));
    add(
      new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          ...GLOW,
          uniforms: { ...u, uPx: this.px, uK: this.pull },
          vertexShader: `attribute vec4 aQ; uniform float uPx, uT, uK; varying float a; void main() { float k = fract(aQ.y + uT * aQ.w * .9), z = 1. - k * k; float s = (1. - z) * 3.4, c = cos(s), d = sin(s); vec3 p = position * z; p.xy = mat2(c, d, -d, c) * p.xy;
            a = smoothstep(0., .25, k) * uK; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(aQ.x * uPx / max(.3, -v.z) * (1.4 - k * .6), 1., 90.) * step(.01, uK); }`,
          fragmentShader: `uniform vec3 uHue; varying float a; void main() { float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4((uHue + .3) * exp(-r * r * 4.) * smoothstep(1., .7, r) * a, 1.);
            #include <colorspace_fragment>
          }`,
        }),
      ),
      5,
    );
    // --- 砕けた結晶のかけら
    const sg = new THREE.TetrahedronGeometry(1),
      dir = new Float32Array(SHARDS * 4),
      spin = new Float32Array(SHARDS * 4);
    for (let i = 0; i < SHARDS; i++) {
      const y = rand() * 2 - 1,
        a = rand() * TAU,
        r = Math.sqrt(1 - y * y);
      dir.set([Math.cos(a) * r, y * 1.2, Math.sin(a) * r, 2 + rand() * 5], i * 4);
      spin.set([rand() - 0.5, rand() - 0.5, rand() - 0.5, 0.04 + rand() * 0.13], i * 4);
    }
    sg.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 4));
    sg.setAttribute('aSpin', new THREE.InstancedBufferAttribute(spin, 4));
    this.shards = add(
      new THREE.InstancedMesh(
        sg,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { ...u, uK: this.shardK },
          vertexShader: `attribute vec4 aDir, aSpin; uniform float uK; varying vec3 n; varying float a; void main() { vec3 ax = normalize(aSpin.xyz); float w = uK * 9. * (.5 + aSpin.w * 6.), c = cos(w), s = sin(w); vec3 q = position * vec3(.6, 1.5, .5) * aSpin.w;
            q = q * c + cross(ax, q) * s + ax * dot(ax, q) * (1. - c); n = normal * c + cross(ax, normal) * s + ax * dot(ax, normal) * (1. - c);
            float k = 1. - pow(1. - min(1., uK), 3.); vec3 p = q * (1. - uK * .5) + aDir.xyz * (.35 + aDir.w * k * .8) - vec3(0., uK * uK * 1.6, 0.); a = 1. - uK; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); if (uK >= 1.) gl_Position = vec4(9.); }`,
          fragmentShader: `uniform vec3 uHue; varying vec3 n; varying float a; void main() { float k = pow(abs(normalize(n).z), 3.); gl_FragColor = vec4(uHue * (.35 + k) + pow(k, 6.), a * .9);
            #include <colorspace_fragment>
          }`,
        }),
        SHARDS,
      ),
      6,
    );
    for (let i = 0; i < SHARDS; i++) this.shards.setMatrixAt(i, new THREE.Matrix4());
    this.wave = add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(12, 12),
        new THREE.ShaderMaterial({
          ...GLOW,
          uniforms: { ...u, uK: this.shardK },
          vertexShader: UV,
          fragmentShader: `uniform float uK; uniform vec3 uHue; varying vec2 v; void main() { if (uK >= 1.) discard; float r = length(v * 2. - 1.), e = 1. - pow(1. - uK, 3.); float w = exp(-pow((r - e * .9) / (.02 + .06 * (1. - uK)), 2.)) + exp(-r * 8.) * pow(1. - uK, 4.) * 1.2;
            gl_FragColor = vec4((uHue + .25) * w * (1. - uK) * 1.4, 1.);
            #include <colorspace_fragment>
          }`,
        }),
      ),
      6,
    );
    // 武器より奥に置き、形を白く飛ばさない
    this.wave.position.z = -2.2;
    // --- 飛んでいるときの、流れる光の線
    const line = new THREE.BoxGeometry(0.02, 0.02, 1);
    this.streaks = add(
      new THREE.InstancedMesh(
        line,
        new THREE.ShaderMaterial({
          ...GLOW,
          uniforms: { ...u, uK: this.rush },
          vertexShader: `uniform float uT, uK; varying float a; void main() { vec4 o = instanceMatrix * vec4(0., 0., 0., 1.); float z = -60. + fract(o.z + uT * 1.7) * 72.; vec3 p = vec3(o.xy + position.xy, z + position.z * (2. + uK * 7.)); a = uK * smoothstep(-60., -25., z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (uK < .01) gl_Position = vec4(9.); }`,
          fragmentShader: `uniform vec3 uHue; varying float a; void main() { gl_FragColor = vec4((uHue * .8 + .3) * a, 1.);
            #include <colorspace_fragment>
          }`,
        }),
        STREAKS,
      ),
      4,
    );
    const M = new THREE.Matrix4();
    for (let i = 0; i < STREAKS; i++) {
      const a = rand() * TAU,
        r = 1.6 + rand() * 7;
      this.streaks.setMatrixAt(i, M.makeTranslation(Math.cos(a) * r, Math.sin(a) * r, rand()));
    }
    // --- 当たりの流星。★の色で飛ぶ
    for (let i = 0; i < 10; i++) {
      const m = add(
        new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.ShaderMaterial({
            ...GLOW,
            uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uT: this.time },
            vertexShader: UV,
            fragmentShader: `uniform vec3 uC; uniform float uK, uT; varying vec2 v; void main() { vec2 p = v * 2. - 1.; float r = length(p); float k = exp(-r * r * 60.) * 1.2 + exp(-r * 7.) * .5 + exp(-abs(p.x) * 40.) * exp(-abs(p.y) * 5.) * .6 + exp(-abs(p.y) * 40.) * exp(-abs(p.x) * 5.) * .6;
              gl_FragColor = vec4((uC * uC + exp(-r * r * 220.)) * k * uK * smoothstep(1., .6, r) * (.9 + .1 * sin(uT * 40.)), 1.);
              #include <colorspace_fragment>
            }`,
          }),
        ),
        5,
      );
      this.comets.push(m);
    }
    // --- 画面いっぱいの閃光
    add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthTest: false,
          depthWrite: false,
          uniforms: { uK: this.flashK, uC: this.white },
          vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
          fragmentShader: 'uniform float uK; uniform vec3 uC; void main() { gl_FragColor = vec4(uC, uK); }',
        }),
      ),
      20,
    );
  }

  /** 回す前の画面：門の前に、★5の名品を順に浮かべる */
  idle() {
    if (!this.built) this.build();
    this.on = true;
    if (this.state !== 'idle') this.clear();
    this.state = 'idle';
    this.hueTo.set(STAR_HUE[5]);
    this.crack.value = 0;
  }
  hide() {
    this.on = false;
  }
  /** いま浮かべている名品 */ onLure: (g: GearId) => void = () => undefined;
  get lured(): GearId | null {
    return this.lure < 0 ? null : (Object.keys(KINDS) as GearId[])[this.lure];
  }
  /** 演出を始める */
  start(prizes: Prize[], cue: (c: Cue, i: number) => void) {
    if (!this.built) this.build();
    this.clear();
    this.on = true;
    this.prizes = prizes;
    this.cue = cue;
    this.i = 0;
    this.step = 0;
    this.enter('charge');
    this.hueTo.set(STAR_HUE[3]);
    this.hue.value.set(STAR_HUE[3]);
    this.comets.forEach((m, i) => {
      const s = prizes[i]?.star;
      if (s) (m.material as THREE.ShaderMaterial).uniforms.uC.value.set(STAR_HUE[s]);
    });
    cue('start', 0);
  }
  private clear() {
    if (this.model) disposeModel(this.model);
    this.model = null;
    this.lure = -1;
    this.shardK.value = 2;
  }
  private enter(s: Scene) {
    this.state = s;
    this.t = 0;
  }
  private get top() {
    return Math.max(3, ...this.prizes.map((q) => q.star)) as 3 | 4 | 5;
  }
  /** 触れた。封印は割り、見終わった物は次へ進める */
  tap() {
    if (this.state === 'charge' && this.t > 0.3) this.t = Math.max(this.t, CHARGE - 0.05);
    else if (this.state === 'seal' && this.prizes[this.i].star < 5) this.t = Math.max(this.t, SEAL[4]);
    else if (this.state === 'shown' && this.t > 0.25) this.next(this.i + 1);
  }
  /** とばす。まだ見ていない★5があれば、そこで止まる */
  skip() {
    if (this.state === 'end' || this.state === 'idle') return;
    const from = this.state === 'charge' || this.state === 'warp' ? 0 : this.i + 1,
      k = this.prizes.findIndex((q, i) => i >= from && q.star === 5);
    this.rush.value = 0;
    this.next(k < 0 ? this.prizes.length : k);
  }
  private next(i: number) {
    this.clear();
    if (i >= this.prizes.length) {
      this.enter('end');
      this.hueTo.set(STAR_HUE[this.top]);
      this.cue('end', i);
      return;
    }
    this.i = i;
    this.step = 0;
    this.enter('seal');
    this.hueTo.set(STAR_HUE[this.prizes[i].star]);
    this.hue.value.copy(this.hueTo);
    this.cue('seal', i);
  }
  private burst(k = 1) {
    this.shardK.value = 0;
    this.shake = 0.5 * k;
    this.flashK.value = 0.9 * k;
  }

  update(real: number, width: number, height: number) {
    const dt = Math.min(0.05, real),
      t = (this.time.value += dt),
      ease = (k: number) => 1 - Math.exp(-k * dt);
    this.t += dt;
    this.hue.value.lerp(this.hueTo, ease(7));
    this.flashK.value = Math.max(0, this.flashK.value - dt * 3.4);
    this.shardK.value = Math.min(2, this.shardK.value + dt * 0.85);
    this.shake *= 1 - ease(5);
    const s = this.state,
      k = this.t,
      { seal } = this;
    let power = 0,
      gate = 0.5,
      rays = 0,
      rush = 0,
      pull = 0,
      near = 8.4;
    seal.visible = false;
    if (s === 'idle') {
      gate = 0.5;
      rays = 0.4;
      this.lureT -= dt;
      if (this.lureT <= 0 || !this.model) {
        const list = Object.keys(KINDS) as GearId[],
          n = (this.lure + 1) % list.length;
        if (this.model) disposeModel(this.model);
        this.lure = n;
        this.lureT = 4.2;
        this.model = weaponModel(list[n], 3, 0, 2.5);
        this.scene.add(this.model);
        this.onLure(list[n]);
      }
      const a = 4.2 - this.lureT;
      this.model.scale.setScalar(smooth(0, 0.5, a) * smooth(4.2, 3.9, a));
      this.model.rotation.set(0.1, Math.sin(a * 0.75 - 1.4) * 0.65, 0);
      this.model.position.y = 0.25 + Math.sin(t * 1.3) * 0.07;
    } else if (s === 'charge') {
      power = smooth(0, CHARGE, k);
      gate = 0.4 + power * 1.3;
      pull = smooth(0, 0.6, k) * 1.2;
      near = 8.6 - power * 2.6;
      rays = power * 0.7;
      seal.visible = true;
      seal.scale.setScalar(0.95 + power * 0.2 + Math.sin(t * 50) * 0.02 * power);
      seal.rotation.y += dt * (0.8 + power * 14);
      this.crack.value = smooth(CHARGE * 0.45, CHARGE, k);
      this.shake = Math.max(this.shake, power * power * 0.1);
      // 途中で、★の数だけ色が上がる
      if (this.step < this.top - 3 && k > RISE[this.step]) {
        this.step++;
        this.hueTo.set(STAR_HUE[(3 + this.step) as 4 | 5]);
        this.shardK.value = 0.35;
        this.flashK.value = 0.3;
        this.shake = 0.3;
        this.cue('rise', this.step);
      }
      if (k >= CHARGE) {
        this.burst();
        this.enter('warp');
        this.cue('burst', 0);
      }
    } else if (s === 'warp') {
      rush = smooth(0, 0.35, k) * smooth(WARP, WARP - 0.3, k);
      gate = 1.4 * smooth(0.5, 0.1, k);
      near = 6;
      if (k >= WARP) {
        this.flashK.value = 0.7;
        this.next(0);
      }
    } else if (s === 'seal') {
      const { star } = this.prizes[this.i],
        T = SEAL[star];
      power = smooth(0, T, k);
      gate = star === 5 ? 0.15 + power : 0.5;
      pull = star === 5 ? power * 1.4 : 0;
      near = 7.6 - power * (star === 5 ? 1.8 : 0.5);
      rays = power * (star - 2) * 0.22;
      seal.visible = true;
      seal.scale.setScalar(smooth(-0.1, 0.22, k) * (1.05 + (star === 5 ? Math.sin(t * 60) * 0.025 * power : 0)));
      seal.rotation.y += dt * (2 + power * 9);
      this.crack.value = power;
      if (star === 5) {
        this.shake = Math.max(this.shake, power * 0.12);
        if (this.step < 3 && k > 0.5 + this.step * 0.45) {
          this.step++;
          this.flashK.value = 0.22;
          this.shake = 0.35;
          this.cue('crack', this.step);
        }
      }
      if (k >= T) {
        const q = this.prizes[this.i];
        this.burst(star === 5 ? 1.1 : star === 4 ? 0.75 : 0.45);
        if (q.gear) {
          this.model = weaponModel(q.gear, q.kind ?? 0, 0, 2.5);
          this.scene.add(this.model);
        }
        this.enter('shown');
        this.cue('show', this.i);
      }
    } else if (s === 'shown') {
      const { star } = this.prizes[this.i];
      gate = 0.55 + (star - 3) * 0.2;
      rays = 0.45 + (star - 3) * 0.4;
      near = 7.4 - smooth(0, 0.4, k) * 0.4;
      if (this.model) {
        const e = 1 - (1 - Math.min(1, k / 0.45)) ** 3;
        this.model.scale.setScalar(0.35 + 0.65 * e + Math.sin(Math.min(1, k / 0.45) * Math.PI) * 0.12);
        this.model.rotation.set(0.1, (1 - e) * -7 + Math.sin(k * 0.8) * 0.5, 0);
        this.model.position.y = 0.25 + Math.sin(t * 1.4) * 0.06;
      }
    } else {
      gate = 0.4;
      rays = 0.12;
    }
    this.gateK.value += (gate - this.gateK.value) * ease(8);
    this.rayK.value += (rays - this.rayK.value) * ease(7);
    this.rush.value += (rush - this.rush.value) * ease(12);
    this.pull.value += (pull - this.pull.value) * ease(6);
    this.rich.value = this.hueTo.getHex() === new THREE.Color(STAR_HUE[5]).getHex() ? 1 : 0;
    seal.position.y = 0.25;
    this.shards.position.y = this.wave.position.y = this.rays.position.y = 0.25;
    // 飛び出すときは、環をくぐり抜ける
    const pass = s === 'warp' ? smooth(0, 0.5, k) : 0;
    this.gate.forEach((m, i) => {
      m.scale.setScalar((4.3 + i * 1.7) * (1 + pass * (5 - i)));
      m.position.y = 0.25;
      m.rotation.z += dt * (i % 2 ? -1 : 1) * (0.12 + i * 0.05 + power * power * 6);
    });
    this.floor.rotation.y = t * 0.1;
    this.floor.visible = s !== 'warp';
    // 流星の隊列
    const n = this.prizes.length;
    this.comets.forEach((m, i) => {
      const on = s === 'warp' && i < n,
        a = (i / Math.max(1, n)) * TAU + t * 1.6,
        r = n > 1 ? 1.9 + 0.3 * Math.sin(t * 3 + i) : 0.2,
        far = smooth(0.05 + i * 0.03, 0.6 + i * 0.03, k);
      m.visible = on;
      if (!on) return;
      const z = 5 - far * 13 + smooth(WARP - 0.45, WARP, k) * 10;
      m.position.set(Math.cos(a) * r, 0.25 + Math.sin(a) * r, z);
      m.scale.setScalar(2.4 + this.prizes[i].star * 0.35);
      (m.material as THREE.ShaderMaterial).uniforms.uK.value = far;
    });
    const c = this.cam,
      q = this.shake;
    c.aspect = width / height;
    c.position.set(
      Math.sin(t * 0.21) * 0.35 + Math.sin(t * 71) * q * 0.3,
      0.9 + Math.sin(t * 83) * q * 0.3,
      near + (c.position.z ? (c.position.z - near) * (1 - ease(6)) : 0),
    );
    c.lookAt(0, 0.25, 0);
    c.setViewOffset(width, height, 0, height * 0.09, width, height);
    c.updateMatrixWorld(true);
    this.px.value = this.size.y / 2 / Math.tan((c.fov * Math.PI) / 360);
    this.sky.position.copy(c.position);
    this.sky.rotation.y = t * 0.01;
    this.galaxy.position.set(-6, 7, -56);
    this.galaxy.rotation.set(0.7, 0.1, 0.3);
    this.galaxy.children.forEach((m) => (m.rotation.y = -t * 0.03));
  }
  render(r: THREE.WebGLRenderer) {
    r.getDrawingBufferSize(this.size);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}
