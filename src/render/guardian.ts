import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rand } from '../core/math';
import { BLEND, END, NOISE, type P3 } from './blaze';

/**
 * 背後に立つ、炎の守り神の霊。武者の兜と鎧を着けた、2本腕の立体で、主人公と一緒に相手を殴る。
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
/** 板を曲げた鎧の1枚。h は高さ、r は丸める半径、a は包む角度 */
const lame = (
  [x, y, z]: number[],
  r: number,
  h: number,
  a: number,
  { deep = 1, flare = 0, turn = 0, tilt = 0, glow = 0 } = {},
) => {
  const g = new THREE.CylinderGeometry(r, r + flare, h, 14, 1, true, -a / 2, a);
  g.applyMatrix4(new THREE.Matrix4().makeScale(1, 1, deep));
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, tilt)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  g.deleteAttribute('uv');
  g.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(glow), 1));
  return g;
};
/** 兜の前立て。細く反った角 */
const horn = (side: number) => {
  const c = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.03, 1.74, 0.27),
      new THREE.Vector3(side * 0.3, 1.86, 0.3),
      new THREE.Vector3(side * 0.34, 2.24, 0.2),
    ),
    g = new THREE.TubeGeometry(c, 10, 0.026, 5);
  // 先へ細くする
  const p = g.attributes.position,
    v = new THREE.Vector3(),
    o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const k = Math.floor(i / 6) / 10;
    c.getPoint(Math.min(1, k), o);
    v.fromBufferAttribute(p, i)
      .sub(o)
      .multiplyScalar(1 - k * 0.85)
      .add(o);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  g.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(p.count).fill(0.5), 1));
  return g;
};
/** 胴と頭。y は腰を 0 とする。肩は広く、腰へ向けて細い逆三角形の体に、武者の兜と鎧を着せる */
const body = () => {
  const L = [
    // 細い腰、広い胸、脇から腰へ絞る背の筋
    blob([0, 0.08, 0], [0.235, 0.4, 0.17]),
    blob([0, 0.66, -0.01], [0.4, 0.36, 0.24], [0, 0, 0], 0, 10),
    ...pair([0.3, 0.68, -0.05], [0.13, 0.36, 0.15], [0, 0, -0.36]),
    // 首から肩へ下りる筋と、肩
    ...pair([0.22, 1.08, -0.03], [0.25, 0.1, 0.14], [0, 0, -0.42]),
    ...pair([0.54, 0.98, 0.0], [0.17, 0.17, 0.17], [0, 0, 0], 0, 10),
    blob([0, 1.2, 0.02], [0.12, 0.2, 0.13]),
    // 顔。面頬の影に、光る目だけが見える
    blob([0, 1.5, 0.05], [0.165, 0.22, 0.18], [0, 0, 0], 0, 10),
    blob([0, 1.37, 0.14], [0.12, 0.09, 0.1]),
    ...pair([0.07, 1.55, 0.205], [0.075, 0.022, 0.03], [0, 0.25, 0.42]),
    ...pair([0.068, 1.51, 0.215], [0.042, 0.016, 0.02], [0, 0.2, 0.32], 1),
    blob([0, 1.47, 0.235], [0.026, 0.06, 0.035]),
    // 兜の丸みと、天辺の金具、目の上のひさし
    blob([0, 1.66, 0.01], [0.225, 0.2, 0.245], [0, 0, 0], 0, 12),
    blob([0, 1.86, 0.0], [0.035, 0.03, 0.035], [0, 0, 0], 0.5),
    lame([0, 1.625, 0.03], 0.235, 0.05, 2.2, { deep: 1.05, flare: 0.05, glow: 0.08 }),
    blob([0, 1.72, 0.25], [0.05, 0.05, 0.02], [0, 0, 0], 0.6),
    horn(1),
    horn(-1),
    // 首の後ろを守る、段になったしころ
    ...[0, 1, 2].map((i) =>
      lame([0, 1.55 - i * 0.075, -0.01], 0.245 + i * 0.045, 0.085, 4.1, {
        flare: 0.05,
        turn: Math.PI,
        glow: i % 2 ? 0.055 : 0.02,
      }),
    ),
    // 胴の鎧。胸から腰へ、細くなりながら重なる
    ...[0, 1, 2, 3, 4].map((i) =>
      lame([0, 0.86 - i * 0.135, 0.0], 0.43 - i * 0.042, 0.15, 6.28, {
        deep: 0.64,
        flare: -0.03,
        glow: i % 2 ? 0.05 : 0.02,
      }),
    ),
    // 腰から下がる前垂れ
    ...[-2, -1, 0, 1, 2].flatMap((n) =>
      [0, 1].map((i) =>
        lame([0, 0.12 - i * 0.14, 0], 0.27 + i * 0.05, 0.15, 0.92, {
          deep: 0.8,
          flare: 0.06,
          turn: n * 1.05,
          glow: i ? 0.05 : 0.03,
        }),
      ),
    ),
    // 肩の大袖
    ...[1, -1].flatMap((s) =>
      [0, 1, 2, 3].map((i) =>
        lame([s * (0.5 + i * 0.035), 1.06 - i * 0.1, 0], 0.2 + i * 0.008, 0.115, 2.5, {
          deep: 1.05,
          flare: 0.03,
          turn: (s * Math.PI) / 2,
          tilt: s * 0.2,
          glow: i % 2 ? 0.06 : 0.03,
        }),
      ),
    ),
  ];
  // 腹の割れ目
  for (let i = 0; i < 2; i++) L.push(...pair([0.07, 0.26 - i * 0.14, 0.15], [0.07, 0.07, 0.05]));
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
const ARMS = 2,
  /** 肩の高さと、引いた拳・通り道・肘の向き（x は体の外側が正） */
  ROW = { sho: [0.52, 0.99, 0.02], rest: [0.5, 0.72, 0.42], via: [0.62, 1.0, 0.7], pole: [0.8, -0.5, -0.6] },
  /** 拳が狙う高さと左右の散らし。1発ごとに替わる */ SPOTS = [
    [0.05, 0.22],
    [0.16, -0.08],
    [-0.04, 0.02],
    [0.1, -0.28],
    [0.0, 0.34],
  ],
  VIA = new THREE.Vector3(),
  SHO = new THREE.Vector3(),
  TO = new THREE.Vector3(),
  EL = new THREE.Vector3(),
  LINE = new THREE.Vector3(),
  POLE = new THREE.Vector3(),
  /** 二の腕と前腕の長さ */ LEN = 0.58;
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
  private arms: { up: THREE.Group; fo: THREE.Group; side: number; at: number; n: number; hit: THREE.Vector3 }[] = [];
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
        at: i / ARMS,
        n: i,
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
      const rate = this.busy ? 5.2 : 0,
        was = a.at,
        q = ROW;
      a.at = (a.at + dt * rate) % 1;
      if (a.at < was || !rate) {
        const [x, y] = SPOTS[a.n++ % SPOTS.length];
        a.hit.set(foe.x + a.side * x + rand(-0.05, 0.05), foe.y + y + rand(-0.05, 0.05), foe.z - 0.14);
      }
      SHO.set(a.side * q.sho[0], q.sho[1], q.sho[2]);
      // 引いた拳。殴っていない間は、ゆっくり息をする
      TO.set(a.side * q.rest[0], q.rest[1] + Math.sin(t * 2.4 + i) * 0.03, q.rest[2]);
      // 打って、来た道を戻る
      const k = this.busy ? (a.at < 0.34 ? (a.at / 0.34) ** 1.8 : (1 - Math.min(1, (a.at - 0.34) / 0.56)) ** 1.4) : 0;
      VIA.set(a.side * q.via[0], q.via[1], q.via[2]);
      TO.multiplyScalar((1 - k) ** 2)
        .addScaledVector(VIA, 2 * k * (1 - k))
        .addScaledVector(a.hit, k * k);
      LINE.copy(TO).sub(SHO);
      // 腕は伸び縮みしない。届かない所へは、腕の長さまで
      const d = Math.min(LINE.length(), LEN * 1.98),
        half = d / 2,
        out = Math.sqrt(Math.max(0, LEN ** 2 - half * half));
      LINE.normalize();
      TO.copy(SHO).addScaledVector(LINE, d);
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
        o.scale.set(0.8, 0.8, LEN);
      }
    });
  }
}
