import * as THREE from 'three';
import { rand } from '../core/math';
import { ELEMENTS } from '../config/look';
import { Blaze } from './blaze';
import { Realm } from './realm';
import { makeCanvas } from './textures';
import type { Shape } from '../combat/shapes';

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
  STARS = 18,
  MARKS = 26;

/** 予告範囲を描くシェーダー。1枚の四角形で円・直線・扇を描き分ける */
function markMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uKind: { value: 0 },
      uP: { value: 0 },
      uSize: { value: new THREE.Vector2(1, 1) },
      uHalf: { value: 1 },
      uColor: { value: new THREE.Color(0xff1808) },
      uT: { value: 0 },
    },
    vertexShader:
      'varying vec2 vP; uniform vec2 uSize; void main(){ vP = position.xz * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x*uSize.x, 0.0, position.z*uSize.y, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uKind,uP,uHalf,uT; uniform vec2 uSize; uniform vec3 uColor;
      void main(){
        float edge, prog; float w = 0.09;
        if (uKind < 0.5) { float d = length(vP); edge = uSize.x*0.5 - d; prog = d/(uSize.x*0.5); }
        else if (uKind < 1.5) { edge = min(uSize.x*0.5-abs(vP.x), uSize.y*0.5-abs(vP.y)); prog = vP.y/uSize.y+0.5; }
        else { float d = length(vP); float a = abs(atan(vP.x, vP.y)); edge = min(uSize.x*0.5-d, (uHalf-a)*d); prog = d/(uSize.x*0.5); }
        if (edge < 0.0) discard;
        float fill = step(prog, uP);
        float line = step(edge, w);
        float stripe = step(0.5, fract((vP.x+vP.y)*1.6 - uT*1.5));
        float a = 0.20 + 0.10*stripe + fill*0.38 + line*0.6;
        gl_FragColor = vec4(mix(uColor, vec3(1.0,0.9,0.3), line*0.55 + step(0.93,uP)*0.5), min(a, 0.95));
        #include <colorspace_fragment>
      }`,
  });
}

export interface Mark {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  used: boolean;
}

/** 粒子・予告・丸影・火花・画面揺れ・時間停止。全て使い回しで確保し直さない */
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
  private marks: Mark[] = [];
  /** 光る演出と、必殺技の結界 */ readonly blaze = new Blaze();
  readonly realm = new Realm();
  /** 白く飛ばす量と、画面が前へ跳ねる量（0〜1） */ flash = 0;
  kick = 0;
  private rings: { m: THREE.Mesh; t: number; max: number; r: number }[] = [];
  private stamps: { m: THREE.Mesh; t: number }[] = [];
  /** 空気のゆがみが広がる輪。t は進み具合（0〜1） */ readonly wave = { x: 0, y: 0, z: 0, t: 1 };
  shock(x: number, y: number, z: number) {
    Object.assign(this.wave, { x, y, z, t: 0 });
  }
  shake = 0;
  shakeOn = true;
  stop = 0;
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
    this.stars = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe030 }),
      STARS,
    );
    for (const m of [this.pm, this.shadows, this.stars]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < MARKS; i++) {
      const mat = markMaterial(),
        mesh = new THREE.Mesh(quad, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.marks.push({ mesh, mat, used: false });
    }
    this.group.add(this.blaze.group, this.realm.group);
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
    const [sc, sg] = makeCanvas(256, 256);
    sg.strokeStyle = sg.fillStyle = '#e01010';
    sg.lineWidth = 16;
    sg.beginPath();
    sg.arc(128, 128, 114, 0, 7);
    sg.stroke();
    sg.font = '900 88px "Hiragino Mincho ProN","Noto Serif CJK JP",serif';
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';
    sg.fillText('差戻', 128, 134);
    const st = new THREE.CanvasTexture(sc);
    st.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false }));
      m.visible = false;
      m.position.y = 0.025;
      m.renderOrder = 1;
      this.group.add(m);
      this.stamps.push({ m, t: 0 });
    }
  }

  /** 実時間から、ヒットストップとスローを差し引いたゲーム内の経過を返す */
  tickTime(real: number): number {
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
  /** 床に「差戻」の印を life 秒残す */
  floorStamp(x: number, z: number, r: number, life: number) {
    const b = this.stamps.find((q) => q.t <= 0) ?? this.stamps[0];
    b.t = life;
    b.m.position.set(x, 0.025, z);
    b.m.scale.setScalar(r * 2);
    b.m.visible = true;
  }

  mark(): Mark | null {
    const m = this.marks.find((q) => !q.used);
    if (!m) return null;
    m.used = true;
    m.mesh.visible = true;
    return m;
  }
  free(m: Mark) {
    m.used = false;
    m.mesh.visible = false;
  }
  setMark(m: Mark, s: Shape, progress: number, t: number, color = 0xff1808) {
    const u = m.mat.uniforms;
    u.uP.value = progress;
    u.uT.value = t;
    u.uColor.value.set(color);
    if (s.kind === 'line') {
      u.uKind.value = 1;
      u.uSize.value.set(s.w, s.len);
      m.mesh.position.set(s.x + (Math.sin(s.dir) * s.len) / 2, 0.04, s.z + (Math.cos(s.dir) * s.len) / 2);
      m.mesh.rotation.y = s.dir;
    } else {
      u.uKind.value = s.kind === 'circle' ? 0 : 2;
      u.uSize.value.set(s.r * 2, s.r * 2);
      m.mesh.position.set(s.x, 0.04, s.z);
      if (s.kind === 'cone') {
        u.uHalf.value = s.half;
        m.mesh.rotation.y = s.dir;
      } else m.mesh.rotation.y = 0;
    }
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
      this.o.rotation.set(t * 5, t * 4, 0);
      this.o.scale.setScalar(r * 2.4);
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
  /** ヒットストップ中も動かす分 */
  updateReal(dt: number) {
    this.blaze.updateReal(dt);
    this.realm.update(dt);
    this.wave.t = Math.min(1, this.wave.t + dt * 2.6);
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.kick *= Math.exp(-7 * dt);
    for (const r of this.rings)
      if (r.t > 0) {
        r.t -= dt;
        const k = 1 - Math.max(0, r.t) / r.max;
        r.m.scale.setScalar(0.3 + r.r * (1 - (1 - k) ** 2));
        (r.m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        if (r.t <= 0) r.m.visible = false;
      }
    for (const s of this.stamps)
      if (s.t > 0) {
        s.t -= dt;
        (s.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, s.t * 2) * 0.85;
        if (s.t <= 0) s.m.visible = false;
      }
  }
  clear() {
    for (const p of this.parts) if (p.life > 0) p.life = 0.0001;
    for (const m of this.marks) this.free(m);
    for (const s of this.stamps) {
      s.t = 0;
      s.m.visible = false;
    }
    this.stop = this.slowT = this.shake = this.impact = this.flash = this.kick = 0;
    this.blaze.clear();
    this.realm.close();
  }
}
