import { BONES } from '../render/motion';
import { painted } from '../render/paint';
import * as THREE from 'three';
import { GeoBag } from '../render/geo';

/** 自宅の水まわり：キッチンとシャワー室。白・グレー・黒でそろえる */
export const MONO = {
  white: 0xf7f6f3,
  off: 0xe9e5dc,
  beige: 0xcfc4b2,
  greige: 0xb5aea3,
  gray: 0x8b8c8e,
  dark: 0x4a4c50,
  black: 0x1d1e20,
  steel: 0xc3c6c9,
};
const M = MONO;
type V3 = [number, number, number];
const cyl = (b: GeoBag, r: number, h: number, c: number, p: V3, r2 = r, n = 18, turn: V3 = [0, 0, 0]) =>
  b.add(new THREE.CylinderGeometry(r2, r, h, n), c, { p, r: turn });

/** 島の作業台の真ん中。料理をする人は奥に立つ */
export const KITCHEN = { x: -5.1, z: -1.9, stand: -2.43, top: 0.9 };
/** 奥の壁ぎわの流しと棚、冷蔵庫、手前に島の作業台とスツール */
export function kitchen(b: GeoBag, left: number, back: number) {
  const x0 = left + 1.02,
    x1 = left + 4.1,
    w = x1 - x0,
    cx = (x0 + x1) / 2,
    z = back + 0.32;
  // 冷蔵庫
  b.box(0.78, 1.86, 0.68, M.dark, { p: [left + 0.48, 0.95, back + 0.36] })
    .box(0.76, 0.012, 0.02, M.black, { p: [left + 0.48, 0.72, back + 0.71] })
    .box(0.025, 0.5, 0.03, M.steel, { p: [left + 0.78, 1.12, back + 0.725] })
    .box(0.025, 0.3, 0.03, M.steel, { p: [left + 0.78, 0.5, back + 0.725] });
  // 下の棚と天板、流し
  b.box(w, 0.8, 0.58, M.white, { p: [cx, 0.46, z] })
    .box(w, 0.08, 0.5, M.black, { p: [cx, 0.04, z - 0.03] })
    .box(w + 0.02, 0.035, 0.64, M.dark, { p: [cx, 0.878, z + 0.01] });
  for (let i = 1; i < 5; i++) b.box(0.006, 0.76, 0.01, M.greige, { p: [x0 + (w * i) / 5, 0.47, z + 0.292] });
  for (let i = 0; i < 5; i++) b.box(0.22, 0.014, 0.02, M.black, { p: [x0 + (w * (i + 0.5)) / 5, 0.8, z + 0.3] });
  b.box(0.62, 0.02, 0.4, M.steel, { p: [cx - 0.7, 0.897, z + 0.02] }).box(0.54, 0.012, 0.32, M.gray, {
    p: [cx - 0.7, 0.902, z + 0.02],
  });
  cyl(b, 0.013, 0.3, M.black, [cx - 0.7, 1.04, z - 0.2]);
  b.add(new THREE.TorusGeometry(0.085, 0.012, 8, 18, Math.PI), M.black, {
    p: [cx - 0.7, 1.19, z - 0.115],
    r: [0, Math.PI / 2, 0],
  });
  // 壁のタイルと、上の棚
  for (let i = 0; i < 16; i++)
    for (let k = 0; k < 4; k++)
      b.box(w / 16 - 0.008, 0.132, 0.012, k % 2 === i % 2 ? M.white : 0xf0eeea, {
        p: [x0 + (w * (i + 0.5)) / 16, 0.968 + k * 0.14, back + 0.012],
      });
  b.box(w, 0.62, 0.34, M.white, { p: [cx, 1.86, back + 0.18] }).box(w, 0.02, 0.35, M.greige, {
    p: [cx, 1.55, back + 0.18],
  });
  for (let i = 1; i < 4; i++) b.box(0.006, 0.6, 0.01, M.greige, { p: [x0 + (w * i) / 4, 1.86, back + 0.352] });
  // 家電と小物
  b.box(0.42, 0.26, 0.32, M.black, { p: [x1 - 0.36, 1.03, z - 0.05] }).box(0.28, 0.18, 0.01, M.dark, {
    p: [x1 - 0.4, 1.03, z + 0.115],
  });
  cyl(b, 0.07, 0.17, M.steel, [cx + 0.25, 0.98, z - 0.02], 0.06);
  cyl(b, 0.045, 0.14, M.off, [cx + 0.55, 0.965, z - 0.05]);
  cyl(b, 0.045, 0.1, M.beige, [cx + 0.67, 0.945, z - 0.05]);

  // 島の作業台
  const K = KITCHEN;
  b.box(2.3, 0.84, 0.72, M.off, { p: [K.x, 0.44, K.z] })
    .box(2.34, 0.05, 0.9, M.black, { p: [K.x, K.top - 0.022, K.z + 0.04] })
    .box(2.2, 0.07, 0.6, M.black, { p: [K.x, 0.035, K.z] });
  for (const s of [-1, 0, 1]) b.box(0.008, 0.8, 0.01, M.greige, { p: [K.x + s * 0.57, 0.46, K.z + 0.362] });
  // 火口。フライパンは動かすので、別に作る（homeTools）
  b.box(0.62, 0.008, 0.46, M.dark, { p: [K.x, K.top + 0.006, K.z - 0.02] });
  b.box(0.36, 0.022, 0.24, M.beige, { p: [K.x - 0.72, K.top + 0.012, K.z] });
  cyl(b, 0.09, 0.02, M.white, [K.x + 0.7, K.top + 0.012, K.z + 0.02], 0.12, 24);
  cyl(b, 0.09, 0.02, M.white, [K.x + 0.7, K.top + 0.026, K.z + 0.02], 0.12, 24);
  // スツール
  for (const s of [-1, 1]) {
    const x = K.x + s * 0.55,
      zz = K.z + 0.86;
    cyl(b, 0.17, 0.05, M.greige, [x, 0.64, zz], 0.17, 24);
    for (const [dx, dz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      cyl(b, 0.012, 0.64, M.black, [x + dx * 0.115, 0.32, zz + dz * 0.115], 0.012, 6, [dz * 0.09, 0, -dx * 0.09]);
  }
  // 吊り下げの明かり
  for (const s of [-1, 0, 1]) {
    cyl(b, 0.005, 0.86, M.black, [K.x + s * 0.62, 2.27, K.z], 0.005, 5);
    cyl(b, 0.13, 0.13, M.black, [K.x + s * 0.62, 1.8, K.z], 0.03, 22);
    b.add(new THREE.SphereGeometry(0.05, 14, 10), 0xfff4e0, { p: [K.x + s * 0.62, 1.745, K.z] });
  }
}

/** シャワー室。right は右の壁、w は幅。返り値は、くもりガラス */
export const BATH = { w: 1.5, d: 1.7 };
export function shower(b: GeoBag, right: number, back: number, high: number): THREE.Mesh {
  const { w, d } = BATH,
    x0 = right - w,
    cx = right - w / 2,
    z1 = back + d;
  // 床と、壁のタイル
  b.box(w, 0.05, d, M.gray, { p: [cx, 0.025, back + d / 2] }).box(w, 0.09, 0.07, M.dark, { p: [cx, 0.045, z1] });
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < 9; k++)
      b.box(w / 6 - 0.01, high / 9 - 0.01, 0.014, (i * 3 + k) % 4 ? 0xd9d8d4 : 0xcac8c3, {
        p: [x0 + (w * (i + 0.5)) / 6, (high * (k + 0.5)) / 9, back + 0.012],
      });
  b.box(0.08, high, d, M.white, { p: [x0 - 0.04, high / 2, back + d / 2] });
  // 天井のシャワーと、手元の水栓
  cyl(b, 0.012, 1.2, M.black, [cx, 1.5, back + 0.08]);
  b.box(0.025, 0.025, 0.42, M.black, { p: [cx, 2.1, back + 0.28] });
  cyl(b, 0.15, 0.02, M.black, [cx, 2.08, back + 0.5], 0.15, 28);
  b.box(0.3, 0.05, 0.06, M.steel, { p: [cx, 1.02, back + 0.06] });
  cyl(b, 0.032, 0.16, M.white, [cx + 0.42, 1.12, back + 0.08]);
  cyl(b, 0.032, 0.16, M.dark, [cx + 0.52, 1.12, back + 0.08]);
  b.box(0.36, 0.02, 0.12, M.black, { p: [cx + 0.47, 1.03, back + 0.08] });
  // 黒い枠と引き手
  for (const x of [x0 + 0.02, cx, right - 0.02]) b.box(0.035, 2.1, 0.035, M.black, { p: [x, 1.05, z1] });
  for (const y of [0.09, 2.1]) b.box(w, 0.035, 0.035, M.black, { p: [cx, y, z1] });
  b.box(0.022, 0.34, 0.05, M.black, { p: [cx + 0.08, 1.05, z1 + 0.04] });
  // 扉の上は天井までふさぎ、湿気を部屋へ逃がさない。吸い込み口を付けて換気扇で外へ出す
  b.box(w + 0.04, high - 2.115, 0.07, M.white, { p: [cx - 0.02, (high + 2.115) / 2, z1] });
  b.box(0.42, 0.16, 0.02, M.off, { p: [cx + 0.36, (high + 2.115) / 2, z1 + 0.04] });
  for (let i = 0; i < 4; i++)
    b.box(0.36, 0.012, 0.012, M.dark, { p: [cx + 0.36, (high + 2.115) / 2 - 0.048 + i * 0.032, z1 + 0.053] });
  // 外：マット・かご・タオル掛け・洗面台
  b.box(0.9, 0.02, 0.5, M.off, { p: [cx, 0.012, z1 + 0.42] });
  b.box(0.44, 0.012, 0.012, M.black, { p: [x0 - 0.02, 1.3, z1 - 0.45], r: [0, Math.PI / 2, 0] }).box(
    0.02,
    0.55,
    0.36,
    M.beige,
    { p: [x0 - 0.1, 1.04, z1 - 0.45] },
  );
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.06, 2),
    new THREE.MeshLambertMaterial({ color: 0xf2f5f6, transparent: true, opacity: 0.62, depthWrite: false }),
  );
  pane.position.set(cx, 1.09, z1);
  pane.renderOrder = 3;
  return pane;
}

/** 湯気。シャワーと料理の間だけ、決めた所から立ちのぼる */
export class Steam {
  readonly mesh: THREE.Points;
  private u = {
    uT: { value: 0 },
    uK: { value: 0 },
    uAt: { value: new THREE.Vector3() },
    uW: { value: new THREE.Vector2(1, 1) },
  };
  /** 出す場所と広がり。null で止める */ at: { p: V3; w: number; h: number } | null = null;
  constructor() {
    const N = 46,
      q = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) q[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(q, 3));
    this.mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: `uniform float uT, uK; uniform vec3 uAt; uniform vec2 uW; varying float a; void main() { vec3 q = abs(position); float k = fract(q.x + uT * (.22 + q.y * .2));
          vec3 p = uAt + vec3((position.y) * uW.x * (.5 + k * .7) + sin(uT * 1.3 + q.z * 20.) * .05, k * uW.y, position.z * uW.x * (.4 + k * .5));
          a = smoothstep(0., .25, k) * smoothstep(1., .5, k) * uK; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = (260. + k * 420.) * (.5 + q.z * .7) * uW.x / max(.5, -v.z) * step(.01, uK); }`,
        fragmentShader:
          'varying float a; void main() { float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vec3(.96, .97, .98), exp(-r * r * 3.2) * smoothstep(1., .6, r) * a * .3); }',
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  update(dt: number) {
    this.u.uT.value += dt;
    this.u.uK.value += ((this.at ? 1 : 0) - this.u.uK.value) * Math.min(1, dt * 2.5);
    if (!this.at) return;
    this.u.uAt.value.set(...this.at.p);
    this.u.uW.value.set(this.at.w, this.at.h);
  }
}

/** 腕の骨の番号：左の上腕の番号と、左右の差（render/motion.ts の BONES の並び） */
const ARM_AT = [BONES.indexOf('armL1'), BONES.indexOf('armR1') - BONES.indexOf('armL1')];
/**
 * 磨りガラス越しに見える主人公。髪と肌はいまの色のまま、服は白いバスタオルに替えて別の絵へ写し、
 * 奥のシャワー室の景色と重ねて、ガラスの面で少しにじませる
 */
export class Shadow {
  readonly mesh: THREE.Mesh;
  on = false;
  private u = {
    uK: { value: 0 },
    uS: { value: null as THREE.Texture | null },
    uB: { value: null as THREE.Texture | null },
    uR: { value: 1 },
    uT: { value: 0 },
  };
  /** 奥の景色。カメラが動いたときだけ写し直す */ private back: THREE.WebGLRenderTarget | null = null;
  private from = new THREE.Vector3(1e9);
  private lamp = new THREE.Group();
  private to: THREE.WebGLRenderTarget | null = null;
  private ink = new Map<THREE.Material, THREE.Material>();
  constructor(x: number, z: number) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BATH.w - 0.06, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        // 奥の水栓の輪郭線が、ガラスの上に描かれないようにする
        depthWrite: true,
        uniforms: this.u,
        vertexShader:
          'varying vec4 c; varying vec2 p; void main() { p = vec2(position.x, position.y + 1.09); c = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = c; }',
        fragmentShader: `uniform sampler2D uS, uB; uniform float uK, uR, uT; varying vec4 c; varying vec2 p;
          void main() {
            // 磨りガラスの細かな凹凸で、向こうの色が少し散る
            vec2 q = c.xy / c.w * .5 + .5; float n = 1.;
            q += (vec2(fract(sin(dot(floor(p * 300.), vec2(12.99, 78.23))) * 43758.5), fract(sin(dot(floor(p * 300.), vec2(39.35, 11.13))) * 24634.6)) - .5) * .0035;
            vec4 s = texture2D(uS, q); vec3 b = texture2D(uB, q).rgb;
            for (int i = 1; i < 25; i++) {
              float f = float(i), r = sqrt(f / 24.), w = 1. - f / 34.; vec2 o = vec2(cos(f * 2.4), sin(f * 2.4) * uR) * r;
              s += texture2D(uS, q + o * .0105) * w; b += texture2D(uB, q + o * .008).rgb * w; n += w;
            }
            s /= n; b /= n;
            vec3 col = b * (1. - s.a) + s.rgb;
            // 天井のシャワーから降る水
            vec2 w = p - vec2(-.31, 1.86); float y = -w.y, lane = w.x / (.1 + y * .02) * 4., id = floor(lane);
            float drop = smoothstep(.4, .1, abs(fract(lane) - .5)) * smoothstep(.4, .8, fract(y * 4. - uT * 5. + fract(sin(id * 91.7) * 437.5)));
            col = mix(col, vec3(.86, .92, .97), drop * step(abs(id + .5), 4.) * smoothstep(0., .05, y) * smoothstep(1.7, .5, y) * .45);
            // くもり。上ほど湯気がこもる
            col = mix(col, vec3(.86, .885, .91), .2 + .1 * smoothstep(.9, 1.9, p.y));
            // 足もとから立ちのぼる湯気。ゆっくり揺れながら、腰から下を包む
            float haze = sin(p.x * 5. + uT * .6) * .05 + sin(p.x * 11. - uT * .9) * .03;
            col = mix(col, vec3(.87, .893, .915), smoothstep(1.02, .5, p.y + haze) * .9);
            gl_FragColor = vec4(col, uK);
          }`,
      }),
    );
    this.mesh.position.set(x, 1.09, z);
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    // 体の丸みが分かるよう、斜め上から照らす
    const sun = new THREE.DirectionalLight(0xffffff, 2.9);
    sun.position.set(2, 3, 1.2);
    this.lamp.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0x9a96a0, 2.2));
  }
  update(dt: number) {
    this.u.uT.value = (this.u.uT.value + dt) % 100;
    this.u.uK.value = this.on ? Math.min(1, this.u.uK.value + dt * 1.6) : 0;
    this.mesh.visible = this.on;
  }
  /** 奥の景色と人物を、いまのカメラで別々の絵に写す */
  shoot(r: THREE.WebGLRenderer, scene: THREE.Scene, who: THREE.Object3D, cam: THREE.PerspectiveCamera) {
    if (!this.on) {
      this.from.x = 1e9;
      return;
    }
    const h = 800,
      w = Math.max(1, Math.round(h * cam.aspect));
    this.behind(r, scene, who, cam, w, h);
    this.to ??= new THREE.WebGLRenderTarget(w, h);
    this.to.setSize(w, h);
    this.u.uS.value = this.to.texture;
    this.u.uR.value = cam.aspect;
    const kept: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [],
      seen = who.visible,
      old = r.getRenderTarget(),
      clear = r.getClearColor(new THREE.Color()),
      alpha = r.getClearAlpha(),
      shadows = r.shadowMap.enabled;
    who.visible = true;
    who.add(this.lamp);
    who.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.parent?.name === 'hat') return;
      kept.push([m, m.material]);
      m.material = Array.isArray(m.material) ? m.material.map((q) => this.flat(q)) : this.flat(m.material);
    });
    // 帽子や眼鏡は外して入る
    const hats: THREE.Object3D[] = [];
    who.traverse((o) => o.name === 'hat' && o.visible && hats.push(o));
    for (const o of hats) o.visible = false;
    r.shadowMap.enabled = false;
    r.setRenderTarget(this.to);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(who, cam);
    r.setRenderTarget(old);
    r.setClearColor(clear, alpha);
    r.shadowMap.enabled = shadows;
    for (const [m, q] of kept) m.material = q;
    for (const o of hats) o.visible = true;
    this.lamp.removeFromParent();
    who.visible = seen;
  }
  /** ガラスより奥だけを写す。手前の猫や枠が入らないよう、写す範囲をガラスの面で切る */
  private behind(
    r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    who: THREE.Object3D,
    cam: THREE.PerspectiveCamera,
    w: number,
    h: number,
  ) {
    const at = cam.getWorldPosition(new THREE.Vector3());
    if (this.back?.width === w && this.from.distanceTo(at) < 0.02) return;
    this.from.copy(at);
    this.back ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    this.back.setSize(w, h);
    this.u.uB.value = this.back.texture;
    const eye = cam.clone();
    eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
    eye.matrixWorld.copy(cam.matrixWorld);
    eye.matrixWorldInverse.copy(cam.matrixWorldInverse);
    const z = this.mesh.getWorldPosition(new THREE.Vector3()).z,
      cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), z).applyMatrix4(eye.matrixWorldInverse),
      m = eye.projectionMatrix.elements,
      c = new THREE.Vector4(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant),
      q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    c.multiplyScalar(2 / c.dot(q));
    [m[2], m[6], m[10], m[14]] = [c.x, c.y, c.z + 1, c.w];
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    const seen = who.visible,
      old = r.getRenderTarget();
    who.visible = this.mesh.visible = false;
    r.setRenderTarget(this.back);
    r.clear();
    r.render(scene, eye);
    r.setRenderTarget(old);
    who.visible = seen;
    this.mesh.visible = true;
  }
  private flat(q: THREE.Material): THREE.Material {
    let k = this.ink.get(q);
    if (!k) {
      const { map = null, color } = q as THREE.MeshToonMaterial,
        // 着ている服は、バスタオル姿に替える
        towel = (q as THREE.MeshToonMaterial).isMeshToonMaterial === true;
      k = new THREE.MeshLambertMaterial({
        side: q.side,
        map,
        color: color ?? 0xffffff,
        transparent: q.transparent,
        alphaTest: q.alphaTest ? 0.2 : 0,
      });
      if (towel) {
        // 胸元からひざまでは白いタオル。肩・腕・すねだけを肌の色にする
        Object.assign(k, { map: null, alphaTest: 0, color: new THREE.Color(0xffffff) });
        k.onBeforeCompile = (s) => {
          s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vArm, vHigh;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
            vHigh = position.y; vArm = 0.;
            for (int i = 0; i < 4; i++) for (int k = 0; k < 2; k++) {
              float b = skinIndex[i] - ${ARM_AT[0]}. - float(k) * ${ARM_AT[1]}.;
              vArm += step(-.5, b) * step(b, 4.5) * skinWeight[i];
            }`,
            );
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vArm, vHigh;')
            .replace(
              '#include <color_fragment>',
              `float bare = max(smoothstep(.4, .6, vArm), max(step(1.25, vHigh), step(vHigh, .52)));
            diffuseColor.rgb = mix(vec3(.74, .78, .82), vec3(.86, .6, .48), bare);`,
            );
        };
      }
      this.ink.set(q, k);
    }
    // 輪郭線と、影を落とすだけの物は写さない。着替えの途中で変わるので、毎回合わせる
    k.visible = q.visible && q.colorWrite && q.side !== THREE.BackSide;
    return k;
  }
  dispose() {
    this.to?.dispose();
    this.back?.dispose();
    for (const k of this.ink.values()) k.dispose();
    this.ink.clear();
  }
}

/** テレビの番組。架空の旅番組で、空の色が移り、山と海の景色が流れる。見ている間だけ映す */
export class Tv {
  readonly mesh: THREE.Mesh;
  on = false;
  private u = { uT: { value: 0 } };
  constructor(w: number, h: number) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader:
          'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uT; varying vec2 q;
          float hill(float x, float s) { return sin(x * 3. + s) * .5 + sin(x * 7.3 + s * 2.) * .25 + sin(x * 15. + s) * .1; }
          void main() {
            float t = uT, d = .5 + .5 * sin(t * .35);
            vec3 c = mix(mix(vec3(.95, .5, .28), vec3(.98, .82, .6), q.y), mix(vec3(.45, .72, .95), vec3(.12, .36, .8), q.y), d);
            c = mix(c, vec3(1., .96, .8), smoothstep(.09, .075, length((q - vec2(.72, .74)) * vec2(1.78, 1.))));
            for (int i = 0; i < 3; i++) { float f = float(i);
              c = mix(c, mix(vec3(.3, .42, .52), vec3(.08, .24, .16), f / 2.) * (.65 + .35 * d), step(q.y, .52 - f * .1 + .1 * hill(q.x * (1.2 - f * .2) + t * (.05 + f * .07), f * 2.7))); }
            float sea = step(q.y, .2);
            c = mix(c, vec3(.1, .34, .5) * (.7 + .4 * d) + .22 * step(.86, sin(q.x * 40. + sin(q.y * 90. + t * 2.) * 3. + t)), sea);
            // 字幕の帯
            c = mix(c, vec3(.96), step(abs(q.y - .1), .035) * step(.08, q.x) * step(q.x, .08 + .5 * min(1., mod(t, 5.) * .8)) * .85);
            gl_FragColor = vec4(c * 1.05, 1.);
          }`,
      }),
    );
    this.mesh.visible = false;
  }
  update(dt: number) {
    this.mesh.visible = this.on;
    if (this.on) this.u.uT.value = (this.u.uT.value + dt) % 600;
  }
}

/** 作業机と、読書の椅子。どちらも人が座る所の真ん中と、向き */
export const DESK = { x: -5.35, z: -0.22, dir: 0, top: 0.72, seat: 0.46, edge: 0.19 };
export const CHAIR = { x: -1.95, z: 0.32, dir: 0.5, seat: 0.43, edge: 0.27 };
/** 座る人の原点から見た場所を、部屋の場所にする */
const from = (o: { x: number; z: number; dir: number }, x: number, y: number, z: number): V3 => [
  o.x + x * Math.cos(o.dir) + z * Math.sin(o.dir),
  y,
  o.z - x * Math.sin(o.dir) + z * Math.cos(o.dir),
];
export function study(b: GeoBag) {
  const D = DESK,
    box = (o: typeof D, w: number, h: number, d: number, c: number, x: number, y: number, z: number, tilt = 0) =>
      b.box(w, h, d, c, { p: from(o, x, y, z), r: [tilt, o.dir, 0] });
  // --- 作業机：白い天板に黒い脚
  box(D, 1.5, 0.035, 0.68, M.white, 0, D.top - 0.018, 0.62);
  for (const x of [-0.7, 0.7])
    for (const z of [0.33, 0.91]) box(D, 0.035, D.top - 0.03, 0.035, M.black, x, D.top / 2, z);
  box(D, 0.6, 0.006, 0.42, M.gray, 0, D.top + 0.004, 0.55);
  // 作りかけの模型の城と、部品の皿、道具立て
  const put = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) =>
    b.add(g, c, { p: from(D, x, D.top + y, z), r: [0, D.dir, 0] });
  box(D, 0.2, 0.03, 0.16, M.dark, 0, D.top + 0.022, 0.45);
  box(D, 0.12, 0.09, 0.09, M.white, 0, D.top + 0.082, 0.45);
  for (const x of [-0.06, 0.06]) {
    put(new THREE.CylinderGeometry(0.022, 0.024, 0.14, 12), M.off, x, 0.107, 0.45);
    put(new THREE.ConeGeometry(0.032, 0.06, 12), M.black, x, 0.207, 0.45);
  }
  put(new THREE.CylinderGeometry(0.075, 0.06, 0.025, 20), M.beige, 0.27, 0.013, 0.4);
  for (let i = 0; i < 7; i++)
    box(D, 0.018, 0.014, 0.022, i % 2 ? M.white : M.dark, 0.24 + (i % 3) * 0.028, D.top + 0.03, 0.38 + (i % 2) * 0.03);
  put(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 18), M.black, -0.52, 0.055, 0.78);
  for (let i = 0; i < 4; i++)
    b.add(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 6), i % 2 ? M.steel : M.beige, {
      p: from(D, -0.54 + i * 0.014, D.top + 0.14, 0.77 + (i % 2) * 0.02),
      r: [0.1 * (i - 1.5), 0, 0.12 * (1.5 - i)],
    });
  // 手元の明かり
  put(new THREE.CylinderGeometry(0.08, 0.085, 0.02, 24), M.black, 0.6, 0.01, 0.8);
  put(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), M.black, 0.6, 0.22, 0.8);
  b.add(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), M.black, {
    p: from(D, 0.45, D.top + 0.45, 0.76),
    r: [0, D.dir, 1.25],
  });
  put(new THREE.CylinderGeometry(0.03, 0.085, 0.09, 22), M.black, 0.29, 0.38, 0.72);
  put(new THREE.CylinderGeometry(0.07, 0.07, 0.008, 22), 0xfff4e0, 0.29, 0.335, 0.72);
  // --- 椅子2脚：白い机の椅子と、ベージュの読書椅子
  const seat = (o: typeof D, w: number, d: number, c: number, back: number) => {
    // 座面は、座る人の少し前（edge）で終わる
    const z = o.edge - d / 2;
    box(o, w, 0.07, d, c, 0, o.seat - 0.035, z);
    box(o, w - 0.02, back, 0.06, c, 0, o.seat + 0.06 + back / 2, o.edge - d - 0.03, -0.14);
    for (const s of [1, -1]) {
      for (const q of [0.05, d - 0.05])
        box(o, 0.025, o.seat - 0.06, 0.025, M.black, s * (w / 2 - 0.05), (o.seat - 0.06) / 2, o.edge - q);
      box(o, 0.02, 0.02, d - 0.1, M.black, s * (w / 2 - 0.05), 0.14, z);
    }
  };
  seat(D, 0.46, 0.46, M.white, 0.4);
  const C = CHAIR as typeof D;
  seat(C, 0.62, 0.62, M.beige, 0.52);
  for (const s of [1, -1]) box(C, 0.07, 0.2, 0.58, M.beige, s * 0.33, C.seat + 0.1, C.edge - 0.33);
  // 読書椅子の横の小さな台と、本の山
  b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 28), M.white, { p: from(C, 0.62, 0.5, 0.02) })
    .add(new THREE.CylinderGeometry(0.012, 0.012, 0.49, 8), M.black, { p: from(C, 0.62, 0.25, 0.02) })
    .add(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 24), M.black, { p: from(C, 0.62, 0.008, 0.02) });
  [M.black, M.gray, M.off].forEach((c, i) => box(C, 0.2 - i * 0.015, 0.03, 0.14, c, 0.6, 0.526 + i * 0.031, 0.02));
}
/** 読む本。開いた形。+y が紙の面、+z が本の上。紺の表紙に、ページの束を重ねる */
export function book(): THREE.BufferGeometry {
  const b = new GeoBag(false, false);
  for (const s of [1, -1]) {
    const r: V3 = [0, 0, s * 0.2];
    b.box(0.158, 0.006, 0.228, 0x24406e, { p: [s * 0.08, 0.003, 0], r })
      // 表紙の題と帯
      .box(0.09, 0.002, 0.03, 0xe8dcc0, { p: [s * 0.082, -0.002, 0.05], r })
      .box(0.156, 0.002, 0.04, 0xb8453a, { p: [s * 0.08, -0.002, -0.07], r })
      .box(0.144, 0.014, 0.21, M.white, { p: [s * 0.075, 0.013, 0], r });
    // 文字の行
    for (let i = 0; i < 9; i++)
      b.box(i % 4 === 3 ? 0.07 : 0.11, 0.001, 0.005, 0x9a9a9a, {
        p: [s * 0.075 - (i % 4 === 3 ? 0.02 : 0), 0.0215, 0.08 - i * 0.02],
        r,
      });
  }
  b.box(0.018, 0.008, 0.228, 0x1a2f54, { p: [0, -0.006, 0] });
  return b.build();
}

/** フライパンの、柄を握る所（フライパン底の真ん中から） */
export const PAN_GRIP: V3 = [0, 0.108, -0.3];
/** 具の数 */
export const BITES = 14;
/** 料理と模型作りの道具：フライパン（ふだんは火口の上）、具、へら、つまむ部品 */
export function homeTools() {
  const paint = () => painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.25, { pure: true }),
    make = (draw: (b: GeoBag) => void) => {
      const b = new GeoBag(true);
      draw(b);
      return new THREE.Mesh(b.build(), paint());
    },
    pan = make((b) => {
      b.add(
        new THREE.LatheGeometry(
          [
            [0.001, 0],
            [0.12, 0],
            [0.152, 0.042],
            [0.147, 0.044],
            [0.117, 0.007],
            [0.001, 0.007],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          30,
        ),
        0x2c2e33,
      );
      b.box(0.022, 0.012, 0.07, M.steel, { p: [0, 0.052, -0.175], r: [0.4, 0, 0] });
      b.box(0.028, 0.02, 0.19, M.black, { p: [0, 0.106, -0.295], r: [0.4, 0, 0] });
    }),
    spatula = make((b) => {
      // 原点が握る所。-y の先に、平たい木のへら
      b.add(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 8), 0xb98a54, { p: [0, -0.07, 0] });
      b.box(0.052, 0.09, 0.008, 0xc79a62, { p: [0, -0.255, 0] });
    }),
    part = make((b) => {
      b.box(0.022, 0.02, 0.022, 0xb8453a, {});
    }),
    food = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.034, 0.02, 0.026),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
      BITES,
    ),
    c = new THREE.Color();
  // 肉・ピーマン・にんじん・玉ねぎ
  for (let i = 0; i < BITES; i++) food.setColorAt(i, c.set([0xa8623c, 0x4f9a3c, 0xe07a2c, 0xf0e2b0][i % 4]));
  food.frustumCulled = false;
  food.visible = spatula.visible = part.visible = false;
  pan.position.set(KITCHEN.x, KITCHEN.top + 0.012, KITCHEN.z - 0.02);
  pan.rotation.y = PAN_YAW;
  return { pan, spatula, part, food };
}
/** 柄を、料理する人の左手のほうへ向ける */
export const PAN_YAW = -0.3;

/** 猫の世話の道具：ごはん皿、猫じゃらし（柄と先）、ブラシ。使う間だけ見せる */
export function catThings() {
  const make = (draw: (b: GeoBag) => void) => {
    const b = new GeoBag(true);
    draw(b);
    const m = new THREE.Mesh(
      b.build(),
      painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.2, { pure: true }),
    );
    m.visible = false;
    return m;
  };
  return {
    bowl: make((b) => {
      b.add(new THREE.CylinderGeometry(0.1, 0.075, 0.05, 28), M.white, { p: [0, 0.025, 0] });
      b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.012, 24), 0x8a5a3a, { p: [0, 0.05, 0] });
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          r = 0.018 * Math.sqrt(i);
        b.add(new THREE.SphereGeometry(0.014, 8, 6), [0xa8703f, 0x8f5830, 0xbd8650][i % 3], {
          p: [Math.cos(a) * r, 0.06 + (14 - i) * 0.001, Math.sin(a) * r],
        });
      }
    }),
    rod: make((b) => b.add(new THREE.CylinderGeometry(0.006, 0.009, 1, 8), M.black, { p: [0, 0.5, 0] })),
    tip: make((b) => {
      for (let i = 0; i < 9; i++)
        b.add(new THREE.SphereGeometry(0.022, 8, 6), i % 2 ? 0x2f6fd0 : M.white, {
          p: [Math.sin(i * 1.7) * 0.022, -i * 0.018, Math.cos(i * 1.7) * 0.022],
          s: [1, 1.5, 1],
        });
    }),
    brush: make((b) => {
      b.box(0.045, 0.03, 0.12, 0x2f569c, { p: [0, 0.03, 0] })
        .box(0.026, 0.022, 0.12, M.black, { p: [0, 0.035, 0.11] })
        .box(0.04, 0.022, 0.11, M.beige, { p: [0, 0.006, 0] });
    }),
  };
}
