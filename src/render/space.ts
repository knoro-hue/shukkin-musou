import * as THREE from 'three';
import { makeCanvas } from './textures';

/** 宇宙の部品：星雲・星・銀河・光の点。結晶盤（cosmos.ts）と福引（oracle.ts）が使う */
const TAU = Math.PI * 2;
export const rand = (() => {
  let s = 20261230;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
})();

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
export const GLOW = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
} as const;
/** 遠くの物ほど青黒い空に沈める */
export const FADE = 'float fade(float d) { return smoothstep(22., 9., d) * .86 + .14 * smoothstep(34., 14., d); }';

export const UV =
  'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** またたく星。大きな星には十字の光 */
export const STAR = `float tw = .62 + .38 * sin(uT * (1. + q.z * 2.) + q.y * 3.), k = exp(-r * r * 7.) + q.w * (exp(-abs(c.x) * 26.) * exp(-abs(c.y) * 3.4) + exp(-abs(c.y) * 26.) * exp(-abs(c.x) * 3.4)) * .8;
    gl_FragColor = vec4(mix(vec3(.62, .78, 1.), vec3(1., .86, .7), q.z) * k * tw * smoothstep(1., .75, r) * 1.2, 1.);`;
export const GALAXY = `gl_FragColor = vec4(mix(mix(vec3(.45, .62, 1.), uHue, .55), vec3(1., .88, .7), smoothstep(.8, 1., q.z)) * exp(-r * r * 4.) * (.5 + .25 * sin(uT + q.y)) * .62 * smoothstep(1., .7, r), 1.);`;
export const MOTE = `gl_FragColor = vec4((uHue * .6 + .35) * exp(-r * r * 3.4) * (.3 + .3 * sin(uT * .8 + q.y)) * smoothstep(1., .6, r) * smoothstep(1.6, 4.2, d) * .55, 1.);`;
/** 結晶のまわりのにじみ。q は (大きさ, 番号, 灯り, 次の番) */
export const HALO = `float k = exp(-r * r * 9.) * .22 + exp(-r * 3.6) * .1, ray = (exp(-abs(c.y) * 34.) * exp(-abs(c.x) * 3.2) + exp(-abs(c.x) * 34.) * exp(-abs(c.y) * 2.6)) * .2; vec3 on = uHue * (k + ray) * 2.1, nx = vec3(.5, .78, 1.) * k * q.w * (.7 + .35 * sin(uT * 4.4));
    gl_FragColor = vec4((on * q.z + nx * (1. - q.z)) * fade(d) * smoothstep(1., .5, r) * smoothstep(1., 3., d), 1.);`;
export const SPARK = `gl_FragColor = vec4(mix(uHue + .1, vec3(1.), q.w * .7) * (exp(-r * r * 5.) + exp(-r * r * 30.)) * life * smoothstep(1., .7, r) * 1.3, 1.);`;

/**
 * 光の点の集まり。q は (大きさ, 位相など, 色, 種類) で、frag が1点の塗り方。
 * 弾ける光（SPARK）だけは、bursts 個の発生源（uB0〜）から飛び散らせる
 */
export function cloud(
  p: Float32Array,
  q: Float32Array,
  frag: string,
  u: Record<string, THREE.IUniform>,
  px: { value: number },
  bursts = 0,
) {
  const g = new THREE.BufferGeometry(),
    spark = frag === SPARK;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aQ', new THREE.BufferAttribute(q, 4));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      ...GLOW,
      uniforms: { ...u, uPx: px },
      vertexShader: `attribute vec4 aQ; uniform float uPx, uT; varying vec4 q; varying float d, life; ${spark ? Array.from({ length: bursts }, (_, i) => `uniform vec4 uB${i};`).join('') : ''}
          void main() { q = aQ; life = 1.; vec3 p = position; ${
            spark
              ? `vec4 b = uB0; ${Array.from({ length: bursts - 1 }, (_, k) => k + 1)
                  .map((i) => `if (aQ.y > ${i - 0.5}) b = uB${i};`)
                  .join(
                    ' ',
                  )} float k = (uT - b.w) / (.7 + aQ.z * .7); life = k < 0. || k > 1. ? 0. : 1. - k; p = b.xyz + position * (1. - pow(1. - clamp(k, 0., 1.), 3.)); p.y += k * k * .5;`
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

/** 星雲・星・銀河。sky はカメラと一緒に動かすと、限りなく遠く見える */
export function heavens(u: Record<string, THREE.IUniform>, px: { value: number }) {
  // --- 空：星雲。カメラと一緒に動くので、限りなく遠い
  const sky = new THREE.Mesh(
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
  sky.renderOrder = -10;
  sky.frustumCulled = false;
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
  const stars = cloud(sp, sq, STAR, u, px);
  stars.renderOrder = -8;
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
  const galaxy = cloud(gp, gq, GALAXY, u, px),
    veil = new THREE.Mesh(
      new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        ...GLOW,
        side: THREE.DoubleSide,
        uniforms: u,
        vertexShader: UV,
        fragmentShader: `uniform vec3 uHue; uniform float uT; varying vec2 v; void main() { vec2 p = v * 2. - 1.; float r = length(p), a = atan(p.y, p.x);
            float arm = .5 + .5 * cos(3. * (a - log(r * 42. + 1.) * 2.5)); float k = exp(-r * 4.2) * (.35 + .65 * arm) + exp(-r * 15.) * .8;
            gl_FragColor = vec4(mix(uHue * .5 + vec3(.05, .12, .35), vec3(1., .86, .68), exp(-r * 11.)) * k * .36 * smoothstep(1., .7, r), 1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
  const far = new THREE.Group();
  far.add(galaxy, veil);
  galaxy.frustumCulled = false;
  far.rotation.order = 'YXZ';
  galaxy.renderOrder = -6;
  veil.renderOrder = -7;
  return { sky, stars, galaxy: far };
}
