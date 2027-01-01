import { FEEL } from '../config/tuning';
import * as THREE from 'three';
import { rand } from '../core/math';
import { GROUND } from './ground';
import { CELFX } from '../config/celfx';
import { ELEMENTS, GRIT, type Element } from '../config/look';
import { Air } from './air';
import { Blaze } from './blaze';
import { FinishVFXRunner } from './finishvfx';
import { Board } from './board';
import { Dragon } from './dragon';
import { BLACK, Fire } from './fire';
import { Sorcery } from './sorcery';
import { Ice } from './ice';
import { Ward } from './ward';
import { Guardian } from './guardian';
import { Spirit } from './spirit';
import { Petals } from './petals';
import { Realm } from './realm';
import { Relief } from './relief';

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  s: number;
  flat: boolean;
  g: number;
  spin: number;
}

/** 氷の粒の色 */
export const SNOW = { a: 0xffffff, b: 0xe2f2fb };
const MAX = 200,
  SHADOWS = 14,
  STARS = 18;

/** 目が回った相手の頭を巡る星。面と縁の2色 */
function starGeometry() {
  const s = new THREE.Shape(
      Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2,
          r = i % 2 ? 0.045 : 0.1;
        return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
      }),
    ),
    g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015),
    c = new Float32Array(g.attributes.position.count * 3),
    n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) c.set(Math.abs(n.getZ(i)) > 0.5 ? [1, 0.8, 0.16] : [0.62, 0.36, 0.04], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** 粒子・丸影・火花・画面揺れ・時間停止。全て使い回しで確保し直さない */
export class Effects {
  readonly group = new THREE.Group();
  private parts: P[] = [];
  private pm: THREE.InstancedMesh;
  private pc: THREE.InstancedBufferAttribute;
  private cursor = 0;
  private o = new THREE.Object3D();
  private c = new THREE.Color();
  private shadows: THREE.InstancedMesh;
  private stars: THREE.InstancedMesh;
  private nShadow = 0;
  private nStar = 0;
  /** 光る演出と、奥義の結界 */ readonly blaze = new Blaze();
  readonly realm = new Realm();
  readonly petals = new Petals();
  readonly spirit = new Spirit();
  /** 一緒に殴る、守り神の霊 */ readonly guard = new Guardian();
  readonly ice = new Ice();
  /** 防御の障壁 */ readonly ward = new Ward();
  readonly fire = new Fire();
  readonly magic = new Sorcery();
  /** 空気のゆがみ */ readonly air = new Air();
  /** 粗い絵にまとめて描く、ぼやけた光 */ readonly glow: THREE.Object3D[] = [...this.fire.soft, ...this.blaze.soft];
  readonly board = new Board();
  /** 判・大時計・言葉の輪 */ readonly relief = new Relief();
  /** 床から昇る龍 */ private wyrm = new Dragon();
  private wyrmT = -1;
  private wyrmSec = 1;
  /** 光だけを残して、周りを真っ黒にする幕 */ private veil = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uK: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform float uK; void main(){ gl_FragColor = vec4(.004, .006, .014, uK); }',
    }),
  );
  /** もやの濃さ（0〜1）と、残り秒数 */ haze = 0;
  private hazeT = 0;
  private hazeK = 0.85;
  shroud(sec: number, k = 0.85) {
    this.hazeK = k;
    this.hazeT = sec;
  }
  private darkT = 0;
  private paws: { m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; t: number; r: number; roll: number }[] = [];
  private pawI = 0;
  /** 画面を向いた、肉球の形の当たり。r は半径（m）、roll は傾き */
  /** 回復の魔法。足元に陣が開き、光の粒と十字の輝きが、体を巻いて昇る */
  mend(x: number, z: number, h: number, k = 1) {
    const B = this.blaze,
      el = { kind: 'light' as const, a: 0x3fe28a, b: 0xeafff0 };
    B.circle(x, 0.02, z, 1.15, el, 1.5, 1.1);
    B.wheel({ x, y: h * 0.5, z }, 0.72, 0, 0, el, 1.1, 2.2, [0.7, 1.15]);
    B.pillar(x, z, 0.5, h * 1.3, el, 0.5);
    B.light(x, z, 3.4, el.a, 1.3);
    this.ring(x, z, 2.1, el.a, 0.6);
    for (let i = 0; i < 64 * k; i++) {
      // 2本のらせんで昇る
      const q = Math.random(),
        a = q * 9 + (i % 2) * Math.PI,
        r = 0.55 + rand(-0.08, 0.08),
        s = 1.3;
      B.puff(
        x + Math.cos(a) * r,
        q * h * 0.85,
        z + Math.sin(a) * r,
        [-Math.sin(a) * s, rand(0.7, 1.7), Math.cos(a) * s],
        rand(0.5, 1.15),
        rand(0.025, 0.065),
        i % 3 ? el.a : el.b,
        3,
        0,
        0,
        0,
        1.1,
      );
    }
  }
  paw(x: number, y: number, z: number, r: number, roll: number) {
    if (!this.paws.length)
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(2, 2),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { uK: { value: 0 }, uS: { value: new THREE.Vector3() } },
            vertexShader:
              'uniform vec3 uS; varying vec2 v; void main(){ v = position.xy; float c = cos(uS.z), s = sin(uS.z); vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += mat2(c, s, -s, c) * v * uS.x; m.z += .5; gl_Position = projectionMatrix * m; }',
            fragmentShader:
              `uniform float uK; varying vec2 v; float pad(vec2 c, vec2 r){ vec2 q = (v - c) / r; return 1. - length(q); }
void main(){ float d = max(pad(vec2(0., -.26), vec2(.5, .4)), max(max(pad(vec2(-.58, .16), vec2(.2, .27)), pad(vec2(.58, .16), vec2(.2, .27))), max(pad(vec2(-.22, .5), vec2(.2, .29)), pad(vec2(.22, .5), vec2(.2, .29)))));
  float a = smoothstep(-.02, .05, d), rim = 1. - smoothstep(.05, .22, d); vec3 c = mix(vec3(1., .30, .48), vec3(1., .92, .95), rim); gl_FragColor = vec4(c * 1.25, a * (1. - smoothstep(.55, 1., uK))); #include <colorspace_fragment>
}`.replace(' #include', '\n#include'),
          }),
        );
        m.renderOrder = 6;
        m.frustumCulled = false;
        m.visible = false;
        this.group.add(m);
        this.paws.push({ m, t: 9, r: 1, roll: 0 });
      }
    const q = this.paws[this.pawI++ % this.paws.length];
    q.m.position.set(x, y, z);
    q.m.visible = true;
    Object.assign(q, { t: 0, r, roll });
  }
  private pawStep(dt: number) {
    for (const q of this.paws) {
      if (!q.m.visible) continue;
      q.t += dt;
      const k = q.t / 0.34,
        u = q.m.material.uniforms;
      u.uK.value = k;
      // 押し当てて、弾むように広がる
      u.uS.value.set(q.r * (k < 0.25 ? 0.5 + k * 2.6 : 1.15 - (k - 0.25) * 0.2), 0, q.roll);
      if (k >= 1) q.m.visible = false;
    }
  }
  /** sec 秒だけ暗転する。技の光は見え続ける。0 で、すぐに明ける */
  blackout(sec: number) {
    this.darkT = sec;
  }
  /** 床から龍を昇らせる */
  ascend(x: number, z: number, size: number, high: number, sec: number) {
    this.wyrm.ascend({ x, y: 0, z }, size, high);
    this.wyrmFar = this.wyrmUp = false;
    this.wyrmT = 0;
    this.wyrmSec = sec;
  }
  /** 手元から黒い龍を放つ。空を大きく巡り、sec 秒後に、相手へ真上から突っ込む */
  prowl(hand: THREE.Vector3Like, foe: THREE.Vector3Like, size: number, sec: number) {
    this.wyrm.prowl(hand, foe, size);
    this.wyrmFar = true;
    this.wyrmUp = false;
    this.wyrmT = 0;
    this.wyrmSec = sec;
  }
  private wyrmFar = false;
  /** 主人公の体を巻いて昇り、頭上で相手をにらむ。dir は相手の向き */
  rear(hand: THREE.Vector3Like, at: { x: number; z: number }, dir: number, size: number, sec: number) {
    this.wyrm.rear(hand, at, dir, size);
    this.wyrmFar = false;
    this.wyrmUp = true;
    this.wyrmT = 0;
    this.wyrmSec = sec;
  }
  private wyrmUp = false;
  /** 立ち上がった龍の頭の場所。立ち上がっていなければ false */
  crown(o: THREE.Vector3): boolean {
    if (this.wyrmUp) o.copy(this.wyrm.body(0));
    return this.wyrmUp;
  }
  private neck = new THREE.Vector3();
  /** 龍の目の場所 */
  mount(eye: THREE.Vector3) {
    eye.copy(this.wyrm.body(0));
    this.neck.copy(this.wyrm.body(0.16)).sub(eye).normalize();
    // 鼻先より少し前。龍の目に映る景色だけを見せる
    eye.addScaledVector(this.neck, -2.4);
    eye.y += 0.7;
  }
  /** 技の締めの光。進み具合1つで、形・画角・暗転・止めを動かす */ readonly finish: FinishVFXRunner;
  /** 締めの光が決める、背景を沈める量（0〜1）と、画角を広げる角度（度） */ duck = 0;
  fov = 0;
  /** 白く飛ばす量と、画面が前へ跳ねる量（0〜1） */ flash = 0;
  /** 奥義の映像から戻る所だけは、白く飛ばしきってつなぐ */ white = false;
  kick = 0;
  /** 術や大技を放った瞬間：画角が外へ広がる勢いと、明暗を強める量（0〜1） */ out = 0;
  drama = 0;
  /** 解放の瞬間からの残り秒数。明暗の反転と集中線に使う */ peak = 0;
  /** 明暗の反転と、集中線を出し続ける残り秒数 */ private neg = 0;
  private rush = 0;
  invert(sec: number) {
    this.neg = Math.max(this.neg, sec);
  }
  focus(sec: number) {
    this.rush = Math.max(this.rush, sec);
  }
  /** 明暗が反転しているか */
  get inverted() {
    return this.neg > 0 || this.peak > CELFX.peak.lines;
  }
  /** 集中線の濃さ（0〜1） */
  get lines() {
    return Math.min(1, Math.max(this.peak / CELFX.peak.lines, this.rush * 6));
  }
  /** その光の出どころ */ readonly source = { x: 0, y: 1.3, z: 0 };
  private rings: { m: THREE.Mesh; t: number; max: number; r: number }[] = [];
  /** 空気のゆがみが広がる輪。t は進み具合（0〜1） */ readonly wave = { x: 0, y: 0, z: 0, t: 1 };
  shock(x: number, y: number, z: number) {
    Object.assign(this.wave, { x, y, z, t: 0 });
  }
  shake = 0;
  shakeOn = true;
  stop = 0;
  /** 止め絵の間に数える、画面のコマ */ beat = 0;
  private slowT = 0;
  private slowS = 1;
  /** 白黒の決めコマ */
  impact = 0;

  constructor() {
    this.pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX);
    this.pc = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
    this.pm.instanceColor = this.pc;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) {
      this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 0, flat: false, g: 0, spin: 0 });
      this.pm.setMatrixAt(i, zero);
    }
    this.shadows = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false }),
      SHADOWS,
    );
    this.stars = new THREE.InstancedMesh(starGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), STARS);
    for (const m of [this.pm, this.shadows, this.stars]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.blaze.fire = this.fire;
    this.blaze.soul = this.magic;
    this.blaze.air = this.air;
    this.finish = new FinishVFXRunner(this);
    this.group.add(
      this.blaze.group,
      this.realm.group,
      this.finish.group,
      this.petals.mesh,
      this.fire.group,
      this.magic.group,
      this.spirit.mesh,
      this.guard.group,
      this.ice.group,
      this.ward.mesh,
      this.board.mesh,
      this.relief.group,
      this.wyrm.group,
      this.veil,
    );
    this.veil.frustumCulled = this.veil.visible = false;
    this.veil.renderOrder = 3.5;
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
      );
      m.visible = false;
      m.position.y = GROUND.ring;
      this.group.add(m);
      this.rings.push({ m, t: 0, max: 0.4, r: 3 });
    }
  }

  /** 実時間から、ヒットストップとスローを差し引いたゲーム内の経過を返す */
  tickTime(real: number): number {
    if (this.stop > 0) this.beat++;
    this.shake = Math.max(0, this.shake - real * 1.6 - this.shake * real * 5);
    this.impact = Math.max(0, this.impact - real);
    const s = Math.min(this.stop, real);
    this.stop -= s;
    real -= s;
    const w = Math.min(this.slowT, real);
    this.slowT -= w;
    return w * this.slowS + (real - w);
  }
  /** 画面を前へ跳ねさせる */
  punch(v: number) {
    if (this.shakeOn) this.kick = Math.max(this.kick, v);
  }
  /** 溜めた力を一気に放つ */
  release(x: number, y: number, z: number, kick: number, drama: number) {
    Object.assign(this.source, { x, y, z });
    this.drama = Math.max(this.drama, this.shakeOn ? drama : drama * 0.4);
    if (this.shakeOn) this.out = Math.max(this.out, kick);
    if (drama > 0.5) this.peak = CELFX.peak.negative + CELFX.peak.lines;
  }
  /** 当たりの重みを、一瞬の止めで見せる。連打の1発ごとの1〜2コマの止めは、重みではなくコマ落ちに見えるので止めない */
  hitStop(s: number) {
    if (s < FEEL.stopMin) return;
    this.stop = Math.max(this.stop, s);
  }
  slow(scale: number, sec: number) {
    this.slowS = scale;
    this.slowT = sec;
  }
  get slowing() {
    return this.slowT > 0;
  }
  addShake(v: number) {
    if (this.shakeOn) this.shake = Math.min(CELFX.dose.shake, Math.max(this.shake, v));
  }

  private emit(
    x: number,
    y: number,
    z: number,
    v: [number, number, number],
    life: number,
    s: number,
    color: number,
    flat = false,
    g = 14,
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    Object.assign(this.parts[i], {
      x,
      y,
      z,
      vx: v[0],
      vy: v[1],
      vz: v[2],
      life,
      max: life,
      s,
      flat,
      g,
      spin: rand(0, 6),
    });
    this.c.set(color).toArray(this.pc.array, i * 3);
    this.pc.needsUpdate = true;
  }
  spark(x: number, y: number, z: number, n = 8, color = 0xffd030) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28),
        s = rand(3, 8);
      this.emit(
        x,
        y,
        z,
        [Math.cos(a) * s, rand(1, 6), Math.sin(a) * s],
        rand(0.2, 0.4),
        rand(0.06, 0.13),
        i % 3 ? color : 0xffffff,
      );
    }
  }
  debris(x: number, z: number, h: number, n: number, color: number) {
    n = Math.ceil(n * CELFX.dose.rock);
    for (let i = 0; i < n; i++)
      this.emit(
        x + rand(-0.4, 0.4),
        rand(0.2, h),
        z + rand(-0.4, 0.4),
        [rand(-4, 4), rand(2, 7), rand(-4, 4)],
        rand(0.5, 0.9),
        rand(0.05, 0.17),
        i % 4 ? color : 0x282c34,
      );
  }
  /** 銃口から吹く火と、後に残る煙。dir は撃つ向き */
  muzzle(x: number, y: number, z: number, dir: number, k = 1) {
    const s = Math.sin(dir),
      c = Math.cos(dir);
    for (let i = 0; i < 5 * k; i++) {
      const v = rand(2, 6) * k;
      this.fire.lick({
        x,
        y,
        z,
        v: [s * v + rand(-0.6, 0.6), rand(-0.3, 0.7), c * v + rand(-0.6, 0.6)],
        life: rand(0.07, 0.16),
        size: rand(0.09, 0.15) * k,
        rise: 1,
      });
    }
    for (let i = 0; i < 3; i++)
      this.fire.smoke({
        x,
        y,
        z,
        v: [s * rand(0.6, 2), rand(0.2, 0.6), c * rand(0.6, 2)],
        life: rand(0.7, 1.2),
        size: rand(0.1, 0.18) * k,
        rise: 0.7,
        tint: 0xb4b2ae,
      });
    this.air.shock(x, y, z, 0.7 * k, 0.2, 1);
  }
  /** 銃から飛び出す薬莢 */
  shell(x: number, y: number, z: number) {
    this.emit(x, y, z, [rand(-1.6, 1.6), rand(1.6, 3), rand(-1.6, 1.6)], rand(0.5, 0.8), rand(0.028, 0.045), 0xd8b050);
  }
  /** 本物寄りの爆発。火の玉がふくらみ、黒い煙に変わりながら昇る。s は大きさ */
  fireball(x: number, y: number, z: number, s = 1) {
    const F = this.fire;
    F.burst(x, y, z, Math.round(16 * s), 3.4 * s, 2.8 * s, 0.42 * s);
    for (let i = 0; i < 10 * s; i++) {
      const a = rand(0, 6.283),
        r = rand(0, 0.5) * s;
      F.lick({
        x: x + Math.cos(a) * r,
        y: y + rand(-0.2, 0.5) * s,
        z: z + Math.sin(a) * r,
        v: [Math.cos(a) * 1.6 * s, rand(0.8, 3.4) * s, Math.sin(a) * 1.6 * s],
        life: rand(0.4, 0.85),
        size: rand(0.42, 0.7) * s,
        rise: 3,
      });
      F.smoke({
        x: x + Math.cos(a) * r,
        y: y + rand(0, 0.8) * s,
        z: z + Math.sin(a) * r,
        v: [Math.cos(a) * 2.2 * s, rand(1, 3) * s, Math.sin(a) * 2.2 * s],
        life: rand(1, 1.8),
        size: rand(0.5, 0.85) * s,
        rise: 1.6,
      });
    }
  }
  /** 冷気。白く重いもやが、低く這って広がる */
  chill(x: number, y: number, z: number, n: number, out: number, size = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        v = out * rand(0.4, 1.1);
      this.fire.smoke({
        x: x + Math.cos(a) * 0.3,
        y: Math.max(0.12, y + rand(-0.3, 0.3)),
        z: z + Math.sin(a) * 0.3,
        v: [Math.cos(a) * v, rand(-0.2, 0.5), Math.sin(a) * v],
        life: rand(0.8, 1.7),
        size: size * rand(0.7, 1.3),
        rise: -0.15,
        tint: i % 3 ? 0xb4cfe0 : 0x94b8d0,
      });
    }
  }
  /** 細かい氷の粒が弾ける */
  powder(x: number, y: number, z: number, n: number, v: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.4, 1.3),
        s = v * rand(0.3, 1.1);
      this.blaze.puff(
        x,
        y,
        z,
        [Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s],
        rand(0.5, 1.1),
        rand(0.018, 0.05),
        i % 4 ? 0xffffff : 0xcfeaf8,
        1.5,
        0,
        0,
        2.4,
        2.6,
      );
    }
  }
  /** 渦を巻いて走る風。白い筋と、巻き上げた土ぼこり */
  gale(x: number, y: number, z: number, n: number, r: number) {
    for (let i = 0; i < Math.ceil(n * 0.6); i++) {
      const a = rand(0, 6.283),
        q = r * rand(0.3, 1),
        s = 5 + r * 4;
      this.fire.smoke({
        x: x + Math.cos(a) * q,
        y: Math.max(0.12, y + rand(-0.7, 0.7)),
        z: z + Math.sin(a) * q,
        v: [-Math.sin(a) * s + Math.cos(a) * 2, rand(0.4, 2.6), Math.cos(a) * s + Math.sin(a) * 2],
        life: rand(0.4, 0.8),
        size: rand(0.4, 0.8) * Math.min(1.6, r),
        rise: 1.5,
        tint: i % 3 ? GRIT.b : 0xffffff,
      });
    }
    this.blaze.grit(x, y, z, Math.ceil(n * 0.8), 3 + r * 2);
  }
  /** 風に巻き込まれて舞う、切れ端と木の葉 */
  scraps(x: number, y: number, z: number, n: number, v = 4) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28),
        s = rand(0.4, 1) * v;
      this.emit(
        x + Math.cos(a) * 0.2,
        Math.max(0.1, y + rand(-0.4, 0.4)),
        z + Math.sin(a) * 0.2,
        [Math.cos(a) * s, rand(0.5, 1) * v, Math.sin(a) * s],
        rand(0.7, 1.4),
        rand(0.035, 0.1),
        [0x59703a, 0x7d8a4a, 0xcfc8b8, 0x8c7a5a, 0xe6e2d8][i % 5],
        true,
        5,
      );
    }
  }
  /**
   * 風の刃で切る。見えない刃が dir へ走り、通った床が裂け、遅れて土ぼこりと切れ端が吹き出す。
   * roll は刃の傾き（0 で水平、1.57 で縦）、s は大きさ
   */
  sever(x: number, y: number, z: number, dir: number, roll: number, s = 1, speed = 13) {
    const sx = Math.sin(dir),
      sz = Math.cos(dir),
      sec = 0.34,
      r = 1.15 * s,
      p = { x: x - sx * speed * 0.09, y, z: z - sz * speed * 0.09 };
    this.air.blade(p, dir, roll, r, 1.25, speed, sec, 1.25);
    this.magic.slash(p, { x: sx, y: 0, z: sz }, roll, r, speed, sec, { a: 0xd9dcda, b: 0xffffff }, 0.5, 1);
    // 縦に近い刃ほど、床を長く裂く。床に届かない高さの刃は、何も残さない
    const deep = Math.abs(Math.sin(roll));
    if (deep > 0.3 && y - r < 0.6) {
      const len = (1.6 + deep * 2.2) * s;
      this.blaze.gash(x + sx * 0.5, z + sz * 0.5, dir + rand(-0.08, 0.08), len, 0.34 * s);
      for (let i = 0; i < 7; i++) {
        const q = (i / 6 - 0.4) * len,
          gx = x + sx * q,
          gz = z + sz * q;
        this.fire.smoke({
          x: gx,
          y: 0.12,
          z: gz,
          v: [sx * 1.5 + rand(-0.7, 0.7), rand(0.8, 2.6), sz * 1.5 + rand(-0.7, 0.7)],
          life: rand(0.5, 1),
          size: rand(0.12, 0.26) * s,
          rise: 0.3,
          tint: GRIT.a,
        });
        this.blaze.grit(gx, 0.1, gz, 2, 4);
      }
    }
    this.scraps(x, y, z, Math.round(3 * s), 3.4);
  }
  /** 属性に合わせた爆発。s は大きさ */
  blast(x: number, y: number, z: number, s: number, el: Element) {
    const B = this.blaze,
      M = this.magic;
    if (el.kind === 'fire') this.fireball(x, y, z, s);
    else if (el.kind === 'water') {
      this.chill(x, y, z, Math.round(22 * s), 3.6 * s, 0.7 * s);
      this.powder(x, y, z, Math.round(46 * s), 9 * s);
      M.storm({ x, y: 0, z }, 2.6 * s, 3.2 * s, 1.5, SNOW, { spin: 5, rise: 1.4, size: 0.034, long: 1.2 });
      this.debris(x, z, 0.8, Math.round(12 * s), 0xe2f1f8);
    } else if (el.kind === 'wind') {
      this.gale(x, y, z, Math.round(18 * s), 1.5 * s);
      this.air.shock(x, y, z, 2.6 * s, 0.5, 1.2);
      M.storm({ x, y: 0, z }, 2.2 * s, 3.4 * s, 0.9, GRIT, { spin: 11, rise: 3, size: 0.013, long: 1.4, solid: 0.5 });
      for (let i = 0; i < 5; i++) this.sever(x, y, z, i * 1.257 + rand(0, 0.6), rand(-1.5, 1.5), 1.1 * s, 15);
      this.scraps(x, y, z, Math.round(14 * s), 6);
    } else if (el.kind === 'bolt') {
      M.crackle({ x, y, z }, Math.round(9 * s), 2.4 * s, el, 0.3);
      B.sparks(x, y, z, Math.round(26 * s), el, 13);
      this.fire.burst(x, y, z, Math.round(6 * s), 2.4 * s, 1.8 * s, 0.2 * s);
      for (let i = 0; i < 5 * s; i++)
        this.fire.smoke({
          x,
          y,
          z,
          v: [rand(-2, 2) * s, rand(0.5, 2) * s, rand(-2, 2) * s],
          life: rand(0.7, 1.2),
          size: rand(0.3, 0.55) * s,
          rise: 1,
          tint: 0x55524c,
        });
    } else {
      B.sparks(x, y, z, Math.round(30 * s), el, 12);
      B.smoke(x, y, z, Math.round(12 * s), el, 1.4 * s, 1.1 * s, 1.2);
    }
  }
  /** 当たった所に散る、属性の手応え。k は強さ */
  touch(x: number, y: number, z: number, el: Element, k = 1) {
    if (el.kind === 'fire') this.fire.burst(x, y, z, Math.round(5 * k), 1.8 * k, 1.4 * k, 0.17 * k);
    else if (el.kind === 'water') {
      this.chill(x, y, z, Math.round(3 * k), 1.6, 0.3 * k);
      this.powder(x, y, z, Math.round(11 * k), 5);
    } else if (el.kind === 'wind') {
      // 切れた所から、土ぼこりと布の切れ端が散る
      this.blaze.grit(x, y, z, Math.round(9 * k), 6);
      this.scraps(x, y, z, Math.round(3 * k), 3.6);
      this.air.shock(x, y, z, 0.8 * k, 0.22, 0.8);
    } else if (el.kind === 'bolt') this.magic.crackle({ x, y, z }, Math.round(2 + 2 * k), 0.8 * k, el, 0.16);
  }
  /** 空を巡る龍の体から、黒い炎がはがれ続ける */
  private trail() {
    // 龍の姿を隠さないよう、尾の方だけに薄く引く
    for (let i = 0; i < 3; i++) {
      const p = this.wyrm.body(rand(0.72, 1));
      this.fire.lick({
        x: p.x + rand(-0.4, 0.4),
        y: p.y + rand(-0.3, 0.5),
        z: p.z + rand(-0.4, 0.4),
        v: [rand(-1, 1), rand(0.2, 1.6), rand(-1, 1)],
        life: rand(0.35, 0.7),
        size: rand(0.3, 0.6),
        rise: 2,
        tint: BLACK,
      });
    }
  }
  /** 黒い火球の爆発。黒い炎がふくらみ、紫の縁を残して消える。s は大きさ */
  blackfire(x: number, y: number, z: number, s = 1) {
    const F = this.fire;
    for (let i = 0; i < 34 * s; i++) {
      const a = rand(0, 6.283),
        e = rand(-0.2, 1.2),
        v = rand(1.2, 4.6) * s;
      F.lick({
        x: x + Math.cos(a) * 0.3 * s,
        y: y + rand(-0.3, 0.4) * s,
        z: z + Math.sin(a) * 0.3 * s,
        v: [Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v],
        life: rand(0.45, 1.05),
        size: rand(0.36, 0.72) * s,
        rise: 3,
        tint: BLACK,
      });
      F.spark({
        x,
        y,
        z,
        v: [Math.cos(a) * v * 2.2, Math.sin(e) * v * 2, Math.sin(a) * v * 2.2],
        life: rand(0.6, 1.3),
        size: rand(0.02, 0.045),
        rise: 0.6,
        tint: BLACK,
      });
    }
    for (let i = 0; i < 9 * s; i++) {
      const a = rand(0, 6.283);
      F.smoke({
        x: x + Math.cos(a) * 0.5 * s,
        y: y + rand(0, 0.6),
        z: z + Math.sin(a) * 0.5 * s,
        v: [Math.cos(a) * 2 * s, rand(0.8, 2.4), Math.sin(a) * 2 * s],
        life: rand(1, 1.8),
        size: rand(0.5, 0.9) * s,
        rise: 1.2,
        tint: 0x1a1024,
      });
    }
  }
  /** 走る足元の土ぼこり。a は流れる向き */
  dust(x: number, z: number, a: number) {
    for (let i = 0; i < 2; i++) {
      const q = a + rand(-0.6, 0.6),
        s = rand(0.8, 2.2);
      this.fire.smoke({
        x,
        y: 0.1,
        z,
        v: [Math.sin(q) * s, rand(0.3, 0.9), Math.cos(q) * s],
        life: rand(0.45, 0.8),
        size: rand(0.12, 0.22),
        rise: 0.5,
        tint: 0xb8ab98,
      });
    }
    for (let i = 0; i < 2; i++) {
      const q = a + rand(-0.6, 0.6),
        s = rand(0.6, 2);
      this.emit(
        x,
        0.08,
        z,
        [Math.sin(q) * s, rand(0.6, 1.6), Math.cos(q) * s],
        rand(0.25, 0.45),
        rand(0.02, 0.045),
        0xd8d0c4,
        false,
        3,
      );
    }
  }
  papers(x: number, y: number, z: number, n: number, color = 0xffffff, power = 5) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28),
        s = rand(1, power);
      this.emit(
        x,
        y,
        z,
        [Math.cos(a) * s, rand(1, power), Math.sin(a) * s],
        rand(0.8, 1.6),
        rand(0.2, 0.32),
        color,
        true,
        4,
      );
    }
  }
  confetti(x: number, z: number) {
    this.emit(
      x + rand(-5, 5),
      rand(7, 10),
      z + rand(-6, 6),
      [rand(-1, 1), rand(-1, 0), rand(-1, 1)],
      rand(2, 3.2),
      rand(0.2, 0.36),
      [0xffffff, 0xfff2c0, 0xffb0b0, 0xc0e8ff][Math.floor(rand(0, 4))],
      true,
      0.9,
    );
  }
  burst(x: number, y: number, z: number, s = 1.6) {
    this.blaze.flare(x, y, z, s * 1.3, ELEMENTS.fists);
    this.blaze.sparks(x, y, z, 14, ELEMENTS.fists, 9);
  }
  ring(x: number, z: number, r: number, color = 0xffffff, t = 0.4) {
    // 色を伝えたい輪（回復など）だけ線で描く。足元の衝撃は、床を走る空気と土ぼこりで見せる
    this.c.set(color);
    if (Math.min(this.c.r, this.c.g, this.c.b) > 0.3) {
      this.air.ring(x, 0.12, z, 0, r, t * 1.2, 1, true);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283 + rand(-0.2, 0.2);
        this.fire.smoke({
          x: x + Math.cos(a) * 0.3,
          y: 0.1,
          z: z + Math.sin(a) * 0.3,
          v: [Math.cos(a) * r * 2.6, rand(0.1, 0.5), Math.sin(a) * r * 2.6],
          life: rand(0.35, 0.6),
          size: rand(0.1, 0.2),
          rise: 0.3,
          tint: GRIT.a,
        });
      }
      return;
    }
    const b = this.rings.find((q) => q.t <= 0) ?? this.rings[0];
    b.t = b.max = t;
    b.r = r;
    b.m.position.set(x, GROUND.ring, z);
    (b.m.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.9);
    b.m.visible = true;
  }
  beginFrame() {
    this.nShadow = this.nStar = 0;
  }
  shadow(x: number, z: number, r: number) {
    if (this.nShadow >= SHADOWS) return;
    this.o.position.set(x, 0.052, z);
    this.o.rotation.set(0, 0, 0);
    this.o.scale.set(r * 2.6, 1, r * 2.2);
    this.o.updateMatrix();
    this.shadows.setMatrixAt(this.nShadow++, this.o.matrix);
  }
  /** 目を回す星 */
  dizzy(x: number, y: number, z: number, t: number, r = 0.4) {
    for (let i = 0; i < 3 && this.nStar < STARS; i++) {
      const a = t * 6 + i * 2.09;
      this.o.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      this.o.rotation.set(0, t * 4 + i, 0);
      this.o.scale.setScalar(0.6 + r * 0.6);
      this.o.updateMatrix();
      this.stars.setMatrixAt(this.nStar++, this.o.matrix);
    }
  }

  update(dt: number) {
    this.blaze.update(dt);
    const o = this.o;
    for (let i = 0; i < MAX; i++) {
      const p = this.parts[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy -= p.g * dt;
      if (p.flat) {
        p.vx *= 1 - 1.4 * dt;
        p.vz *= 1 - 1.4 * dt;
        p.vy = Math.max(p.vy, -2.2);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.03) {
        p.y = 0.03;
        p.vy *= -0.35;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      const k = p.life <= 0 ? 0 : Math.min(1, (p.life / p.max) * 2.5) * p.s;
      o.position.set(p.x, p.y, p.z);
      if (p.flat) {
        o.rotation.set(Math.sin(p.spin + p.life * 5), p.spin, Math.cos(p.spin + p.life * 4));
        o.scale.set(k, 0.012, k * 1.35);
      } else {
        o.rotation.set(p.spin + p.life * 9, p.spin, 0);
        o.scale.setScalar(k);
      }
      o.updateMatrix();
      this.pm.setMatrixAt(i, o.matrix);
    }
    this.pm.instanceMatrix.needsUpdate = true;
    this.shadows.count = this.nShadow;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.stars.count = this.nStar;
    this.stars.instanceMatrix.needsUpdate = true;
  }
  /** ヒットストップ中も動かす分。game は体と同じ時計の経過 */
  updateReal(dt: number, game = dt) {
    this.blaze.updateReal(dt, game);
    this.petals.update(game);
    this.fire.update(game);
    this.magic.update(game);
    this.air.update(game);
    this.spirit.update(game);
    this.guard.update(game);
    this.ice.update(game);
    this.ward.update(game);
    this.board.update(dt);
    this.relief.update(dt);
    this.pawStep(game);
    this.darkT = Math.max(0, this.darkT - game);
    this.hazeT = Math.max(0, this.hazeT - game);
    this.haze += ((this.hazeT > 0 ? this.hazeK : 0) - this.haze) * (1 - Math.exp(-2.5 * game));
    const v = this.veil.material.uniforms.uK;
    v.value = this.darkT > 0 ? Math.min(1, v.value + dt * 14) : Math.max(0, v.value - dt * 9);
    this.veil.visible = v.value > 0;
    this.fire.dim(this.veil.visible);
    this.magic.dim(this.veil.visible);
    if (this.wyrmT >= 0) {
      this.wyrmT += game;
      const k = this.wyrmT / this.wyrmSec;
      // 空を巡る間は一定の速さで、最後は落ちるほど速く
      if (this.wyrmFar) this.wyrm.draw(k < 0.8 ? k * 0.98 : 0.784 + 0.216 * ((k - 0.8) / 0.2) ** 1.5, 0, this.wyrmT);
      else if (this.wyrmUp) this.wyrm.draw(1 - (1 - Math.min(1, this.wyrmT / 0.55)) ** 2, 0, this.wyrmT);
      else this.wyrm.draw(Math.min(1.7, k * 1.7), 0, this.wyrmT);
      if (this.wyrmFar && game > 0) this.trail();
      if (k > 1) {
        this.wyrm.hide();
        this.wyrmT = -1;
      }
    }
    this.realm.update(dt);
    this.wave.t = Math.min(1, this.wave.t + dt * 2.6);
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (!this.flash) this.white = false;
    this.kick *= Math.exp(-7 * dt);
    this.out *= Math.exp(-5 * dt);
    this.drama *= Math.exp(-6 * dt);
    this.peak = Math.max(0, this.peak - dt);
    this.neg = Math.max(0, this.neg - dt);
    this.rush = Math.max(0, this.rush - dt);
    for (const r of this.rings)
      if (r.t > 0) {
        r.t -= dt;
        const k = 1 - Math.max(0, r.t) / r.max;
        r.m.scale.setScalar(0.3 + r.r * (1 - (1 - k) ** 2));
        (r.m.material as THREE.MeshBasicMaterial).opacity = k < 0.45 ? 0.9 : k < 0.75 ? 0.5 : 0.2;
        if (r.t <= 0) r.m.visible = false;
      }
  }
  clear() {
    for (const p of this.parts) if (p.life > 0) p.life = 0.0001;
    this.stop =
      this.slowT =
      this.shake =
      this.impact =
      this.flash =
      this.kick =
      this.out =
      this.drama =
      this.peak =
      this.neg =
      this.rush =
        0;
    this.finish.clear();
    this.blaze.clear();
    this.realm.close();
    this.petals.clear();
    this.fire.clear();
    this.magic.clear();
    this.air.clear();
    this.spirit.hide();
    this.guard.hide();
    this.ice.hide();
    this.ward.hide();
    this.board.hide();
    this.relief.clear();
    this.wyrm.hide();
    this.wyrmUp = false;
    this.wyrmT = -1;
    this.darkT = this.hazeT = this.haze = 0;
    this.veil.visible = false;
  }
}
