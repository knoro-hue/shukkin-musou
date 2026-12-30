import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { material } from './finishshapes';
import { shapes } from './idol';

/** 背骨の点の数 */
const N = 44,
  V = new THREE.Vector3(),
  W = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
/** 背骨の、進み u（0〜1）の所を読む */
const SPINE = `uniform vec3 uP[${N}], uQ[${N}]; uniform float uFrom, uTo, uFat, uShell, uGrip, uLen; uniform vec3 uEat;
vec3 at(float u){ float f = clamp(u, 0., 1.) * ${N - 1}., k = fract(f); int i = int(min(floor(f), ${N - 2}.)); vec3 a = uP[max(i - 1, 0)], b = uP[i], c = uP[i + 1], d = uP[min(i + 2, ${N - 1})]; return .5 * (2. * b + (c - a) * k + (2. * a - 5. * b + 4. * c - d) * k * k + (3. * b - a - 3. * c + d) * k * k * k); }
vec3 side(float u){ float f = clamp(u, 0., 1.) * ${N - 1}.; int i = int(min(floor(f), ${N - 2}.)); return normalize(mix(uQ[i], uQ[i + 1], fract(f))); }\n`;

/** 頭。彫った頭と下顎に、長い髭を足す。uv は (0 皮 / 0.5 角と牙 / 1 目, 顎の開きで動くか) */
function head(): THREE.BufferGeometry {
  const part = (g: THREE.BufferGeometry, jaw: number) => {
      const n = g.attributes.position.count,
        q = new THREE.BufferGeometry(),
        uv = new Float32Array(n * 2),
        nor = new Float32Array(n * 3),
        cav = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        uv[i * 2] = g.attributes.aG?.getX(i) ?? 0;
        uv[i * 2 + 1] = jaw;
        cav[i] = g.attributes.aC?.getX(i) ?? 0;
        for (let k = 0; k < 3; k++) nor[i * 3 + k] = g.attributes.normal.getComponent(i, k);
      }
      q.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(g.attributes.position.array), 3));
      q.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      q.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      q.setAttribute('aC', new THREE.BufferAttribute(cav, 1));
      q.setIndex(Array.from(g.index!.array));
      return q;
    },
    beard = (s: number) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [0.17, 0.04, 0.98],
            [0.5, 0.12, 0.9],
            [0.92, -0.06, 0.4],
            [1.06, 0.06, -0.4],
            [1.3, -0.1, -1.1],
          ].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)),
        ),
        22,
        0.02,
        4,
      ),
    [skull, jaw] = shapes('wyrm');
  return mergeGeometries([part(skull, 0), part(jaw, 1), part(beard(1), 0), part(beard(-1), 0)])!;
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
    const tube = new THREE.PlaneGeometry(1, 1, 200, 12).translate(0.5, 0.5, 0),
      skin = (shell: number) =>
        material(
          `${SPINE}${'float hh(float n){ return fract(sin(n) * 43758.5453); } float n1(float x){ float i = floor(x), f = fract(x); return mix(hh(i), hh(i + 1.), f * f * (3. - 2. * f)); }'}
          void main(){ float x = position.x, a = position.y * 6.28318, u = mix(uFrom, uTo, x); v = vec2(u * 26. * uLen, position.y); vS = x;
            vec3 c = at(u), d = normalize(at(u + .006) - at(u - .006) + vec3(1e-5)), s = side(u); s = normalize(s - d * dot(s, d)); vec3 t = cross(d, s), o = s * cos(a) + t * sin(a);
            // 首は細く、胴は太く、尾は長く細る。背はたてがみの炎で逆立つ
            float fat = uFat * smoothstep(0., .45, x) * (1. - .32 * smoothstep(.82, 1., x)) * (1. + .12 * sin(u * 70. - uT * 9.)), top = smoothstep(.55, 1., dot(o, t));
            float flame = n1(u * 60. * uLen - uT * 13. + position.y * 7.), fin = fract(u * 22. * uLen); fin = pow(1. - fin, .8); fat *= 1. + mix(smoothstep(.86, 1., dot(o, t)) * (.25 + fin * 1.5), top * (.3 + flame * .6), uShell) + uShell * (.16 + flame * .5); fat *= 1. - uGrip * .5;
            vec3 w = c + o * fat; w = mix(w, uEat + (w - uEat) * .16, uGrip); vN = normalize((viewMatrix * vec4(o, 0.)).xyz); vec4 m = viewMatrix * vec4(w, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
          shell
            ? // 外側の煙。塊ごとに大きく欠けた黒に、燃える縁だけを細く付ける
              `float f = abs(dot(normalize(vN), normalize(vE))), n = fbm(vec2(v.x * 1.5 + uT * 5., v.y * 7. + uT)), x = n + f * .34 - smoothstep(.25, 0., vS) * .4 - uX * .9; float a = ed(.66, x); vec3 c = mix(uRim, uDeep, ed(.72, x)); gl_FragColor = vec4(c, 1.) * a * .6;`
            : // 胴。黒く潰した芯、鱗の筋、輪郭だけの深紅と暗紫
              `float f = 1. - abs(dot(normalize(vN), normalize(vE))), n = fbm(vec2(v.x * 1.3 + uT * 4., v.y * 6.)), x = f + (n - .5) * .14; vec2 q = vec2(v.x * 2.2 + (abs(v.y - .5) * 4.), v.y * 10.); float scale = step(.86, fract(q.x)) * step(.45, n);
               vec3 c = mix(uCore, uMain, .1 + n * .16); c = mix(c, vec3(.13, .02, .2), ed(.62, x)); c = mix(c, uRim * 1.15, ed(.8, x)); c = mix(c, uRim * .6, scale * (1. - ed(.62, x))); float keep = gone(ns(vec2(v.x * 3., v.y * 14.)), uX); gl_FragColor = vec4(c, 1.) * keep * step(.015, vS);`,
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
        `attribute float aC; uniform float uJaw; void main(){ v = uv; vec3 p = position; float a = v.y * uJaw, c = cos(a), s = sin(a); vec2 q = p.yz - vec2(-.1, -.3); if (v.y > .5) p.yz = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(-.1, -.3); vS = aC; vB = position; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(p, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
        // 頭は影絵で見せる。黒い面に、溝の深紅と縁の光だけを入れる。角と牙は灰、目だけが白く燃える
        `vec3 n = normalize(vN); float f = 1. - abs(dot(n, normalize(vE))), l = dot(n, normalize(vec3(-.35, .8, .5))); vec3 c = mix(uCore, vec3(.05, .012, .085), ed(.34, l)); c = mix(c, vec3(.075, .016, .115), ed(.8, l)); c = mix(c, uRim * .75, ed(.5, vS)); c = mix(c, uRim * 1.15, ed(.74, f));
         if (v.x > .3 && v.x < .7) { c = mix(vec3(.05, .035, .06), vec3(.34, .27, .33), ed(.3, l)); c = mix(c, uRim, ed(.72, f)); } if (v.x >= .7) c = mix(uRim, vec3(1., .94, .8), .8) * 1.5; float keep = gone(ns(vB.xz * 7. + vB.y * 5.), uX); gl_FragColor = vec4(c, 1.) * keep;`,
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
  /** 手元から主人公を1周巻いて昇り、背後から頭上へ乗り出して、前をにらむ道筋 */
  rear(a: THREE.Vector3Like, o: { x: number; z: number }, g: number, size: number) {
    this.size = size * 1.75;
    const at = (i: number, q: number, r: number, y: number) =>
      this.way[i].set(o.x + Math.sin(g + q) * r, y, o.z + Math.cos(g + q) * r);
    this.way[0].copy(a);
    at(1, 0.7, 1.3, 0.9);
    at(2, 1.7, 1.75, 0.75);
    at(3, 2.7, 1.9, 1.0);
    at(4, 3.7, 1.95, 1.35);
    at(5, 4.7, 2.0, 1.8);
    at(6, 5.5, 2.0, 2.3);
    at(7, 6.6, 1.9, 2.9);
    at(8, 7.7, 1.9, 3.5);
    at(9, 8.6, 2.0, 4.2);
    at(10, 9.3, 1.9, 4.75);
    at(11, 9.42, 0.9, 5.0);
    at(12, 0, 0.7, 4.6);
    at(13, 0, 2.1, 3.35);
    this.spine();
    this.u.uFat.value = 0.34 * size;
    this.u.uLen.value = 2.6;
    this.span = 0.96;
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
