import { CatModel } from './cat';
import * as THREE from 'three';
import { lookName, type HeroId, type OutfitId } from '../config/heroes';
import type { Element } from '../config/look';
import type { WeaponId } from '../config/weapons';
import { rand } from '../core/math';
import { outlineMaterial, toonMaterial } from './materials';
import { canopyGeometry, heroModel, weaponGeometry } from './models';
import type { CharModel } from './rig';

/**
 * 必殺技の前に入る短い映像。光を背負った主人公を、武器の手元 → 顔 → 構えの3カットで写す。
 * 街や部屋とは別の空間で、主人公だけを描く
 */
const CUTS = [0, 0.5, 1.3, 1.85] as const,
  NP = 46;
export const CINEMA_SEC = CUTS[3];
const ease = (k: number) => 1 - (1 - k) ** 3,
  V = new THREE.Vector3(),
  W = new THREE.Vector3();

const PLAIN = { kind: 0, tier: 0 };
export class Cinema {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(34, 2, 0.05, 60);
  /** 残り時間（秒） */ t = -1;
  el!: Element;
  /** 切り替わった瞬間の白さ */ flash = 0;
  focus = 2;
  private back = new THREE.DirectionalLight(0xffffff, 3);
  private front = new THREE.DirectionalLight(0xffffff, 0.7);
  private hemi = new THREE.HemisphereLight(0x8090ff, 0x100818, 0.5);
  private model: CharModel | null = null;
  private who = '';
  private held: THREE.Group[] = [];
  private armed: string | null | undefined;
  private sky: THREE.ShaderMaterial;
  private bits: THREE.InstancedMesh;
  private seeds: number[][];
  private glow: THREE.ShaderMaterial;
  private spark: THREE.Mesh;
  private o = new THREE.Object3D();
  private cut = -1;
  private edge = new THREE.Color();
  private tone = new THREE.Color();

  constructor() {
    this.sky = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uA: { value: new THREE.Color() },
        uB: { value: new THREE.Color() },
        uT: { value: 0 },
        uL: { value: new THREE.Vector3(0, 0.3, -1) },
        uK: { value: 1 },
      },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 uA, uB, uL; uniform float uT, uK; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main(){ vec3 q = normalize(d), l = normalize(uL); float a = max(dot(q, l), 0.); vec3 s = normalize(cross(l, vec3(.1, 1., 0.))), u = cross(s, l); vec2 p = vec2(dot(q, s), dot(q, u)); float ang = atan(p.y, p.x), ray = pow(n(vec2(ang * 7., uT * .5)) * n(vec2(ang * 17. + 4., -uT * .8)), 2.) * 2.4;
          vec3 c = mix(vec3(.004, .005, .022), uA * .06, smoothstep(-.5, .9, q.y * .5 + a)); c += uA * (pow(a, 6.) * .13 + pow(a, 16.) * (.1 + ray * .55)) * uK + uB * pow(a, 90.) * .9 * uK; gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), this.sky);
    dome.renderOrder = -9;
    this.scene.add(dome);
    // 舞う紙片。光を受けて輝く
    const g = new THREE.PlaneGeometry(0.075, 0.12, 1, 3),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, (p.getY(i) * 5) ** 2 * 0.05);
    this.bits = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), NP);
    this.bits.frustumCulled = false;
    this.seeds = Array.from({ length: NP }, () => [
      rand(-1.9, 1.9),
      rand(-1.3, 1.6),
      rand(-2.2, 1.3),
      rand(0.4, 1.5),
      rand(0, 6.28),
      rand(0.5, 1.3),
    ]);
    this.scene.add(this.bits);
    // 手元や瞳の輝き
    this.glow = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uA: { value: new THREE.Color() },
        uB: { value: new THREE.Color() },
        uK: { value: 0 },
        uT: { value: 0 },
      },
      vertexShader:
        'varying vec2 v; void main(){ v = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz); gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.)); }',
      fragmentShader:
        'varying vec2 v; uniform vec3 uA, uB; uniform float uK, uT; void main(){ float r = length(v), a = atan(v.y, v.x), e = smoothstep(1., .3, r); float ray = pow(abs(sin(a * 3. + uT)), 30.) + .6 * pow(abs(cos(a * 5. - uT * .7)), 44.); float l = (exp(-r * r * 30.) * 3. + exp(-abs(v.y) * 60.) * exp(-abs(v.x) * 2.4) * 1.8 + ray * max(0., 1. - r) * .8) * e * uK; gl_FragColor = vec4(mix(uA, uB, clamp(l * .5, 0., 1.)) * l, l);\n#include <colorspace_fragment>\n}',
    });
    this.spark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.glow);
    this.spark.frustumCulled = false;
    this.spark.renderOrder = 9;
    this.scene.add(this.spark, this.back, this.back.target, this.front, this.hemi);
  }
  get on() {
    return this.t >= 0;
  }

  /** 必殺ボタンを押した瞬間に呼ぶ。人と武器は変わったときだけ作り直す */
  /** 奥義のときだけ、猫も映る */
  private cat: CatModel | null = null;
  play(id: HeroId, outfit: OutfitId, weapon: WeaponId | null, el: Element, arm = PLAIN, cat: CatModel | null = null) {
    this.prepare(id, outfit, weapon, arm);
    if (cat && (this.cat?.id !== cat.id || this.cat.collar !== cat.collar)) {
      this.cat?.dispose();
      this.cat = new CatModel(cat.id, cat.collar);
      this.scene.add(this.cat.group);
    }
    if (this.cat) this.cat.group.visible = !!cat;
    this.el = el;
    this.t = 0;
    this.cut = -1;
    this.flash = 1;
    const u = this.sky.uniforms,
      g = this.glow.uniforms;
    for (const q of [u, g]) {
      q.uA.value.set(el.a);
      q.uB.value.set(el.b);
    }
    this.back.color.set(el.b);
    this.hemi.color.set(el.a).lerp(new THREE.Color(0x90a0ff), 0.5);
    (this.bits.material as THREE.MeshBasicMaterial).color
      .set(el.b)
      .lerp(new THREE.Color(1, 1, 1), 0.55)
      .multiplyScalar(0.72);
  }
  /** 遊び始めるときに用意しておき、初回の引っかかりをなくす */
  prepare(
    id: HeroId,
    outfit: OutfitId,
    weapon: WeaponId | null,
    { kind, tier }: { kind: number; tier: number } = PLAIN,
  ) {
    const who = lookName(id, outfit);
    if (this.who !== who) {
      this.dropHeld();
      this.model?.group.removeFromParent();
      this.model?.dispose();
      this.model = heroModel(id, outfit);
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
    const geo = weaponGeometry(weapon, kind, tier),
      flat = weapon === 'keyboard',
      hang = (bone: string) => {
        const m = new THREE.Group();
        m.add(new THREE.Mesh(geo, toonMaterial()), new THREE.Mesh(geo, outlineMaterial(0.012)));
        m.position.set(0.01, flat ? -0.4 : -0.075, 0.02);
        m.rotation.set(weapon === 'stapler' ? Math.PI + 0.23 : flat ? 0 : Math.PI / 2 + 0.2, 0, flat ? Math.PI / 2 : 0);
        this.model!.bone[bone].add(m);
        this.held.push(m);
        return m;
      };
    const m = hang('handR');
    if (weapon === 'rulers') hang('handL');
    if (weapon === 'umbrella') {
      const c = canopyGeometry(kind),
        open = new THREE.Group();
      open.add(new THREE.Mesh(c, toonMaterial(THREE.DoubleSide)));
      open.visible = false;
      m.add(open);
    }
  }
  private dropHeld() {
    for (const h of this.held) {
      h.removeFromParent();
      h.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    }
    this.held = [];
  }
  stop() {
    this.t = -1;
    this.flash = 0;
  }

  /** 進める。終わったら true */
  update(dt: number, aspect: number): boolean {
    if (!this.on) return false;
    this.t += dt;
    if (this.t >= CINEMA_SEC) {
      this.stop();
      return true;
    }
    const m = this.model!,
      t = this.t,
      c = t < CUTS[1] ? 0 : t < CUTS[2] ? 1 : 2,
      k = (t - CUTS[c]) / (CUTS[c + 1] - CUTS[c]),
      first = c !== this.cut;
    if (first) {
      this.cut = c;
      if (c) this.flash = 0.75;
    }
    this.flash = Math.max(0, this.flash - dt * 5);
    // 姿勢：握って下げた手 → 手を前へ伸ばす → 腰を落とした構え
    m.pose(c === 1 ? 'idle' : 'charge', c === 2 ? 0.2 + k * 0.1 : 0.3, first ? 999 : 20);
    m.shut = c === 1 && k < 0.2;
    m.group.position.set(0, 0, 0);
    m.group.rotation.y = c === 1 ? 0.5 - k * 0.12 : c === 0 ? 0 : 0.35;
    m.update(first ? 1 : dt);
    m.rim(this.edge.set(this.el.b).lerp(this.tone.set(this.el.a), 0.4).getHex(), c === 2 ? 1.1 : 0.7);
    if (c === 1) {
      const e = ease(Math.min(1, k * 1.6)),
        b = m.bone;
      b.torso.rotateX(0.2);
      b.torso.rotateY(-0.16);
      b.head.rotateX(-0.12);
      b.head.rotateY(-0.3 + 0.05 * k);
      b.head.rotateZ(0.09);
      this.reach(m, e);
    }
    for (const h of this.held) h.visible = c !== 1; // 大きな武器が顔を隠すので、顔のカットでは外す
    m.group.updateMatrixWorld(true);
    const s = m.height / 1.75,
      hand = m.bone.handR.getWorldPosition(V),
      head = m.bone.head.getWorldPosition(W),
      u = this.sky.uniforms,
      cam = this.cam;
    cam.aspect = aspect;
    let roll = 0,
      fov = 34,
      glow = 0;
    if (c === 0) {
      // 武器の手元をなめる
      const a = -0.95 + k * 0.4;
      cam.position.set(hand.x + Math.sin(a) * 0.92 * s, hand.y + 0.02 + k * 0.12, hand.z + Math.cos(a) * 0.92 * s);
      cam.lookAt(hand.x + 0.05, hand.y + 0.05 * s, hand.z);
      roll = -0.22 + k * 0.1;
      this.focus = 0.92;
      glow = 0.6 * Math.sin(Math.min(1, k * 1.3) * Math.PI);
      this.spark.position.copy(hand);
      this.spark.scale.setScalar(0.6);
    } else if (c === 1) {
      // 顔。少し下からあおる
      const z = 0.98 - ease(k) * 0.14;
      cam.position.set(head.x + 0.2 * s, head.y - 0.13 * s, head.z + z * s);
      cam.lookAt(head.x + 0.1 * s, head.y + 0.015 * s, head.z);
      roll = 0.13 - k * 0.07;
      fov = 33;
      this.focus = 0.95;
      glow = k > 0.2 ? Math.max(0, 0.75 - (k - 0.2) * 2.6) : 0;
      this.spark.position.set(head.x + 0.035 * s, head.y + 0.075 * s, head.z + 0.12 * s);
      this.spark.scale.setScalar(0.24);
    } else {
      // 引きの構え。背中に光
      const z = 3.3 - ease(k) * 0.75;
      cam.position.set(-0.75 * s, 0.75 * s, z * s);
      cam.lookAt(0, 0.98 * s, 0);
      roll = -0.09 + k * 0.06;
      fov = 40;
      this.focus = 3;
      glow = 0.06 + k ** 5 * 1.5;
      this.spark.position.set(0.1, 1.15 * s, -0.8);
      this.spark.scale.setScalar(1.5 + k ** 3 * 1.8);
    }
    if (this.cat?.group.visible) {
      // 顔のカットでは肩に乗り、引きの構えでは隣で立ち上がる
      const q = this.cat;
      q.group.position.set(
        c === 1 ? head.x + 0.3 * s : 0.62,
        c === 1 ? head.y - 0.42 * s : 0,
        c === 1 ? head.z - 0.02 : 0.3,
      );
      q.group.rotation.y = c === 1 ? -0.1 : -0.15;
      q.pose(c === 1 ? 'sit' : 'cheer', t * 0.8);
      q.update(first ? 1 : dt);
    }
    if (fov !== cam.fov || first) cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.rotateZ(roll);
    cam.updateMatrixWorld();
    // 光はいつもカメラの向こう側の上から
    const f = cam.getWorldDirection(V);
    u.uL.value.set(f.x + (c === 1 ? -0.42 : 0.2) * f.z * -1, f.y + (c === 2 ? 0.06 : 0.3), f.z);
    u.uT.value = t;
    u.uK.value = c === 2 ? 0.9 + k * 1.3 : 0.75;
    this.back.position.set(f.x * 4 + 1.5, 3, f.z * 4);
    this.back.intensity = 2.6;
    this.front.position.set(cam.position.x + 1.2, cam.position.y + 1.2, cam.position.z);
    this.front.intensity = c === 1 ? 1.0 : 0.75;
    this.front.color.set(0xe8e4ff);
    this.hemi.intensity = c === 1 ? 1.0 : 0.85;
    this.glow.depthTest = c === 2;
    this.glow.uniforms.uK.value = glow;
    this.glow.uniforms.uT.value = t * 2.2;
    const base = c === 1 ? head : c === 0 ? m.bone.handR.getWorldPosition(W) : W.set(0, 1, 0),
      o = this.o;
    this.seeds.forEach(([x, y, z, v, a, q], i) => {
      const w = c === 2 ? 1.5 : 0.62;
      o.position.set(
        base.x + (x + Math.sin(t * v + a) * 0.15) * w,
        base.y + (((y + t * v * 1.1 + 1.6) % 3) - 1.4) * w,
        base.z + z * w - (c === 2 ? 0 : 0.35),
      );
      o.rotation.set(a + t * v * 3, a * 2 + t * v * 2, a);
      o.scale.setScalar(q * (c === 2 ? 1 : 0.5));
      o.updateMatrix();
      this.bits.setMatrixAt(i, o.matrix);
    });
    this.bits.instanceMatrix.needsUpdate = true;
    return false;
  }
  /** 左手をカメラのほうへ伸ばす */
  private reach(m: CharModel, k: number) {
    const aim = (bone: string, child: string, d: THREE.Vector3) => {
      const b = m.bone[bone];
      b.updateWorldMatrix(true, false);
      const p = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(),
        dir = d.clone().applyQuaternion(p).normalize(),
        rest = m.bone[child].position.clone().normalize();
      b.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(rest, dir), k);
    };
    aim('armL1', 'armL2', new THREE.Vector3(0.55, -0.55, 0.72));
    aim('armL2', 'handL', new THREE.Vector3(0.12, 0.42, 0.9));
  }
}
