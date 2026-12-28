import * as THREE from 'three';
import { rand } from '../core/math';
import { CELFX } from '../config/celfx';
import { ELEMENTS } from '../config/look';
import { Blaze } from './blaze';
import { FinishVFXRunner } from './finishvfx';
import { Petals } from './petals';
import { Realm } from './realm';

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

const MAX = 260,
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
  /** 光る演出と、必殺技の結界 */ readonly blaze = new Blaze();
  readonly realm = new Realm();
  readonly petals = new Petals();
  /** 技の締めの光。進み具合1つで、形・画角・暗転・止めを動かす */ readonly finish: FinishVFXRunner;
  /** 締めの光が決める、背景を沈める量（0〜1）と、画角を広げる角度（度） */ duck = 0;
  fov = 0;
  /** 白く飛ばす量と、画面が前へ跳ねる量（0〜1） */ flash = 0;
  /** 必殺技の映像から戻る所だけは、白く飛ばしきってつなぐ */ white = false;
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
    this.finish = new FinishVFXRunner(this);
    this.group.add(this.blaze.group, this.realm.group, this.finish.group, this.petals.mesh);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
      );
      m.visible = false;
      m.position.y = 0.06;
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
  hitStop(s: number) {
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
    if (this.shakeOn) this.shake = Math.min(0.7, Math.max(this.shake, v));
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
    for (let i = 0; i < n; i++)
      this.emit(
        x + rand(-0.4, 0.4),
        rand(0.2, h),
        z + rand(-0.4, 0.4),
        [rand(-4, 4), rand(2, 7), rand(-4, 4)],
        rand(0.5, 0.9),
        rand(0.1, 0.28),
        i % 4 ? color : 0x282c34,
      );
  }
  /** 走る足元の土ぼこり。a は流れる向き */
  dust(x: number, z: number, a: number) {
    for (let i = 0; i < 3; i++) {
      const q = a + rand(-0.6, 0.6),
        s = rand(0.6, 2);
      this.emit(
        x,
        0.08,
        z,
        [Math.sin(q) * s, rand(0.6, 1.6), Math.cos(q) * s],
        rand(0.25, 0.45),
        rand(0.05, 0.12),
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
    const b = this.rings.find((q) => q.t <= 0) ?? this.rings[0];
    b.t = b.max = t;
    b.r = r;
    b.m.position.set(x, 0.06, z);
    (b.m.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.9);
    b.m.visible = true;
  }
  beginFrame() {
    this.nShadow = this.nStar = 0;
  }
  shadow(x: number, z: number, r: number) {
    if (this.nShadow >= SHADOWS) return;
    this.o.position.set(x, 0.02, z);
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
  }
}
