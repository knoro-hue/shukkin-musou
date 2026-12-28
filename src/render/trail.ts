import * as THREE from 'three';
import { CELFX, onTwos } from '../config/celfx';
import { SPARE, SPARE_GLSL } from './glare';
import { HEAT } from './heat';

const KEEP = 9,
  SUB = 4,
  ROWS = (KEEP - 1) * SUB + 1,
  a = new THREE.Vector3(),
  b = new THREE.Vector3();
/** 帯が残る秒数 */
const LIFE = 0.15,
  GHOSTS = 3;
interface Cut {
  base: THREE.Vector3;
  tip: THREE.Vector3;
  age: number;
}

/** 武器が通った跡。実際の刃先の位置をつないで帯にする */
export class Trail {
  /** 場面に置く入れ物 */ readonly group = new THREE.Group();
  private mesh: THREE.Mesh;
  /** 当たった瞬間の帯を写し取り、その場で広がって消える残光 */ private ghosts: Ghost[] = [];
  private tint = { value: new THREE.Color() };
  private cuts: Cut[] = [];
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  constructor() {
    const g = new THREE.BufferGeometry(),
      idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
    for (let i = 0; i < ROWS - 1; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    g.setIndex(idx);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    // color.r＝その場所の新しさ（1→0）、g＝刃の根元(0)から先(1)、b＝残光が欠けた割合
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { ...SPARE, uTint: this.tint },
        vertexShader:
          'attribute vec3 color; varying vec3 k, w; void main(){ k = color; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `${SPARE_GLSL}${HEAT}varying vec3 k, w; uniform vec3 uTint; float h(vec3 p){ return fract(sin(dot(floor(p), vec3(41.3, 289.1, 97.7))) * 43758.5453); }
        float ed(float e, float x){ float q = fwidth(x) * .75 + 1e-4; return smoothstep(e - q, e + q, x); }
        void main(){ float a = ed(mix(.96, .12, k.r), k.g) * step(k.b, h(w * vec3(9., 26., 9.)) + .001) * step(.02, k.r); if (a < .01) discard;
        vec3 c = uTint / max(.001, max(uTint.r, max(uTint.g, uTint.b))); float hot = smoothstep(.1, 1., k.g) * mix(.35, 1.08, k.r); c = heat(hot, c); a *= mix(.35, 1., smoothstep(.1, .75, k.g * mix(.6, 1., k.r)));
        gl_FragColor = vec4(c * a, a) * (${CELFX.alpha.trail} - k.b * ${(CELFX.alpha.trail - CELFX.alpha.ghost).toFixed(3)} ) * spareAt(gl_FragCoord.xy / uFrame);
        #include <colorspace_fragment>
        }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.group.add(this.mesh);
    for (let i = 0; i < GHOSTS; i++) this.ghosts.push(new Ghost(this.mesh, this.group));
  }
  /** 刃が通った跡を、人物から切り離して残す。grow は外へ広がる割合、life は残る秒数 */
  echo(grow: number, life: number) {
    if (!this.mesh.visible) return;
    const g = this.ghosts.shift()!;
    this.ghosts.push(g);
    g.take(this.pos.array as Float32Array, this.col.array as Float32Array, grow, life);
  }
  /** 新しいひと振り。前の振りの終わりと、つながった帯にしない */
  start() {
    this.cuts = [];
  }
  /** from に付いた武器の、根元と先の高さ。null なら跡が消えるのを待つ */
  update(dt: number, from: THREE.Object3D | null, low: number, high: number, color: number) {
    for (const g of this.ghosts) g.update(dt);
    for (const q of this.cuts) q.age += dt;
    while (this.cuts.length && this.cuts[0].age > LIFE) this.cuts.shift();
    if (from && dt > 0) {
      const q =
        this.cuts.length >= KEEP ? this.cuts.shift()! : { base: new THREE.Vector3(), tip: new THREE.Vector3(), age: 0 };
      q.age = 0;
      from.localToWorld(q.base.set(0, low, 0));
      from.localToWorld(q.tip.set(0, high, 0));
      this.cuts.push(q);
    }
    const n = this.cuts.length;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    this.tint.value.set(color);
    for (let r = 0; r < ROWS; r++) {
      const f = Math.min(n - 1.0001, r / SUB),
        i = Math.floor(f),
        k = f - i,
        at = (j: number) => this.cuts[Math.max(0, Math.min(n - 1, j))];
      // 前後の点も使ってなめらかな弧にする
      const mix = (key: 'base' | 'tip', out: THREE.Vector3) => {
        const p0 = at(i - 1)[key],
          p1 = at(i)[key],
          p2 = at(i + 1)[key],
          p3 = at(i + 2)[key],
          k2 = k * k,
          k3 = k2 * k;
        for (const x of ['x', 'y', 'z'] as const)
          out[x] =
            0.5 *
            (2 * p1[x] +
              (p2[x] - p0[x]) * k +
              (2 * p0[x] - 5 * p1[x] + 4 * p2[x] - p3[x]) * k2 +
              (3 * p1[x] - p0[x] - 3 * p2[x] + p3[x]) * k3);
      };
      mix('base', a);
      mix('tip', b);
      this.pos.setXYZ(r * 2, a.x, a.y, a.z);
      this.pos.setXYZ(r * 2 + 1, b.x, b.y, b.z);
      const v = Math.max(0, 1 - (at(i).age * (1 - k) + at(i + 1).age * k) / LIFE);
      this.col.setXYZ(r * 2, v, 0, 0);
      this.col.setXYZ(r * 2 + 1, v, 1, 0);
    }
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
  clear() {
    this.cuts = [];
    this.mesh.visible = false;
    for (const g of this.ghosts) g.mesh.visible = false;
  }
}

/** 軌跡の写し。世界の座標に置いたままにする */
class Ghost {
  readonly mesh: THREE.Mesh;
  private from = new Float32Array(ROWS * 6);
  private tint = new Float32Array(ROWS * 6);
  private pos = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
  private col = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
  private t = 0;
  private life = 0;
  private grow = 0;
  constructor(of: THREE.Mesh, to: THREE.Group) {
    const g = new THREE.BufferGeometry();
    g.setIndex(of.geometry.index);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    this.mesh = new THREE.Mesh(g, of.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    to.add(this.mesh);
  }
  take(pos: Float32Array, col: Float32Array, grow: number, life: number) {
    this.from.set(pos);
    this.tint.set(col);
    this.t = 0;
    this.grow = grow;
    this.life = life;
    this.mesh.visible = true;
    this.update(0);
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    const k = this.t / this.life;
    if (k >= 1) {
      this.mesh.visible = false;
      return;
    }
    // 刃の外側へ、はじめ速く後で止まるように広がりながら、内側から消える
    const out = 1 + this.grow * (1 - (1 - k) ** 2.5),
      inner = 0.62 + k * 0.36,
      P = this.pos.array as Float32Array,
      C = this.col.array as Float32Array;
    C.set(this.tint);
    for (let i = 2; i < C.length; i += 3) C[i] = onTwos(k, CELFX.stepFps.spray);
    for (let r = 0; r < ROWS; r++)
      for (let j = 0; j < 3; j++) {
        const a = this.from[r * 6 + j],
          d = this.from[r * 6 + 3 + j] - a;
        P[r * 6 + j] = a + d * inner * out;
        P[r * 6 + 3 + j] = a + d * out;
      }
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}
