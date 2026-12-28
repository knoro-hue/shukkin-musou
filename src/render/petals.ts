import * as THREE from 'three';
import { SPARE, SPARE_GLSL } from './glare';

/** バラの花びらの竜巻。1回の描画で全部を出し、動きは頂点の計算だけで付ける */
const N = 2600;
export class Petals {
  readonly mesh: THREE.InstancedMesh;
  private u;
  private t = 0;
  private sec = 0;
  private out = -1;
  /** 粒の量（0〜1）。画質の段に合わせて減らす */ spray = 1;

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, 2, 2),
      p = g.attributes.position,
      seed = new Float32Array(N * 4);
    // 花びらの反り
    for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 + p.getY(i) ** 2) * 0.7);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    this.u = {
      ...SPARE,
      uT: { value: 0 },
      /** 伸び具合と、散り具合 */ uK: { value: 0 },
      uO: { value: 0 },
      uH: { value: 20 },
      uR: { value: 1 },
    };
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: this.u,
        vertexShader: `attribute vec4 seed; uniform float uT, uK, uO, uH, uR; varying vec2 v; varying float vS, vL;
mat3 turn(vec3 a){ vec3 s = sin(a), c = cos(a); return mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x) * mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.); }
void main(){
  v = uv * 2. - 1.; vS = seed.w;
  // 下ほど濃く、上ほど広い。uK で、床から空へ伸びる
  float h = pow(fract(seed.y + uT * (.32 + seed.z * .2)), 1.35), top = uK * 1.05;
  float y = h * uH, r = uR * (.75 + h * 1.5) * (.55 + .6 * sqrt(seed.z)) * (1. + uO * 2.6);
  float a = seed.x * 6.2832 + uT * (13. - h * 6.) + h * 7. - uO * 2.;
  vec3 c = vec3(sin(a) * r + sin(uT * 3. + h * 5.) * h * .7, y - uO * uO * (3. + seed.w * 5.), cos(a) * r + cos(uT * 2.6 + h * 4.) * h * .7);
  c.y = max(c.y, .04);
  float s = mix(.2, .4, seed.w) * step(h, top) * smoothstep(0., .02, h) * (1. - smoothstep(.55, 1., uO + seed.x * .3)) * (1. + h * .5);
  mat3 R = turn(vec3(uT * (5. + seed.z * 6.) + seed.x * 20., a, uT * 4. * (seed.w - .5) + seed.y * 20.));
  vec3 n = R * vec3(0., 0., 1.); vL = abs(n.y) * .6 + max(0., n.x) * .4;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(c + R * (position * s), 1.);
}`,
        fragmentShader: `${SPARE_GLSL}varying vec2 v; varying float vS, vL;
void main(){
  // 根元がすぼまり、先がわずかに割れた形
  float w = .92 * sqrt(max(0., 1. - v.y * v.y)) * (.72 + .28 * v.y), cut = v.y - .86 + (1. - smoothstep(0., .22, abs(v.x))) * .16;
  if (abs(v.x) > w || cut > 0.) discard;
  vec3 deep = vec3(.22, .0, .025), red = vec3(.62, .006, .05), hot = vec3(.95, .09, .16);
  vec3 c = mix(deep, red, step(.2, vL + vS * .25)); c = mix(c, hot, step(.62, vL + vS * .22)); c *= mix(.7, 1., step(-.62, v.y));
  gl_FragColor = vec4(c, 1.); gl_FragColor *= spareAt(gl_FragCoord.xy / uFrame);
  #include <colorspace_fragment>
}`,
      }),
      N,
    );
    const id = new THREE.Matrix4();
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, id);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** 床から h の高さまで伸ばし、sec 秒たったら散らす */
  open(x: number, z: number, r: number, h: number, sec: number) {
    this.mesh.position.set(x, 0, z);
    this.u.uR.value = r;
    this.u.uH.value = h;
    this.t = 0;
    this.sec = sec;
    this.out = -1;
    this.mesh.count = Math.round(N * (0.45 + 0.55 * this.spray));
    this.mesh.visible = true;
  }
  clear() {
    this.mesh.visible = false;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    this.u.uT.value = this.t;
    this.u.uK.value = 1 - (1 - Math.min(1, this.t / 1.1)) ** 2;
    if (this.t > this.sec) this.out = (this.t - this.sec) / 1.25;
    this.u.uO.value = Math.max(0, this.out);
    if (this.out > 1.05) this.mesh.visible = false;
  }
}
