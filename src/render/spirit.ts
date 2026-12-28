import * as THREE from 'three';
import type { Element } from '../config/look';
import { BLEND, END, NOISE } from './blaze';
import { makeCanvas } from './textures';

/** 背後に浮かぶ気の姿。狼・武者・三日月。絵は1度だけ描き、縁を炎のように揺らして見せる */
export type SpiritKind = 'wolf' | 'warrior' | 'crescent';
type Pt = [number, number];
const S = 512;
/** 赤=明るさの段、緑=光る目、青=形。x は右半分だけ書き、左右対称に描く */
function paint(kind: SpiritKind) {
  const [cv, g] = makeCanvas(S, S);
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.scale(S / 2.3, -S / 2.3);
  g.lineJoin = 'round';
  const col = (tone: number, glow = 0) => `rgb(${Math.round(tone * 255)},${Math.round(glow * 255)},255)`,
    poly = (tone: number, L: Pt[], glow = 0) => {
      g.fillStyle = col(tone, glow);
      for (const m of [1, -1]) {
        g.beginPath();
        for (const [x, y] of L) g.lineTo(x * m, y);
        g.closePath();
        g.fill();
      }
    },
    line = (tone: number, w: number, L: Pt[]) => {
      g.strokeStyle = col(tone);
      g.lineWidth = w;
      for (const m of [1, -1]) {
        g.beginPath();
        for (const [x, y] of L) g.lineTo(x * m, y);
        g.stroke();
      }
    };
  if (kind === 'wolf') {
    // 首まわりの毛
    poly(0.18, [
      [0, 0.5],
      [0.6, 0.42],
      [0.86, 0.12],
      [0.78, 0.1],
      [1.02, -0.2],
      [0.88, -0.2],
      [1.04, -0.54],
      [0.84, -0.48],
      [0.9, -0.84],
      [0.66, -0.72],
      [0.6, -1.06],
      [0.4, -0.86],
      [0.24, -1.1],
      [0, -0.9],
    ]);
    // 耳
    poly(0.42, [
      [0.1, 0.5],
      [0.2, 0.72],
      [0.52, 1.1],
      [0.64, 0.56],
      [0.6, 0.3],
    ]);
    poly(0.08, [
      [0.28, 0.58],
      [0.5, 0.94],
      [0.55, 0.52],
      [0.44, 0.42],
    ]);
    // 顔
    poly(0.48, [
      [0, 0.56],
      [0.18, 0.58],
      [0.5, 0.44],
      [0.7, 0.14],
      [0.58, 0.1],
      [0.74, -0.16],
      [0.56, -0.16],
      [0.6, -0.42],
      [0.42, -0.38],
      [0.3, -0.62],
      [0.2, -0.92],
      [0, -0.98],
    ]);
    // 額の筋と、頬の影
    poly(0.24, [
      [0, 0.56],
      [0.1, 0.5],
      [0.05, 0.2],
      [0, 0.06],
    ]);
    poly(0.3, [
      [0.58, 0.1],
      [0.3, -0.02],
      [0.24, -0.26],
      [0.42, -0.38],
      [0.56, -0.16],
    ]);
    // 鼻筋
    poly(0.8, [
      [0, 0.12],
      [0.09, 0.08],
      [0.17, -0.2],
      [0.22, -0.4],
      [0.1, -0.44],
      [0, -0.36],
    ]);
    poly(0.62, [
      [0.12, 0.3],
      [0.46, 0.42],
      [0.5, 0.34],
      [0.16, 0.18],
    ]);
    // 目
    poly(0.02, [
      [0.1, 0.14],
      [0.2, 0.2],
      [0.5, 0.33],
      [0.44, 0.12],
      [0.24, 0.02],
    ]);
    poly(
      1,
      [
        [0.17, 0.12],
        [0.42, 0.26],
        [0.37, 0.14],
        [0.26, 0.08],
      ],
      1,
    );
    // 鼻と、開いた口
    poly(0.04, [
      [0, -0.34],
      [0.13, -0.38],
      [0.1, -0.5],
      [0, -0.54],
    ]);
    poly(0.02, [
      [0, -0.56],
      [0.24, -0.46],
      [0.3, -0.58],
      [0.17, -0.86],
      [0, -0.9],
    ]);
    poly(0.36, [
      [0, -0.7],
      [0.1, -0.74],
      [0.08, -0.86],
      [0, -0.88],
    ]);
    poly(1, [
      [0.12, -0.52],
      [0.21, -0.49],
      [0.155, -0.72],
    ]);
    poly(1, [
      [0.1, -0.86],
      [0.16, -0.84],
      [0.15, -0.68],
    ]);
    line(0.9, 0.012, [
      [0.62, -0.02],
      [0.4, -0.08],
    ]);
    line(0.9, 0.012, [
      [0.6, -0.12],
      [0.4, -0.15],
    ]);
  } else if (kind === 'warrior') {
    // 胴と、段になった袖
    poly(0.16, [
      [0, -0.1],
      [0.34, -0.24],
      [0.6, -0.3],
      [0.66, -1.12],
      [0, -1.12],
    ]);
    for (let i = 0; i < 5; i++) {
      const y = -0.26 - i * 0.16,
        w = 0.98 + i * 0.03;
      poly(i % 2 ? 0.34 : 0.5, [
        [0.5, y + 0.06],
        [0.74, y + 0.05],
        [w, y - 0.08],
        [w + 0.02, y - 0.22],
        [0.72, y - 0.12],
        [0.52, y - 0.1],
      ]);
      line(0.85, 0.012, [
        [0.54, y - 0.08],
        [0.72, y - 0.1],
        [w, y - 0.2],
      ]);
    }
    for (let i = 0; i < 4; i++)
      line(0.55, 0.02, [
        [0, -0.5 - i * 0.16],
        [0.4, -0.46 - i * 0.16],
      ]);
    // しころ（首まわりの板）
    for (let i = 0; i < 3; i++) {
      const k = i * 0.13;
      poly(0.24 + i * 0.12, [
        [0.36, 0.34 - k],
        [0.5 + k * 0.6, 0.3 - k],
        [0.72 + k * 0.7, 0.02 - k],
        [0.64 + k * 0.5, -0.1 - k],
        [0.4, 0.12 - k],
      ]);
      line(0.8, 0.012, [
        [0.4, 0.13 - k],
        [0.64 + k * 0.5, -0.08 - k],
        [0.72 + k * 0.7, 0.03 - k],
      ]);
    }
    // 兜の丸み
    poly(0.4, [
      [0, 0.82],
      [0.18, 0.79],
      [0.36, 0.66],
      [0.47, 0.44],
      [0.5, 0.3],
      [0, 0.36],
    ]);
    for (const x of [0.12, 0.25, 0.37])
      line(0.7, 0.012, [
        [x * 0.4, 0.8],
        [x, 0.62],
        [x * 1.16, 0.36],
      ]);
    // 兜のひさし
    poly(0.72, [
      [0, 0.38],
      [0.52, 0.34],
      [0.56, 0.24],
      [0.3, 0.28],
      [0, 0.26],
    ]);
    // 三日月の前立
    poly(0.95, [
      [0, 0.42],
      [0.1, 0.44],
      [0.34, 0.6],
      [0.52, 0.84],
      [0.56, 1.14],
      [0.42, 0.88],
      [0.26, 0.7],
      [0.08, 0.58],
      [0, 0.57],
    ]);
    // 面頬
    poly(0.07, [
      [0, 0.28],
      [0.4, 0.27],
      [0.38, 0.0],
      [0, -0.02],
    ]);
    poly(0.46, [
      [0, 0.08],
      [0.06, 0.1],
      [0.12, 0.0],
      [0.38, 0.04],
      [0.34, -0.16],
      [0.2, -0.34],
      [0, -0.38],
    ]);
    poly(0.03, [
      [0, -0.12],
      [0.2, -0.08],
      [0.17, -0.2],
      [0, -0.22],
    ]);
    for (const x of [0.03, 0.09, 0.15])
      poly(0.95, [
        [x - 0.022, -0.12],
        [x + 0.022, -0.11],
        [x, -0.165],
      ]);
    line(0.85, 0.014, [
      [0.14, -0.03],
      [0.3, -0.08],
      [0.28, -0.2],
    ]);
    poly(
      1,
      [
        [0.07, 0.15],
        [0.3, 0.23],
        [0.27, 0.13],
        [0.12, 0.09],
      ],
      1,
    );
  } else {
    g.fillStyle = col(0.92);
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.fill();
    g.fillStyle = col(0.7);
    for (const [x, y, r] of [
      [-0.72, 0.2, 0.09],
      [-0.6, -0.4, 0.13],
      [-0.82, -0.12, 0.05],
      [-0.4, -0.72, 0.07],
      [-0.5, 0.62, 0.06],
    ]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(0.36, 0.14, 0.86, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true;
  return t;
}

export class Spirit {
  readonly mesh: THREE.Mesh;
  private u;
  private tex = new Map<SpiritKind, THREE.Texture>();
  private t = 0;
  private sec = 0;
  constructor() {
    this.u = {
      uM: { value: null as THREE.Texture | null },
      uT: { value: 0 },
      uK: { value: 0 },
      uX: { value: 0 },
      uBack: { value: 1.6 },
      uCalm: { value: 0 },
      uA: { value: new THREE.Color() },
      uB: { value: new THREE.Color() },
      uSpare: { value: [new THREE.Vector4(), new THREE.Vector4()] },
      uFrame: { value: new THREE.Vector2(1, 1) },
    };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        ...BLEND,
        uniforms: this.u,
        vertexShader:
          'uniform float uBack; varying vec2 v; void main(){ v = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.z -= uBack; float s = length(modelMatrix[0].xyz); gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.)); }',
        fragmentShader: `varying vec2 v; uniform sampler2D uM; uniform float uT, uK, uX, uCalm; uniform vec3 uA, uB; ${NOISE}
void main(){
  // 縁ほど大きく、上へ流れる炎のように歪ませる
  vec2 p = v; float n = fbm(vec2(v.x * 5., v.y * 5. - uT * 2.2)), m = fbm(vec2(v.x * 11. + 7., v.y * 9. - uT * 3.6)), q = 1. - uCalm;
  p += (vec2(n, m) - .5) * vec2(.03, .05) * q; vec4 t = texture2D(uM, p);
  float halo = 0.; for (int i = 1; i < 6; i++) halo = max(halo, texture2D(uM, p - vec2((m - .5) * .05, float(i) * .022 * (.5 + n)) * q).b * (1. - float(i) * .17));
  float rise = smoothstep(uK * 1.3 - .3, uK * 1.3 - .02, v.y + (n - .5) * .3), keep = (1. - rise) * gone(ns(v * 16.), uX);
  float a = ed(.5, t.b), h = ed(.42 + n * .3, halo) * (1. - a) * q;
  vec3 lo = hue(uA), hi = mix(hue(uB), vec3(1.), .45), c = mix(lo * .13, lo * .42, ed(.22, t.r)); c = mix(c, lo * .95, ed(.45, t.r)); c = mix(c, hi, ed(.7, t.r)); c = mix(c, vec3(1.), ed(.5, t.g));
  c = mix(c, mix(hue(uB), vec3(1.), .2), uCalm * ed(.8, t.r));
  float w = max(a * mix(.86, .98, uCalm), h * .8); c = mix(lo * 1.02, c, a);
  gl_FragColor = vec4(c * w, w) * keep;${END}}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3.7;
  }
  /** back は、そこからカメラの反対側へ離す長さ */
  show(kind: SpiritKind, x: number, y: number, z: number, size: number, el: Element, sec: number, back = 1.6) {
    let t = this.tex.get(kind);
    if (!t) this.tex.set(kind, (t = paint(kind)));
    this.u.uM.value = t;
    this.u.uA.value.set(el.a);
    this.u.uB.value.set(el.b);
    this.u.uBack.value = back;
    this.u.uCalm.value = kind === 'crescent' ? 1 : 0;
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(size);
    this.mesh.visible = true;
    this.t = 0;
    this.sec = sec;
  }
  hide() {
    this.mesh.visible = false;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    this.u.uT.value = this.t;
    this.u.uK.value = 1 - (1 - Math.min(1, this.t / 0.4)) ** 2;
    this.u.uX.value = Math.max(0, (this.t - this.sec) / 0.35);
    if (this.t > this.sec + 0.36) this.mesh.visible = false;
  }
}
