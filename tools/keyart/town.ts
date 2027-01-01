import * as THREE from 'three';

/** 題名の1枚絵の背景。秋葉原駅とベルサール秋葉原を左右に置いた、夕暮れの電気街を描き起こす */
const q = new URLSearchParams(location.search),
  k = +(q.get('k') ?? 1),
  W = Math.round(1290 * k),
  H = Math.round(2796 * k),
  port = q.get('port') ?? '4300';
const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
r.setSize(8, 8);
const SUN = new THREE.Vector3(0.1, 0.075, -1).normalize();
const cam = new THREE.PerspectiveCamera(62, W / H, 0.1, 4000);
cam.position.set(0, 1.1, 0);
cam.rotation.set(+(q.get('tilt') ?? 0.35), 0, -0.02, 'YXZ');
cam.updateMatrixWorld(true);

const NOISE = /* glsl */ `
float h1(vec3 p){ p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(h1(i), h1(i+vec3(1,0,0)), f.x), mix(h1(i+vec3(0,1,0)), h1(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h1(i+vec3(0,0,1)), h1(i+vec3(1,0,1)), f.x), mix(h1(i+vec3(0,1,1)), h1(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`;
/** 空の色。下ほど橙、上へ紫から藍へ */
const SKY = /* glsl */ `
uniform vec3 uSun;
vec3 dome(vec3 d){
  float y = clamp(d.y, 0., 1.);
  vec3 c = mix(vec3(1.5,.62,.3), vec3(1.05,.34,.46), smoothstep(0., .16, y));
  c = mix(c, vec3(.36,.15,.5), smoothstep(.08, .3, y));
  c = mix(c, vec3(.07,.09,.36), smoothstep(.24, .52, y));
  c = mix(c, vec3(.014,.03,.15), smoothstep(.46, .8, y));
  float s = max(0., dot(d, uSun));
  return c * .72 + vec3(1.7,.75,.3) * pow(s, 26.) * .8 + vec3(1.,.36,.28) * pow(s, 5.) * .35;
}
`;
const uni = { uSun: { value: SUN } };
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;

// --- 空と雲。雲は厚みをたどって、縁に夕日、腹に紫の影を入れる ---
const sky = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    ...uni,
    uInv: { value: cam.projectionMatrixInverse },
    uCam: { value: cam.matrixWorld },
  },
  vertexShader: `varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`,
  fragmentShader: `varying vec2 v; uniform mat4 uInv, uCam; ${NOISE} ${SKY}
  float dens(vec3 p){
    float h = (p.y - 700.) / 900.; if (h < 0. || h > 1.) return 0.;
    vec3 q = p * .0015 + vec3(3.7, 0., 1.3);
    float base = fbm(q), big = n3(q * .42 + 5.);
    float shape = smoothstep(0., .08, h) * (1. - smoothstep(.25, 1., h));
    return clamp((base + big * .62 - .9 + shape * .14) * 6., 0., 1.) * shape;
  }
  void main(){
    vec4 e = uInv * vec4(v, 1., 1.); vec3 d = normalize(mat3(uCam) * (e.xyz / e.w));
    vec3 c = dome(d);
    // 星
    vec2 g = vec2(atan(d.x, -d.z), d.y) * 210.; float st = h2(floor(g)); vec2 f = fract(g) - .5;
    c += vec3(.8,.9,1.2) * step(.985, st) * smoothstep(.16 * st, 0., length(f)) * smoothstep(.45, .8, d.y) * 1.3;
    if (d.y > .03) {
      float t0 = 700. / d.y, t1 = min(1600. / d.y, 16000.), dt = (t1 - t0) / 64., t = t0 + dt * h2(gl_FragCoord.xy), T = 1.; vec3 L = vec3(0.);
      for (int i = 0; i < 64; i++) {
        vec3 p = d * t; float a = dens(p);
        if (a > .01) {
          float s = 0.; for (int j = 1; j < 6; j++) s += dens(p + (uSun * 70. + vec3(0., 12., 0.)) * float(j));
          float lit = exp(-s * .62), pw = 1. - exp(-a * 3.);
          float hh = (p.y - 700.) / 900.;
          vec3 col = mix(vec3(.1,.07,.3), vec3(.24,.17,.52), hh) + vec3(1.9,.66,.44) * lit * (.3 + .7 * pw) + vec3(1.6,.9,.5) * lit * pow(max(0., dot(d, uSun)), 9.);
          col = mix(dome(d) * .95, col, exp(-t * .00012));
          float o = 1. - exp(-a * dt * .011); L += T * o * col; T *= 1. - o;
        }
        t += dt; if (T < .02) break;
      }
      c = c * T + L;
    }
    gl_FragColor = vec4(c, 1.);
  }`,
});

// --- 看板の字。描いた絵をそのまま灯りにする ---
const jp = '"Noto Sans CJK JP"',
  tex = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    f(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 16;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
const sign = (text: string, bg: string, fg: string, w: number, h: number, up = false, sub = '') =>
  tex(w, h, (g) => {
    const s = g.createLinearGradient(0, 0, up ? 0 : w, up ? h : 0);
    for (const [i, c] of bg.split(',').entries()) s.addColorStop(i / Math.max(1, bg.split(',').length - 1), c);
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const n = [...text].length,
      size = up ? Math.min(w * 0.76, (h * 0.9) / n) : Math.min(h * (sub ? 0.56 : 0.72), (w * 0.9) / n);
    g.font = `900 ${size}px ${jp}`;
    if (up) [...text].forEach((c, i) => g.fillText(c, w / 2, h / 2 + (i - (n - 1) / 2) * size * 1.06));
    else g.fillText(text, w / 2, h * (sub ? 0.4 : 0.53));
    if (sub) {
      g.font = `700 ${h * 0.17}px ${jp}`;
      g.fillText(sub, w / 2, h * 0.82);
    }
    g.strokeStyle = fg + '66';
    g.lineWidth = Math.min(w, h) * 0.03;
    g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
  });

const scene = new THREE.Scene();
/** 壁。uv は m で数える。kind ごとに、窓や石の割り付けを描く */
const wall = (kind: number, seed: number, tint = 0xffffff) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...uni, uKind: { value: kind }, uSeed: { value: seed }, uTint: { value: new THREE.Color(tint) } },
    vertexShader: `attribute vec2 size; varying vec2 m; varying vec2 sz; varying vec3 P, N;
      void main(){ m = uv * size; sz = size; vec4 w = modelMatrix * vec4(position, 1.); P = w.xyz; N = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 m, sz; varying vec3 P, N; uniform float uKind, uSeed; uniform vec3 uTint; ${NOISE} ${SKY}
    float grid(float x, float p, float w){ float a = fwidth(x), d = abs((fract(x / p + .5) - .5) * p); return (1. - smoothstep(w, w + a * 1.3, d)) * clamp(p / (a * 4.), 0., 1.); }
    vec3 refl(vec3 d){ // ガラスに映る夕空と、向かいの街の影
      d.y = abs(d.y); float a = atan(d.x, -d.z) * 9.; float top = .1 + .22 * h2(vec2(floor(a), 3.)) ;
      vec3 s = dome(d) + vec3(.9,.38,.4) * smoothstep(.5, .75, fbm(d * vec3(3., 7., 3.) + 2.)) * .6;
      float b = smoothstep(top + .01, top, d.y);
      vec3 town = vec3(.05,.05,.13) + vec3(1.2,.7,.35) * step(.72, h2(floor(vec2(a * 6., d.y * 90.)))) * .5;
      return mix(s, town, b);
    }
    void main(){
      vec3 V = normalize(P - cameraPosition), n = normalize(N); if (dot(n, V) > 0.) n = -n;
      float up = clamp(n.y * .5 + .5, 0., 1.), sun = max(0., dot(n, normalize(vec3(.35, .25, -1.))));
      // 夕日の回り込みと、街の灯の照り返し
      vec3 amb = mix(vec3(.13,.09,.24), vec3(.13,.14,.38), up) + vec3(.8,.3,.24) * sun + vec3(1.1,.5,.42) * exp(-P.y * .11) * .5 + vec3(.1,.03,.12) * smoothstep(0., 60., P.y);
      vec3 c;
      if (uKind < .5) { // ベルサールのガラスの面
        float fl = 4., pn = 1.5; vec2 id = floor(vec2(m.x / pn, m.y / fl)); vec2 f = vec2(fract(m.x / pn), fract(m.y / fl));
        vec3 w = vec3(h2(id + uSeed) - .5, h2(id + uSeed + 9.) - .5, 0.) * .022;
        vec3 R = reflect(V, normalize(n + w)); float fr = .35 + .65 * pow(1. - max(0., dot(-V, n)), 3.);
        c = refl(R) * vec3(.72,.86,1.05) * fr;
        float bay = h2(vec2(floor(id.x / 4.), id.y) + uSeed * 3.), on = step(.56, bay) * step(.16, f.y) * step(f.y, .8);
        vec3 room = mix(vec3(1.35,.92,.5), vec3(.85,1.05,1.25), step(.8, h2(vec2(id.y, uSeed))));
        float deep = .5 + .5 * h2(id * 1.7 + uSeed); float ceil_ = (1. - smoothstep(.02, .05, abs(f.y - .74)));
        c += room * on * (.34 + .3 * deep) + room * on * ceil_ * 1.4;
        float mul = grid(m.x, pn, .045), sl = grid(m.y, fl, .2), sl2 = grid(m.y - 1.2, fl, .05);
        c = mix(c, vec3(.55,.6,.85) * amb * 1.1, max(mul * .75, max(sl, sl2 * .7)));
        c += vec3(1.,.55,.4) * sl * .1;
      } else if (uKind < 1.5) { // 銀の側柱
        float j = max(grid(m.y, 2., .03), grid(m.x, 1.3, .025)); float b = .86 + .14 * fbm(vec3(m * vec2(.5, 3.), uSeed));
        vec3 R = reflect(V, n); c = uTint * amb * b * 1.05 + refl(R) * .22; c = mix(c, c * .42, j);
      } else if (uKind < 2.5) { // 駅舎のクリーム色の石
        vec2 t = vec2(1.9, 1.3); float row = floor(m.y / t.y); float j = max(grid(m.y, t.y, .025), grid(m.x + mod(row, 2.) * .95, t.x, .025));
        float s = .9 + .2 * h2(floor(vec2(m.x + mod(row, 2.) * .95, m.y) / t) + uSeed); float g = .9 + .18 * fbm(vec3(m * .4, 3.));
        c = uTint * amb * s * g * 1.25; c = mix(c, c * .5, j * .8);
      } else if (uKind < 3.5) { // 街の雑居ビル
        vec2 cell = vec2(2.6 + 1.3 * h2(vec2(uSeed, 1.)), 3.3); vec2 id = floor(m / cell), f = fract(m / cell);
        float win = step(.14, f.x) * step(f.x, .86) * step(.24, f.y) * step(f.y, .8); float on = step(.5, h2(id + uSeed * 7.));
        c = uTint * amb * (.85 + .25 * fbm(vec3(m * .3, uSeed)));
        vec3 gl = refl(reflect(V, n)) * .42; vec3 room = mix(vec3(1.5,.95,.45), vec3(.7,1.,1.35), step(.62, h2(id + 3.)));
        c = mix(c, gl + room * on * (.5 + .6 * h2(id * 3.1 + uSeed)), win); c *= 1. - .5 * grid(m.y, cell.y, .09);
      } else if (uKind < 4.5) { // 赤い御影石
        float j = max(grid(m.y, 1.07, .02), grid(m.x, 1.6, .02)); float sp = n3(vec3(m * 26., 1.));
        c = uTint * amb * (.82 + .36 * sp) * (.9 + .2 * h2(floor(m / vec2(1.6, 1.07)))); c += refl(reflect(V, n)) * .12; c = mix(c, c * .45, j);
      } else { // 無地
        c = uTint * amb;
      }
      float z = length(P - cameraPosition); vec3 hz = mix(vec3(.95,.38,.36), vec3(.3,.15,.45), clamp(P.y / 90., 0., 1.));
      c = mix(c, hz, (1. - exp(-max(0., z - 60.) * .0032)) * .85);
      gl_FragColor = vec4(c, 1.);
    }`,
  });
const glow = (map: THREE.Texture | null, k_ = 1, color = 0xffffff, clear = false) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: clear,
    uniforms: {
      map: { value: map },
      uK: { value: k_ },
      uC: { value: new THREE.Color(color) },
      uHas: { value: map ? 1 : 0 },
    },
    vertexShader: `varying vec2 v; varying vec3 P; void main(){ v = uv; vec4 w = modelMatrix * vec4(position, 1.); P = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 v; varying vec3 P; uniform sampler2D map; uniform float uK, uHas; uniform vec3 uC;
    void main(){ vec4 t = uHas > .5 ? texture2D(map, v) : vec4(1.); float z = length(P - cameraPosition);
      vec3 c = t.rgb * uC * uK; c = mix(c, vec3(.95,.38,.36), (1. - exp(-max(0., z - 60.) * .0032)) * .5); gl_FragColor = vec4(c, t.a); }`,
  });
const put = (
  o: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  ry = 0,
  rx = 0,
) => {
  const g = new THREE.PlaneGeometry(w, h);
  g.setAttribute('size', new THREE.Float32BufferAttribute([w, h, w, h, w, h, w, h], 2));
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  o.add(m);
  return m;
};
const P2 = Math.PI / 2;
/** 箱。正面は +z。ABOVE は上面も見える物だけ */
const box = (
  o: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  side = mat,
) => {
  put(o, w, h, x, y, z + d / 2, mat);
  put(o, d, h, x - w / 2, y, z, side, -P2);
  put(o, d, h, x + w / 2, y, z, side, P2);
  put(o, w, d, x, y + h / 2, z, side, 0, -P2);
  put(o, w, d, x, y - h / 2, z, side, 0, P2);
};

// --- ベルサール秋葉原。銀の柱に挟まれたガラスの塔と、交差点へ開いた明るい1階 ---
{
  const g = new THREE.Group(),
    glass = wall(0, 1),
    silver = wall(1, 2, 0xd4d6e4),
    dark = wall(1, 4, 0x4a4c66),
    Ht = 92;
  g.position.set(+(q.get('bx') ?? -18), 0, +(q.get('bz') ?? -84));
  g.rotation.y = +(q.get('br') ?? 0.5);
  scene.add(g);
  box(g, 23, Ht, 20, 0, 13 + Ht / 2, -10, glass);
  for (const s of [-1, 1]) {
    box(g, 2.6, Ht + 7, 21.4, s * 12.6, 13 + Ht / 2 + 2, -10, silver);
    box(g, 0.5, Ht + 7, 0.7, s * 11, 13 + Ht / 2 + 2, 0.5, silver);
  }
  box(g, 27.6, 1, 22, 0, 13, -10, dark);
  // 2階の、交差点を見下ろす大きなガラス
  box(g, 27, 5.4, 21, 0, 9.9, -9.6, wall(0, 5));
  box(g, 29, 0.5, 23.6, 0, 7, -9.6, dark);
  for (let i = 0; i < 7; i++) box(g, 1.1, 6.8, 1.1, -12.6 + i * 4.2, 3.4, 0.6, dark);
  // 明るい1階の広間
  put(g, 27, 6.6, 0, 3.4, -12, glow(null, 0.95, 0xffc68a));
  put(g, 27, 13, 0, 6.7, -5.5, glow(null, 0.42, 0xffb070), 0, P2);
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 4; j++) put(g, 0.7, 0.7, -12 + i * 3, 6.66, -1 - j * 3, glow(null, 5, 0xfff0d0), 0, P2);
  put(g, 19, 2.7, 0, 9.9, 1.5, glow(sign('ベルサール秋葉原', '#101a4a,#1d2f7c', '#ffffff', 2048, 290), 1.9));
  // 右の銀の柱に、縦の光る館名
  put(g, 3.9, 37, 12.6, 88, 1.1, wall(5, 1, 0x10183f));
  put(g, 3.5, 36.4, 12.6, 88, 1.2, glow(sign('ベルサール秋葉原', '#0f1c5a,#2747b8', '#ffffff', 340, 3500, true), 2.2));
  for (const [x, t, c] of [
    [-8.4, '新年度', '#ff3d7f,#8a2be2'],
    [0, '出勤祭', '#12b4ff,#4a3cff'],
    [8.4, '限定品', '#ffb02e,#ff4d3a'],
  ] as const)
    put(g, 3, 4.6, x, 3.2, 1.25, glow(sign(t, c, '#ffffff', 300, 460, true), 1.15));
}

// --- 秋葉原駅。クリーム色の石の駅ビルに、赤い御影石の帯と白く光る駅名 ---
{
  const g = new THREE.Group(),
    cream = wall(2, 1, 0xf2e4c8),
    trim = wall(5, 1, 0xfff0d4),
    red = wall(4, 1, 0xa8584e),
    wine = wall(4, 2, 0x5a2a3a);
  g.position.set(+(q.get('sx') ?? 23), 0, +(q.get('sz') ?? -66));
  g.rotation.y = +(q.get('sr') ?? -0.66);
  g.scale.setScalar(1.4);
  scene.add(g);
  box(g, 44, 22, 16, 4, 20, -8, cream);
  box(g, 45, 0.9, 17, 4, 31.3, -8, trim);
  box(g, 45, 0.5, 17, 4, 9.2, -7.8, trim);
  box(g, 6.4, 36, 17, -18.6, 18, -8, wine);
  box(g, 45, 3.6, 17.4, 4, 7.1, -8, red);
  // 白く光る駅名
  const name = tex(1600, 400, (c) => {
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = `900 236px ${jp}`;
    c.letterSpacing = '30px';
    c.fillText('秋葉原駅', 815, 232);
    c.letterSpacing = '6px';
    c.font = `700 84px ${jp}`;
    c.fillText('Akihabara Station', 800, 352);
  });
  put(g, 13, 3.25, -7.6, 7.1, 0.82, glow(name, 2.6, 0xfff6e8, true));
  // 屋上の、大きな駅名の字
  put(g, 19, 4.75, -7.6, 36.2, 0.5, glow(name, 3, 0xfff2dc, true));
  for (let i = 0; i < 9; i++) box(g, 0.16, 2.4, 0.16, -15 + i * 1.9, 32.8, 0.1, wall(5, 1, 0x4a4664));
  const exit = tex(1200, 200, (c) => {
    c.fillStyle = '#ffd400';
    c.fillRect(0, 0, 1200, 200);
    c.fillStyle = '#17120a';
    c.font = `900 120px ${jp}`;
    c.textBaseline = 'middle';
    c.fillText('↑ 電気街口', 60, 104);
    c.font = `700 46px ${jp}`;
    c.fillText('Electric Town Exit', 760, 108);
  });
  put(g, 8, 1.33, -7.6, 4.3, -0.4, glow(exit, 1.5));
  // 改札の明るい広間
  put(g, 44, 5.2, 4, 2.6, -7, glow(null, 1.05, 0xffe2b4));
  put(g, 44, 8, 4, 5.2, -4, glow(null, 0.7, 0xffdcae), 0, P2);
  for (let i = 0; i < 9; i++) box(g, 1.5, 5.3, 1.5, -14.4 + i * 4.9, 2.65, 0.2, trim);
  for (let i = 0; i < 9; i++) box(g, 0.35, 1.1, 2, -11.6 + i * 1.3, 0.55, -4, wall(5, 1, 0x55607a));
  // 丸い頭の窓と、その間の大きな宣伝幕
  const arch = (w: number, h: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0);
      s.lineTo(w / 2, 0);
      s.lineTo(w / 2, h - w / 2);
      s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
      const e = new THREE.ShapeGeometry(s, 24),
        p = e.attributes.position,
        uv = e.attributes.uv,
        z = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
        z.set([w, h], i * 2);
      }
      e.setAttribute('size', new THREE.BufferAttribute(z, 2));
      return e;
    },
    add = (e: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(e, m);
      o.position.set(x, y, z);
      g.add(o);
    };
  const ads = [
    ['始発の歌', '#00c2b8,#1470ff'],
    ['電脳祭', '#ff3d9a,#7a2bff'],
    ['基板市', '#ffb400,#ff5a1f'],
    ['猫喫茶', '#9be15d,#00a37a'],
  ];
  for (let i = 0; i < 5; i++) {
    const x = -11 + i * 7.6;
    add(arch(5.6, 17.6), trim, x, 11, 0.06);
    if (i % 2 === 0) {
      add(arch(4.8, 16.8), glow(null, 0.75, 0xffc98a), x, 11.3, 0.1);
      add(arch(4.8, 16.8), wall(0, 9 + i), x, 11.3, 0.09);
      for (let j = 0; j < 5; j++) put(g, 4.9, 0.22, x, 13.6 + j * 3, 0.16, trim);
      for (const s of [-0.8, 0.8]) put(g, 0.18, 15.6, x + s, 19.1, 0.16, trim);
    } else {
      const [t, c] = ads[(i >> 1) % 4];
      add(arch(4.8, 16.8), glow(sign(t, c, '#ffffff', 480, 1680, true), 1.05), x, 11.3, 0.12);
    }
    for (let j = 0; j < 3; j++) box(g, 1.1, 1.5, 0.9, x + 3.8, 13.5 + j * 5.6, 0.4, cream);
  }
  // 塔の時計
  const clock = tex(512, 512, (c) => {
    c.translate(256, 256);
    c.fillStyle = '#fff8e6';
    c.beginPath();
    c.arc(0, 0, 250, 0, 7);
    c.fill();
    c.strokeStyle = c.fillStyle = '#2a1a22';
    for (let i = 0; i < 12; i++) {
      c.save();
      c.rotate((i * Math.PI) / 6);
      c.fillRect(-9, -226, 18, i % 3 ? 34 : 62);
      c.restore();
    }
    c.lineCap = 'round';
    for (const [a, l, w] of [
      [4.05, 130, 24],
      [3.3, 196, 14],
    ]) {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.sin(a) * l, -Math.cos(a) * l);
      c.stroke();
    }
  });
  const cl = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), glow(clock, 1.5));
  cl.position.set(-18.6, 30.6, 0.66);
  g.add(cl);
}

// --- 中央通り。奥へ続く雑居ビルと看板の列 ---
const SIGNS: [string, string, string][] = [
  ['電子部品', '#ff2e63,#ff7a3d', '#ffffff'],
  ['無線', '#00d0ff,#2b6bff', '#ffffff'],
  ['模型', '#ffe14a,#ff9d1f', '#5a1400'],
  ['電脳街', '#b04bff,#ff4fb0', '#ffffff'],
  ['中古', '#19e38a,#00a8c6', '#ffffff'],
  ['遊戯', '#ff4747,#c4145a', '#fff3b0'],
  ['基板', '#3de0ff,#5468ff', '#ffffff'],
  ['喫茶', '#ff9ad1,#ff5a9e', '#ffffff'],
  ['真空管', '#ffb347,#ff5e3a', '#ffffff'],
  ['音響', '#7dffcf,#14b8a6', '#053b3b'],
];
let n = 0;
const rnd = (i: number) => {
  const v = Math.sin(i * 127.1) * 43758.5453;
  return v - Math.floor(v);
};
for (const s of [-1, 1])
  for (let i = 0, z = s < 0 ? -112 : -100; i < 9; i++) {
    const w = 9 + rnd(i + s * 20) * 7,
      h = 26 + rnd(i * 3 + s) * 30,
      g = new THREE.Group();
    g.position.set(s * (13 + w * 0), 0, z - w / 2);
    g.rotation.y = -s * P2;
    scene.add(g);
    box(
      g,
      w,
      h,
      14,
      0,
      h / 2,
      -7,
      wall(3, i + s * 9 + 30, [0xb7a6c4, 0xd8c0b0, 0x8e93b8, 0xc8b8c8][Math.floor(rnd(i * 7 + s) * 4)]),
    );
    for (let j = 0; j < 3; j++) {
      const [t, bg, fg] = SIGNS[n++ % SIGNS.length],
        vh = 6 + rnd(n) * 7;
      // 通りへ突き出す袖看板
      put(
        g,
        2.6,
        vh,
        -w / 2 + 1 + j * (w / 3),
        8 + j * 7 + rnd(n * 3) * 5,
        1.5,
        glow(sign(t, bg, fg, 260, Math.round(vh * 100), true), 1.7),
        s * P2,
      );
      if (j < 2)
        put(
          g,
          w * 0.8,
          2.4,
          0,
          5 + j * 9 + rnd(n * 5) * 4,
          0.1,
          glow(sign(SIGNS[(n * 3) % 10][0], bg, fg, 900, 250), 1.6),
        );
    }
    put(g, w, 3.6, 0, 1.9, 0.05, glow(null, 1.25, [0xffd9a0, 0xbfe6ff, 0xffb8d4][i % 3]));
    z -= w + 0.4;
  }
// 通りをまたぐ高架の鉄橋と、窓の明るい電車
{
  const g = new THREE.Group(),
    steel = wall(5, 1, 0x6aa894);
  g.position.set(0, 0, -128);
  g.scale.setScalar(1.35);
  scene.add(g);
  box(g, 60, 2.4, 8, 0, 11.4, 0, steel);
  for (let i = 0; i < 24; i++) put(g, 0.25, 2.3, -26 + i * 2.3, 11.4, 4.1, wall(5, 1, 0x3f6e62));
  box(g, 60, 3, 3, 0, 14.6, 0, wall(5, 1, 0xdfe3ee));
  put(g, 60, 0.5, 0, 13.7, 1.55, glow(null, 1.2, 0xffd21a));
  for (let i = 0; i < 26; i++) put(g, 1.6, 1.1, -28 + i * 2.2, 14.9, 1.56, glow(null, 2, 0xfff0cc));
}

// --- 床。雨上がりの石畳に、街の灯が伸びて映る ---
const mirror = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }),
  floor = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.ShaderMaterial({
      uniforms: { ...uni, map: { value: mirror.texture }, uRes: { value: new THREE.Vector2(W, H) } },
      vertexShader: `varying vec3 P; void main(){ vec4 w = modelMatrix * vec4(position, 1.); P = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 P; uniform sampler2D map; uniform vec2 uRes; ${NOISE} ${SKY}
      float g1(float x, float p, float w){ float a = fwidth(x), d = abs((fract(x / p + .5) - .5) * p); return (1. - smoothstep(w, w + a * 1.5, d)) * clamp(p / (a * 6.), 0., 1.); }
      void main(){
        vec2 s = gl_FragCoord.xy / uRes; s.x = 1. - s.x; s.x = 1. - s.x;
        float pud = smoothstep(.42, .62, fbm(vec3(P.xz * .22, 1.))); vec3 R = vec3(0.);
        for (int i = 0; i < 24; i++) { float t = (float(i) + h2(gl_FragCoord.xy)) / 24. - .5; vec2 o = vec2((n3(vec3(P.xz * 5., t * 3.)) - .5) * .02 * (1. - pud * .8), t * .12 * (1. - pud * .7)); R += texture2D(map, clamp(s + o, 0., 1.)).rgb; }
        R /= 24.;
        float row = floor(P.z / .6); float j = max(g1(P.z, .6, .012), g1(P.x + mod(row, 2.) * .6, 1.2, .012));
        float tn = .8 + .4 * h2(floor(vec2(P.x + mod(row, 2.) * .6, P.z) / vec2(1.2, .6)));
        vec3 c = vec3(.5,.34,.36) * tn * (vec3(.3,.22,.45) + vec3(.7,.35,.3) * .4);
        float band = step(abs(P.x - 3.2), .32); c = mix(c, vec3(1.1,.68,.1) * .6, band);
        float fr = mix(.5, .92, pud); c = mix(c, c * .5, j); c = c * (1. - fr * .5) + R * fr * (1. - j * .35);
        float z = length(P - cameraPosition); c = mix(c, vec3(.95,.38,.36), (1. - exp(-max(0., z - 60.) * .0032)) * .7);
        gl_FragColor = vec4(c, 1.);
      }`,
    }),
  );
floor.rotation.x = -P2;

/** 重い絵なので、細い帯に分けて描く */
const tiles = async (f: () => void, rt: THREE.WebGLRenderTarget) => {
  const n_ = 24;
  for (let i = 0; i < n_; i++) {
    const y0 = Math.floor((H * i) / n_),
      y1 = Math.floor((H * (i + 1)) / n_);
    rt.scissorTest = true;
    rt.scissor.set(0, y0, W, y1 - y0);
    r.setRenderTarget(rt);
    f();
    r.getContext().finish();
    await new Promise((a) => setTimeout(a));
  }
  rt.scissorTest = false;
};
r.autoClear = false;
const paint = (c: THREE.Camera) => () => {
  r.clear();
  quad.material = sky;
  sky.uniforms.uCam.value = c.matrixWorld;
  r.render(quad, c);
  r.render(scene, c);
};
// 床に映る絵：床で上下を返した目から描く
const under = cam.clone();
under.matrixAutoUpdate = false;
under.matrix.copy(new THREE.Matrix4().makeScale(1, -1, 1)).multiply(cam.matrixWorld);
under.matrixWorld.copy(under.matrix);
under.matrixWorldInverse.copy(under.matrix).invert();
under.matrixWorldAutoUpdate = false;
const out = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType });
await tiles(paint(under), mirror);
await tiles(paint(cam), out);
scene.add(floor);
await tiles(() => r.render(scene, cam), out);
const px = new Float32Array(W * H * 4);
r.readRenderTargetPixels(out, 0, 0, W, H, px);
const half = new Uint16Array(W * H * 3);
for (let i = 0, j = 0; i < px.length; i += 4)
  for (let c = 0; c < 3; c++) half[j++] = Math.min(65535, Math.round((Math.max(0, px[i + c]) / 8) * 65535));
await fetch(`http://localhost:${port}/town?w=${W}&h=${H}`, { method: 'POST', body: half });
document.title = 'done';
