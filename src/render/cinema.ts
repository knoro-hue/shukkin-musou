import * as THREE from 'three';
import { type OutfitId } from '../config/heroes';
import { CUT_VIEW } from '../config/cutkeys';
import { vowelsOf } from '../config/lips';
import type { Element } from '../config/look';
import type { WeaponId } from '../config/weapons';
import { clamp, damp, rand } from '../core/math';
import { CatModel } from './cat';
import { graspOf, Held } from './held';
import { heroModel, suitName } from './models';
import type { CharModel } from './rig';
import { Springs } from './spring';
import { AVATAR } from './vrm';

/**
 * 必殺技の前に入る、アニメのカットイン。塗りで描いた背景の前に、白く縁取った主人公の立ち絵を置く。
 * 奥義は 目元の帯 → 腰から上の立ち絵 → 寄り。セリフの声に合わせて口が動く
 */
const NP = 26,
  /** 目元だけを見せる長さ、立ち絵の最短と最長、最後の寄り（秒） */ T = { eyes: 0.5, min: 1.45, max: 2.5, out: 0.24 },
  POSE: Record<string, string> = {
    fists: 'cutFists',
    rulers: 'cutRulers',
    harisen: 'cutHarisen',
    stapler: 'cutStapler',
    psy: 'cutPsy',
  },
  /** 背景の絵柄。属性ごとに変わる */ MOTIF: Record<string, number> = {
    fire: 0,
    water: 1,
    wind: 2,
    bolt: 3,
    light: 4,
    earth: 0,
  };
const ease = (k: number) => 1 - (1 - clamp(k, 0, 1)) ** 3,
  W = new THREE.Vector3();
const PLAIN = { kind: 0, tier: 0 };

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }';
const FS = `varying vec2 v; uniform sampler2D uMask, uWord; uniform vec3 uA, uB; uniform float uT, uAsp, uKind, uIn, uZoom; uniform vec2 uPx, uFace;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
// 塗り分け。e の所で色が変わり、境目は1画素だけなじませる
float cel(float x, float e){ float w = fwidth(x) * .8 + .002; return smoothstep(e - w, e + w, x); }
vec3 sat(vec3 c, float k){ float l = dot(c, vec3(.3, .59, .11)); return mix(vec3(l), c, k); }
void main(){
  vec2 p = (v - .5) * vec2(uAsp, 1.) * 2., f = (uFace - .5) * vec2(uAsp, 1.) * 2., q = p - f; float r = length(q), a = atan(q.y, q.x);
  vec3 deep = uA * uA * .12 + vec3(.012, .01, .035), dark = uA * .34 + vec3(.0, .0, .03), hi = mix(uA, uB, .55), top = mix(uB, vec3(1.), .55);
  // 斜めの大きな塗り。明るい所は顔の後ろに来る
  float t = 1.05 - r * .62 + (p.x * .35 + p.y * .12) + (fbm(p * 1.4 + uT * .12) - .5) * .5;
  vec3 c = mix(deep, dark, cel(t, .28)); c = mix(c, uA * .72, cel(t, .52)); c = mix(c, uA, cel(t, .74)); c = mix(c, hi, cel(t, .98));
  float ink = 0.;
  if (uKind < .5) { // 炎：下から巻き上がる舌
    vec2 u = p * vec2(1.9, 1.05) - vec2(0., uT * 1.5); u.x += (fbm(u * 1.3) - .5) * 1.1; float g = fbm(u * 1.7) + fbm(u * 3.7 + 4.) * .35 - (p.y + 1.) * .3 + abs(p.x) * .42 + .06;
    c = mix(c, uA * vec3(.62, .3, .25), cel(g, .5)); c = mix(c, uA, cel(g, .575)); c = mix(c, hi, cel(g, .66)); c = mix(c, top, cel(g, .78)); ink = cel(g, .485) - cel(g, .5);
  } else if (uKind < 1.5) { // 氷：顔から放射に走る、割れた結晶
    vec2 u = vec2(a * 2.6, log(r + .12) * 2.2 - uT * .1), i = floor(u), o = fract(u); float d1 = 9., d2 = 9., id = 0.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), k = g + vec2(h(i + g), h(i + g + 7.3)) - o; float d = dot(k, k); if (d < d1) { d2 = d1; d1 = d; id = h(i + g + 1.7); } else if (d < d2) d2 = d; }
    float e = d2 - d1; vec3 s = mix(uA * .3 + vec3(0., .02, .1), hi, floor(id * 5.) / 5.); s = mix(s, top, step(.86, id)); s += (fract(id * 7.) - .5) * .1 * (o.x + o.y); c = mix(c, s, cel(r, .34) * .9); c = mix(c, vec3(1.), (1. - cel(e, .035)) * cel(r, .36));
  } else if (uKind < 2.5) { // 風：顔の周りを巻く、幅の広い帯
    float g = a * 1.5 + log(r + .1) * 3.6 - uT * 2.4 + (fbm(p * 2.) - .5) * 1.2, s = sin(g) * .5 + .5, w = sin(g * 2.03 + 1.3) * .5 + .5; float k = cel(r, .3);
    c = mix(c, uA * .5 + vec3(0., .05, .06), cel(s, .5) * k); c = mix(c, hi, cel(s, .72) * k); c = mix(c, top, cel(s, .9) * k); c = mix(c, vec3(1.), cel(w, .975) * k); ink = (cel(s, .47) - cel(s, .5)) * k;
  } else if (uKind < 3.5) { // 雷：暗い雲と、折れ曲がる太い稲妻
    float g = fbm(p * 1.8 + vec2(uT * .25, 0.)) - r * .12; c = mix(vec3(.03, .03, .1), uA * .2 + vec3(.05, .04, .16), cel(g, .34)); c = mix(c, uA * .5 + vec3(.05, .02, .14), cel(g, .46)); c = mix(c, hi * .9, cel(g, .6));
    for (int i = 0; i < 4; i++) { float k = float(i), s = floor(uT * 9. + k * 2.3) + k * 17., y = p.y * 3.4, b = (n(vec2(y, s)) - .5) * .7 + (n(vec2(y * 4., s + 5.)) - .5) * .22 + (k - 1.5) * .42 + p.y * (h(vec2(s, 1.)) - .5) * .5, d = abs(p.x - b), w = (.012 + .03 * h(vec2(s, 3.))) * (1.1 - p.y * .4) * step(.35, h(vec2(s, 9.))); c = mix(c, uA, 1. - cel(d, w * 2.6)); c = mix(c, vec3(1.), 1. - cel(d, w)); }
  } else { // 闇：黒い炎と、背後の大きな光の輪
    float ring = abs(r - .74 - (fbm(vec2(a * 3., uT)) - .5) * .06); c = mix(c, top, 1. - cel(ring, .035)); c = mix(c, uA, (1. - cel(ring, .07)) * cel(ring, .035));
    vec2 u = p * vec2(2.1, 1.) - vec2(0., uT * 1.2); u.x += (fbm(u * 1.4) - .5) * 1.2; float g = fbm(u * 1.8) + fbm(u * 4.) * .3 - (p.y + 1.) * .34 + abs(p.x) * .5 + .08; c = mix(c, uA, cel(g, .5)); c = mix(c, vec3(.03, .01, .07), cel(g, .54));
  }
  c = mix(c, deep * .5, clamp(ink, 0., 1.) * .8);
  // 集中線。顔へ向かって細る
  float l = n(vec2(a * 26., floor(uT * 14.) * 3.)), lines = cel(l, .8 - (r - .55) * .16) * cel(r, .62 + n(vec2(a * 9., 2.)) * .3); c = mix(c, uKind > 2.5 && uKind < 3.5 ? top : vec3(1.), lines * .5);
  // 網点。右下と左上の暗がりへ
  vec2 g = mat2(.7071, .7071, -.7071, .7071) * p * 21.; float dot_ = length(fract(g) - .5), tone = clamp((p.x * .6 - p.y) * .62 - .16, 0., .62); c = mix(c, deep, (1. - cel(dot_, tone)) * .55);
  // 背負う大きな文字。背景の絵に溶かす
  vec2 w = (p - vec2(uAsp * .28 - uIn * .05, .06)) / vec2(1.02, 2.04) + .5; float word = all(lessThan(abs(w - .5), vec2(.5))) ? texture2D(uWord, w).a : 0.; c = mix(c, c * .35 + deep * .4, word * .62);
  // 立ち絵の縁取り：落ち影 → 属性の色 → 白
  float m = texture2D(uMask, v).a, o1 = m, o2 = m, sh = texture2D(uMask, v + uPx * vec2(-26., 16.)).a;
  for (int i = 0; i < 16; i++) { float k = float(i) * .3927; vec2 d = vec2(cos(k), sin(k)) * uPx; o1 = max(o1, texture2D(uMask, v + d * 6.).a); o2 = max(o2, texture2D(uMask, v + d * 11.).a); }
  c = mix(c, deep * .35, sh * .75); c = mix(c, deep * .6, step(.5, o2)); c = mix(c, vec3(1.), step(.5, o1));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

export class Cinema {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(24, 0.46, 0.05, 60);
  /** 進んだ時間（秒）。-1 なら映していない */ t = -1;
  el!: Element;
  /** 切り替わった瞬間の白さ */ flash = 0;
  focus = 3;
  /** 目元だけを見せている間。上下を帯で隠す */ eyes = false;
  /** 話し始める時に呼ぶ。声の長さ（秒）を返す。鳴らなければ 0 */ speak: () => number = () => 0;
  /** いまの声の、口の開きと進み具合 */ voice: () => { open: number; k: number } | null = () => null;
  private key = new THREE.DirectionalLight(0xffffff, 2.2);
  private back = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x9090b0, 1.5);
  private model: CharModel | null = null;
  private who = '';
  private held: Held | null = null;
  private armed: string | null | undefined;
  private board: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private mask = new THREE.WebGLRenderTarget(8, 8, { samples: 4 });
  private word = document.createElement('canvas');
  private wordTex = new THREE.CanvasTexture(this.word);
  private bits: THREE.InstancedMesh;
  private seeds: number[][];
  private o = new THREE.Object3D();
  private grand = false;
  private end = 2;
  private said = -1;
  private talk = 0;
  private lips: number[] = [];
  private mouth = [0, 0, 0, 0, 0];

  constructor() {
    this.word.width = 256;
    this.word.height = 512;
    this.board = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uMask: { value: this.mask.texture },
          uWord: { value: this.wordTex },
          uA: { value: new THREE.Color() },
          uB: { value: new THREE.Color() },
          uT: { value: 0 },
          uAsp: { value: 0.46 },
          uKind: { value: 0 },
          uIn: { value: 0 },
          uZoom: { value: 1 },
          uPx: { value: new THREE.Vector2() },
          uFace: { value: new THREE.Vector2(0.5, 0.7) },
        },
        vertexShader: VS,
        fragmentShader: FS,
      }),
    );
    this.board.frustumCulled = false;
    this.board.renderOrder = -9;
    // 立ち絵の後ろを舞う、角張った光の粒。顔には掛けない
    this.bits = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.012, 0).scale(1, 2.2, 1),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      NP,
    );
    this.bits.frustumCulled = false;
    this.seeds = Array.from({ length: NP }, () => [
      rand(-0.6, 0.6),
      rand(-1, 1),
      rand(0.2, 1),
      rand(0.3, 1),
      rand(0, 6.28),
      rand(0.5, 1.5),
    ]);
    this.scene.add(this.board, this.bits, this.key, this.back, this.hemi);
  }
  get on() {
    return this.t >= 0;
  }

  /** 奥義のときだけ、猫も映る */
  private cat: CatModel | null = null;
  /** 必殺ボタンを押した瞬間に呼ぶ。人と武器は変わったときだけ作り直す */
  play(
    cut: 'f' | 'm',
    outfit: OutfitId,
    weapon: WeaponId | null,
    el: Element,
    arm = PLAIN,
    cat: CatModel | null = null,
    { name = '', line = '', grand = false } = {},
  ) {
    this.prepare(cut, outfit, weapon, arm);
    if (cat && (this.cat?.id !== cat.id || this.cat.collar !== cat.collar)) {
      this.cat?.dispose();
      this.cat = new CatModel(cat.id, cat.collar);
      this.scene.add(this.cat.group);
    }
    if (this.cat) this.cat.group.visible = !!cat;
    this.el = el;
    this.t = 0;
    this.said = -1;
    this.talk = 0;
    this.grand = grand;
    this.end = (grand ? T.eyes : 0) + T.min + T.out;
    this.lips = vowelsOf(line);
    this.mouth.fill(0);
    this.flash = 1;
    const u = this.board.material.uniforms;
    u.uA.value.set(el.a);
    u.uB.value.set(el.b);
    u.uKind.value = MOTIF[el.kind] ?? 0;
    this.back.color.set(el.b);
    (this.bits.material as THREE.MeshBasicMaterial).color.set(el.b).lerp(new THREE.Color(1, 1, 1), 0.4);
    this.write(name);
  }
  /** 背景に背負う文字。技名の頭の2文字を、縦に大きく書く */
  private write(name: string) {
    const c = this.word.getContext('2d')!,
      two = [...name.replace(/[・\\s]/g, '')].slice(0, 2);
    c.clearRect(0, 0, 256, 512);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = "700 250px 'Game Title', serif";
    two.forEach((t, i) => c.fillText(t, 128, 128 + i * 256));
    this.wordTex.needsUpdate = true;
  }
  /** 遊び始めるときに用意しておき、初回の引っかかりをなくす */
  prepare(
    cut: 'f' | 'm',
    outfit: OutfitId,
    weapon: WeaponId | null,
    { kind, tier }: { kind: number; tier: number } = PLAIN,
  ) {
    const who = suitName(cut, outfit);
    if (this.who !== who) {
      this.dropHeld();
      this.model?.group.removeFromParent();
      this.model?.dispose();
      this.model = heroModel(cut, outfit);
      this.model.paint(AVATAR.colors);
      this.who = who;
      this.armed = undefined;
      this.model.group.children[2].visible = false;
      this.scene.add(this.model.group);
    }
    const key = weapon && `${weapon}-${kind}-${tier}`;
    if (this.armed === key) return;
    this.dropHeld();
    this.armed = key;
    if (!weapon) return;
    this.held = new Held(this.model!, weapon, kind, tier);
    this.held.pose(0, 0);
    this.model!.grasp = graspOf(weapon);
  }
  get hands() {
    return this.held?.hands ?? [];
  }
  private dropHeld() {
    this.held?.dispose();
    this.held = null;
  }
  paint() {
    this.model?.paint(AVATAR.colors);
  }
  stop() {
    AVATAR.body?.beauty.end();
    AVATAR.body?.goHome();
    if (this.model) this.model.speech = null;
    this.t = -1;
    this.flash = 0;
    this.eyes = false;
  }
  /** 立ち絵の形だけを、先に別の絵へ描く。背景が、その周りに縁取りと影を付ける */
  mould(r: THREE.WebGLRenderer) {
    r.getDrawingBufferSize(SIZE);
    const k = Math.min(1, 900 / SIZE.y),
      w = Math.round(SIZE.x * k),
      h = Math.round(SIZE.y * k);
    if (this.mask.width !== w || this.mask.height !== h) this.mask.setSize(w, h);
    this.board.material.uniforms.uPx.value.set(1 / 900 / this.cam.aspect, 1 / 900);
    this.board.visible = this.bits.visible = false;
    AVATAR.body?.beauty.begin(r, this.scene, this.cam, this.el.b);
    const was = r.getClearAlpha();
    r.setClearAlpha(0);
    r.setRenderTarget(this.mask);
    r.clear();
    r.render(this.scene, this.cam);
    r.setRenderTarget(null);
    r.setClearAlpha(was);
    this.board.visible = this.bits.visible = true;
  }

  /** 進める。終わったら true */
  update(dt: number, aspect: number): boolean {
    if (!this.on) return false;
    this.t += dt;
    const eyes = this.grand ? T.eyes : 0,
      t = this.t;
    // 声は、立ち絵に切り替わる少し前から。終わりは、言い終わりに合わせて延ばす
    if (this.said < 0 && t >= Math.max(0.1, eyes - 0.12)) {
      this.said = t;
      this.talk = this.speak() || this.lips.length * 0.13;
      this.end = clamp(t + this.talk + 0.3, eyes + T.min, eyes + T.max) + T.out;
    }
    if (t >= this.end) {
      this.stop();
      return true;
    }
    const m = this.model!;
    AVATAR.body?.wear(m);
    const close = t < eyes,
      first = t <= dt + 1e-6 || (!close && t - dt < eyes),
      s = m.height / 1.75,
      k = close ? t / eyes : (t - eyes) / (this.end - eyes),
      out = clamp((t - (this.end - T.out)) / T.out, 0, 1);
    this.eyes = close;
    if (first && !close) this.flash = 1;
    this.flash = Math.max(0, this.flash - dt * 5, out ** 3);
    m.pose(`key:${POSE[this.held?.id ?? 'fists'] ?? 'cutFists'}`, t, first ? 999 : 20);
    if (this.held) this.held.pose(0, dt);
    // 目元の帯では、閉じた目を開く
    m.shut = close && k < 0.42;
    this.speech(m, dt);
    m.group.position.set(0, 0, 0);
    const view = CUT_VIEW[this.held?.id ?? 'fists'] ?? CUT_VIEW.fists;
    m.group.rotation.y = view.yaw;
    // 髪は、正面からの風で後ろへ流す。横の房が顔に掛からない
    AIR.copy(Springs.air);
    Springs.air.set(-0.05, 0.004, -0.09);
    m.update(first ? 1 : dt);
    Springs.air.copy(AIR);
    m.rim(this.el.b, 0.45);
    // 顔も武器も、同じ斜め前を向く。顔だけを、わずかにカメラへ戻す
    const b = m.bone;
    b.head.rotateY(view.face);
    b.head.rotateZ(0.05);
    m.group.updateMatrixWorld(true);
    const head = b.head.getWorldPosition(W),
      cam = this.cam,
      th = Math.tan((cam.fov * Math.PI) / 360),
      slide = ease(k * 5),
      drift = k,
      // 画面の縦に入れる高さ（m）と、頭の骨を置く高さ（0〜1、上が1）
      high = (close ? 0.62 - k * 0.05 : lerp3(1.2, 0.98, 0.88, slide, drift) * view.high * (1 - out * 0.45)) * s,
      line = close ? 0.55 : 0.7,
      eye = head.y + 0.06 * s,
      y = eye - (line - 0.5) * high,
      d = high / 2 / th;
    // 横は、立ち絵が左から滑り込んで、わずかに流れる
    const x = head.x - (close ? (0.5 - k) * 0.05 : (1 - slide) * -0.2 - view.x - drift * 0.03) * s;
    cam.aspect = aspect;
    cam.position.set(x, y - view.low * d, d);
    cam.lookAt(x, y, 0);
    cam.rotateZ(close ? 0.1 : view.roll * (1 - drift * 0.5));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.focus = d;
    if (this.cat?.group.visible) {
      const q = this.cat;
      q.group.visible = true;
      q.group.position.set(head.x + 0.26 * s, head.y - 0.58 * s, head.z - 0.05);
      q.group.rotation.y = -0.1;
      q.pose('sit', t * 0.8);
      q.update(first ? 1 : dt);
    }
    // 絵の光：左上の正面から顔を明るく、後ろの右上から属性の色で縁を照らす
    this.key.position.set(-1.6, head.y + 1.6, 3);
    this.back.position.set(2, head.y + 1.4, -2.4);
    const u = this.board.material.uniforms;
    W.set(head.x, eye, head.z).project(cam);
    u.uFace.value.set(W.x / 2 + 0.5, W.y / 2 + 0.5);
    u.uT.value = t;
    u.uAsp.value = aspect;
    u.uIn.value = k;
    const o = this.o;
    this.seeds.forEach(([sx, sy, z, v, a, q], i) => {
      o.position.set(x + sx * high * 0.7, y + (((sy + t * v * 0.7 + 1) % 2) - 1) * high * 0.6, -0.25 - z * 0.5);
      o.rotation.set(a + t * v * 3, a * 2 + t * v * 2, a);
      o.scale.setScalar(q);
      o.updateMatrix();
      this.bits.setMatrixAt(i, o.matrix);
    });
    this.bits.instanceMatrix.needsUpdate = true;
    return false;
  }
  /** 声の大きさで口の開きを、読みの並びで口の形を決める。音が出ないときは、読みだけで動かす */
  private speech(m: CharModel, dt: number) {
    const n = this.lips.length,
      go = this.said >= 0 ? (this.t - this.said) / Math.max(0.1, this.talk) : -1,
      v = this.voice(),
      k = v ? v.k : go,
      at = Math.floor(k * n),
      open = !n || k < 0 || k >= 1 ? 0 : v ? Math.min(1, v.open * 1.15) : 0.45 + 0.4 * Math.sin((k * n - at) * Math.PI),
      now = this.lips[at] ?? -1;
    for (let i = 0; i < 5; i++) this.mouth[i] = damp(this.mouth[i], i === now ? open : 0, 26, dt);
    m.speech = { vowels: this.mouth, stern: this.eyes ? 0.55 : 0.4 };
  }
}
const SIZE = new THREE.Vector2(),
  AIR = new THREE.Vector3();
/** 入ってくる間は a から b へ、その後は b から c へゆっくり */
const lerp3 = (a: number, b: number, c: number, k: number, j: number) =>
  (a + (b - a) * k) * (1 - j) + (c + (a - b) * (1 - k)) * j;
