import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NODES_OF, PATHS, RING_LV, RINGS, type Node, type PathId } from '../config/crystal';
import { isLit, isNext, litCount } from '../life/crystal';
import type { Life } from '../life/life';
import { makeCanvas } from './textures';

/**
 * 結晶盤の宇宙。星雲と渦巻く銀河の中に、結晶の螺旋を本物の立体として浮かべる。
 * カメラは螺旋の外側を回り込みながら昇るので、手前と奥・遠くの星が別々の速さで流れる
 */
const TURN = 0.72,
  RISE = 0.66,
  /** 螺旋の半径と、環が上がるごとの広がり */ RAD = 3,
  WIDEN = 0.16,
  TAU = Math.PI * 2,
  /** 弾ける光の、同時に出せる数と、1つの粒の数 */ BURSTS = 5,
  BITS = 54;
const rand = (() => {
  let s = 20261230;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
})();

/** 結晶の場所。round を渡すと、その高さの輪の上の点 */
const seat = (at: number, side = false, out = new THREE.Vector3()) => {
  const a = at * TURN + (side ? 0.34 : 0),
    r = RAD + at * WIDEN - (side ? 1.25 : 0);
  return out.set(Math.sin(a) * r, at * RISE + (side ? 0.95 : 0), Math.cos(a) * r);
};

/** 立体のなめらかな雑音。方向から求めるので、空の継ぎ目が出ない */
function noise3(x: number, y: number, z: number) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    s = (t: number) => t * t * (3 - 2 * t),
    u = s(x - X),
    v = s(y - Y),
    w = s(z - Z),
    h = (i: number, j: number, k: number) => {
      let n = Math.imul(X + i, 374761393) ^ Math.imul(Y + j, 668265263) ^ Math.imul(Z + k, 1274126177);
      n = Math.imul(n ^ (n >>> 13), 1103515245);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    },
    m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(
    m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), v),
    m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), v),
    w,
  );
}
/** 星雲の濃さを1度だけ描く。赤は道の色の雲、緑は青い雲、青は暗い塵の筋 */
function nebula(): THREE.Texture {
  const W = 384,
    H = 192,
    [cv, g] = makeCanvas(W, H),
    im = g.createImageData(W, H),
    fbm = (x: number, y: number, z: number, n: number) => {
      let v = 0,
        a = 0.5;
      for (let i = 0; i < n; i++) {
        v += a * noise3(x, y, z);
        x = x * 2.03 + 7.1;
        y = y * 2.03 + 3.7;
        z = z * 2.03 + 1.9;
        a *= 0.5;
      }
      return v;
    };
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = (i / W) * TAU,
        b = (j / H - 0.5) * Math.PI,
        x = Math.cos(a) * Math.cos(b),
        y = Math.sin(b),
        z = Math.sin(a) * Math.cos(b),
        warp = fbm(x * 1.6 + 5, y * 1.6, z * 1.6, 3) * 1.8,
        one = fbm(x * 2.1 + warp, y * 2.6, z * 2.1 + warp, 5),
        two = fbm(x * 1.7 - warp + 20, y * 2.1 + 9, z * 1.7, 4),
        dust = fbm(x * 4.6 + 40, y * 6 + warp, z * 4.6, 4),
        cut = (v: number, lo: number, hi: number) => Math.max(0, Math.min(1, (v - lo) / (hi - lo))),
        o = (j * W + i) * 4;
      im.data[o] = 255 * cut(one, 0.44, 0.76) ** 1.5;
      im.data[o + 1] = 255 * cut(two, 0.42, 0.78) ** 1.4;
      im.data[o + 2] = 255 * cut(dust, 0.46, 0.68);
      im.data[o + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
/** 環の台の絵。目盛りと数の輪 */
function dial(): THREE.Texture {
  const S = 512,
    [cv, g] = makeCanvas(S, S);
  g.translate(S / 2, S / 2);
  g.strokeStyle = '#fff';
  const ring = (r: number, w: number, dash: number[] = []) => {
    g.lineWidth = w;
    g.setLineDash(dash);
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
  };
  ring(250, 2.4);
  ring(238, 1);
  ring(196, 1.2, [3, 9]);
  ring(150, 1);
  g.setLineDash([]);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * TAU,
      r = i % 10 ? (i % 5 ? 231 : 226) : 214;
    g.lineWidth = i % 10 ? 1 : 2.4;
    g.beginPath();
    g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    g.lineTo(Math.cos(a) * 238, Math.sin(a) * 238);
    g.stroke();
  }
  for (const k of [0, 1]) {
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i / 3) * TAU + k * Math.PI;
      g.lineTo(Math.cos(a) * 194, Math.sin(a) * 194);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 8;
  return t;
}

const GLOW = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
} as const;
/** 遠くの物ほど青黒い空に沈める */
const FADE = 'float fade(float d) { return smoothstep(22., 9., d) * .86 + .14 * smoothstep(34., 14., d); }';

/** 6角の双錐。面ごとの向きと、稜線までの近さを持つ */
function crystalShape() {
  const N = 6,
    pos: number[] = [],
    nor: number[] = [],
    bar: number[] = [],
    ring = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * TAU;
      return new THREE.Vector3(Math.cos(a) * 0.52, 0.12, Math.sin(a) * 0.52);
    }),
    top = new THREE.Vector3(0, 1.1, 0),
    low = new THREE.Vector3(0, -1.1, 0),
    face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      for (const [q, w] of [
        [a, [1, 0, 0]],
        [b, [0, 1, 0]],
        [c, [0, 0, 1]],
      ] as const) {
        pos.push(q.x, q.y, q.z);
        nor.push(n.x, n.y, n.z);
        bar.push(...w);
      }
    };
  for (let i = 0; i < N; i++) {
    const a = ring[i],
      b = ring[(i + 1) % N];
    face(top, b, a);
    face(low, a, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aBar', new THREE.Float32BufferAttribute(bar, 3));
  return g;
}

export class Cosmos {
  /** 画面に出しているか */ on = false;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(46, 0.5, 0.1, 260);
  private time = { value: 0 };
  private hue = { value: new THREE.Color() };
  private hueTo = new THREE.Color();
  private path: PathId | null = null;
  private life: Life | null = null;
  private nodes: Node[] = [];
  /** 正面に見ている、道の番号。なめらかに追う */ private eye = 0;
  eyeTo = 0;
  private spot: Node | null = null;
  /** 遠くから飛び込む演出（1→0） */ private dive = 1;
  /** 灯した瞬間の、カメラの揺り返し */ private punch = 0;
  /** 灯りの届いている所。灯すと次の結晶まで走る */ private lit = { value: 0 };
  private litTo = 0;
  private gems!: THREE.InstancedMesh;
  private state!: THREE.InstancedBufferAttribute;
  private halo!: THREE.Points;
  private line!: THREE.Mesh;
  private sides: { q: Node; m: THREE.Mesh; on: { value: number } }[] = [];
  private rings: { m: THREE.Mesh; at: number; shut: { value: number } }[] = [];
  private pick3 = new THREE.Group();
  private far = new THREE.Group();
  private sky!: THREE.Mesh;
  private burst!: THREE.Points;
  private wave: THREE.Mesh[] = [];
  private bursts = Array.from({ length: BURSTS }, () => ({ value: new THREE.Vector4(0, 0, 0, -9) }));
  private burstI = 0;
  private size = new THREE.Vector2(1, 1);

  /** 初めて開くときに、空と結晶を作る */
  private build() {
    const u = { uT: this.time, uHue: this.hue },
      { scene } = this,
      add = (m: THREE.Object3D, order: number, to: THREE.Object3D = scene) => {
        m.renderOrder = order;
        m.frustumCulled = false;
        to.add(m);
      };
    // --- 空：星雲。カメラと一緒に動くので、限りなく遠い
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(200, 40, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { ...u, map: { value: nebula() } },
        vertexShader:
          'varying vec2 v; varying vec3 p; void main() { v = uv; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D map; uniform vec3 uHue; uniform float uT; varying vec2 v; varying vec3 p;
          void main() { vec3 a = texture2D(map, v).rgb, b = texture2D(map, v * vec2(2., 1.7) + vec2(uT * .0011, .2)).rgb; float h = normalize(p).y;
            vec3 c = mix(vec3(.0012, .0022, .008), vec3(.003, .006, .02), smoothstep(-.8, .5, h));
            c += uHue * uHue * a.r * (.55 + .7 * b.r) * .26; c += vec3(.05, .16, .42) * a.g * (.5 + .8 * b.g) * .42;
            c += mix(uHue, vec3(1., .92, .86), .6) * pow(a.r * a.g, 1.5) * .6; c *= 1. - .72 * a.b * (.4 + .6 * b.b);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    add(this.sky, -10);
    // --- 星：近い星から遠い星まで。大きな星には十字の光
    const N = 2600,
      sp = new Float32Array(N * 3),
      sq = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const near = i < 700,
        r = near ? 11 + rand() * 26 : 45 + rand() * 90,
        a = rand() * TAU,
        y = near ? -16 + rand() * 48 : (rand() * 2 - 1) * r;
      sp.set([Math.sin(a) * r, y, Math.cos(a) * r], i * 3);
      const big = rand() < 0.05,
        warm = rand();
      sq.set([near ? 0.05 + rand() * 0.07 : big ? 1.5 : 0.22 + rand() * 0.5, rand() * 20, warm, big ? 1 : 0], i * 4);
    }
    add(this.points(sp, sq, STAR, u), -8);
    // --- 銀河：螺旋の真下で、ゆっくり渦を巻く
    const M = 5200,
      gp = new Float32Array(M * 3),
      gq = new Float32Array(M * 4);
    for (let i = 0; i < M; i++) {
      const k = rand() ** 0.75,
        r = 1.5 + k * 34,
        arm = Math.floor(rand() * 3),
        spread = (rand() + rand() + rand() - 1.5) * (0.5 + 0.5 * (1 - k)) * 1.2,
        a = (arm / 3) * TAU + Math.log(r + 1) * 2.5 + spread,
        core = rand() < 0.1,
        q = core ? rand() ** 2 * 6 : r;
      gp.set([Math.cos(a) * q, (rand() + rand() - 1) * (core ? 2.2 : 0.7), Math.sin(a) * q], i * 3);
      gq.set([core ? 0.08 + rand() * 0.16 : 0.09 + rand() * 0.24, rand() * 20, core ? 0.96 : k * 0.8, 0], i * 4);
    }
    const galaxy = this.points(gp, gq, GALAXY, u),
      veil = new THREE.Mesh(
        new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2),
        new THREE.ShaderMaterial({
          ...GLOW,
          side: THREE.DoubleSide,
          uniforms: u,
          vertexShader: UV,
          fragmentShader: `uniform vec3 uHue; uniform float uT; varying vec2 v; void main() { vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x);
            float arm = .5 + .5 * cos(3. * (a - log(r * 42. + 1.) * 2.5)); float k = exp(-r * 4.2) * (.35 + .65 * arm) + exp(-r * 15.) * .8;
            gl_FragColor = vec4(mix(uHue * .5 + vec3(.05, .12, .35), vec3(1., .86, .68), exp(-r * 11.)) * k * .42 * smoothstep(1., .7, r), 1.);
            #include <colorspace_fragment>
          }`,
        }),
      );
    this.far.add(galaxy, veil);
    galaxy.frustumCulled = false;
    this.far.rotation.order = 'YXZ';
    scene.add(this.far);
    galaxy.renderOrder = -6;
    veil.renderOrder = -7;
    // --- 惑星：遠くに2つ。1つには環がある
    for (const [x, y, z, r, tilt, c] of [
      [-34, 10, -30, 8.5, 0.5, 0x6fa8d8],
      [40, 26, 20, 4.6, -0.7, 0xd8a878],
    ]) {
      const s = new THREE.Mesh(
        new THREE.SphereGeometry(r, 48, 32),
        new THREE.ShaderMaterial({
          uniforms: { ...u, uC: { value: new THREE.Color(c) } },
          vertexShader:
            'varying vec3 n, e; varying float h; void main() { h = position.y; n = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform vec3 uC, uHue; varying vec3 n, e; varying float h; void main() { vec3 L = normalize(vec3(.8, .35, .5)); float d = smoothstep(-.12, .7, dot(n, L)), f = pow(1. - max(dot(n, e), 0.), 3.);
            float s = .82 + .18 * sin(h * 2.6 + sin(h * 5.1) * .8); vec3 c = uC * uC * s * d * .5 + mix(uC, uHue, .5) * f * (.15 + d) * .8 + vec3(.004, .007, .018);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
        }),
      );
      s.position.set(x, y, z);
      add(s, -5);
      if (tilt > 0) {
        const o = new THREE.Mesh(
          new THREE.RingGeometry(r * 1.35, r * 2.15, 90),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: { ...u, r: { value: r } },
            vertexShader:
              'varying float d; void main() { d = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
            fragmentShader: `uniform float r; uniform vec3 uHue; varying float d; void main() { float k = (d / r - 1.35) / .8; float a = (.55 + .45 * sin(k * 46.)) * (.6 + .4 * sin(k * 17. + 1.)) * smoothstep(0., .08, k) * smoothstep(1., .8, k);
              gl_FragColor = vec4(mix(vec3(.42, .52, .66), uHue, .3) * .5, a * .5);
              #include <colorspace_fragment>
            }`,
          }),
        );
        o.position.copy(s.position);
        o.rotation.set(Math.PI / 2 - 0.34, tilt, 0);
        add(o, -4);
      }
    }
    // --- 螺旋の芯を貫く光の柱
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.9, 70, 20, 1, true),
      new THREE.ShaderMaterial({
        ...GLOW,
        side: THREE.DoubleSide,
        uniforms: u,
        vertexShader:
          'varying vec3 n, e; varying float y; void main() { y = position.y; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.); e = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
        fragmentShader: `uniform vec3 uHue; uniform float uT; varying vec3 n, e; varying float y; void main() { float k = pow(abs(dot(n, e)), 3.) * (.62 + .38 * sin(y * 1.3 - uT * 2.4)) * smoothstep(-35., -8., y) * smoothstep(35., 14., y);
          gl_FragColor = vec4((uHue * .7 + .1) * k * .085, 1.);
          #include <colorspace_fragment>
        }`,
      }),
    );
    beam.position.y = 8;
    add(beam, 0);
    // --- 手前を漂う塵。カメラのすぐ近くを横切り、奥行きを作る
    const D = 130,
      dp = new Float32Array(D * 3),
      dq = new Float32Array(D * 4);
    for (let i = 0; i < D; i++) {
      const a = rand() * TAU,
        r = 1.5 + rand() * 7.5;
      dp.set([Math.sin(a) * r, -3 + rand() * 24, Math.cos(a) * r], i * 3);
      dq.set([0.02 + rand() * 0.03, rand() * 20, rand(), 0], i * 4);
    }
    add(this.points(dp, dq, MOTE, u), 6);
    // --- 環の台
    const tex = dial(),
      ringG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let k = 0; k < RINGS; k++) {
      const at = k * 5 + 2,
        shut = { value: 0 },
        R = (RAD + at * WIDEN) * 1.03 * 2.05,
        m = new THREE.Mesh(
          ringG,
          new THREE.ShaderMaterial({
            ...GLOW,
            side: THREE.DoubleSide,
            uniforms: { ...u, map: { value: tex }, uShut: shut },
            vertexShader:
              'varying vec2 v; varying float d; void main() { v = uv; vec4 q = modelViewMatrix * vec4(position, 1.); d = -q.z; gl_Position = projectionMatrix * q; }',
            fragmentShader: `${FADE} uniform sampler2D map; uniform vec3 uHue; uniform float uShut, uT; varying vec2 v; varying float d; void main() { vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x), sweep = pow(fract(a / 6.2832 - uT * .06), 6.);
              vec3 c = mix(uHue * .8 + .12, vec3(.16, .24, .34), uShut); float k = texture2D(map, v).a * (.13 + .6 * sweep * (1. - uShut)) + (1. - uShut) * smoothstep(.4, .98, r) * step(r, .98) * .018;
              gl_FragColor = vec4(c * k * fade(d) * smoothstep(.7, 2.4, d), 1.);
              #include <colorspace_fragment>
            }`,
          }),
        );
      m.scale.set(R, 1, R);
      m.position.y = at * RISE - 0.05;
      add(m, 1);
      this.rings.push({ m, at, shut });
    }
    // --- 道：螺旋に沿う管。灯った所まで光が流れる
    const last = 24,
      curve = new THREE.CatmullRomCurve3(Array.from({ length: last * 4 + 1 }, (_, i) => seat(i / 4))),
      tube = (c: THREE.Curve<THREE.Vector3>, n: number, r: number) => new THREE.TubeGeometry(c, n, r, 6),
      flow = (to: { value: number }, len: number) =>
        new THREE.ShaderMaterial({
          ...GLOW,
          uniforms: { ...u, uTo: to, uLen: { value: len } },
          vertexShader:
            'varying vec2 v; varying vec3 n, e; varying float d; void main() { v = uv; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.); d = -q.z; e = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
          fragmentShader: `${FADE} uniform vec3 uHue; uniform float uTo, uLen, uT; varying vec2 v; varying vec3 n, e; varying float d;
            void main() { float x = v.x * uLen, on = smoothstep(uTo + .02, uTo - .06, x), k = pow(abs(dot(n, e)), 2.), run = pow(fract(x * .5 - uT * .7), 9.), tip = exp(-abs(x - uTo) * 9.) * step(.05, uTo) * step(uTo, uLen - .05);
              vec3 c = mix(vec3(.02, .07, .15), uHue * (.4 + 1.5 * run) + pow(k, 5.) * .5, on) + (uHue + .5) * tip * 1.2;
              gl_FragColor = vec4(c * k * fade(d), 1.);
              #include <colorspace_fragment>
            }`,
        });
    // 芯の細い線と、まわりのにじみを1つにまとめる
    this.line = new THREE.Mesh(
      mergeGeometries([tube(curve, last * 14, 0.026), tube(curve, last * 10, 0.06)])!,
      flow(this.lit, last),
    );
    add(this.line, 2);
    for (let k = 0; k < RINGS; k++) {
      const at = k * 5 + 2,
        on = { value: 0 },
        a = seat(at),
        b = seat(at, true),
        m = new THREE.Mesh(
          tube(
            new THREE.QuadraticBezierCurve3(
              a,
              a
                .clone()
                .lerp(b, 0.5)
                .add(new THREE.Vector3(0, -0.25, 0)),
              b,
            ),
            14,
            0.03,
          ),
          flow(on, 1),
        );
      add(m, 2);
      this.sides.push({ q: NODES_OF.blade.find((o) => o.side && o.at === at)!, m, on });
    }
    // --- 結晶と、その光
    const count = NODES_OF.blade.length,
      shape = crystalShape();
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.state.setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('aState', this.state);
    this.gems = new THREE.InstancedMesh(
      shape,
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: u,
        vertexShader:
          'attribute vec3 aBar; attribute vec4 aState; varying vec3 n, e, b, o; varying vec4 s; varying float d; void main() { b = aBar; s = aState; o = position; mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); n = normalize(mat3(m) * normal); e = normalize(cameraPosition - w.xyz); vec4 q = viewMatrix * w; d = -q.z; gl_Position = projectionMatrix * q; }',
        // s: (灯り, 次の番, 開いていない, 選択)
        fragmentShader: `${FADE} uniform vec3 uHue; uniform float uT; varying vec3 n, e, b, o; varying vec4 s; varying float d;
          float facet(vec3 r) { return pow(.5 + .5 * sin(r.x * 6. + r.y * 4.) * sin(r.z * 6. - r.y * 3.), 3.); }
          void main() { vec3 N = normalize(n), V = normalize(e), L = normalize(vec3(-.5, .8, .4)); float f = pow(1. - max(dot(N, V), 0.), 2.4);
            float ed = min(b.x, min(b.y, b.z)), aa = fwidth(ed), line = (1. - smoothstep(aa * .4, aa * 1.4 + .012, ed)) * smoothstep(.14, .03, aa);
            vec3 R = refract(-V, N, .68), Q = reflect(-V, N); float in1 = facet(R + o * .6 + uT * .05), sp = pow(max(dot(Q, L), 0.), 26.), sky = .5 + .5 * Q.y;
            vec3 cold = vec3(.003, .012, .035) + vec3(.012, .06, .14) * (in1 * 2.2 + sky * .25) + vec3(.12, .34, .6) * f * .5 + vec3(.7, .9, 1.) * sp * .7 + vec3(.1, .3, .5) * line * .6;
            vec3 hot = uHue * uHue * (.5 + 1.6 * in1) + uHue * (.85 + f * 1.3) + vec3(1., .96, .92) * (pow(max(dot(N, V), 0.), 6.) * .55 + sp * .9) + uHue * line * 1.1;
            vec3 c = mix(cold, hot, s.x); c += vec3(.55, .8, 1.) * s.y * (.16 + .16 * sin(uT * 4.4)) * (.12 + in1 * .9 + f * 1.4 + line); c *= mix(1., .45, s.z);
            float k = fade(d); gl_FragColor = vec4(mix(vec3(.006, .012, .03), c, k), smoothstep(26., 12., d) * smoothstep(1.2, 3., d));
            #include <colorspace_fragment>
          }`,
      }),
      count,
    );
    this.gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    add(this.gems, 3);
    this.halo = this.points(new Float32Array(count * 3), new Float32Array(count * 4), HALO, u);
    add(this.halo, 4);
    // --- 選んでいる結晶のまわりを回る、3つの輪
    for (const [r, x, z] of [
      [1.05, 1.2, 0.2],
      [1.22, 0.3, 1.1],
      [1.4, 1.57, 0],
    ]) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.012, 5, 70, x > 1.5 ? TAU : TAU * 0.72),
        new THREE.MeshBasicMaterial({ ...GLOW, color: 0xbfe4f8, opacity: x > 1.5 ? 0.22 : 0.75 }),
      );
      m.rotation.set(x, 0, z);
      m.renderOrder = 5;
      this.pick3.add(m);
    }
    scene.add(this.pick3);
    // --- 灯した瞬間：四方へ飛び散る光と、広がる輪
    const bp = new Float32Array(BURSTS * BITS * 3),
      bq = new Float32Array(BURSTS * BITS * 4);
    for (let i = 0; i < BURSTS * BITS; i++) {
      const y = rand() * 2 - 1,
        a = rand() * TAU,
        r = Math.sqrt(1 - y * y),
        v = 1 + rand() * 2.6;
      bp.set([Math.cos(a) * r * v, y * v, Math.sin(a) * r * v], i * 3);
      bq.set([0.05 + rand() * 0.09, Math.floor(i / BITS), rand(), rand()], i * 4);
    }
    const boom = Object.fromEntries(this.bursts.map((b, i) => [`uB${i}`, b]));
    this.burst = this.points(bp, bq, SPARK, { ...u, ...boom });
    add(this.burst, 7);
    for (let i = 0; i < BURSTS; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          ...GLOW,
          side: THREE.DoubleSide,
          uniforms: { ...u, uB: this.bursts[i] },
          vertexShader: UV,
          fragmentShader: `uniform vec4 uB; uniform vec3 uHue; uniform float uT; varying vec2 v; void main() { float k = (uT - uB.w) / .8; if (k > 1. || k < 0.) discard; float r = length(v * 2. - 1.), e = 1. - pow(1. - k, 3.);
            float w = exp(-pow((r - e * .92) / (.03 + .05 * (1. - k)), 2.)) + exp(-r * 7.) * pow(1. - k, 3.) * 2.2;
            gl_FragColor = vec4((uHue + .25) * w * (1. - k) * 1.3, 1.);
            #include <colorspace_fragment>
          }`,
        }),
      );
      this.wave.push(m);
      add(m, 7);
    }
  }
  private points(p: Float32Array, q: Float32Array, frag: string, u: Record<string, THREE.IUniform>) {
    const g = new THREE.BufferGeometry(),
      spark = frag === SPARK;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aQ', new THREE.BufferAttribute(q, 4));
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: { ...u, uPx: this.px },
        vertexShader: `attribute vec4 aQ; uniform float uPx, uT; varying vec4 q; varying float d, life; ${spark ? this.bursts.map((_, i) => `uniform vec4 uB${i};`).join('') : ''}
          void main() { q = aQ; life = 1.; vec3 p = position; ${
            spark
              ? `vec4 b = uB0; ${[1, 2, 3, 4].map((i) => `if (aQ.y > ${i - 0.5}) b = uB${i};`).join(' ')} float k = (uT - b.w) / (.7 + aQ.z * .7); life = k < 0. || k > 1. ? 0. : 1. - k; p = b.xyz + position * (1. - pow(1. - clamp(k, 0., 1.), 3.)); p.y += k * k * .5;`
              : frag === MOTE
                ? 'p.y += sin(uT * .3 + aQ.y) * .5; p.x += sin(uT * .22 + aQ.y * 2.) * .4;'
                : ''
          }
          vec4 v = modelViewMatrix * vec4(p, 1.); d = -v.z; gl_Position = projectionMatrix * v; gl_PointSize = life <= 0. ? 0. : clamp(aQ.x * uPx / max(.3, d), 1., 420.); }`,
        fragmentShader: `${FADE} uniform vec3 uHue; uniform float uT; varying vec4 q; varying float d, life; void main() { vec2 c = gl_PointCoord * 2. - 1.; float r = length(c); ${frag}
          #include <colorspace_fragment>
        }`,
      }),
    );
    m.frustumCulled = false;
    return m;
  }
  private px = { value: 800 };

  /** 道を開く。別の道へ替えたときは、遠くから飛び込む */
  open(l: Life, p: PathId, spot: Node) {
    if (!this.gems) this.build();
    // 画面の描き直しでは、閉じた直後に開き直す。時計が進んでいなければ、続きとみなす
    const fresh = this.path !== p || (!this.on && this.shutT !== this.time.value);
    this.on = true;
    this.life = l;
    this.nodes = NODES_OF[p];
    this.spot = spot;
    this.litTo = Math.max(0, litCount(l, p) - 1);
    if (fresh) {
      this.path = p;
      this.hueTo.set(PATHS[p].color);
      this.dive = 1;
      this.eye = this.eyeTo = spot.at;
      this.lit.value = this.litTo;
    }
    for (const r of this.rings) r.shut.value = l.lv < RING_LV[(r.at - 2) / 5] ? 1 : 0;
  }
  hide() {
    this.on = false;
    this.shutT = this.time.value;
  }
  private shutT = -9;
  /** 灯した */
  spark(q: Node) {
    const b = this.bursts[(this.burstI = (this.burstI + 1) % BURSTS)].value,
      p = seat(q.at, q.side);
    b.set(p.x, p.y, p.z, this.time.value);
    this.wave[this.burstI].position.copy(p);
    this.wave[this.burstI].scale.setScalar(q.big ? 2.6 : 1.6);
    this.punch = q.big ? 1 : 0.55;
  }
  /** 触れた所に近い結晶。x と y は画面の割合（0〜1） */
  pick(x: number, y: number): Node | null {
    let best: Node | null = null,
      near = 0.075;
    const v = new THREE.Vector3();
    for (const q of this.nodes) {
      const w = seat(q.at, q.side, v),
        d = w.distanceTo(this.cam.position);
      if (d > 13) continue;
      w.project(this.cam);
      const k =
        Math.hypot((w.x * 0.5 + 0.5 - x) * this.cam.aspect, 0.5 - w.y * 0.5 - y) + d * 0.003 - (q.big ? 0.01 : 0);
      if (k < near) [best, near] = [q, k];
    }
    return best;
  }

  update(real: number, width: number, height: number) {
    const dt = Math.min(0.05, real),
      l = this.life,
      p = this.path;
    if (!l || !p) return;
    const t = (this.time.value += dt),
      ease = (k: number) => 1 - Math.exp(-k * dt);
    this.eye += (this.eyeTo - this.eye) * ease(5.5);
    this.dive *= 1 - ease(2.6);
    this.punch *= 1 - ease(6);
    this.lit.value += (this.litTo - this.lit.value) * ease(9);
    this.hue.value.lerp(this.hueTo, ease(4));
    // --- カメラ：螺旋の外から、正面の結晶を少し見下ろす。わずかに漂わせて、静止画に見せない
    const a = this.eye * TURN - 0.24 + Math.sin(t * 0.23) * 0.07 + this.dive * 1.5,
      R = RAD + this.eye * WIDEN,
      out = R + 6.6 - this.punch * 0.5 + this.dive * 17,
      y = this.eye * RISE,
      c = this.cam;
    c.position.set(Math.sin(a) * out, y + 2.3 + Math.sin(t * 0.31) * 0.12 + this.dive * 8, Math.cos(a) * out);
    const n = seat(this.eye);
    c.lookAt(n.x * 0.72, y + 0.1, n.z * 0.72);
    c.rotateZ(Math.sin(t * 0.17) * 0.018);
    // 下の札に隠れない所を、画の真ん中にする
    c.aspect = width / height;
    c.setViewOffset(width, height, 0, height * 0.165, width, height);
    c.updateMatrixWorld(true);
    this.px.value = this.size.y / 2 / Math.tan((c.fov * Math.PI) / 360);
    this.sky.position.copy(c.position);
    // 銀河と星雲は、ゆっくりしか近づかない
    const b = a + 0.04 + Math.sin(a * 0.9) * 0.07;
    this.far.position.set(-Math.sin(b) * 52, y * 0.85 - 12, -Math.cos(b) * 52);
    this.far.rotation.set(0.62, b, 0.2);
    this.far.children.forEach((m) => (m.rotation.y = -t * 0.018));
    this.rings.forEach((r, i) => (r.m.rotation.y = t * (i % 2 ? -0.05 : 0.04)));
    // --- 結晶
    const S = this.state.array as Float32Array,
      hp = this.halo.geometry.getAttribute('position') as THREE.BufferAttribute,
      hq = this.halo.geometry.getAttribute('aQ') as THREE.BufferAttribute,
      M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      E = new THREE.Euler(),
      P = new THREE.Vector3(),
      Z = new THREE.Vector3();
    this.nodes.forEach((q, i) => {
      const on = isLit(l, p, q),
        next = isNext(l, p, q) && l.lv >= RING_LV[q.ring],
        shut = l.lv < RING_LV[q.ring] && !on,
        s = (q.big ? 0.62 : 0.4) * (q === this.spot ? 1.12 : 1);
      seat(q.at, q.side, P);
      P.y += Math.sin(t * 1.1 + i * 1.7) * 0.05;
      Q.setFromEuler(E.set(Math.sin(t * 0.6 + i) * 0.08, t * (q.big ? 0.45 : 0.7) + i, 0.06));
      this.gems.setMatrixAt(i, M.compose(P, Q, Z.set(s, s, s)));
      S[i * 4] += ((on ? 1 : 0) - S[i * 4]) * ease(on ? 10 : 30);
      S[i * 4 + 1] = next ? 1 : 0;
      S[i * 4 + 2] = shut ? 1 : 0;
      hp.setXYZ(i, P.x, P.y, P.z);
      hq.setXYZW(i, s * (on ? 6.6 : next ? 4.4 : 2.4), i, S[i * 4], next ? 1 : 0);
      if (q === this.spot) this.pick3.position.copy(P);
    });
    this.gems.instanceMatrix.needsUpdate = this.state.needsUpdate = hp.needsUpdate = hq.needsUpdate = true;
    for (const o of this.sides) {
      const q = this.nodes.find((k) => k.side && k.at === o.q.at)!;
      o.on.value += ((isLit(l, p, q) ? 1.1 : 0) - o.on.value) * ease(7);
    }
    const k = (this.spot?.big ? 0.62 : 0.42) * (1 + this.punch * 0.5);
    this.pick3.scale.setScalar(k * 1.15);
    this.pick3.children.forEach((m, i) => m.rotateZ(dt * [1.6, -2.1, 0.5][i]));
    this.pick3.rotation.y = a;
    for (const w of this.wave) w.quaternion.copy(c.quaternion);
  }
  render(r: THREE.WebGLRenderer) {
    r.getDrawingBufferSize(this.size);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}

const UV =
    'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  /** またたく星。大きな星には十字の光 */
  STAR = `float tw = .62 + .38 * sin(uT * (1. + q.z * 2.) + q.y * 3.), k = exp(-r * r * 7.) + q.w * (exp(-abs(c.x) * 26.) * exp(-abs(c.y) * 3.4) + exp(-abs(c.y) * 26.) * exp(-abs(c.x) * 3.4)) * .8;
    gl_FragColor = vec4(mix(vec3(.62, .78, 1.), vec3(1., .86, .7), q.z) * k * tw * smoothstep(1., .75, r) * 1.2, 1.);`,
  GALAXY = `gl_FragColor = vec4(mix(mix(vec3(.45, .62, 1.), uHue, .55), vec3(1., .88, .7), smoothstep(.8, 1., q.z)) * exp(-r * r * 4.) * (.5 + .25 * sin(uT + q.y)) * .62 * smoothstep(1., .7, r), 1.);`,
  MOTE = `gl_FragColor = vec4((uHue * .6 + .35) * exp(-r * r * 3.4) * (.3 + .3 * sin(uT * .8 + q.y)) * smoothstep(1., .6, r) * smoothstep(1.6, 4.2, d) * .55, 1.);`,
  /** 結晶のまわりのにじみ。q は (大きさ, 番号, 灯り, 次の番) */
  HALO = `float k = exp(-r * r * 9.) * .22 + exp(-r * 3.6) * .1, ray = (exp(-abs(c.y) * 34.) * exp(-abs(c.x) * 3.2) + exp(-abs(c.x) * 34.) * exp(-abs(c.y) * 2.6)) * .2; vec3 on = uHue * (k + ray) * 2.1, nx = vec3(.5, .78, 1.) * k * q.w * (.7 + .35 * sin(uT * 4.4));
    gl_FragColor = vec4((on * q.z + nx * (1. - q.z)) * fade(d) * smoothstep(1., .5, r) * smoothstep(1., 3., d), 1.);`,
  SPARK = `gl_FragColor = vec4(mix(uHue + .1, vec3(1.), q.w * .7) * (exp(-r * r * 5.) + exp(-r * r * 30.)) * life * smoothstep(1., .7, r) * 1.3, 1.);`;
