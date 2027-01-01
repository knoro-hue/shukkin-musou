import * as THREE from 'three';
import type { Grade } from '../config/look';
import { FIELD, GLOW, MIST, type Level } from './tier';
import { CELFX } from '../config/celfx';
import { HAIR_MARK } from './materials';
import { SPARE, SPARE_GLSL, spare } from './glare';
import type { Air } from './air';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (fs: string, u: Record<string, unknown>) =>
  new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: fs,
    depthTest: false,
    depthWrite: false,
    uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])),
  });
const LEVELS = 4;

/**
 * 描いた画面に、光のにじみ・色調整・周辺の暗さ・放射状のぶれを重ねる。
 * full（接地の影・背景ぼけあり）→ mid（なし）→ lite（輪郭のなめらかさも減らす）→ off（素通し）の順に軽い。
 */
export class Post {
  level: Level = 'full';
  /** 0〜1。中心から外へ流れるぶれ / 色ずれ / 白く飛ばす量 */
  blur = 0;
  split = 0;
  flash = 0;
  /** 放った瞬間の、明暗の強さ。中心から光が差し、周りが落ちる */ drama = 0;
  /** 解放の瞬間：明暗の反転（0か1）と、集中線の濃さ（0〜1） */ negative = 0;
  lines = 0;
  /** もやの中で、輪郭の線を薄める量（0〜1） */ haze = 0;
  /** 空気のゆがみ：中心、輪の半径、強さ */ readonly wave = new THREE.Vector4(0.5, 0.5, 0, 0);
  /** 熱のゆらぎ：中心、半径（画面の高さに対する割合）、強さ */ readonly heat = new THREE.Vector4(0.5, 0.5, 0.3, 0);
  /** ゆらぎを進める時刻 */ heatT = 0;
  /** 空気のゆがみの元（air.ts）。描くものがある間だけ使う */ air: Air | null = null;
  private bend: THREE.WebGLRenderTarget | null = null;
  /** 人物と分けて描く背景（街や部屋）と、地面・建物それぞれの細かさ（画面に対する割合）。null なら分けない */
  back: { group: THREE.Object3D; floor: THREE.Object3D; ground: THREE.Object3D[]; field: number; town: number } | null =
    null;
  private backs: (THREE.WebGLRenderTarget | null)[] = [null, null];
  /** 炎・煙・閃光・光の柱。何重にも重なって重いので、粗い別の絵（MIST）に描いて重ねる */
  glow: THREE.Object3D[] = [];
  private fog: THREE.WebGLRenderTarget | null = null;
  grade!: Grade;
  /** 武器を握っている手の骨。この周りだけ光を弱める */ hands: THREE.Object3D[] = [];
  private size = new THREE.Vector2();
  /** 背景のぼけの強さと、ピントの合う距離・ぼけ切る距離(m) */
  dof = 0;
  /** すき間の陰の濃さ。塗り直した絵では消す */ nook = 1;
  near = 6;
  far = 40;
  /** ぶれの中心（画面の 0〜1） */
  readonly center = new THREE.Vector2(0.5, 0.5);
  private main: THREE.WebGLRenderTarget | null = null;
  private chain: THREE.WebGLRenderTarget[] = [];
  private shade: THREE.WebGLRenderTarget[] = [];
  private soft: THREE.WebGLRenderTarget[] = [];
  private scene = new THREE.Scene();
  private cam = new THREE.Camera();
  private mesh: THREE.Mesh;
  private down = quad(
    `varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float cut;
    vec3 g(vec2 o){ vec3 c = min(texture2D(t, v + o * px).rgb, vec3(12.)); if (cut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut + .7, l); } return c; }
    void main(){ gl_FragColor = vec4(g(vec2(0.)) * .25 + (g(vec2(1.,1.)) + g(vec2(-1.,1.)) + g(vec2(1.,-1.)) + g(vec2(-1.,-1.))) * .1875, 1.); }`,
    { t: null, px: new THREE.Vector2(), cut: 0 },
  );
  private up = quad(
    `varying vec2 v; uniform sampler2D t; uniform vec2 px;
    void main(){ vec3 c = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture2D(t, v + vec2(cos(a), sin(a)) * px * 1.6).rgb; } gl_FragColor = vec4(c * .125, 1.); }`,
    { t: null, px: new THREE.Vector2() },
  );
  /** 物と物の境目や足元の暗さ。奥行きの画像から周りの8点を見て求める */
  private ao = quad(
    `varying vec2 v; uniform highp sampler2D t; uniform vec2 px, clip, tan2;
    // 4x4 画素で16方向を1回ずつ使う。同じ 4x4 でならすと、むらがきれいに消える
    float turnAt(vec2 f){ vec2 c = mod(floor(f), 4.); return (mod(c.x * 4. + c.y, 16.) + .5) / 16.; }
    float lin(vec2 u){ float d = texture2D(t, u).r; return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }
    vec3 at(vec2 u){ float z = lin(u); return vec3((u * 2. - 1.) * tan2 * z, z); }
    void main(){ vec3 p = at(v); if (p.z > 60.) { gl_FragColor = vec4(1.); return; } vec3 a = at(v + vec2(px.x, 0.)) - p, a2 = p - at(v - vec2(px.x, 0.)), b = at(v + vec2(0., px.y)) - p, b2 = p - at(v - vec2(0., px.y)); if (abs(a2.z) < abs(a.z)) a = a2; if (abs(b2.z) < abs(b.z)) b = b2; vec3 n = normalize(cross(b, a));
      float r = .62, q = turnAt(gl_FragCoord.xy) * 6.283, o = 0.; vec2 s = vec2(r / tan2.x, r / tan2.y) / p.z * .5; s = min(s, vec2(.16));
      for (int i = 0; i < 6; i++) { float f = (float(i) + .6) / 6., g = q + float(i) * 2.4; vec3 d = at(v + vec2(cos(g), sin(g)) * s * f) - p; float l = length(d); o += max(0., dot(d, n) / (l + .02) - .12) * smoothstep(r * 1.6, r * .3, l); }
      // 顔に寄った画面では、鼻や前髪が頬へ灰色のむらを落とし、くまに見える。近い物には掛けない
      o *= smoothstep(1.5, 3.2, p.z);
      gl_FragColor = vec4(mix(clamp(1. - o * .4, 0., 1.), 1., smoothstep(35., 60., p.z))); }`,
    { t: null, px: new THREE.Vector2(), clip: new THREE.Vector2(), tan2: new THREE.Vector2() },
  );
  /** 粗く描いた背景を、奥行きごと画面へ写す。奥行きは面に沿ってまっすぐ変わるので、間を補っても段が出ない */
  private lay = quad(
    `varying vec2 v; uniform sampler2D a, b; uniform highp sampler2D da, db; uniform vec2 sa, sb; uniform float two;
    float deep(highp sampler2D t, vec2 s){ vec2 p = v * s - .5, f = fract(p), q = (floor(p) + .5) / s, e = 1. / s; return mix(mix(texture2D(t, q).r, texture2D(t, q + vec2(e.x, 0.)).r, f.x), mix(texture2D(t, q + vec2(0., e.y)).r, texture2D(t, q + e).r, f.x), f.y); }
    void main(){ float z = deep(da, sa); gl_FragColor = texture2D(a, v); if (two > .5) { float y = deep(db, sb); if (y < z) { z = y; gl_FragColor = texture2D(b, v); } } gl_FragDepth = z; }`,
    { a: null, b: null, da: null, db: null, sa: new THREE.Vector2(), sb: new THREE.Vector2(), two: 0 },
  );
  /** 画面の奥行きだけを写す */
  private sink = quad(
    'varying vec2 v; uniform highp sampler2D t; void main(){ gl_FragColor = vec4(0.); gl_FragDepth = texture2D(t, v).r; }',
    { t: null },
  );
  /** 粗く描いた炎と煙を、画面へ重ねる */
  private veil = quad('varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, v); }', {
    t: null,
  });
  private mix = quad(
    `${SPARE_GLSL}varying vec2 v; uniform sampler2D t, b, ao, soft; uniform highp sampler2D deep; uniform vec2 clip, apx, dpx; uniform float ink, nook; uniform vec4 dof; uniform float bloom, expo, contrast, sat, vig, blur, split, flash, drama, neg, lines; uniform vec3 low, high; uniform vec2 mid; uniform vec4 wave, heat; uniform float aspect, heatT, airOn; uniform sampler2D air;
    // 明るすぎる色は、色味を残したまま抑え、ごく強い光の芯だけ白くする
    vec3 shoulder(vec3 c){ float m = max(c.r, max(c.g, c.b)); if (m < .78) return c; float n = .78 + .22 * (1. - exp(-(m - .78) / .7)); return mix(c * n / m, vec3(n), smoothstep(2.2, 11., m) * .85); }
    // 奥行きの逆数は、平らな面の上では画面に沿ってまっすぐ変わる。折れや段差の所だけに線が出る
    float iz(vec2 u){ float z = texture2D(deep, u).r; return (clip.y - z * (clip.y - clip.x)) / (clip.x * clip.y); }
    float line(vec2 u, float z){ vec2 e = dpx; float o = iz(u), a = iz(u + vec2(e.x, 0.)) + iz(u - vec2(e.x, 0.)) - 2. * o, b = iz(u + vec2(0., e.y)) + iz(u - vec2(0., e.y)) - 2. * o; float k = max(max(a, 0.), max(b, 0.)) / o, c = max(max(-a, 0.), max(-b, 0.)) / o; return max(smoothstep(.012, .045, k), smoothstep(.006, .02, c) * .8) * smoothstep(130., 25., z); }
    void main(){
      vec2 d = v - mid, at = v; if (wave.w > .001) { vec2 q = (v - wave.xy) * vec2(aspect, 1.); float l = length(q), k = (l - wave.z) * 11.; at -= q / max(l, .001) * exp(-k * k) * wave.w / vec2(aspect, 1.); }
      // 熱い空気。下から上へ流れる細かな波で、景色だけをわずかに揺らす
      if (heat.w > .001) { vec2 q = (v - heat.xy) * vec2(aspect, .62); float k = smoothstep(heat.z, 0., length(q)) * heat.w, y = v.y * 58. - heatT * 13.; at += vec2(sin(y + sin(v.x * 31. + heatT * 4.) * 1.6) + .5 * sin(y * 2.3 + v.x * 47.), sin(v.x * 52. + heatT * 7.) * .5) * k * .0022; }
      // 空気の濃い所は、向こうの景色をずらし、わずかに明るく・暗くする
      vec3 thick = vec3(0.); if (airOn > .5) { thick = texture2D(air, v).rgb; at -= clamp(thick.xy, -.05, .05) / vec2(aspect, 1.); }
      vec3 c = texture2D(t, at).rgb; c = c * (1. + clamp(thick.z, -.4, .7)) + max(thick.z, 0.) * .1;
      if (dof.w > 0.) { float z = texture2D(deep, v).r, solid = step(z, .999999); z = clip.x * clip.y / (clip.y - z * (clip.y - clip.x)); float o = (texture2D(ao, v + apx).r + texture2D(ao, v - apx).r + texture2D(ao, v + apx * vec2(1., -1.)).r + texture2D(ao, v + apx * vec2(-1., 1.)).r) * .25; c *= mix(vec3(1.), mix(vec3(.2, .22, .36), vec3(1.), o), nook); if (solid > .5) c *= mix(vec3(1.), vec3(.2, .17, .3), line(at, z) * ink * smoothstep(.1, .3, abs(texture2D(t, at).a - .5)));
        c = mix(c, texture2D(soft, v).rgb, smoothstep(dof.x, dof.y, z) * dof.z * solid); }
      if (blur > .01) { float e = blur * smoothstep(.08, .6, length(d)); for (int i = 1; i < 7; i++) c += texture2D(t, v - d * e * float(i) * .035).rgb; c /= 7.; }
      if (split > .01) { vec2 o = d * split * .03; c.r = texture2D(t, v - o).r; c.b = texture2D(t, v + o).b; }
      float keep = spareAt(v); c += texture2D(b, v).rgb * bloom * keep; c = shoulder(c * high * expo);
      vec3 s = pow(max(c, 0.), vec3(1. / 2.2)); s = clamp((s - .5) * contrast + .5 + .015, 0., 1.); s += low * (1. - s);
      if (drama > .01) { float r = length(d * vec2(aspect, 1.)), y = dot(s, vec3(.3, .59, .11)); vec3 hard = clamp((s - .42) * 1.7 + .42, 0., 1.) * mix(1.12, .34, smoothstep(.1, .95, r)); s = mix(s, hard, drama); s += vec3(.62, .74, .9) * exp(-r * r * 9.) * drama * .07 * keep; }
      float l = dot(s, vec3(.3, .59, .11)); s = mix(vec3(l), s, sat);
      vec2 q = (v - .5) * vec2(1.25, 1.1); s *= 1. - vig * smoothstep(.25, .95, length(q)); s = mix(s, vec3(1.), flash * keep);
      // 解放の瞬間。2色に塗り分けて明暗を返し、続けて集中線を重ねる
      if (neg > .5) { float y = dot(s, vec3(.3, .59, .11)), w = fwidth(y) + .01; s = mix(vec3(.93, .97, 1.), vec3(.03, .06, .14), smoothstep(.36 - w, .36 + w, y)) ; }
      if (lines > .01) { vec2 g = d * vec2(aspect, 1.); float r = length(g), a = (atan(g.y, g.x) / 6.2832 + .5) * 84., i = floor(a), sd = floor(lines * 4.), h1 = fract(sin(i * 91.7 + sd * 17.3) * 43758.5), h2 = fract(sin(i * 37.1 + sd * 5.1) * 9631.7);
        float w = (r - mix(.42, .95, h1)) * mix(.5, 1.6, h2), e = fwidth(a) + .01, k = (1. - smoothstep(w - e, w + e, abs(fract(a) - .5))) * step(.35, h2) * step(fract(h1 * 7.3), lines * 1.6); s = mix(s, h2 > .72 ? vec3(.95, .98, 1.) : vec3(.04, .07, .15), k * .88); }
      gl_FragColor = vec4(s, 1.);
    }`,
    {
      t: null,
      b: null,
      ao: null,
      soft: null,
      deep: null,
      clip: new THREE.Vector2(),
      apx: new THREE.Vector2(),
      dpx: new THREE.Vector2(),
      ink: 0.75,
      nook: 1,
      dof: new THREE.Vector4(),
      bloom: 0.5,
      expo: 1,
      contrast: 1,
      sat: 1,
      vig: 0.3,
      blur: 0,
      split: 0,
      flash: 0,
      drama: 0,
      neg: 0,
      lines: 0,
      low: new THREE.Vector3(),
      high: new THREE.Vector3(1, 1, 1),
      mid: this.center,
      wave: this.wave,
      heat: this.heat,
      heatT: 0,
      airOn: 0,
      air: null,
      aspect: 2,
    },
  );

  /** 仕上げの絵から、明るさの段差に沿ってギザギザをならす（FXAA） */
  private fxaa = quad(
    `varying vec2 v; uniform sampler2D t; uniform vec2 px;
    float y(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
    void main(){
      vec3 m = texture2D(t, v).rgb; float a = y(texture2D(t, v + px * vec2(-1., -1.)).rgb), b = y(texture2D(t, v + px * vec2(1., -1.)).rgb), c = y(texture2D(t, v + px * vec2(-1., 1.)).rgb), d = y(texture2D(t, v + px).rgb), e = y(m);
      float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
      if (hi - lo < max(.035, hi * .11)) { gl_FragColor = vec4(m, 1.); return; }
      vec2 q = vec2((c + d) - (a + b), (a + c) - (b + d)); float k = 1. / (min(abs(q.x), abs(q.y)) + max((a + b + c + d) * .03125, .0078)); q = clamp(q * k, -8., 8.) * px;
      vec3 s = .5 * (texture2D(t, v - q / 6.).rgb + texture2D(t, v + q / 6.).rgb), w = s * .5 + .25 * (texture2D(t, v - q * .5).rgb + texture2D(t, v + q * .5).rgb); float l = y(w);
      gl_FragColor = vec4(l < lo || l > hi ? s : w, 1.);
    }`,
    { t: null, px: new THREE.Vector2() },
  );
  /** 輪郭のギザギザをならすか（設定） */
  smooth = true;
  private last: THREE.WebGLRenderTarget | null = null;

  constructor(private r: THREE.WebGLRenderer) {
    Object.assign(this.mix.uniforms, SPARE);
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
    Object.assign(this.sink, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, colorWrite: false });
    Object.assign(this.veil, {
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    Object.assign(this.lay, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
  private free() {
    this.main?.depthTexture?.dispose();
    this.main?.dispose();
    this.main = null;
    this.last?.dispose();
    this.last = null;
    this.bend?.dispose();
    this.bend = null;
    for (const t of this.backs) {
      t?.depthTexture?.dispose();
      t?.dispose();
    }
    this.backs = [null, null];
    this.fog?.dispose();
    this.fog = null;
    for (const c of [...this.chain, ...this.shade, ...this.soft]) c.dispose();
    this.chain = [];
    this.shade = [];
    this.soft = [];
  }
  /** 画面の大きさか軽さが変わったら作り直す */
  reset() {
    this.free();
  }
  private color: {
    type: THREE.TextureDataType;
    format?: THREE.PixelFormat;
    internalFormat?: THREE.PixelFormatGPU;
  } | null = null;
  /** 明るさの幅を保ったまま、1画素を8バイトから4バイトにする。使えない端末では元の形式にする */
  private pick() {
    const small = {
        type: THREE.UnsignedInt101111Type,
        format: THREE.RGBFormat,
        internalFormat: 'R11F_G11F_B10F' as THREE.PixelFormatGPU,
      },
      r = this.r,
      gl = r.getContext() as WebGL2RenderingContext,
      old = r.getRenderTarget();
    let ok = false;
    for (const samples of [0, 2]) {
      const t = new THREE.WebGLRenderTarget(4, 4, { ...small, stencilBuffer: true, samples });
      r.setRenderTarget(t);
      r.clear();
      ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      r.setRenderTarget(old);
      t.dispose();
      if (!ok) break;
    }
    return ok && gl.getError() === 0 ? small : { type: THREE.HalfFloatType };
  }
  /** 炎・煙・ぼやけた光を描く、粗い絵 */
  private fogTo() {
    return (this.fog ??= new THREE.WebGLRenderTarget(
      Math.max(2, Math.round(this.main!.width * MIST)),
      Math.max(2, Math.round(this.main!.height * MIST)),
      { type: THREE.HalfFloatType },
    ));
  }
  /** 材質の準備を、実際に描く先と同じ条件で行う。mist は炎と煙、air は空気のゆがみの絵 */
  target<T>(f: () => T, to: 'main' | 'mist' | 'air' = 'main'): T {
    const r = this.r,
      old = r.getRenderTarget();
    if (this.level !== 'off') {
      if (!this.main) this.make();
      r.setRenderTarget(to === 'mist' ? this.fogTo() : to === 'air' ? this.bendTo() : this.main);
    }
    const v = f();
    r.setRenderTarget(old);
    return v;
  }
  /** 後処理のプログラムを先に作っておく */
  warm() {
    this.target(() => {
      for (const m of [this.down, this.up, this.ao, this.lay, this.sink, this.veil, this.mix, this.fxaa]) {
        this.mesh.material = m;
        this.r.compile(this.scene, this.cam);
      }
    });
    this.mesh.material = this.mix;
    this.r.compile(this.scene, this.cam);
  }
  private make() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()),
      lite = this.level !== 'full',
      c = (this.color ??= this.pick()),
      o = { ...c, depthBuffer: false } as const,
      // 解像度を上げても、にじみとぼけの広がりは画面の見た目で同じにする
      wide = Math.max(1, this.r.getPixelRatio() / 2);
    this.main = new THREE.WebGLRenderTarget(s.x, s.y, {
      ...c,
      stencilBuffer: true,
      // 描くときに重ねてならす方式は使わない。背景と炎を重ねるたびに全部を写し直し、描く重さが2倍近くになる
      samples: 0,
    });
    if (!lite) {
      const d = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedInt248Type);
      d.format = THREE.DepthStencilFormat;
      this.main.depthTexture = d;
      const at = (k: number, f: object) =>
        new THREE.WebGLRenderTarget(Math.max(2, Math.round(s.x / k)), Math.max(2, Math.round(s.y / k)), f);
      this.shade = [at(3, { depthBuffer: false })];
      this.soft = [at(4 * wide, o), at(8 * wide, o)];
    }
    for (let i = 0, w = s.x, h = s.y; i < (lite ? LEVELS - 1 : LEVELS); i++) {
      const k = i ? 2 : (lite ? 6 : 4) * wide;
      w = Math.max(2, Math.round(w / k));
      h = Math.max(2, Math.round(h / k));
      this.chain.push(new THREE.WebGLRenderTarget(w, h, o));
    }
  }
  private pass(m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget | null, dst: THREE.WebGLRenderTarget | null) {
    if (src) {
      m.uniforms.t.value = src.texture;
      (m.uniforms.px?.value as THREE.Vector2 | undefined)?.set(1 / src.width, 1 / src.height);
    }
    this.mesh.material = m;
    this.r.setRenderTarget(dst);
    this.r.render(this.scene, this.cam);
  }

  private bendTo() {
    return (this.bend ??= new THREE.WebGLRenderTarget(this.main!.width >> 1, this.main!.height >> 1, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    }));
  }
  /** 空気のゆがみのプログラムを、使う前に組み立てる */
  async warmAir(air: Air, cam: THREE.Camera) {
    if (this.level !== 'full' && this.level !== 'mid') return;
    if (!this.main) this.make();
    const r = this.r,
      old = r.getRenderTarget();
    r.setRenderTarget(this.bendTo());
    const done = r.compileAsync(air.scene, cam);
    r.setRenderTarget(old);
    await done;
  }
  /** 空気のゆがみを、半分の細かさの絵に描く。軽い画質では出さない */
  private breathe(cam: THREE.PerspectiveCamera) {
    const u = this.mix.uniforms,
      r = this.r,
      on = !!this.air && (this.level === 'full' || this.level === 'mid') && this.air.on;
    u.airOn.value = on ? 1 : 0;
    if (!on) return;
    const bend = this.bendTo(),
      old = r.getClearColor(this.ink),
      a = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(bend);
    r.clear();
    r.render(this.air!.scene, cam);
    r.setClearColor(old, a);
    u.air.value = bend.texture;
  }
  private backTo(i: number, k: number) {
    const w = Math.max(2, Math.round(this.main!.width * k)),
      h = Math.max(2, Math.round(this.main!.height * k)),
      was = this.backs[i];
    if (was?.width === w && was.height === h) return was;
    was?.depthTexture?.dispose();
    was?.dispose();
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type);
    d.format = THREE.DepthStencilFormat;
    return (this.backs[i] = new THREE.WebGLRenderTarget(w, h, {
      ...this.color!,
      stencilBuffer: true,
      depthTexture: d,
      samples: 0,
    }));
  }
  /** 背景を粗く描いて画面へ写し、その上に人物と技を画面の細かさで描く */
  private apart(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r,
      B = this.back!,
      u = this.lay.uniforms,
      two = B.field !== B.town && B.ground.length > 0,
      front = scene.children.filter((o) => o !== B.group && o !== B.floor && o.visible && !(o as THREE.Light).isLight),
      auto = r.autoClear;
    // 背景。人物と技は隠しておく
    for (const o of front) o.visible = false;
    const shown = two ? B.ground.filter((o) => o.visible) : [];
    for (const o of shown) o.visible = false;
    // 床の跡は、床のある方に描く
    B.floor.visible = !two;
    const a = this.backTo(0, B.town);
    r.setRenderTarget(a);
    r.render(scene, cam);
    scene.matrixWorldAutoUpdate = false;
    for (const o of shown) o.visible = true;
    B.floor.visible = true;
    if (two) {
      const b = this.backTo(1, B.field),
        mask = cam.layers.mask;
      cam.layers.set(FIELD);
      r.setRenderTarget(b);
      r.render(scene, cam);
      cam.layers.mask = mask;
      u.b.value = b.texture;
      u.db.value = b.depthTexture;
      u.sb.value.set(b.width, b.height);
    }
    u.two.value = two ? 1 : 0;
    u.a.value = a.texture;
    u.da.value = a.depthTexture;
    u.sa.value.set(a.width, a.height);
    for (const o of front) o.visible = true;
    // 画面へ写し、人物と技を重ねる
    r.setRenderTarget(this.main);
    r.clear();
    r.autoClear = false;
    this.mesh.material = this.lay;
    r.render(this.scene, this.cam);
    // 背景の色が残っていると、写した街ごと塗りつぶされる
    const sky = scene.background;
    scene.background = null;
    B.group.visible = B.floor.visible = false;
    r.render(scene, cam);
    B.group.visible = B.floor.visible = true;
    scene.background = sky;
    scene.matrixWorldAutoUpdate = true;
    r.autoClear = auto;
  }
  /** 炎・煙・ぼやけた光を、人や街に隠れる所を守って粗い絵に描き、画面へ重ねる */
  private smother(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r,
      auto = r.autoClear,
      old = r.getClearColor(this.ink),
      a = r.getClearAlpha(),
      fog = this.fogTo(),
      w = fog.width,
      h = fog.height;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(fog);
    r.clear();
    r.setClearColor(old, a);
    r.autoClear = false;
    this.sink.uniforms.t.value = this.main!.depthTexture;
    this.pass(this.sink, null, fog);
    SPARE.uFrame.value.set(w, h);
    const sky = scene.background,
      mask = cam.layers.mask;
    scene.background = null;
    scene.matrixWorldAutoUpdate = false;
    cam.layers.set(GLOW);
    r.render(scene, cam);
    cam.layers.mask = mask;
    scene.matrixWorldAutoUpdate = true;
    scene.background = sky;
    SPARE.uFrame.value.set(this.main!.width, this.main!.height);
    this.pass(this.veil, fog, this.main);
    r.autoClear = auto;
  }
  private ink = new THREE.Color();
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r;
    r.info.autoReset = false;
    r.info.reset();
    r.getDrawingBufferSize(this.size);
    spare(this.hands, cam, this.size.x, this.size.y);
    if (this.level === 'off') {
      cam.layers.enable(GLOW);
      r.setRenderTarget(null);
      r.render(scene, cam);
      return;
    }
    if (!this.main) this.make();
    r.setRenderTarget(this.main);
    const mist = !!this.main!.depthTexture && this.glow.some((o) => o.visible);
    if (mist) cam.layers.disable(GLOW);
    else cam.layers.enable(GLOW);
    HAIR_MARK.value = 1;
    const B = this.back;
    // 街の影を写し直すコマは、全部そろえて描く
    if (B?.group.visible && Math.min(B.field, B.town) < 0.99 && !r.shadowMap.needsUpdate) this.apart(scene, cam);
    else r.render(scene, cam);
    HAIR_MARK.value = 0;
    if (mist) this.smother(scene, cam);
    this.breathe(cam);
    const auto = r.autoClear,
      C = this.chain,
      q = this.mix.uniforms,
      full = this.shade.length > 0;
    r.autoClear = false;
    q.nook.value = this.nook;
    q.dof.value.set(this.near, this.far, this.dof, full ? 1 : 0);
    if (full) {
      const a = this.ao.uniforms,
        D = this.main!.depthTexture!,
        th = Math.tan((cam.fov * Math.PI) / 360);
      a.t.value = q.deep.value = D;
      a.px.value.set(1 / this.main!.width, 1 / this.main!.height);
      // 線の太さは、画面の見た目でおよそ1ピクセル
      const px = Math.max(1, this.r.getPixelRatio() * 0.6);
      q.dpx.value.set(px / this.main!.width, px / this.main!.height);
      a.clip.value.set(cam.near, cam.far);
      q.clip.value.set(cam.near, cam.far);
      a.tan2.value.set(th * cam.aspect, th);
      if (this.nook > 0) this.pass(this.ao, null, this.shade[0]);
      q.ao.value = this.shade[0].texture;
      q.apx.value.set(1 / this.shade[0].width, 1 / this.shade[0].height);
      this.down.uniforms.cut.value = 0;
      if (this.dof > 0) {
        this.pass(this.down, this.main, this.soft[0]);
        this.pass(this.down, this.soft[0], this.soft[1]);
        this.up.blending = THREE.NoBlending;
        this.pass(this.up, this.soft[1], this.soft[0]);
        this.up.blending = THREE.AdditiveBlending;
      }
      q.soft.value = this.soft[0].texture;
    }
    this.down.uniforms.cut.value = 1.02;
    this.pass(this.down, this.main, C[0]);
    this.down.uniforms.cut.value = 0;
    for (let i = 1; i < C.length; i++) this.pass(this.down, C[i - 1], C[i]);
    for (let i = C.length - 1; i > 0; i--) this.pass(this.up, C[i], C[i - 1]);
    const u = this.mix.uniforms,
      g = this.grade;
    u.b.value = C[0].texture;
    // 解放の瞬間は、にじみを抑えて形を立たせる
    u.bloom.value = g.bloom * (1 - CELFX.peak.bloom * Math.min(1, Math.max(this.drama, this.lines, this.negative)));
    u.neg.value = this.negative;
    u.lines.value = this.lines;
    u.ink.value = 0.75 * (1 - this.haze);
    u.expo.value = g.expo;
    u.contrast.value = g.contrast;
    u.sat.value = g.sat;
    u.vig.value = g.vignette;
    u.low.value.set(...g.low);
    u.high.value.set(...g.high);
    u.blur.value = this.blur;
    u.split.value = this.split;
    u.flash.value = this.flash;
    u.drama.value = this.drama;
    u.aspect.value = cam.aspect;
    u.heatT.value = this.heatT;
    if (this.smooth) {
      this.last ??= new THREE.WebGLRenderTarget(this.main!.width, this.main!.height, { depthBuffer: false });
      this.pass(this.mix, this.main, this.last);
      this.pass(this.fxaa, this.last, null);
    } else this.pass(this.mix, this.main, null);
    r.autoClear = auto;
  }
}
