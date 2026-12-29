import * as THREE from 'three';
import { geometry, material } from './finishshapes';

/** 背骨の点の数 */
const N = 44,
  V = new THREE.Vector3(),
  W = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
/** 背骨の、進み u（0〜1）の所を読む */
const SPINE = `uniform vec3 uP[${N}], uQ[${N}]; uniform float uFrom, uTo, uFat, uShell, uGrip, uLen; uniform vec3 uEat;
vec3 at(float u){ float f = clamp(u, 0., 1.) * ${N - 1}., k = fract(f); int i = int(min(floor(f), ${N - 2}.)); vec3 a = uP[max(i - 1, 0)], b = uP[i], c = uP[i + 1], d = uP[min(i + 2, ${N - 1})]; return .5 * (2. * b + (c - a) * k + (2. * a - 5. * b + 4. * c - d) * k * k + (3. * b - a - 3. * c + d) * k * k * k); }
vec3 side(float u){ float f = clamp(u, 0., 1.) * ${N - 1}.; int i = int(min(floor(f), ${N - 2}.)); return normalize(mix(uQ[i], uQ[i + 1], fract(f))); }\n`;

type V3 = [number, number, number];
/** 断面を前後につないで、角張った立体を作る。断面は [z, 半幅, 上, 下, 横ずれ]。kind は 0 体 / 0.5 角と牙 / 1 目。jaw は顎の開きで動く部品 */
function head() {
  const P: number[] = [],
    N3: number[] = [],
    U: number[] = [],
    B: number[] = [],
    n = new THREE.Vector3(),
    quad = (q: V3[], kind: number, jaw: number) => {
      const [a, b, c, d] = q.map((s) => new THREE.Vector3(...s));
      for (const t of [
        [a, b, c],
        [a, c, d],
      ]) {
        n.crossVectors(t[1].clone().sub(t[0]), t[2].clone().sub(t[0])).normalize();
        for (const p of t) {
          P.push(p.x, p.y, p.z);
          N3.push(n.x, n.y, n.z);
          U.push(kind, jaw);
          B.push(0, 0, 0);
        }
      }
    },
    loft = (S: number[][], kind: number, jaw = 0) => {
      // 上の幅を狭めて、台形にする
      const R = S.map(([z, w, t, b, x = 0]): V3[] => [
        [x - w, b, z],
        [x - w * 1.08, (t + b) / 2, z],
        [x - w * 0.5, t, z],
        [x + w * 0.5, t, z],
        [x + w * 1.08, (t + b) / 2, z],
        [x + w, b, z],
      ]);
      for (let i = 0; i < R.length - 1; i++)
        for (let k = 0; k < 6; k++) {
          const l = (k + 1) % 6;
          quad([R[i][k], R[i + 1][k], R[i + 1][l], R[i][l]], kind, jaw);
        }
    },
    /** 点をつなぐ、先細りの角 */
    horn = (L: V3[], r: number, kind = 0.5, jaw = 0) => {
      for (let i = 0; i < L.length - 1; i++) {
        const [a, b] = [L[i], L[i + 1]],
          ra = r * (1 - i / (L.length - 1)),
          rb = r * (1 - (i + 1) / (L.length - 1)),
          d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
          s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize(),
          t = new THREE.Vector3().crossVectors(d, s),
          on = (p: V3, rr: number, k: number): V3 => {
            const g = (k / 4) * 6.28318;
            return [0, 1, 2].map(
              (j) => p[j] + (s.getComponent(j) * Math.cos(g) + t.getComponent(j) * Math.sin(g)) * rr,
            ) as V3;
          };
        for (let k = 0; k < 4; k++) quad([on(a, ra, k), on(a, ra, k + 1), on(b, rb, k + 1), on(b, rb, k)], kind, jaw);
      }
    };
  // 頭骨から鼻先
  loft(
    [
      [-0.75, 0.2, 0.2, -0.16],
      [-0.45, 0.36, 0.42, -0.1],
      [-0.05, 0.38, 0.4, -0.06],
      [0.3, 0.24, 0.2, -0.05],
      [0.8, 0.2, 0.15, -0.07],
      [1.1, 0.17, 0.2, -0.1],
      [1.24, 0.06, 0.06, -0.12],
    ],
    0,
  );
  // 下顎
  loft(
    [
      [-0.35, 0.26, -0.1, -0.3],
      [0.2, 0.2, -0.08, -0.24],
      [0.75, 0.15, -0.08, -0.2],
      [1.02, 0.05, -0.05, -0.14],
    ],
    0,
    1,
  );
  for (const s of [-1, 1]) {
    // 後ろへ反る大角と、小さな角、頬のとげ
    horn(
      [
        [s * 0.22, 0.36, -0.3],
        [s * 0.4, 0.72, -0.75],
        [s * 0.5, 0.86, -1.35],
        [s * 0.42, 1.12, -2.0],
      ],
      0.13,
    );
    horn(
      [
        [s * 0.34, 0.2, -0.3],
        [s * 0.66, 0.24, -0.8],
        [s * 0.8, 0.36, -1.35],
      ],
      0.09,
    );
    horn(
      [
        [s * 0.34, -0.1, -0.3],
        [s * 0.62, -0.22, -0.7],
        [s * 0.7, -0.2, -1.1],
      ],
      0.08,
    );
    // たてがみ
    for (let i = 0; i < 4; i++)
      horn(
        [
          [s * 0.16, 0.34 - i * 0.1, -0.5],
          [s * (0.3 + i * 0.12), 0.62 - i * 0.24, -1.1],
          [s * (0.22 + i * 0.2), 0.74 - i * 0.34, -1.9],
        ],
        0.11,
        0,
      );
    // 牙
    horn(
      [
        [s * 0.15, -0.07, 1.02],
        [s * 0.15, -0.36, 1.1],
      ],
      0.05,
    );
    horn(
      [
        [s * 0.17, -0.07, 0.62],
        [s * 0.17, -0.24, 0.66],
      ],
      0.04,
    );
    horn(
      [
        [s * 0.12, -0.08, 0.86],
        [s * 0.13, 0.12, 0.92],
      ],
      0.04,
      0.5,
      1,
    );
    // 長い髭
    horn(
      [
        [s * 0.17, 0.02, 1.05],
        [s * 0.6, 0.06, 0.8],
        [s * 1.0, -0.12, 0.1],
        [s * 1.1, 0.05, -0.8],
      ],
      0.03,
    );
    // 目
    quad(
      [
        [s * 0.4, 0.2, 0.0],
        [s * 0.36, 0.3, -0.1],
        [s * 0.3, 0.25, 0.2],
        [s * 0.36, 0.17, 0.16],
      ],
      1,
      0,
    );
  }
  return geometry(P, N3, U, B);
}

/**
 * 黒い炎の龍。手元から相手までの背骨を1本引き、筒の形をその上で滑らせて延ばす。
 * 頭は、背骨の先端に付いた台座として動く。動画や画像の素材は使わない
 */
export class Dragon {
  readonly group = new THREE.Group();
  private way = Array.from({ length: 14 }, () => new THREE.Vector3());
  private curve = new THREE.CatmullRomCurve3(this.way, false, 'centripetal');
  private u = {
    uP: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
    uQ: { value: Array.from({ length: N }, () => new THREE.Vector3(1, 0, 0)) },
    uFrom: { value: 0 },
    uTo: { value: 0 },
    uFat: { value: 0.3 },
    /** 道のりが長いほど、模様を細かく刻む */ uLen: { value: 1 },
    /** 縮む量（0〜1）と、縮んで集まる場所 */ uGrip: { value: 0 },
    uEat: { value: new THREE.Vector3() },
  };
  private jaw = { uJaw: { value: 0 } };
  private head: THREE.Mesh;
  private size = 1;
  constructor() {
    // x=尾0〜頭1 y=1周
    const tube = new THREE.PlaneGeometry(1, 1, 110, 10).translate(0.5, 0.5, 0),
      skin = (shell: number) =>
        material(
          `${SPINE}${'float hh(float n){ return fract(sin(n) * 43758.5453); } float n1(float x){ float i = floor(x), f = fract(x); return mix(hh(i), hh(i + 1.), f * f * (3. - 2. * f)); }'}
          void main(){ float x = position.x, a = position.y * 6.28318, u = mix(uFrom, uTo, x); v = vec2(u * 26. * uLen, position.y); vS = x;
            vec3 c = at(u), d = normalize(at(u + .006) - at(u - .006) + vec3(1e-5)), s = side(u); s = normalize(s - d * dot(s, d)); vec3 t = cross(d, s), o = s * cos(a) + t * sin(a);
            // 首は細く、胴は太く、尾は長く細る。背はたてがみの炎で逆立つ
            float fat = uFat * smoothstep(0., .45, x) * (1. - .32 * smoothstep(.82, 1., x)) * (1. + .12 * sin(u * 70. - uT * 9.)), top = smoothstep(.55, 1., dot(o, t));
            float flame = n1(u * 60. * uLen - uT * 13. + position.y * 7.); fat *= 1. + top * (.35 + flame * .9) + uShell * (.55 + flame * 1.3); fat *= 1. - uGrip * .5;
            vec3 w = c + o * fat; w = mix(w, uEat + (w - uEat) * .16, uGrip); vN = normalize((viewMatrix * vec4(o, 0.)).xyz); vec4 m = viewMatrix * vec4(w, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
          shell
            ? // 外側の煙。塊ごとに大きく欠けた黒に、燃える縁だけを細く付ける
              `float f = abs(dot(normalize(vN), normalize(vE))), n = fbm(vec2(v.x * 1.5 + uT * 5., v.y * 7. + uT)), x = n + f * .34 - smoothstep(.25, 0., vS) * .4 - uX * .9; float a = ed(.66, x); vec3 c = mix(uRim, uDeep, ed(.72, x)); gl_FragColor = vec4(c, 1.) * a * .9;`
            : // 胴。黒く潰した芯、鱗の筋、輪郭だけの深紅と暗紫
              `float f = 1. - abs(dot(normalize(vN), normalize(vE))), n = fbm(vec2(v.x * 1.3 + uT * 4., v.y * 6.)), x = f + (n - .5) * .42; vec2 q = vec2(v.x * 2.2 + (abs(v.y - .5) * 4.), v.y * 10.); float scale = step(.86, fract(q.x)) * step(.45, n);
               vec3 c = mix(mix(uCore, uMain, .45 + n * .3), uMain, ed(.42, x)); c = mix(c, vec3(.2, .03, .3), ed(.6, x)); c = mix(c, uRim, ed(.76, x)); c = mix(c, uRim * .45, scale * (1. - ed(.6, x))); float keep = gone(ns(vec2(v.x * 3., v.y * 14.)), uX); gl_FragColor = vec4(c, 1.) * keep * step(.015, vS);`,
          {
            uniforms: { ...this.u, uShell: { value: shell } },
            side: shell ? THREE.DoubleSide : THREE.FrontSide,
            depthWrite: !shell,
          },
        ),
      body = new THREE.Mesh(tube, skin(0)),
      smoke = new THREE.Mesh(tube, skin(1));
    this.head = new THREE.Mesh(
      head(),
      material(
        `uniform float uJaw; void main(){ v = uv; vec3 p = position; float a = v.y * uJaw, c = cos(a), s = sin(a); vec2 q = p.yz - vec2(-.1, -.3); if (v.y > .5) p.yz = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(-.1, -.3); vS = position.z; vB = position; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(p, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
        // 頭は影絵で見せる。黒い面、縁の深紅、角と牙は灰、目だけが光る
        `vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float f = 1. - abs(dot(n, normalize(vE))), l = dot(n, normalize(vec3(-.3, .85, .35))); vec3 c = mix(uCore, uMain * 1.6, ed(.25, l)); c = mix(c, vec3(.2, .03, .3), ed(.62, l)); c = mix(c, uRim, max(ed(.7, f), ed(.88, l)));
         if (v.x > .2 && v.x < .8) c = mix(vec3(.07, .05, .09), uRim, ed(.5, l)); if (v.x > .8) c = mix(uRim, vec3(1., .92, .8), .75); float keep = gone(ns(vB.xz * 7. + vB.y * 5.), uX); gl_FragColor = vec4(c, 1.) * keep;`,
        { uniforms: this.jaw, side: THREE.DoubleSide, depthWrite: true },
      ),
    );
    body.renderOrder = 4;
    smoke.renderOrder = 3;
    this.head.renderOrder = 5;
    for (const m of [smoke, body, this.head]) m.frustumCulled = false;
    this.group.add(smoke, body, this.head);
    this.group.visible = false;
  }
  /** 背骨を引く。a=手元 b=相手 */
  aim(a: THREE.Vector3Like, b: THREE.Vector3Like, size: number) {
    this.size = size;
    this.span = 0.7;
    this.u.uLen.value = 1;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      L = Math.max(2.5, Math.hypot(dx, dz)),
      fx = dx / Math.hypot(dx, dz),
      fz = dz / Math.hypot(dx, dz),
      r = 1.35 * size,
      // 手元から f だけ前、横へ s、高さ y
      A = (i: number, f: number, s: number, y: number) =>
        this.way[i].set(a.x + fx * f * L + fz * s, y, a.z + fz * f * L - fx * s),
      // 相手を中心に、角 g、半径 q、高さ y
      R = (i: number, g: number, q: number, y: number) =>
        this.way[i].set(
          b.x - fx * Math.cos(g) * q + fz * Math.sin(g) * q,
          y,
          b.z - fz * Math.cos(g) * q - fx * Math.sin(g) * q,
        );
    this.way[0].copy(a);
    A(1, 0.12, 0.05, a.y + 0.1);
    // 大きく左右へうねりながら、相手の頭上へ昇る
    A(2, 0.3, 0.95 * size, a.y + 0.7);
    A(3, 0.5, -0.7 * size, a.y + 1.75);
    A(4, 0.78, -0.5 * size, a.y + 2.2);
    // 上から下へ1周半巻き付き、頭上へ抜けてから、真上から呑む
    R(5, 1.2, r, b.y + 1.1);
    R(6, 2.5, r, b.y + 0.35);
    R(7, 3.8, r * 0.95, b.y - 0.3);
    R(8, 5.1, r * 0.95, b.y - 0.35);
    R(9, 6.4, r, b.y + 0.2);
    R(10, 7.6, r * 1.05, b.y + 1.0);
    R(11, 8.7, r * 0.95, b.y + 2.0);
    R(12, 9.7, r * 0.35, b.y + 2.3);
    this.way[13].set(b.x, b.y + 0.55, b.z);
    this.spine();
    this.u.uEat.value.set(b.x, b.y, b.z);
    this.u.uFat.value = 0.34 * size;
    this.group.visible = true;
  }
  /** 道筋から、背骨の点と横向きの軸を作る */
  private spine() {
    const P = this.u.uP.value,
      Q = this.u.uQ.value;
    for (let i = 0; i < N; i++) this.curve.getPoint(i / (N - 1), P[i]);
    // 横向きの軸を、ねじれないように先へ運ぶ
    V.subVectors(P[1], P[0]).normalize();
    Q[0].crossVectors(UP, V).normalize();
    for (let i = 1; i < N; i++) {
      V.subVectors(P[Math.min(N - 1, i + 1)], P[i - 1]).normalize();
      // 起こす向きへ少しずつ寄せ、背が上を向くようにする
      W.crossVectors(UP, V);
      Q[i]
        .copy(Q[i - 1])
        .addScaledVector(V, -Q[i - 1].dot(V))
        .normalize();
      if (W.lengthSq() > 0.05) Q[i].lerp(W.normalize(), Q[i].dot(W) > 0 ? 0.35 : 0).normalize();
    }
  }
  /** 床の下から渦を巻いて昇り、相手をくわえて天へ抜ける道筋 */
  ascend(b: THREE.Vector3Like, size: number, high: number) {
    this.size = size;
    this.span = 0.7;
    this.u.uLen.value = 1;
    for (let i = 0; i < 14; i++) {
      const k = i / 13,
        a = 2.4 + k * 11,
        r = (i < 2 ? 0.3 + i * 0.6 : 1.5 - k * 0.7) * size;
      this.way[i].set(b.x + Math.sin(a) * r, -4.2 * size + k * (high + 4.2 * size), b.z + Math.cos(a) * r);
    }
    this.spine();
    this.u.uEat.value.set(b.x, 0, b.z);
    this.u.uFat.value = 0.34 * size;
    this.group.visible = true;
  }
  /** 体の長さ（道のりに対する割合） */ private span = 0.7;
  /** 手元を飛び出し、空を2周巡ってから、相手の真上へ回り、一直線に突っ込む道筋 */
  prowl(a: THREE.Vector3Like, b: THREE.Vector3Like, size: number) {
    this.size = size * 1.15;
    const g = Math.atan2(b.x - a.x, b.z - a.z),
      cx = (a.x + b.x) / 2,
      cz = (a.z + b.z) / 2,
      put = (i: number, q: number, r: number, y: number) =>
        this.way[i].set(cx + Math.sin(g + q) * r, y, cz + Math.cos(g + q) * r);
    this.way[0].copy(a);
    this.way[1].set(a.x + Math.sin(g) * 1.6, a.y + 0.9, a.z + Math.cos(g) * 1.6);
    put(2, 0.5, 4.2, 4.4);
    put(3, 1.7, 5.4, 6.2);
    put(4, 2.9, 5.8, 7);
    put(5, 4.1, 5.4, 6);
    put(6, 5.3, 5.8, 7.2);
    put(7, 6.5, 6, 8.2);
    put(8, 7.7, 5.4, 7.4);
    put(9, 8.9, 4.8, 9);
    put(10, 10.1, 3.8, 11);
    this.way[11].set(b.x + Math.sin(g) * 1.2, 11.8, b.z + Math.cos(g) * 1.2);
    this.way[12].set(b.x, 7, b.z);
    this.way[13].set(b.x, 0.3, b.z);
    this.spine();
    this.u.uEat.value.set(b.x, b.y, b.z);
    this.u.uFat.value = 0.5 * size;
    this.u.uLen.value = 3.4;
    this.span = 0.3;
    this.group.visible = true;
  }
  /** 体の途中の点。k は 0 で頭、1 で尾 */
  body(k: number) {
    const u = this.u,
      f = Math.max(0, Math.min(1, u.uTo.value - k * (u.uTo.value - u.uFrom.value))) * (N - 1),
      i = Math.min(N - 2, Math.floor(f));
    return V.lerpVectors(u.uP.value[i], u.uP.value[i + 1], f - i);
  }
  /** to=先端の進み（0〜1） grip=縮む量 t=揺らぎの時刻 */
  draw(to: number, grip: number, t: number) {
    const u = this.u,
      P = u.uP.value,
      Q = u.uQ.value;
    u.uTo.value = Math.max(0.02, to);
    u.uFrom.value = Math.max(0, to - this.span);
    u.uGrip.value = grip;
    // 頭の台座。背骨の先端の位置と向きに付ける
    const f = Math.max(0.02, Math.min(1, to)) * (N - 1),
      i = Math.min(N - 2, Math.floor(f)),
      m = this.head;
    m.position.lerpVectors(P[i], P[i + 1], f - i);
    V.subVectors(P[Math.min(N - 1, i + 2)], P[Math.max(0, i - 1)]).normalize();
    W.lerpVectors(Q[i], Q[i + 1], f - i).normalize();
    const up = TOP.crossVectors(V, W).normalize();
    m.quaternion.setFromRotationMatrix(MAT.makeBasis(W.crossVectors(up, V).normalize(), up, V));
    m.position.lerp(u.uEat.value, grip * 0.84);
    m.scale.setScalar(0.72 * this.size * (0.35 + 0.65 * Math.min(1, to * 5)) * (1 - grip * 0.6));
    this.jaw.uJaw.value = 0.35 + 0.2 * Math.sin(t * 9) + 0.35 * Math.min(1, Math.max(0, to - 0.75) * 5) * (1 - grip);
  }
  hide() {
    this.group.visible = false;
  }
}
const MAT = new THREE.Matrix4(),
  TOP = new THREE.Vector3();
