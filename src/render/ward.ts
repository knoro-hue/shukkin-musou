import * as THREE from 'three';
import { END, NOISE } from './blaze';

/** 防御の障壁。主人公の少し前に、六角の升目の曲がった光の盾を張る。受け止めた所から波紋が広がる */
const W = 1.02,
  H = 1.12,
  BEND = 0.34;
export class Ward {
  readonly mesh: THREE.Mesh;
  private u = {
    uT: { value: 0 },
    /** 張り具合（0〜1） */ uK: { value: 0 },
    /** 受け止めてからの秒 */ uHit: { value: 9 },
    uA: { value: new THREE.Color() },
    uB: { value: new THREE.Color() },
  };
  private want = 0;
  constructor() {
    const g = new THREE.PlaneGeometry(W * 2, H * 2, 28, 20),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / W,
        y = p.getY(i) / H;
      p.setZ(i, -BEND * (x * x * 0.9 + y * y * 0.4));
    }
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader:
          'varying vec2 v; varying vec3 vN, vE; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
        fragmentShader: `uniform float uT, uK, uHit; uniform vec3 uA, uB; varying vec2 v; varying vec3 vN, vE; ${NOISE}
float hex(vec2 p){ p = abs(p); return max(dot(p, vec2(.5, .8660254)), p.x); }
vec3 cell(vec2 p){ vec2 r = vec2(1., 1.7320508), h = r * .5, a = mod(p, r) - h, b = mod(p - h, r) - h, g = dot(a, a) < dot(b, b) ? a : b; return vec3(p - g, hex(g)); }
void main(){ vec2 q = v / vec2(${W.toFixed(2)}, ${H.toFixed(2)}); float r = length(q * vec2(1., .96)); vec3 c = cell(v * 5.2);
  // 真ん中から外へ、升目ごとに灯る
  float far = length(c.xy) / 5.4, born = smoothstep(far - .25, far + .05, uK * 1.35), edge = smoothstep(.43, .492, c.z), blink = .55 + .45 * sin(uT * 2.6 + c.x * 1.7 + c.y * 2.3);
  float body = (1. - smoothstep(.86, 1., r)) * born, rim = smoothstep(.72, .95, r) * (1. - smoothstep(.97, 1.01, r)) * born, fr = pow(1. - abs(dot(normalize(vN), normalize(vE))), 2.);
  float wave = uHit < 1. ? exp(-pow((length(v) - uHit * 2.4) * 7., 2.)) * (1. - uHit) : 0., flash = exp(-uHit * 7.);
  float scan = smoothstep(.9, 1., sin(v.y * 9. - uT * 3.4));
  // 明るい街でも白く飛ばないよう、面は青く透かし、線だけを光らせる
  float line = edge * (.5 + .4 * blink), a = body * (.2 + line * .6 + fr * .2 + scan * .12) + rim * .85 + wave * (.5 + edge) * body * 1.6 + flash * body * .45;
  vec3 col = mix(uA * .8, uB, clamp(line * .45 + rim * .3 + wave + flash * .8, 0., 1.));
  gl_FragColor = vec4(col, min(a, .96));${END}}`,
      }),
    );
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  get on() {
    return this.want > 0;
  }
  /** 張る */
  raise(a: number, b: number) {
    this.u.uA.value.set(a);
    this.u.uB.value.set(b);
    this.u.uHit.value = 9;
    this.want = 1;
    this.mesh.visible = true;
  }
  /** 消す */
  drop() {
    this.want = 0;
  }
  /** 攻撃を受け止めた */
  struck() {
    this.u.uHit.value = 0;
  }
  /** 主人公の前に置く。毎コマ呼ぶ */
  follow(x: number, y: number, z: number, dir: number) {
    this.mesh.position.set(x + Math.sin(dir) * 0.82, y + 1.08, z + Math.cos(dir) * 0.82);
    this.mesh.rotation.y = dir;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.u.uT.value += dt;
    this.u.uHit.value += dt;
    const k = this.u.uK;
    k.value = this.want ? Math.min(1, k.value + dt / 0.32) : Math.max(0, k.value - dt / 0.25);
    if (!this.want && k.value <= 0) this.mesh.visible = false;
  }
  hide() {
    this.want = this.u.uK.value = 0;
    this.mesh.visible = false;
  }
}
