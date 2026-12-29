import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rand } from '../core/math';
import { BLEND, END, NOISE, type P3 } from './blaze';

/**
 * 背後に立つ、炎の守り神の霊。筋肉の盛り上がった上半身と、6本の腕を持つ立体で、主人公と一緒に相手を殴る。
 * 腰から下は炎に溶ける。奥の面が透けて見えないよう、先に奥行きだけを描く
 */
/** 楕円の球1つ。場所・大きさ・傾き、glow は光る目 */
const blob = (
  [x, y, z]: number[],
  [a, b, c]: number[],
  [rx, ry, rz]: number[] = [0, 0, 0],
  glow = 0,
  seg = 8,
): THREE.BufferGeometry => {
  const g = new THREE.SphereGeometry(1, seg, Math.max(5, seg - 2));
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(a, b, c),
    ),
  );
  g.deleteAttribute('uv');
  g.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(glow), 1));
  return g;
};
const pair = (p: number[], s: number[], r: number[] = [0, 0, 0], glow = 0, seg = 8) => [
  blob(p, s, r, glow, seg),
  blob([-p[0], p[1], p[2]], s, [r[0], -r[1], -r[2]], glow, seg),
];
/** 胴と頭。y は腰を 0 とする */
const body = () => {
  const L = [
    blob([0, 0.05, 0], [0.4, 0.42, 0.27]),
    blob([0, 0.62, 0], [0.5, 0.52, 0.31], [0, 0, 0], 0, 10),
    // 胸
    ...pair([0.24, 0.84, 0.2], [0.29, 0.2, 0.15], [0.15, 0.2, 0.12], 0, 10),
    // 首から肩へ下りる筋
    ...pair([0.26, 1.13, -0.03], [0.3, 0.13, 0.17], [0, 0, -0.5]),
    ...pair([0.42, 0.62, -0.03], [0.14, 0.36, 0.2], [0, 0, -0.2]),
    // 肩
    ...pair([0.66, 1.0, 0.02], [0.24, 0.23, 0.23], [0, 0, 0], 0, 10),
    blob([0, 1.22, 0.02], [0.17, 0.22, 0.17]),
    // 頭と、張ったあご
    blob([0, 1.56, 0.06], [0.215, 0.27, 0.235], [0, 0, 0], 0, 10),
    blob([0, 1.39, 0.15], [0.165, 0.11, 0.15]),
    // つり上がった、太いまゆ
    ...pair([0.1, 1.64, 0.265], [0.115, 0.04, 0.055], [0, 0.25, 0.5]),
    blob([0, 1.53, 0.31], [0.05, 0.085, 0.06]),
    ...pair([0.12, 1.47, 0.24], [0.07, 0.06, 0.06]),
    ...pair([0.23, 1.52, 0.02], [0.035, 0.12, 0.06]),
    // 食いしばった歯
    blob([0, 1.405, 0.275], [0.085, 0.022, 0.03], [0, 0, 0], 0.7),
    ...pair([0.09, 1.585, 0.275], [0.05, 0.02, 0.03], [0, 0.2, 0.4], 1),
    // 結い上げた髪
    blob([0, 1.84, 0], [0.14, 0.07, 0.14]),
    blob([0, 1.95, -0.01], [0.09, 0.12, 0.09]),
    ...pair([0.05, 2.07, -0.02], [0.035, 0.12, 0.035], [0, 0, -0.35]),
  ];
  // 腹の割れ目
  for (let i = 0; i < 3; i++) L.push(...pair([0.115, 0.5 - i * 0.2, 0.235], [0.12, 0.095, 0.08]));
  // 肩の後ろで輪になって舞う、長い帯
  const ring = new THREE.TorusGeometry(1.02, 0.032, 4, 24, Math.PI * 1.35);
  ring.applyMatrix4(
    new THREE.Matrix4()
      .makeRotationZ(-Math.PI * 0.175)
      .premultiply(new THREE.Matrix4().makeScale(1.05, 0.95, 2.6))
      .premultiply(new THREE.Matrix4().makeTranslation(0, 1.05, -0.36)),
  );
  ring.deleteAttribute('uv');
  ring.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(ring.attributes.position.count).fill(0.12), 1));
  L.push(ring);
  return mergeGeometries(L)!;
};
/** 二の腕と、前腕と握り拳。どちらも付け根が原点で、+z へ長さ1に伸びる */
const upper = () =>
    mergeGeometries([
      blob([0, 0, 0.5], [0.105, 0.105, 0.58]),
      blob([0, 0.075, 0.5], [0.13, 0.13, 0.3], [0, 0, 0], 0, 10),
      blob([0, -0.06, 0.42], [0.13, 0.12, 0.34], [0, 0, 0], 0, 10),
      blob([0, 0, 0.08], [0.2, 0.2, 0.22], [0, 0, 0], 0, 10),
    ])!,
  fore = () =>
    mergeGeometries([
      blob([0, 0, 0.45], [0.085, 0.085, 0.55]),
      blob([0.03, 0.03, 0.27], [0.125, 0.12, 0.28], [0, 0, 0], 0, 10),
      blob([-0.04, -0.03, 0.3], [0.11, 0.11, 0.26]),
      // 腕の飾り
      blob([0, 0, 0.78], [0.115, 0.115, 0.03], [0, 0, 0], 0.4),
      blob([0, 0, 1], [0.165, 0.15, 0.165], [0, 0, 0], 0, 10),
      ...[-0.1, -0.035, 0.035, 0.1].map((x) => blob([x, 0.03, 1.14], [0.045, 0.07, 0.05], [0, 0, 0], 0, 6)),
    ])!;

const VS =
    'attribute float aG; uniform float uLow; varying vec3 vN, vE, vP; varying float vG; void main(){ vG = aG; vN = normalize(normalMatrix * normal); vP = position; vP.y += uLow; vec4 m = modelViewMatrix * vec4(position, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
  CUT = `uniform float uT, uK; varying vec3 vN, vE, vP; varying float vG; ${NOISE}
float keep(){ float n = fbm(vec2(vP.x * 3. + vP.z * 2., vP.y * 3. - uT * 2.4)); return smoothstep(-.25, .5, vP.y + (n - .5) * .7) * step(n * .96 + .02, uK); }`;
const ARMS = 6,
  /** 打つ順。左右と、上・中・下の段が、毎回入れ替わる */ ORDER = [0, 3, 4, 1, 2, 5],
  /**
   * 腕の段ごとの、肩の高さ・引いた拳・通り道・当てる高さ・肘の向き（x は体の外側が正）。
   * 上の腕は振り下ろし、中の腕は真横からの鉤突き、下の腕は突き上げ。6本とも別の筋を通る
   */
  ROWS = [
    {
      sho: [0.6, 1.2, -0.02],
      rest: [0.95, 2.1, -0.1],
      via: [0.5, 2.3, 0.7],
      hit: [0.16, 0.42],
      pole: [0.8, 0.7, -0.4],
    },
    {
      sho: [0.7, 0.92, 0.02],
      rest: [1.45, 0.95, 0.1],
      via: [1.7, 0.95, 0.85],
      hit: [0.34, 0.04],
      pole: [0.5, 0.1, -1],
    },
    {
      sho: [0.52, 0.62, 0.06],
      rest: [0.95, -0.05, 0.05],
      via: [0.6, -0.35, 0.8],
      hit: [0.1, -0.34],
      pole: [0.6, -1, -0.2],
    },
  ],
  VIA = new THREE.Vector3(),
  SHO = new THREE.Vector3(),
  TO = new THREE.Vector3(),
  EL = new THREE.Vector3(),
  LINE = new THREE.Vector3(),
  POLE = new THREE.Vector3(),
  /** 二の腕と前腕の長さ */ LEN = 0.78;
export class Guardian {
  readonly group = new THREE.Group();
  private u = {
    uT: { value: 0 },
    uK: { value: 0 },
    uA: { value: new THREE.Color() },
    uB: { value: new THREE.Color() },
    uSpare: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uFrame: { value: new THREE.Vector2(1, 1) },
  };
  private arms: { up: THREE.Group; fo: THREE.Group; side: number; at: number; hit: THREE.Vector3 }[] = [];
  private t = 0;
  private sec = 0;
  private aim: P3 = { x: 0, y: 1.2, z: 0 };
  /** 殴っている間か */ busy = false;
  constructor() {
    const deep = (low: number) =>
        new THREE.ShaderMaterial({
          uniforms: { ...this.u, uLow: { value: low } },
          vertexShader: VS,
          fragmentShader: `${CUT} void main(){ if (keep() < .3) discard; gl_FragColor = vec4(0.); }`,
          colorWrite: false,
        }),
      skin = (low: number) =>
        new THREE.ShaderMaterial({
          ...BLEND,
          side: THREE.FrontSide,
          depthFunc: THREE.LessEqualDepth,
          uniforms: { ...this.u, uLow: { value: low } },
          vertexShader: VS,
          fragmentShader: `uniform vec3 uA, uB; ${CUT}
void main(){ float k = keep(); if (k < .3) discard; // 筋の束に沿った細かい起伏を、面の向きに足す
  float b0 = ns(vP.xy * vec2(26., 9.) + vP.z * 17.), b1 = ns(vP.yz * vec2(24., 10.) + 5.), b2 = fbm(vP.xy * 7. + vP.z * 5.);
  vec3 n = normalize(normalize(vN) + (vec3(b0, b1, b2) - .5) * .62); float f = 1. - max(0., dot(n, normalize(vE))), l = dot(n, normalize(vec3(-.35, .8, .5))) * .5 + .5;
  float q = fbm(vec2(vP.x * 5. + vP.z * 3., vP.y * 4. - uT * 3.)); vec3 lo = hue(uA), hi = hue(uB);
  vec3 c = mix(lo * lo * .025, lo * lo * .42, smoothstep(.5, .98, l)); c += lo * smoothstep(.55, 1., f + (q - .5) * .55) * .8; c += mix(lo, hi, .7) * pow(f, 5.) * smoothstep(.3, .6, q) * 1.5; c += mix(lo, hi, .35) * smoothstep(.62, .78, q) * .5; c = mix(c, mix(hi, vec3(1.), .5) * 2.2, vG);
  float a = (.8 + .15 * f) * smoothstep(.3, .75, k); gl_FragColor = vec4(c * a, a);${END}}`,
        }),
      D = [deep(0), deep(1)],
      S = [skin(0), skin(1)],
      make = (g: THREE.BufferGeometry, i: number) => {
        const o = new THREE.Group();
        for (const [m, order] of [
          [D[i], 3.4],
          [S[i], 3.5],
        ] as const) {
          const q = new THREE.Mesh(g, m);
          q.frustumCulled = false;
          q.renderOrder = order;
          o.add(q);
        }
        this.group.add(o);
        return o;
      };
    make(body(), 0);
    const u = upper(),
      f = fore();
    for (let i = 0; i < ARMS; i++)
      this.arms.push({
        up: make(u, 1),
        fo: make(f, 1),
        side: i % 2 ? -1 : 1,
        at: ORDER[i] / ARMS,
        hit: new THREE.Vector3(),
      });
    this.group.visible = false;
  }
  /** x・z に、dir を向いて現れる。sec 秒で炎に戻る */
  show(x: number, y: number, z: number, dir: number, size: number, el: { a: number; b: number }, sec: number) {
    this.u.uA.value.set(el.a);
    this.u.uB.value.set(el.b);
    this.group.position.set(x, y, z);
    this.group.rotation.y = dir;
    this.group.scale.setScalar(size);
    this.group.visible = true;
    this.t = 0;
    this.sec = sec;
    this.busy = false;
  }
  /** 殴る先 */
  target(p: P3) {
    this.aim = p;
  }
  hide() {
    this.group.visible = false;
  }
  update(dt: number) {
    if (!this.group.visible) return;
    const t = (this.t += dt),
      g = this.group;
    this.u.uT.value = t;
    this.u.uK.value = Math.min(1, t / 0.5) * Math.min(1, Math.max(0, this.sec - t) / 0.45);
    if (t > this.sec) return this.hide();
    g.updateMatrixWorld(true);
    TO.set(this.aim.x, this.aim.y, this.aim.z);
    const foe = g.worldToLocal(TO).clone();
    this.arms.forEach((a, i) => {
      const rate = this.busy ? 2.7 : 0,
        was = a.at,
        q = ROWS[Math.floor(i / 2)];
      a.at = (a.at + dt * rate) % 1;
      if (a.at < was || !rate)
        a.hit.set(foe.x + a.side * q.hit[0] + rand(-0.08, 0.08), foe.y + q.hit[1] + rand(-0.08, 0.08), foe.z - 0.16);
      SHO.set(a.side * q.sho[0], q.sho[1], q.sho[2]);
      // 引いた拳。殴っていない間は、ゆっくり息をする
      TO.set(a.side * q.rest[0], q.rest[1] + Math.sin(t * 2.4 + i) * 0.03, q.rest[2]);
      // 拳は、段ごとの通り道を回り込んで当たり、来た道を戻る
      const k = this.busy ? (a.at < 0.34 ? (a.at / 0.34) ** 1.8 : (1 - Math.min(1, (a.at - 0.34) / 0.56)) ** 1.4) : 0;
      VIA.set(a.side * q.via[0], q.via[1], Math.max(q.via[2], a.hit.z * 0.72));
      TO.multiplyScalar((1 - k) ** 2)
        .addScaledVector(VIA, 2 * k * (1 - k))
        .addScaledVector(a.hit, k * k);
      LINE.copy(TO).sub(SHO);
      // 相手が遠ければ、腕ごと伸びて届く
      const d = LINE.length(),
        s = Math.max(1, d / (LEN * 1.98)),
        half = d / 2,
        out = Math.sqrt(Math.max(0, (LEN * s) ** 2 - half * half));
      LINE.normalize();
      POLE.set(a.side * q.pole[0], q.pole[1], q.pole[2])
        .addScaledVector(LINE, -LINE.dot(POLE))
        .normalize();
      EL.copy(SHO).addScaledVector(LINE, half).addScaledVector(POLE, out);
      for (const [o, from, to] of [
        [a.up, SHO, EL],
        [a.fo, EL, TO],
      ] as const) {
        o.position.copy(from);
        o.quaternion.setFromUnitVectors(LINE.set(0, 0, 1), POLE.copy(to).sub(from).normalize());
        o.scale.set(1, 1, LEN * s);
      }
    });
  }
}
