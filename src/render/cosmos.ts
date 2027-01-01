import * as THREE from 'three';
import { AROUND, CORE, EDGES, NODE, NODES, PATHS, radiusOf, WEB, type Node } from '../config/crystal';
import { isLit, isNext } from '../life/crystal';
import type { Life } from '../life/life';
import { cloud, GLOW, heavens, rand, SPARK, UV } from './space';
import { makeCanvas } from './textures';

/**
 * 結晶盤。星空の手前に、平らな1枚の網として結晶を並べる。カメラは真正面から見て、ずらす・寄る・引くだけ。
 * 画面の座標へは単純な掛け算で移せるので、文字の札（boardui.ts）を同じ場所に重ねられる
 */
const TAU = Math.PI * 2,
  /** 弾ける光の、同時に出せる数と、1つの粒の数 */ BURSTS = 5,
  BITS = 54,
  /** 札に隠れない所の真ん中を、画面の中央からどれだけ上へずらすか（画面の丈に対する割合） */ LIFT = 0.145,
  /** 線の刻み */ CUTS = 10,
  /** 画の縦の角度（度） */ FOV = 46,
  SPAN = 2 * Math.tan((FOV * Math.PI) / 360);
/** 寄る・引くの限度と、開いたときの距離 */
export const ZOOM = { near: 11, far: 110, home: 18.5 };
/** 盤の端までの半径（文字の分を含む） */ const EDGE = radiusOf(WEB.rings) + 1.1;
/** 結晶の大きさ：ふつう、大きい、能力 */
const SIZE = [0.42, 0.5, 0.72];
const placeOf = (id: string) => (id === CORE ? { x: 0, y: 0 } : NODE.get(id)!);
const hueOf = (q: Node) => {
  const c = new THREE.Color(PATHS[q.path].color);
  return q.also ? c.lerp(new THREE.Color(PATHS[q.also].color), 0.5) : c;
};

/** 環の台の絵。目盛りと数の輪 */
export function dial(): THREE.Texture {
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

/** 6角の双錐。面ごとの向きと、稜線までの近さを持つ */
export function crystalShape() {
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

/** 画面のどこに何を写しているか。札を重ねるのに使う */
export interface View {
  /** 盤の原点が写る所（画面の座標） */ x: number;
  y: number;
  /** 盤の 1 が、画面で何 px か */ unit: number;
}
export class Cosmos {
  /** 画面に出しているか */ on = false;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(FOV, 0.5, 0.1, 320);
  /** 写す所が変わったら呼ぶ */ onView: (v: View) => void = () => {};
  private time = { value: 0 };
  private hue = { value: new THREE.Color(0x4f86c8) };
  private boom = { value: new THREE.Color() };
  private life: Life | null = null;
  private spot: Node | null = null;
  private route = new Set<string>();
  /** 見ている所と距離。to はその行き先 */
  private at = new THREE.Vector3(0, 0, ZOOM.far);
  readonly to = new THREE.Vector3(0, 0, ZOOM.home);
  private gems!: THREE.InstancedMesh;
  private state!: THREE.InstancedBufferAttribute;
  private rings!: THREE.InstancedMesh;
  private ringState!: THREE.InstancedBufferAttribute;
  private halo!: THREE.Points;
  private wires!: THREE.BufferAttribute;
  private back = new THREE.Group();
  private sky!: THREE.Mesh;
  private core!: THREE.Mesh;
  private pick3 = new THREE.Group();
  private wave: THREE.Mesh[] = [];
  private bursts = Array.from({ length: BURSTS }, () => ({ value: new THREE.Vector4(0, 0, 0, -9) }));
  private burstI = 0;
  private px = { value: 800 };
  private size = new THREE.Vector2(1, 1);
  private shutT = -9;

  /** 初めて開くときに、空と結晶を作る */
  private build() {
    const u = { uT: this.time, uHue: this.hue },
      { scene } = this,
      add = (m: THREE.Object3D, order: number, to: THREE.Object3D = scene) => {
        m.renderOrder = order;
        m.frustumCulled = false;
        to.add(m);
      };
    // --- 奥：星空。盤より遅く動く
    const H = heavens(u, this.px);
    this.sky = H.sky;
    H.galaxy.position.set(6, -4, -30);
    H.galaxy.rotation.set(1.1, 0.3, 0.2);
    this.back.add(H.stars, H.galaxy);
    scene.add(H.sky, this.back);
    // 盤のすぐ奥に暗い幕を張り、文字と線を読みやすくする
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshBasicMaterial({ color: 0x050b16, transparent: true, opacity: 0.62, depthWrite: false }),
    );
    veil.position.z = -2;
    add(veil, -3);
    // --- 方向ごとの、淡い扇形の色
    const fan = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 44),
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: { uC: { value: AROUND.map((p) => new THREE.Color(PATHS[p].color)) } },
        vertexShader: UV,
        fragmentShader: `uniform vec3 uC[5]; varying vec2 v; void main() { vec2 p = v * 2. - 1.; float r = length(p) * 22., a = fract(atan(p.x, p.y) / 6.2832 + .1) * 5.; vec3 c = vec3(0.);
          for (int i = 0; i < 5; i++) { float d = abs(a - float(i) - .5); d = min(d, 5. - d); c += uC[i] * uC[i] * smoothstep(1., .1, d); }
          float ring = smoothstep(.05, .0, abs(fract(r / 3.8) - .5) - .47) * .25; gl_FragColor = vec4(c * (.06 + .02 * ring) * smoothstep(21., 8., r), 1.);
          #include <colorspace_fragment>
        }`,
      }),
    );
    fan.position.z = -1.5;
    add(fan, -2);
    // --- 線：放射線はまっすぐ、輪は蜘蛛の糸らしく、少しだけ内へたるませる
    const pos: number[] = [],
      way: number[] = [],
      col: number[] = [],
      idx: number[] = [];
    const string = (
      n: number,
      A: { x: number; y: number },
      B: { x: number; y: number },
      ca: THREE.Color,
      cb: THREE.Color,
      slack: boolean,
    ) => {
      const dx = B.x - A.x,
        dy = B.y - A.y,
        L = Math.hypot(dx, dy),
        nx = -dy / L,
        ny = dx / L,
        mx = (A.x + B.x) / 2,
        my = (A.y + B.y) / 2,
        // 中心へ向かう側へ
        bow = slack ? -Math.sign(nx * mx + ny * my) * 0.07 * L : 0;
      for (let i = 0; i <= CUTS; i++) {
        const k = i / CUTS,
          w = bow * 4 * k * (1 - k),
          c = ca.clone().lerp(cb, k);
        for (const s of [-1, 1]) {
          pos.push(A.x + dx * k + nx * (w + s * 0.12), A.y + dy * k + ny * (w + s * 0.12), -0.3);
          way.push(k * L, s);
          col.push(c.r, c.g, c.b);
        }
        if (i < CUTS) {
          const o = n * (CUTS + 1) * 2 + i * 2;
          idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
        }
      }
    };
    EDGES.forEach(([a, b], n) => {
      const q = NODE.get(b)!,
        o = NODE.get(a);
      string(n, placeOf(a), q, hueOf(o ?? q), hueOf(q), o?.ring === q.ring);
    });
    // 結晶の無い、内側の糸の輪
    const dim = new THREE.Color(0x4f6f90);
    for (let ring = 1; ring <= WEB.bare; ring++)
      for (let i = 0; i < WEB.spokes; i++) {
        const p = (k: number) => {
          const a = ((k - 0.5) / WEB.spokes) * TAU,
            r = radiusOf(ring - WEB.bare);
          return { x: Math.sin(a) * r, y: Math.cos(a) * r };
        };
        string(EDGES.length + (ring - 1) * WEB.spokes + i, p(i), p(i + 1), dim, dim, true);
      }
    const wg = new THREE.BufferGeometry();
    wg.setIndex(idx);
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wg.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 2));
    wg.setAttribute('aHue', new THREE.Float32BufferAttribute(col, 3));
    this.wires = new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1).setUsage(THREE.DynamicDrawUsage);
    wg.setAttribute('aOn', this.wires);
    add(
      new THREE.Mesh(
        wg,
        new THREE.ShaderMaterial({
          ...GLOW,
          side: THREE.DoubleSide,
          uniforms: u,
          vertexShader:
            'attribute vec2 aWay; attribute vec3 aHue; attribute float aOn; varying vec2 w; varying vec3 h; varying float o; void main() { w = aWay; h = aHue; o = aOn; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          // o: 0 まだ遠い / 1 すぐ灯せる / 2 選んだ所への道 / 3 灯っている
          fragmentShader: `uniform float uT; varying vec2 w; varying vec3 h; varying float o; void main() { float d = abs(w.y), line = smoothstep(.34, .12, d), soft = exp(-d * d * 7.), run = pow(fract(w.x * .35 - uT * .55), 8.);
            vec3 c = vec3(.09, .15, .24) * line; c = mix(c, vec3(.3, .46, .6) * line, clamp(o, 0., 1.));
            c = mix(c, (vec3(.75, .9, 1.) * (.45 + .55 * step(.45, fract(w.x * 1.6 - uT * 1.6)))) * line, clamp(o - 1., 0., 1.));
            c = mix(c, h * (line * .95 + soft * .4) + (h + .3) * run * line * .8, clamp(o - 2., 0., 1.)); gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
        }),
      ),
      0,
    );
    // --- 結晶
    const n = NODES.length,
      shape = crystalShape(),
      hues = new Float32Array(n * 3);
    NODES.forEach((q, i) => hueOf(q).toArray(hues, i * 3));
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('aState', this.state);
    shape.setAttribute('aHue', new THREE.InstancedBufferAttribute(hues, 3));
    const GEM = `attribute vec3 aHue; varying vec3 h;`;
    this.gems = new THREE.InstancedMesh(
      shape,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `${GEM} attribute vec3 aBar; attribute vec2 aState; varying vec3 n, e, b, o; varying vec2 s; void main() { h = aHue; b = aBar; s = aState; o = position; mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); n = normalize(mat3(m) * normal); e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        // s: (灯り, すぐ灯せる)
        fragmentShader: `uniform float uT; varying vec3 n, e, b, o, h; varying vec2 s;
          float facet(vec3 r) { return pow(.5 + .5 * sin(r.x * 6. + r.y * 4.) * sin(r.z * 6. - r.y * 3.), 3.); }
          void main() { vec3 N = normalize(n), V = normalize(e), L = normalize(vec3(-.5, .8, .6)); float f = pow(1. - max(dot(N, V), 0.), 2.);
            float ed = min(b.x, min(b.y, b.z)), aa = fwidth(ed), line = (1. - smoothstep(aa * .4, aa * 1.4 + .012, ed)) * smoothstep(.2, .04, aa), lam = .5 + .5 * dot(N, L);
            vec3 R = refract(-V, N, .68); float in1 = facet(R + o * .6), sp = pow(max(dot(reflect(-V, N), L), 0.), 22.);
            vec3 cold = mix(vec3(.02, .035, .06), h * h * .16, .6) + h * (lam * .1 + in1 * .1) + mix(vec3(.4, .5, .6), h, .5) * line * .5 + sp * .25;
            vec3 near = h * h * (.14 + lam * .3) + h * (in1 * .25 + f * .4) + (h * .6 + .4) * line * .8 + sp * .5; near *= .85 + .25 * sin(uT * 3.6);
            vec3 hot = h * h * (.45 + lam * .7) + h * (.35 + in1 * .8 + f * .7) + vec3(1., .97, .93) * (pow(max(dot(N, V), 0.), 5.) * .4 + sp * .9) + (h * .5 + .5) * line * .8;
            gl_FragColor = vec4(mix(mix(cold, near, s.y), hot, s.x), 1.);
            #include <colorspace_fragment>
          }`,
      }),
      n,
    );
    this.gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    add(this.gems, 3);
    // --- 結晶のうしろの輪。ふつうの結晶はどれも同じ大きさの丸、能力だけ大きな六角
    const bigs = NODES.map((q, i) => ({ q, i })),
      rg = new THREE.PlaneGeometry(2, 2),
      M = new THREE.Matrix4();
    this.ringState = new THREE.InstancedBufferAttribute(new Float32Array(bigs.length), 1).setUsage(
      THREE.DynamicDrawUsage,
    );
    rg.setAttribute('aOn', this.ringState);
    rg.setAttribute('aTip', new THREE.InstancedBufferAttribute(new Float32Array(bigs.map(({ q }) => +!!q.ability)), 1));
    rg.setAttribute(
      'aHue',
      new THREE.InstancedBufferAttribute(new Float32Array(bigs.flatMap(({ q }) => hueOf(q).toArray())), 3),
    );
    this.rings = new THREE.InstancedMesh(
      rg,
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: u,
        vertexShader: `${GEM} attribute float aOn, aTip; varying vec2 v; varying float o, k; void main() { h = aHue; o = aOn; k = aTip; v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float uT; varying vec3 h; varying vec2 v; varying float o, k; void main() { float r = length(v), a = atan(v.y, v.x), aa = fwidth(r) * 1.2;
          float hex = r * cos(mod(a + 1.5708, 1.0472) - .5236) / .866, one = 1. - smoothstep(.02, .02 + aa, abs(mix(r, hex, k) - .86)), two = k * (1. - smoothstep(.008, .008 + aa, abs(hex - .98)));
          float disc = smoothstep(.86, .3, r) * .16; vec3 c = mix(mix(vec3(.3, .4, .5), h, .5), h * 1.2 + .1, o); gl_FragColor = vec4(c * ((one + two * .8) * mix(.42, 1., o) + disc * mix(.5, 1.6, o)), 1.);
          #include <colorspace_fragment>
        }`,
      }),
      bigs.length,
    );
    bigs.forEach(({ q }, i) => {
      const s = q.ability ? 1.02 : 0.68;
      this.rings.setMatrixAt(i, M.makeScale(s, s, 1).setPosition(q.x, q.y, -0.2));
    });
    this.bigs = bigs.map(({ q }) => q);
    add(this.rings, 1);
    // --- 灯った結晶のにじみ
    const hp = new Float32Array(n * 3);
    NODES.forEach((q, i) => hp.set([q.x, q.y, -0.1], i * 3));
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    hg.setAttribute('aHue', new THREE.BufferAttribute(hues, 3));
    hg.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    this.halo = new THREE.Points(
      hg,
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: { ...u, uPx: this.px },
        vertexShader: `${GEM} attribute vec2 aQ; uniform float uPx; varying float k; void main() { h = aHue; k = aQ.y; vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = k < .01 ? 0. : min(400., aQ.x * uPx / -q.z); }`,
        fragmentShader: `varying vec3 h; varying float k; void main() { vec2 c = gl_PointCoord * 2. - 1.; float r = length(c); gl_FragColor = vec4(h * (exp(-r * r * 7.) * .34 + exp(-r * 4.) * .16) * k * smoothstep(1., .5, r), 1.);
          #include <colorspace_fragment>
        }`,
      }),
    );
    add(this.halo, 2);
    // --- 中心の核
    this.core = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.ShaderMaterial({
        ...GLOW,
        uniforms: { ...u, map: { value: dial() } },
        vertexShader: UV,
        fragmentShader: `uniform sampler2D map; uniform float uT; varying vec2 v; void main() { float r = length(v * 2. - 1.); vec3 c = vec3(.75, .9, 1.) * texture2D(map, v).a * .55 + vec3(.7, .88, 1.) * (exp(-r * r * 26.) * 1.3 + exp(-r * 5.) * .35 * (.85 + .15 * sin(uT * 1.7))); gl_FragColor = vec4(c * smoothstep(1., .9, r), 1.);
          #include <colorspace_fragment>
        }`,
      }),
    );
    add(this.core, 1);
    // --- 選んでいる結晶のまわりの輪
    for (const [r, arc] of [
      [1.16, TAU * 0.3],
      [1.16, TAU * 0.3],
      [1.3, TAU],
    ]) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(r, arc > 3 ? 0.012 : 0.03, 5, 60, arc),
        new THREE.MeshBasicMaterial({ ...GLOW, color: 0xe6f5ff, opacity: arc > 3 ? 0.5 : 1 }),
      );
      m.rotation.z = this.pick3.children.length * Math.PI;
      m.renderOrder = 5;
      this.pick3.add(m);
    }
    scene.add(this.pick3);
    // --- 灯した瞬間：四方へ飛び散る光と、広がる輪
    const bp = new Float32Array(BURSTS * BITS * 3),
      bq = new Float32Array(BURSTS * BITS * 4);
    for (let i = 0; i < BURSTS * BITS; i++) {
      const a = rand() * TAU,
        v = 0.8 + rand() * 2.2;
      bp.set([Math.cos(a) * v, Math.sin(a) * v, rand()], i * 3);
      bq.set([0.05 + rand() * 0.09, Math.floor(i / BITS), rand(), rand()], i * 4);
    }
    const from = Object.fromEntries(this.bursts.map((b, i) => [`uB${i}`, b])),
      lit = { uT: this.time, uHue: this.boom };
    add(cloud(bp, bq, SPARK, { ...lit, ...from }, this.px, BURSTS), 7);
    for (let i = 0; i < BURSTS; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          ...GLOW,
          uniforms: { ...lit, uB: this.bursts[i] },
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
  private bigs: Node[] = [];

  /** 盤を開く。route は、選んだ結晶まで灯すのに通る所 */
  open(l: Life, spot: Node, route: Node[]) {
    if (!this.gems) this.build();
    // 画面の描き直しでは、閉じた直後に開き直す。時計が進んでいなければ、続きとみなす
    const fresh = !this.on && this.shutT !== this.time.value;
    this.on = true;
    this.life = l;
    this.spot = spot;
    this.route = new Set(route.map((q) => q.id));
    if (fresh) {
      this.at.set(0, 0, ZOOM.far);
      this.look(spot.x, spot.y, ZOOM.home);
    }
    const rank = (id: string) => (isLit(l, id) ? 3 : this.route.has(id) ? 2 : isNext(l, NODE.get(id)!) ? 1 : 0),
      W = this.wires.array as Float32Array,
      each = (CUTS + 1) * 2;
    EDGES.forEach(([a, b], n) => {
      const x = rank(a),
        y = rank(b);
      // 両方が灯っていれば光り、片方だけなら、次の一歩として薄く見せる
      // 中心から出る糸は、灯った所だけを光らせる。全部が光ると、どこを灯したか分からない
      if (a === CORE) {
        W.fill(y >= 2 ? y : 0, n * each, (n + 1) * each);
        return;
      }
      W.fill(x === 3 && y === 3 ? 3 : x >= 2 && y >= 2 ? 2 : x === 3 || y === 3 ? 1 : 0, n * each, (n + 1) * each);
    });
    this.wires.needsUpdate = true;
    this.bigs.forEach((q, i) => ((this.ringState.array as Float32Array)[i] = +isLit(l, q.id)));
    this.ringState.needsUpdate = true;
  }
  hide() {
    if (!this.on) return;
    this.on = false;
    this.shutT = this.time.value;
  }
  /** 見る所を変える。盤の外へは出ない */
  look(x: number, y: number, z = this.to.z, now = false) {
    const r = Math.hypot(x, y),
      top = radiusOf(WEB.rings),
      k = r > top ? top / r : 1;
    this.to.set(x * k, y * k, Math.max(ZOOM.near, Math.min(ZOOM.far, z)));
    if (now) this.at.copy(this.to);
  }
  /** 盤の全体が画面の幅に収まる距離 */
  whole(w: number, h: number) {
    return Math.min(ZOOM.far, Math.max(h / w, 1.76) * ((EDGE * 2) / SPAN));
  }
  /** 灯した */
  spark(q: Node) {
    const b = this.bursts[(this.burstI = (this.burstI + 1) % BURSTS)].value,
      w = this.wave[this.burstI];
    this.boom.value.copy(hueOf(q));
    b.set(q.x, q.y, 0.3, this.time.value);
    w.position.set(q.x, q.y, 0.2);
    w.scale.setScalar(1.5 + q.size * 0.7);
  }
  private view(w: number, h: number): View {
    const unit = h / (SPAN * this.at.z);
    return { x: w / 2 - this.at.x * unit, y: h * (0.5 - LIFT) + this.at.y * unit, unit };
  }
  /** 画面の1点が、盤のどこか */
  spotAt(x: number, y: number, w: number, h: number): [number, number] {
    const v = this.view(w, h);
    return [(x - v.x) / v.unit, (v.y - y) / v.unit];
  }
  /** 触れた所に近い結晶 */
  pick(x: number, y: number, w: number, h: number): Node | null {
    const [a, b] = this.spotAt(x, y, w, h),
      far = (q: Node) => Math.hypot(q.x - a, q.y - b) - q.size * 0.12,
      best = NODES.reduce((p, q) => (far(q) < far(p) ? q : p));
    return far(best) * this.view(w, h).unit < 44 ? best : null;
  }

  update(real: number, width: number, height: number) {
    const dt = Math.min(0.05, real),
      l = this.life;
    if (!l) return;
    const t = (this.time.value += dt),
      ease = (k: number) => 1 - Math.exp(-k * dt),
      c = this.cam;
    this.at.lerp(this.to, ease(9));
    c.position.copy(this.at);
    c.aspect = width / height;
    c.setViewOffset(width, height, 0, height * LIFT, width, height);
    c.updateMatrixWorld(true);
    this.px.value = this.size.y / 2 / Math.tan((c.fov * Math.PI) / 360);
    this.sky.position.copy(c.position);
    // 星空は、盤の4分の1の速さで流れる
    this.back.position.set(this.at.x * 0.75, this.at.y * 0.75, this.at.z * 0.6 - 70);
    this.core.rotation.z = t * 0.05;
    const S = this.state.array as Float32Array,
      hq = this.halo.geometry.getAttribute('aQ') as THREE.BufferAttribute,
      M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      E = new THREE.Euler(),
      P = new THREE.Vector3(),
      Z = new THREE.Vector3();
    NODES.forEach((q, i) => {
      const on = isLit(l, q.id),
        s = SIZE[q.size] * (q === this.spot ? 1.12 : 1);
      Q.setFromEuler(E.set(0.12, t * 0.35 + i * 1.7, 0));
      this.gems.setMatrixAt(i, M.compose(P.set(q.x, q.y, 0), Q, Z.set(s, s * 0.86, s)));
      S[i * 2] += (+on - S[i * 2]) * ease(on ? 10 : 30);
      S[i * 2 + 1] = +isNext(l, q);
      hq.setXY(i, s * 5.6, S[i * 2]);
    });
    this.gems.instanceMatrix.needsUpdate = this.state.needsUpdate = hq.needsUpdate = true;
    if (this.spot) this.pick3.position.set(this.spot.x, this.spot.y, 0.4);
    this.pick3.scale.setScalar([0.52, 0.72, 0.9][this.spot?.size ?? 0]);
    this.pick3.rotation.z = -t * 0.9;
    this.onView(this.view(width, height));
  }
  render(r: THREE.WebGLRenderer) {
    r.getDrawingBufferSize(this.size);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}
