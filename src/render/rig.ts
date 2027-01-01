import { Fluff } from './fluff';
import type { Mien } from './mien';
import * as THREE from 'three';
import { clampPosture } from './posture';
import { CHECK, unblended, uncorrected } from '../config/check';
import type { Posture } from '../config/posture';
import { RITES, riteOf } from '../config/rites';
import { CEL } from '../config/look';
import { CHAIN, GRIP, type Stance } from '../config/stance';
import { keyOf, keyTime } from '../config/keys';
import { palmOf, type Palm } from './grip';
import { SLACK, solve } from './keypose';

import { GeoBag, type PartOpt } from './geo';
import { outlineMaterial, toonMaterial } from './materials';
import { CASTER, caster } from './shade';
import { Springs, type Sway } from './spring';
import { smoothShape } from './smooth';
import { NEAR } from './tier';
import type { Avatar } from './vrm';
import { bareShape, DYED, shadeAt, skinTone } from './people';
import { DIVE } from '../config/turns';
/** 1秒に足が回る数の上限 */
const CADENCE_MAX = 2.05;
/** 走る姿勢へ移る速さの上限（脚の長さ/秒²）。立ち姿から離れる所がいちばん遅い */
const ACCEL_MAX = (v: number) => 12 + 9 * v;
import { BONES, crouch, gait, guardPose, mix, motion, MOVING, rooted, sample, type Brace } from './motion';
import { POSES, type Pose } from './poses';

const UP = new THREE.Vector3(0, 1, 0),
  WHITE = new THREE.Color(1, 1, 1),
  E = new THREE.Euler(),
  Q = new THREE.Quaternion(),
  V = new THREE.Vector3(),
  TO = sample(),
  SOLE = [new THREE.Vector3(), new THREE.Vector3()],
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  B = (n: string) => BONES.indexOf(n),
  LEGS = ['L', 'R'].map((s) => [`leg${s}1`, `leg${s}2`, `foot${s}`, `toe${s}`].map(B));
/** 狙う相手の足元 */
export interface Aim {
  x: number;
  y: number;
  z: number;
}
export type BoneDefs = Record<string, { parent?: string; p: [number, number, number] }>;

const LIMBS = ['L', 'R'].flatMap((s) => [
  ['hips', 'spine', 'torso', `arm${s}1`, `arm${s}2`, `hand${s}`].map(B),
  ['hips', `leg${s}1`, `leg${s}2`, `foot${s}`].map(B),
]);
const M4 = new THREE.Matrix4(),
  /** 手のひらの表面までの深さ。柄の芯までの深さに対する割合 */ SURFACE = 0.3,
  RIGHT = new THREE.Vector3(1, 0, 0),
  AHEAD = new THREE.Vector3(0, 0, 1),
  NECK = B('neck'),
  TRUNK = [B('spine'), B('torso'), B('neck'), B('head')],
  /** 腰から手までの骨。[左, 右] */
  ARM = ['L', 'R'].map((s) => ['hips', 'spine', 'torso', `clav${s}`, `arm${s}1`, `arm${s}2`, `hand${s}`].map(B)),
  /** 手付けの姿勢で、腕の骨が1コマ（60分の1秒）に回れる角度 */ FLIP = 0.92,
  /** 銃の構えと撃つ動きでは、もっとゆるやかに */ EASY = 0.7,
  /** 何も持たない握りこぶしの、指の曲げ */ CURL = [1.35, 1.35],
  FINGERS = ['L', 'R'].flatMap((s, i) =>
    [0, 1].map((n): [number, number, number] => [B(`fing${s}${n + 1}`), i ? 1 : -1, n]),
  ),
  VD = new THREE.Vector3(),
  VE = new THREE.Vector3(),
  VF = new THREE.Vector3(),
  VG = new THREE.Vector3(),
  VH = new THREE.Vector3(),
  QE = new THREE.Quaternion(),
  QD = new THREE.Quaternion(),
  /** 添えた左腕の関節が回る速さの上限（rad/秒） */ SWIVEL = 30,
  /** 両手で持つために、主の手を引き寄せてよい長さ（m） */ PULL = 0.2;
const HIP = [new THREE.Vector3(), new THREE.Vector3()],
  FOOT = [new THREE.Vector3(), new THREE.Vector3()],
  VA = new THREE.Vector3(),
  VB = new THREE.Vector3(),
  VC = new THREE.Vector3(),
  QA = new THREE.Quaternion(),
  QB = new THREE.Quaternion(),
  QC = new THREE.Quaternion(),
  /** 留めた足が、これより離れたら踏みかえる（m） */ STRIDE_MAX = 0.34;
const WAS = [0, 1, 2].map(() => new THREE.Quaternion()),
  /** 足の踏みかえにかける秒数 */ STEP_TIME = 0.17;
const NEXT = sample(),
  /** 切り替えのずれが消えるまでの速さの上限（rad/秒）。突飛な勢いは持ち越さない */ SPIN = 16;
/** 脚が伸び切る手前で、ひざがカクンと折れないよう、限りの長さへなめらかに近づける */
const soft = (full: number, d: number) => {
  const a = full * 0.955,
    r = full - a;
  return d < a ? d : a + r * (1 - Math.exp((a - d) / r));
};
/** 向きの差を、軸×角度の3つの数にする */
const log = (q: THREE.Quaternion, out: THREE.Vector3) => {
  const s = q.w < 0 ? -1 : 1,
    n = Math.hypot(q.x, q.y, q.z);
  return n < 1e-6 ? out.set(0, 0, 0) : out.set(q.x, q.y, q.z).multiplyScalar((s * 2 * Math.atan2(n, q.w * s)) / n);
};
/** 関節ごとに形状を割り当て、最終的に1つの SkinnedMesh にする */
export class RigBuilder {
  readonly bones: THREE.Bone[] = [];
  readonly names: string[] = [];
  private bag = new GeoBag();
  private world = new Map<string, THREE.Matrix4>();

  constructor(defs: BoneDefs) {
    for (const [name, d] of Object.entries(defs)) {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(...d.p);
      const parent = d.parent ? this.bones[this.names.indexOf(d.parent)] : null;
      parent?.add(b);
      this.bones.push(b);
      this.names.push(name);
      const m = new THREE.Matrix4().makeTranslation(...d.p);
      if (d.parent) m.premultiply(this.world.get(d.parent)!);
      this.world.set(name, m);
    }
  }
  add(bone: string, g: THREE.BufferGeometry, color: number, o?: PartOpt): this {
    this.bag.add(g, color, o, this.world.get(bone), this.names.indexOf(bone));
    return this;
  }
  /** 骨の付け根の位置（モデル座標） */
  origin(bone: string): [number, number, number] {
    const e = this.world.get(bone)!.elements;
    return [e[12], e[13], e[14]];
  }
  box(bone: string, w: number, h: number, d: number, color: number, o?: PartOpt) {
    return this.add(bone, new THREE.BoxGeometry(w, h, d), color, o);
  }
  /** 足した部品だけの形。何もなければ null */
  geometry() {
    return this.bag.empty ? null : this.bag.build(true);
  }
  build(scale = 1, outline = 0.028, height = 1.9): CharModel {
    return new CharModel(this.bag.build(true), this.bones, this.names, scale, outline, height);
  }
}

/** 手付けの姿勢で、1コマに回る角度を抑える骨 */
const FLAIL = [...ARM.map((L) => L.slice(4)), ...LEGS.map((L) => L.slice(0, 3))];
/** 傾けない */
const NONE = new THREE.Quaternion();
export class CharModel {
  readonly group = new THREE.Group();
  readonly bone: Record<string, THREE.Bone> = {};
  private line: THREE.MeshBasicMaterial;
  private rest: THREE.Vector3[];
  private near: THREE.BufferGeometry;
  private flashT = 0;
  private flashColor = new THREE.Color(0xffffff);
  poseName = 'idle';
  poseT = 0;
  private rate = 20;
  glow = new THREE.Color(0);

  /** 輪郭線。遠くでは省く */
  private edge: THREE.Object3D;
  constructor(
    geo: THREE.BufferGeometry,
    readonly bones: THREE.Bone[],
    names: string[],
    readonly scale: number,
    outline: number,
    readonly height: number,
    private toon: THREE.MeshToonMaterial = toonMaterial(),
    private far?: THREE.BufferGeometry,
    private sway?: Sway,
  ) {
    this.line = outlineMaterial(outline * CEL.line, toon.map ?? undefined, sway);
    const mesh = new THREE.SkinnedMesh(geo, this.toon),
      edge = new THREE.SkinnedMesh((geo.userData.line as THREE.BufferGeometry | undefined) ?? geo, this.line);
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(bones);
    const id = new THREE.Matrix4();
    mesh.bind(sk, id);
    edge.bind(sk, id);
    // 武器や飛び上がりも収まる大きめの球で、画面外かどうかを判定する
    mesh.boundingSphere = edge.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(0, height / scale / 2, 0),
      (height / scale) * 1.1,
    );
    this.edge = edge;
    mesh.receiveShadow = true;
    const cast = caster(new THREE.SkinnedMesh(far ?? geo));
    cast.bind(sk, id);
    cast.boundingSphere = mesh.boundingSphere;
    this.group.add(mesh, edge, cast);
    this.near = geo;
    this.group.scale.setScalar(scale);
    bones.forEach((b, i) => {
      this.bone[names[i]] = b;
    });
    this.rest = bones.map((b) => b.position.clone());
    this.human = names.length === BONES.length;
    if (sway) this.springs = new Springs(sway, this.bone, scale);
    if (this.human) {
      const y = (n: number) => {
        let s = 0;
        for (let b: THREE.Object3D | null = bones[n]; b && b !== mesh; b = b.parent) s += b.position.y;
        return s;
      };
      this.sole = LEGS[0].slice(2).map(y);
      this.leg = y(LEGS[0][0]) - this.sole[0];
    }
  }

  /** 戦いで大きく写る。最高段では細かい形にする */ closeup = false;
  /** 戦いの最高段では、面を細かくした形に差し替える */
  /** 主人公や話し相手。いつも近くで見る */ portrait = false;
  /** カメラから遠い。面を細かくしても見分けがつかないので、元の形で描く */ distant = false;
  private refine() {
    // 仕立て直した服は、もう面が細かい。さらに4倍にしても見た目は変わらず、描く量だけ増える
    const rough = (this.near.index?.count ?? 0) < 15_000 * 3,
      on = NEAR.on && this.portrait && !this.distant && !!this.far && rough;
    if (on === this.fine) return;
    this.fine = on;
    const g = on ? smoothShape(this.near) : this.near;
    (this.group.children[0] as THREE.SkinnedMesh).geometry = g;
    (this.edge as THREE.SkinnedMesh).geometry = (g.userData.line as THREE.BufferGeometry | undefined) ?? g;
  }
  private fine = false;
  /** 残像に使う粗い形 */ get shape() {
    return this.far ?? this.near;
  }
  /** 起毛の部屋着の、毛の層 */ private fluff: Fluff | null = null;
  /** 服に毛を生やす */
  grow() {
    if (this.fluff || !this.toon.map) return;
    this.fluff = new Fluff(this.group.children[0] as THREE.SkinnedMesh, this.near, this.toon.map, this.sway);
    this.group.add(...this.fluff.layers);
  }
  /** 本体の不透明度 */
  get opacity() {
    return this.toon.opacity;
  }
  /** 手袋の革の色。null で素手 */
  gloves(hex: number | null) {
    const v = this.toon.userData.glove as THREE.Vector4 | undefined,
      c = new THREE.Color(hex ?? 0);
    v?.set(c.r, c.g, c.b, hex === null ? 0 : 1);
  }
  /** 姿の消え具合（0〜1）。着ている顔と髪も、一緒に薄くなる */ private gone = 0;
  fade(k: number) {
    if (k === this.gone) return;
    this.gone = k;
    for (const m of [this.toon, this.line]) if (m.userData.gone) (m.userData.gone as { value: number }).value = k;
    // 影も消す
    this.group.children[2].visible = k < 0.6;
  }
  /** 打たれた光・薄さ・大きさ・傾きを、元へ戻す */
  neutral() {
    this.group.scale.setScalar(this.scale);
    this.group.rotation.x = this.group.rotation.z = 0;
    this.toon.opacity = 1;
    this.fade(0);
    this.flashT = 0;
    this.brace.low = this.brace.tuck = this.braced.low = this.braced.tuck = this.load = 0;
  }
  /** 消えかけ・影絵・縮んだ姿などを残さず、はっきり見える元の姿へ戻す。画面外の判定も外す */
  present() {
    this.group.visible = true;
    this.neutral();
    this.silhouette(false);
    this.detail(true);
    for (const o of this.group.children) {
      o.visible = true;
      o.frustumCulled = false;
    }
  }
  /** 遠くの人物は粗い形で描く */
  detail(near: boolean) {
    if (!this.far || this.fine) return;
    const g = near ? this.near : this.far;
    (this.group.children[0] as THREE.SkinnedMesh).geometry = g;
    this.edge.visible = near;
    this.group.children[2].visible = near;
  }
  /** 着ているモデル */ private body: Avatar | null = null;
  /** 髪のばね */
  get swaying() {
    return this.sway ?? null;
  }
  /** 服の型紙としての体か。モデルを着るまで、何も描かない */ private shell = false;
  /** 服の骨。モデルの関節に合わせて、位置と長さを変えて置く */ private fit: THREE.Bone[] | null = null;
  /** 借り物のモデルを着る前の姿。脱いだら戻す（名のある敵） */ private own: {
    near: THREE.BufferGeometry;
    far: THREE.BufferGeometry | undefined;
    sk: THREE.Skeleton;
    geos: THREE.BufferGeometry[];
  } | null = null;
  /** モデルを着ているか */
  get dressed() {
    return !!this.body;
  }
  /** モデルを借りて着る用意。suit なら頭だけを隠し、そうでなければ体ごと隠す */
  borrow(suit: boolean) {
    if (this.shell) return;
    const L = this.group.children.slice(0, 3) as THREE.SkinnedMesh[],
      own = { near: this.near, far: this.far, sk: L[0].skeleton, geos: L.map((q) => q.geometry) };
    if (suit) this.cover(null, true);
    else this.shell = true;
    this.own = own;
  }
  /** 借りる前の姿に戻す */
  private giveBack() {
    const o = this.own!,
      L = this.group.children.slice(0, 3) as THREE.SkinnedMesh[];
    this.own = null;
    this.shell = false;
    this.near = o.near;
    this.far = o.far;
    this.fit = null;
    L.forEach((q, i) => {
      q.geometry = o.geos[i];
      if (q.skeleton !== o.sk) q.bind(o.sk, q.bindMatrix);
    });
    (this.toon.userData.flesh as THREE.Vector3 | undefined)?.set(1, 1, 1);
  }
  /** モデルを着る。suit なら主人公の服を、モデルの体型に合わせて重ねる */
  cover(b: Avatar | null, shell = this.shell) {
    this.body = b;
    if (!b && this.own) {
      this.giveBack();
      shell = false;
    }
    if (shell && !this.shell) {
      this.shell = true;
      const at = (n: string) => this.restAt(n);
      this.near = bareShape(this.near, at);
      if (this.far) this.far = bareShape(this.far, at);
      const [mesh, edge, cast] = this.group.children as THREE.SkinnedMesh[];
      mesh.geometry = this.near;
      edge.geometry = (this.near.userData.line as THREE.BufferGeometry | undefined) ?? this.near;
      cast.geometry = this.far ?? this.near;
      // 骨の代わりに置く場所。元の骨は、動きを決めるためだけに使う
      this.fit = this.bones.map(() => {
        const q = new THREE.Bone();
        q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false;
        return q;
      });
      const sk = new THREE.Skeleton(this.fit, mesh.skeleton.boneInverses);
      for (const m of [mesh, edge, cast]) m.bind(sk, m.bindMatrix);
    }
    const on = !shell || !!b?.suit;
    this.toon.visible = this.line.visible = on;
    // 影だけに写す形は材質を全員で共有しているので、層で切り替える
    this.group.children[2].layers.set(on ? CASTER : 31);
    const flesh = this.toon.userData.flesh as THREE.Vector3 | undefined;
    if (!flesh || !b?.suit || !this.toon.map) return;
    // 手などの肌の色を、着ている顔の肌に合わせる
    const own = new THREE.Color().setRGB(...skinTone(this.toon.map), THREE.SRGBColorSpace),
      k = (x: number, y: number) => THREE.MathUtils.clamp(x / Math.max(0.02, y), 0.6, 1.5);
    flesh.set(k(b.skin.r, own.r), k(b.skin.g, own.g), k(b.skin.b, own.b));
  }
  /** 服の骨を置く */
  place3(name: string, at: THREE.Matrix4) {
    this.fit?.[this.bones.indexOf(this.bone[name])]?.matrixWorld.copy(at);
  }
  /** 立ち姿での、2つの関節の間 */
  span(a: string, b: string) {
    return this.restAt(a).distanceTo(this.restAt(b));
  }
  restAt(name: string) {
    const v = new THREE.Vector3();
    for (let b: THREE.Object3D | null = this.bone[name]; b instanceof THREE.Bone; b = b.parent)
      v.add(this.rest[this.bones.indexOf(b)]);
    return v;
  }
  /** 上着とボトムスの色を替える。空なら元の色 */
  paint({ coat, pants }: { coat: string; pants: string }) {
    const map = this.toon.map,
      put = (id: string, hex: string, ...at: [number, number, number, number]) => {
        const v = this.toon.userData[id] as THREE.Vector4 | undefined;
        if (!v || !map) return;
        const c = new THREE.Color(hex || '#000');
        v.set(c.r, c.g, c.b, hex ? shadeAt(map, ...at) : 0);
      };
    put('coat', coat, ...DYED.coat);
    put('pants', pants, ...DYED.pants);
  }
  /** 立ち姿での、関節の高さ */
  jointY(name: string) {
    let y = 0;
    for (let b: THREE.Object3D | null = this.bone[name]; b instanceof THREE.Bone; b = b.parent)
      y += this.rest[this.bones.indexOf(b)].y;
    return y;
  }
  /** 口の形（あ・い・う・え・お の強さ）と、決め顔。カットインで使う。null ならふだんの口 */
  speech: { vowels: readonly number[]; mien: Mien } | null = null;
  /** 話している間は口を動かす */
  talking = false;
  private blink = Math.random() * 4;
  private face(dt: number) {
    const f = this.toon.userData.face as THREE.Vector2 | undefined;
    if (!f) return;
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 3.4;
    this.say += dt * 15;
    const m = this.talking ? 0.35 + 0.65 * Math.abs(Math.sin(this.say) * Math.sin(this.say * 0.37 + 1)) : 0;
    f.x = this.shut ? 1 : this.blink < 0 && !this.speech ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    f.y += (m - f.y) * (1 - Math.exp(-24 * dt));
  }
  private say = Math.random() * 9;
  /** 目を閉じたままにする */
  shut = false;
  /** 頭だけに重ねる向き [うつむき, 左へ, かしげ]（rad）。止め絵で使う */ nod:
    readonly [number, number, number] | null = null;
  /** 構えの整え方。武器を持つと決まる */ stance: Stance | null = null;
  /** 体重。-1 で後ろ足、1 で前足に乗る */ load = 0;
  /** 両手で持つ柄。左手を guide の範囲に添える */ shaft: THREE.Object3D | null = null;
  /** 手を運ぶ先（世界の座標）と、その強さ。[左, 右] */
  readonly carry = [0, 1].map(() => ({ to: new THREE.Vector3(), k: 0 }));
  /** 手の形。fist は握りこぶし、hilt は柄に巻き付ける */ grasp: 'open' | 'fist' | 'hilt' = 'open';
  /** 握りこぶしをほどく度合い（0〜1）。1 で、球を包むように指を丸めた手 */ cup = 0;
  /** 刃を前へ倒すために、手首を曲げる角度。[左, 右] */ readonly cock = [0, 0];
  /** 見た目の手を寄せる握り。指の付け根を at（握りの座標）へ重ねる。[左, 右] */
  readonly clasp = [0, 1].map(() => ({ to: null as THREE.Object3D | null, at: new THREE.Vector3(), k: 0 }));
  private gauge: Palm | null = null;
  /** モデルから測った手の寸法 */
  get palm(): Palm {
    if (this.gauge) return this.gauge;
    const at = (n: string) => this.rest[B(n)],
      abs = new THREE.Vector3();
    for (const n of ARM[1]) abs.add(this.rest[n]);
    return (this.gauge = palmOf(this.near, { f1: B('fingR1') }, abs, at('fingR1'), at('fingR2')));
  }
  private thumb = 0;
  /** 握り具合（0〜1） */
  get gripped() {
    return this.thumb;
  }
  /** 親指を柄へ回す。骨がないので、頂点の側で曲げる（materials.ts の swayed） */
  private fold(dt: number, snap: boolean) {
    const s = this.sway;
    if (!s) return;
    const want = this.grasp === 'open' ? 0 : 1 - this.cup;
    if (!want && this.thumb < 0.002) return;
    this.thumb = snap ? want : this.thumb + (want - this.thumb) * (1 - Math.exp(-14 * dt));
    const p = this.palm,
      abs = V.set(0, 0, 0);
    for (const n of ARM[1]) abs.add(this.rest[n]);
    s.hand.value.set(Math.abs(abs.x), abs.y, abs.z + p.band[1], this.thumb);
    s.thumb.value.set(p.w * GRIP.thumb.bend, p.w, 0, 0);
    s.roll.value.set(...p.roll, this.grasp === 'fist' ? 0 : this.thumb);
  }
  /** 大技のために重ねる姿勢 */ readonly brace: Brace = { low: 0, tuck: 0 };
  pose(name: string, t = 0, rate = 20) {
    this.poseName = name;
    this.poseT = t;
    this.rate = rate;
  }
  /** いまの姿勢の名前と時刻 */
  get posed() {
    return `${this.poseName}@${this.poseT.toFixed(3)}`;
  }
  flash(color = 0xffffff, t = 0.09) {
    this.flashT = t;
    this.flashColor.set(color);
  }
  /** 背後からの光を縁に回す */
  rim(color: number, k: number) {
    (this.toon.userData.rim as THREE.Color | undefined)?.set(color).multiplyScalar(k);
  }
  /** 逆光のシルエット表示 */
  silhouette(on: boolean, rim = 0xff2020) {
    if (on) this.toon.color.setScalar(0);
    else this.toon.color.copy(WHITE);
    this.line.color.set(on ? rim : 0xffffff);
    this.edge.visible = true;
  }

  /** 腰を中心に、前へ a だけ回った姿勢で置く */
  tumble(x: number, y: number, z: number, dir: number, a: number) {
    const g = this.group,
      hip = this.rest[0].y * this.scale,
      s = -Math.sin(a) * hip;
    g.rotation.set(a, dir, 0, 'YXZ');
    g.position.set(x + Math.sin(dir) * s, y + hip * (1 - Math.cos(a)), z + Math.cos(dir) * s);
  }
  private dive = 0;
  /** 宙でも、体を相手へ倒さない */ level = false;
  /** 宙で体を倒す割合 */ slant = 1;
  /** 場所と向きを決める。air は床からの高さ、to は狙う相手。宙にいる間は、体ごと相手のほうへ傾ける */
  place(x: number, y: number, z: number, dir: number, air = 0, to: Aim | null = null, dt = 0) {
    const g = this.group,
      hip = this.rest[0].y * this.scale,
      k = Math.min(1, Math.max(0, (air - DIVE.from) / (DIVE.full - DIVE.from))),
      want =
        to && k && !this.level
          ? this.slant *
            k *
            Math.min(DIVE.max, Math.max(0, Math.atan2(air - to.y, Math.max(0.35, Math.hypot(to.x - x, to.z - z)))))
          : 0;
    this.dive = dt ? this.dive + (want - this.dive) * (1 - Math.exp(-DIVE.rate * dt)) : want;
    if (this.dive < 0.002) this.dive = 0;
    const back = -Math.sin(this.dive) * hip;
    g.rotation.set(this.dive, dir, 0, 'YXZ');
    g.position.set(x + Math.sin(dir) * back, y + hip * (1 - Math.cos(this.dive)), z + Math.cos(dir) * back);
  }

  update(dt: number) {
    this.refine();
    this.fluff?.follow(this.group.children[0] as THREE.SkinnedMesh, this.near, this.toon.visible);
    this.face(dt);
    const root = this.bones[0];
    if (this.human) this.play(dt);
    else {
      const k = 1 - Math.exp(-this.rate * dt);
      this.hand(k);
      this.at.set(this.off[0], this.off[1], this.off[2]);
    }
    root.position.set(this.at.x, this.rest[0].y + this.at.y, this.rest[0].z + this.at.z);
    root.quaternion.copy(this.lean);
    this.springs?.update(dt);
    const hot = this.toon.userData.hot as THREE.Vector4 | undefined;
    if (hot) {
      this.flashT = Math.max(0, this.flashT - dt);
      const c = this.flashColor,
        k = Math.min(1, this.flashT / 0.07);
      hot.set(c.r, c.g, c.b, k);
      this.toon.emissive.copy(this.glow);
    } else if (this.flashT > 0) {
      this.flashT -= dt;
      this.toon.emissive.copy(this.flashColor).multiplyScalar(0.75);
    } else this.toon.emissive.copy(this.glow);
    const f = this.toon.userData.face as THREE.Vector2 | undefined;
    this.body?.tick(dt, {
      blink: f?.x ?? 0,
      talk: f?.y ?? 0,
      speech: this.speech,
      gone: this.gone,
      hit: this.flashColor,
      hitK: Math.min(1, this.flashT / 0.07),
      glow: this.glow,
      dark: this.toon.color.r < 0.5,
    });
  }
  private lean = new THREE.Quaternion();
  private at = new THREE.Vector3();
  private off: number[] = [0, 0, 0];

  // --- 人物の動き ---
  private human = false;
  private springs: Springs | null = null;
  private leg = 1;
  private sole: number[] = [];
  private now = sample();
  /** 1つ前のコマ。いまの勢いを知るため */ private was = sample();
  private wasDt = 0;
  private playing = '';
  private lastT = 0;
  /** 動きを替えた瞬間の、新しい動きとのずれと、その勢い。時間とともに消える */
  private gap = BONES.map(() => new THREE.Vector3());
  private rush = BONES.map(() => new THREE.Vector3());
  private slip = new THREE.Vector3();
  private slipV = new THREE.Vector3();
  private gapT = 9;
  private ease = 14;
  private px = NaN;
  private pz = NaN;
  private speed = 0;
  private phase = Math.random();
  private clock = Math.random() * 9;
  private twist = 0;
  private drop = 0;
  /**
   * 動きの切り替えは、いまの姿勢と勢いを保ったまま、新しい動きとのずれだけを減らしていく。
   * 新しい動き自体は遅れずに進むので、当たる瞬間がずれず、つなぎ目で止まって見えることもない
   */
  private play(dt: number) {
    const g = this.group.position,
      dx = g.x - this.px,
      dz = g.z - this.pz,
      d = Math.hypot(dx, dz),
      jumped = !(d < 1.2);
    this.px = g.x;
    this.pz = g.z;
    this.clock += dt;
    const move = MOVING.has(this.poseName),
      again = !move && this.poseName === this.playing && this.poseT < this.lastT - 0.04 && this.poseT < 0.12,
      v = jumped || dt <= 0 ? 0 : d / dt / (this.leg * this.scale);
    const step = this.poseT - this.lastT;
    this.lastT = this.poseT;
    // 走り出しは、立ち姿から全力の走りまで一気に変わらないよう、姿勢の変わる速さを抑える
    this.speed += Math.min(((move ? v : 0) - this.speed) * (1 - Math.exp(-14 * dt)), ACCEL_MAX(this.speed) * dt);
    const fresh = this.poseName !== this.playing || again,
      snap = this.rate > 90 || unblended();
    this.playing = this.poseName;
    let ground: string,
      turn = 0;
    if (move) {
      // 向きと違う方へ動くときは、腰から下を進む向きへひねり、後ずさりなら足運びを逆にする
      let back = 1;
      if (!jumped && d > 0.002) {
        turn = wrap(Math.atan2(dx, dz) - this.group.rotation.y);
        if (Math.abs(turn) > 1.75) {
          turn = wrap(turn + Math.PI);
          back = -1;
        }
      }
      const go = gait(this.poseName, this.phase, this.speed, this.clock, TO);
      // 足の回転は人の限界まで。それより速い踏み込みは、滑るように進む
      if (!jumped) this.phase += back * Math.min(d / (go * this.leg * this.scale), CADENCE_MAX * dt);
      ground = this.speed > 2 ? 'air' : 'planted';
    } else ground = this.read(this.poseName, this.poseT, TO, this.eased(dt));
    this.twist += (Math.max(-1.1, Math.min(1.1, turn)) * 0.85 - this.twist) * (1 - Math.exp(-9 * dt));
    // 手付けの姿勢で腕や脚の向きが裏返る所は、数コマに分けて回す。前の動きから移る途中のずれとは、別に数える
    if (keyOf(this.poseName))
      for (const L of FLAIL)
        for (const b of L) {
          const to = TO.q[b],
            was = (this.held[b] ??= to.clone());
          if (fresh || snap) was.copy(to);
          else to.copy(was.rotateTowards(to, (this.poseName.startsWith('key:') ? FLIP : EASY) * dt * 60));
        }
    if (snap) this.gapT = 9;
    else if (fresh) this.inherit(move, step, dt);
    this.gapT += dt;
    mix(this.was, this.now, 1);
    this.wasDt = dt;
    mix(this.now, TO, 1);
    // ずれ x は、x'' + 2w x' + w² x = 0 に従って消える（行き過ぎずに最短で落ち着く）
    const w = this.ease,
      f = this.gapT * w < 9 ? Math.exp(-w * this.gapT) : 0;
    if (f) {
      for (let i = 0; i < BONES.length; i++) {
        const x = this.gap[i],
          v = this.rush[i];
        V.copy(v).addScaledVector(x, w).multiplyScalar(this.gapT).add(x).multiplyScalar(f);
        const n = V.length();
        if (n > 1e-5) this.now.q[i].premultiply(Q.setFromAxisAngle(V.multiplyScalar(1 / n), n));
      }
      V.copy(this.slipV).addScaledVector(this.slip, w).multiplyScalar(this.gapT).add(this.slip).multiplyScalar(f);
      this.now.root[0] += V.x;
      this.now.root[1] += V.y;
      this.now.root[2] += V.z;
    }
    this.now.q.forEach((q, i) => {
      if (i) this.bones[i].quaternion.copy(q);
      else this.lean.copy(q);
    });
    if (Math.abs(this.twist) > 0.01) {
      this.lean.premultiply(Q.setFromAxisAngle(UP, this.twist));
      Q.setFromAxisAngle(UP, -this.twist * 0.5);
      this.bones[1].quaternion.premultiply(Q);
      this.bones[2].quaternion.premultiply(Q);
    }
    this.at.fromArray(this.now.root).multiplyScalar(this.leg);
    this.sideways(dt, snap);
    // 足裏の高さを測り、床へのめり込みと浮きをなくす
    let want = 0;
    if (ground !== 'free') {
      const low = this.lowest() + this.at.y;
      want = ground === 'planted' ? -low : Math.max(0, -low);
    }
    this.drop +=
      (Math.max(-0.35, Math.min(0.35, want)) - this.drop) * (1 - Math.exp(-(want > this.drop ? 45 : 16) * dt));
    if (snap) this.drop = want;
    this.at.y += this.drop;
    if (!uncorrected()) this.stand(dt, snap, jumped);
    this.upright(dt, snap);
    if (!uncorrected()) this.arms(dt, snap);
    if (this.nod) {
      const h = this.bone.head,
        [x, y, z] = this.nod;
      h.rotateY(y);
      h.rotateX(x);
      h.rotateZ(z);
    }
  }
  /** 素材か、手付けの姿勢かを見分けて読む */
  private slackOf = '';
  /** 手の中での、柄の傾き（左、右） */ readonly slack = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
  /** 床の高さ（足もとから見た m）。低い椅子に合わせて体を下げたときも、足裏は床に着ける */ floor = 0;
  private read(name: string, t: number, out: typeof TO, more: Brace) {
    const id = keyOf(name);
    if (!id) {
      this.slackOf = '';
      for (const q of this.slack) q.slerp(NONE, 0.3);
      return motion(name, t, out, more);
    }
    solve(id, keyTime(name, t), this.rest, this.leg, this.sole, out);
    // 技に入る所だけ、なめらかに移す。振りの途中では、遅れると刃がそれる
    const same = this.slackOf === name;
    this.slack.forEach((q, i) => (same ? q.copy(SLACK[i]) : q.slerp(SLACK[i], 0.6)));
    this.slackOf = name;
    return 'air';
  }
  /** 台本が指定した溜め（brace）を追いかけた、いまの値。急に外しても、足腰は1コマで跳ねない */
  private braced: Brace = { low: 0, tuck: 0 };
  private eased(dt: number) {
    const k = unblended() || this.rate > 90 ? 1 : 1 - Math.exp(-15 * dt);
    this.braced.low += (this.brace.low - this.braced.low) * k;
    this.braced.tuck += (this.brace.tuck - this.braced.tuck) * k;
    return this.braced;
  }
  /** 前の動きから移る進み具合。1 で移り終えている */
  get blend() {
    const x = this.gapT * this.ease;
    return x >= 9 ? 1 : 1 - (1 + x) * Math.exp(-x);
  }
  /**
   * 腰・足・上体などの補正が、このコマで目標へ近づく割合。
   * 動きを移っている間は、どの補正もつなぎより速くは動かさない。つなぎと補正が別々に跳ねるのを防ぐ
   */
  private follow(rate: number, dt: number) {
    return 1 - Math.exp(-(this.blend < 1 ? Math.min(rate, this.ease) : rate) * dt);
  }
  /** 術で、体ごと横を向いている角度。置く側が向きに足す */ veer = 0;
  private coil = 0;
  private front = 0;
  private tip = 0;
  private glance = 0;
  /** 術の形に合わせて、体の向きと、足を残した腰・背骨・首の回りを決める */
  private sideways(dt: number, snap: boolean) {
    const id = riteOf(this.poseName, this.poseT),
      r = id && RITES[id],
      ease = (v: number, to: number, rate: number) => (snap ? to : v + (to - v) * this.follow(rate, dt));
    this.veer = ease(this.veer, r?.veer ?? 0, 9);
    this.coil = ease(this.coil, r?.coil ?? 0, 15);
    this.glance = ease(this.glance, r?.look ?? 0, 13);
    this.front = ease(this.front, r?.square ? 1 : 0, 14);
    if (this.front > 0.002) this.square(this.front);
    this.tip = ease(this.tip, r?.tip ?? 0, 22);
    if (Math.abs(this.tip) > 0.002) this.lean.premultiply(Q.setFromAxisAngle(RIGHT, this.tip));
    if (this.coil < 0.002 && this.glance < 0.002) return;
    this.lean.premultiply(Q.setFromAxisAngle(UP, this.coil * 0.3));
    for (const b of [1, 2]) this.bones[b].quaternion.premultiply(Q.setFromAxisAngle(UP, this.coil * 0.35));
    for (const b of [TRUNK[2], TRUNK[3]])
      this.bones[b].quaternion.premultiply(Q.setFromAxisAngle(UP, this.glance * 0.5));
  }
  /** 腰・胸・顔の順に、横へ向いている分だけ戻して正面へ向ける。前後左右の傾きは変えない */
  private square(k: number) {
    const turn = (q: THREE.Quaternion, w: number) =>
      q.premultiply(
        Q.setFromAxisAngle(UP, -Math.atan2(2 * (QA.x * QA.z + QA.w * QA.y), 1 - 2 * (QA.x ** 2 + QA.y ** 2)) * w),
      );
    QA.copy(this.lean);
    turn(this.lean, k);
    // 胸は背骨と胸で、顔は首と頭で半分ずつ。2回目で、残りを取り切る
    for (const [a, b] of [
      [TRUNK[0], TRUNK[1]],
      [TRUNK[2], TRUNK[3]],
    ]) {
      const base = QB.copy(this.lean);
      if (a === TRUNK[2]) base.multiply(this.bones[TRUNK[0]].quaternion).multiply(this.bones[TRUNK[1]].quaternion);
      for (const w of [0.5, 1]) {
        QA.copy(base).multiply(this.bones[a].quaternion).multiply(this.bones[b].quaternion);
        turn(this.bones[w < 1 ? a : b].quaternion, k * w);
      }
    }
  }
  /** 武器の系統ごとの、上体の折れの上限 */ posture: Posture | null = null;
  private straight = 0;
  /** 攻撃と構えの間、上体の折れを上限までに抑える。宙返りは元のまま */
  private upright(dt: number, snap: boolean) {
    const n = this.poseName,
      hit = n.startsWith('swing:'),
      want = this.posture && CHECK.clamp && (hit ? rooted(n) : guardPose(n) || n === 'parry' || n === 'charge') ? 1 : 0;
    this.straight = snap ? want : this.straight + (want - this.straight) * this.follow(20, dt);
    if (this.posture && this.straight > 0.01)
      clampPosture(
        this.lean,
        TRUNK.map((b) => this.bones[b].quaternion),
        this.posture,
        this.straight,
      );
  }
  /** 腰を起こした高さ */ private tall = 0;
  /** 脚の補正の効き具合。動きが替わる所で、少しずつ入れたり切ったりする */ private firm = 0;
  /** 左右の足：留めた場所（世界）と、元の動きからのずれ */
  private feet = [0, 1].map(() => ({ on: false, step: 0, x: 0, z: 0, dx: 0, dz: 0, sx: 0, sz: 0 }));
  /**
   * 腰を起こし、床についた足をその場に留める。足首の場所と向きを決めてから、太ももとすねの角度を合わせる。
   * 元の動きは腰を深く落としたものが多く、脚の長い体型ではへっぴり腰に見えるため
   */
  private stand(dt: number, snap: boolean, jumped: boolean) {
    const hold = rooted(this.poseName),
      bias = this.stance?.kneeBendBias,
      k = Math.min(1, crouch(this.poseName, bias) + Math.max(0, this.load) * CHAIN.sink);
    if (!hold && this.tall < 0.002 && !this.feet.some((f) => f.on || Math.abs(f.dx) + Math.abs(f.dz) > 0.002)) return;
    const g = this.group,
      s = Math.sin(g.rotation.y),
      c = Math.cos(g.rotation.y),
      hip: THREE.Vector3[] = [],
      foot: THREE.Vector3[] = [],
      full: number[] = [];
    let raise = 9,
      low = 9;
    LEGS.forEach(([h, n, f], i) => {
      Q.copy(this.lean).multiply(this.bones[h].quaternion);
      const a = (foot[i] = FOOT[i].copy(this.rest[h]).applyQuaternion(this.lean).add(this.at));
      a.y += this.rest[0].y;
      a.add(V.copy(this.rest[n]).applyQuaternion(Q));
      Q.multiply(this.bones[n].quaternion);
      a.add(V.copy(this.rest[f]).applyQuaternion(Q));
      full[i] = this.rest[n].length() + this.rest[f].length();
      low = Math.min(low, a.y);
    });
    this.settle(dt, snap, hold && k < 1, foot);
    LEGS.forEach(([h], i) => {
      hip[i] = HIP[i].copy(this.rest[h]).applyQuaternion(this.lean).add(this.at);
      hip[i].y += this.rest[0].y;
    });
    LEGS.forEach((_, i) => {
      const F = this.feet[i],
        a = foot[i],
        // 床についているか。跳んでいる間は留めない
        down = hold && !jumped && a.y < this.sole[0] + (F.on ? 0.05 : 0.03) && g.position.y < 0.05;
      const wx = g.position.x + (a.x * c + a.z * s) * this.scale,
        wz = g.position.z + (-a.x * s + a.z * c) * this.scale;
      if (down && !F.on && !F.step) {
        F.on = true;
        F.x = wx + F.dx;
        F.z = wz + F.dz;
      }
      if (F.on && down && Math.hypot(F.x - wx, F.z - wz) > STRIDE_MAX) [F.step, F.sx, F.sz] = [STEP_TIME, F.dx, F.dz];
      if (F.on && (!down || F.step)) F.on = false;
      if (F.on) {
        F.dx = F.x - wx;
        F.dz = F.z - wz;
      } else {
        // 踏みかえは、ゆっくり出てゆっくり着く。床を引きずらず、山なりに運ぶ
        F.step = snap || jumped ? 0 : Math.max(0, F.step - dt);
        const x = F.step / STEP_TIME,
          e = snap || jumped ? 0 : Math.exp(-13 * dt);
        if (F.step) {
          const k = x * x * (3 - 2 * x);
          F.dx = F.sx * k;
          F.dz = F.sz * k;
          a.y += 0.07 * Math.sin(Math.PI * x) ** 0.6;
        } else {
          F.dx *= e;
          F.dz *= e;
        }
      }
      a.x += (F.dx * c - F.dz * s) / this.scale;
      a.z += (F.dx * s + F.dz * c) / this.scale;
      // 脚の届く高さまで
      if (a.y < low + 0.09) {
        const d = Math.hypot(a.x - hip[i].x, a.z - hip[i].z),
          v = hip[i].y - a.y,
          r = full[i] * 0.985;
        raise = Math.min(raise, Math.sqrt(Math.max(0, r * r - d * d)) - v, (full[i] - v) * (1 - k));
      }
    });
    // 宙返りなど元の動きのまま見せる技では、足が床にある間だけ効かせる
    const use = hold && (k < 1 || this.feet.some((f) => f.on)) ? 1 : 0;
    // 入れるときは、床についた瞬間から全部効かせる。少しずつ入れると、その間だけ足が床を流れる
    this.firm = snap || use ? use : this.firm * Math.exp(-24 * dt);
    const to = Math.max(-0.12, raise > 8 ? 0 : k < 1 ? raise : Math.min(0, raise));
    this.tall = snap ? to : this.tall + (to - this.tall) * this.follow(to < this.tall ? 22 : 12, dt);
    this.at.y += this.tall;
    LEGS.forEach((l, i) => {
      hip[i].y += this.tall;
      const was = l.slice(0, 3).map((b, j) => WAS[j].copy(this.bones[b].quaternion));
      this.reach(l, hip[i], foot[i]);
      was.forEach((q, j) => this.bones[l[j]].quaternion.copy(q.slerp(this.bones[l[j]].quaternion, this.firm)));
    });
  }
  /** 手付けの姿勢の、腕の骨のいまの向き */ private held: THREE.Quaternion[] = [];
  /** 構えの整え具合（0〜1）と、体重の移り具合 */ private neat = 0;
  private lean2 = 0;
  private pitch = 0;
  /** 足首の場所を決めた後で、武器ごとの足の開き・腰の位置・前傾と、体重の移動を入れる */
  private settle(dt: number, snap: boolean, on: boolean, foot: THREE.Vector3[]) {
    const s = this.stance,
      // 攻撃中は、構えの整え方を弱めて元の動きを優先する
      want = !on || !s ? 0 : guardPose(this.poseName) ? 1 : 0.35,
      ease = (v: number, to: number, r: number) => (snap ? to : v + (to - v) * this.follow(r, dt));
    this.neat = ease(this.neat, want, 9);
    this.lean2 = ease(this.lean2, on ? this.load : 0, 26);
    const w = this.neat;
    if (s && w > 0.002) {
      const x = (foot[0].x + foot[1].x) / 2,
        z = (foot[0].z + foot[1].z) / 2,
        open = 1 + (s.stanceWidth - 1) * w;
      for (const f of foot) {
        f.x = x + (f.x - x) * open;
        f.z = z + (f.z - z) * open;
      }
      this.at.z += s.hipsOffset.z * w;
      this.at.y += s.hipsOffset.y * w;
      // 腰から前へ傾け、顔は相手へ向けたままにする
      // 待ちの構えだけに使う。攻撃中にも足すと、全ての武器でおじぎの形になる
      const tip = guardPose(this.poseName) ? s.hipsOffset.pitch * w : 0;
      this.pitch = ease(this.pitch, tip, 14);
      this.lean.premultiply(Q.setFromAxisAngle(RIGHT, this.pitch));
      this.bones[NECK].quaternion.premultiply(Q.setFromAxisAngle(RIGHT, -this.pitch * 0.8));
    }
    if (Math.abs(this.lean2) > 0.01) {
      const [a, b] = foot[0].z > foot[1].z ? foot : [foot[1], foot[0]],
        to = this.lean2 > 0 ? a : b,
        k = this.lean2 > 0 ? CHAIN.fore * this.lean2 : -CHAIN.back * this.lean2;
      this.at.x += (to.x - this.at.x) * k * 0.6;
      this.at.z += (to.z - this.at.z) * k;
    }
  }
  /** 左手を添える強さと、柄の上の位置 */ private hold2 = 0;
  private along = 0;
  private pull = 0;
  private turned = [0, 1, 2].map(() => new THREE.Quaternion());
  private side = 1;
  private upper = true;
  private wrist = new THREE.Quaternion();
  /** 腕の補正：両手持ちの左手を柄に合わせ、しまう手を運び、指を握る */
  private arms(dt: number, snap: boolean) {
    const g = this.stance?.guide,
      ref = this.poseName,
      busy = !guardPose(ref) && !ref.startsWith('swing:') && ref !== 'parry' && ref !== 'charge';
    const PALM = this.palm.at,
      // 両手の間の最小の幅。長柄は広く、剣は手がそろう幅
      APART = this.palm.w * (g && g[1] > 0.1 ? GRIP.pole : GRIP.pair);
    this.cock.forEach((a, i) => {
      if (a) this.bones[ARM[i][6]].quaternion.multiply(Q.setFromAxisAngle(RIGHT, a));
    });
    let want = 0;
    // 離すときも、手を戻し切るまで続ける
    if (g && this.shaft && (!busy || this.hold2 > 0.01)) {
      // 主の手の先にある柄の、位置と向き（人物の座標）
      this.chainTo(ARM[1], VA, QA);
      const socket = this.shaft.parent!,
        // 柄の上で、主の手のひらの中心が来る点
        o = V.copy(PALM).applyQuaternion(QA).add(VA),
        dir = VC.set(0, 1, 0).applyQuaternion(socket.quaternion).applyQuaternion(QA);
      const from = VD.copy(o);
      this.chainTo(ARM[0], VB, QB);
      // いまの左の手のひらに、いちばん近い柄の上の点。主の手とは重ねない
      const palm = V.set(-PALM.x, PALM.y, PALM.z).applyQuaternion(QB).add(VB);
      let y = Math.max(g[0], Math.min(g[1], palm.sub(from).dot(dir)));
      // 主の手より刃の側か、柄尻の側か。添え始めに決めて、離すまで変えない
      if (this.hold2 < 0.05) this.upper = g[1] >= APART && (y >= 0 || g[0] > -APART);
      if (this.upper) y = Math.max(y, APART);
      else y = Math.min(y, Math.max(g[0], -APART));
      this.along = snap || this.hold2 < 0.02 ? y : this.along + (y - this.along) * (1 - Math.exp(-12 * dt));
      // 手の親指側を柄の向きにそろえ、手のひらが柄に乗る手首の場所を求める
      const thumb = V.set(0, 0, 1).applyQuaternion(QB),
        // 上下どちらに握るかは、添え始めに決めて、離すまで変えない
        sign = this.hold2 < 0.05 ? (this.side = thumb.dot(dir) < -0.2 ? -1 : 1) : this.side;
      Q.setFromUnitVectors(thumb, VE.copy(dir).multiplyScalar(sign));
      QB.premultiply(Q);
      // 手首がくるりと回らないように、前のコマの向きから追いかける
      if (snap || this.hold2 < 0.05) this.wrist.copy(QB);
      else QB.copy(this.wrist.slerp(QB, 1 - Math.exp(-22 * dt)));
      const wrist = VE.copy(dir).multiplyScalar(this.along).add(from);
      wrist.sub(V.set(-PALM.x, PALM.y, PALM.z).applyQuaternion(QB));
      this.chainTo(ARM[0].slice(0, 5), VB, QA);
      const len = this.rest[ARM[0][5]].length() + this.rest[ARM[0][6]].length(),
        gap = wrist.distanceTo(VB) - len * 0.96,
        // 左手が届かない分だけ、柄ごと右手を左肩へ引き寄せる。振っている間は、元の軌道を崩さない量に抑える
        most = busy ? 0 : guardPose(ref) ? PULL : PULL * 0.3,
        pull = Math.max(0, Math.min(most, gap));
      this.pull = snap ? pull : this.pull + (pull - this.pull) * (1 - Math.exp(-14 * dt));
      want = busy ? 0 : Math.max(0, Math.min(1, 1 - ((gap - this.pull) / len - 0.06) * 5));
      if (this.pull > 0.001) {
        const move = VG.copy(VB).sub(wrist).setLength(this.pull);
        wrist.add(move);
        this.chainTo(ARM[1], VA, QE);
        this.grab(1, VH.copy(VA).add(move), QE, 1);
      }
      this.hold2 = snap ? want : this.hold2 + (want - this.hold2) * (1 - Math.exp((want < this.hold2 ? -9 : -14) * dt));
      this.grab(0, wrist, QB, this.hold2);
    } else this.hold2 *= Math.exp(-16 * dt);
    // 添えるときも離すときも、左腕の関節が回る速さを人の範囲に収める
    if (g)
      ARM[0].slice(4).forEach((b, i) => {
        const q = this.bones[b].quaternion,
          was = this.turned[i];
        if (snap) was.copy(q);
        else q.copy(was.rotateTowards(q, SWIVEL * dt));
      });
    this.gesture(dt, snap);
    this.calm(dt, snap);
    this.carry.forEach((c, i) => {
      if (c.k <= 0.001) return;
      // 人物の座標へ直す
      const at = this.group.worldToLocal(VE.copy(c.to));
      this.chainTo(ARM[i], VB, QB);
      // 手のひらが目的の場所に来るように、手首の分だけ手前へ
      at.sub(V.set(i ? PALM.x : -PALM.x, PALM.y, PALM.z).applyQuaternion(QB));
      this.grab(i, at, QB, c.k);
    });
    if (this.grasp !== 'open') {
      const c = this.grasp === 'hilt' ? this.palm.curl : CURL;
      for (const [b, s, n] of FINGERS)
        this.bones[b].quaternion.setFromAxisAngle(AHEAD, s * c[n] * (1 - this.cup * (n ? 0.62 : 0.8)));
    }
    this.fold(dt, snap);
  }
  /** 手のひらの表面の真ん中（世界の座標）。0 が左、1 が右 */
  palmAt(i: number, out: THREE.Vector3) {
    const p = this.palm.at;
    return this.bones[ARM[i][6]].localToWorld(out.set((i ? 1 : -1) * p.x * SURFACE, p.y, p.z));
  }
  /** 術の手の形へ移る度合いと、いまの左右の手 [場所, 向き, ひじ, 指の曲げ] */ private riteK = 0;
  /** 前のコマで、左右の前腕が受け持ったねじれ */ private wring = [0, 0];
  private bow = 0;
  private rite = [0, 1].map(() => ({
    at: new THREE.Vector3(),
    turn: new THREE.Quaternion(),
    pole: new THREE.Vector3(),
    curl: 0,
    keep: false,
  }));
  /** 術の姿勢では、両腕を config/rites.ts の形へ運ぶ。形の間は、いまの場所からなめらかに移る */
  private gesture(dt: number, snap: boolean) {
    const id = riteOf(this.poseName, this.poseT),
      r = id && RITES[id];
    this.riteK = snap ? (r ? 1 : 0) : this.riteK + ((r ? 1 : 0) - this.riteK) * (1 - Math.exp(-(r ? 12 : 9) * dt));
    if (this.riteK < 0.004) {
      this.wring[0] = this.wring[1] = 0;
      return;
    }
    const fresh = snap || (!!r && this.riteK < 0.25 && this.bow === 0),
      e = r ? (fresh ? 1 : 1 - Math.exp(-r.rate * dt)) : 0,
      arm = this.rest[ARM[0][5]].length() + this.rest[ARM[0][6]].length(),
      mid = VH.set(0, 0, 0);
    // 両肩の真ん中
    for (const L of ARM) {
      this.chainTo(L.slice(0, 4), VB, QB);
      mid.add(V.copy(this.rest[L[4]]).applyQuaternion(QB).add(VB).multiplyScalar(0.5));
    }
    if (r) this.bow += (r.bow - this.bow) * e;
    else this.bow *= Math.exp(-9 * dt);
    this.bones[NECK].quaternion.premultiply(Q.setFromAxisAngle(RIGHT, this.bow * this.riteK));
    this.rite.forEach((s, i) => {
      if (r) {
        const h = i ? r.R : r.L,
          m = i ? -1 : 1,
          // 手の骨の向き：+x が手のひら（左手は逆）、-y が指先
          x = VD.set(h.palm[0] * m, h.palm[1], h.palm[2]).normalize(),
          y = VE.set(h.tip[0] * m, h.tip[1], h.tip[2]).negate();
        y.addScaledVector(x, -y.dot(x)).normalize();
        if (!i) x.negate();
        QE.setFromRotationMatrix(M4.makeBasis(x, y, V.crossVectors(x, y)));
        s.turn.slerp(QE, e);
        s.at.lerp(V.set(h.at[0] * m, h.at[1], h.at[2]).multiplyScalar(arm), e);
        s.pole.lerp(V.set(h.elbow[0] * m, h.elbow[1], h.elbow[2]), e);
        s.curl += ((h.curl ?? 0) - s.curl) * e;
        s.keep = h.curl === undefined;
      }
      const p = this.palm.at;
      // 手のひらの表面が、その場所に来るようにする
      const to = VG.copy(s.at)
        .add(VH)
        .sub(V.set((i ? 1 : -1) * p.x * SURFACE, p.y, p.z).applyQuaternion(s.turn));
      this.grab(i, to, s.turn, this.riteK, s.pole);
      for (const [b, sg, n] of FINGERS)
        if (!s.keep && sg === (i ? 1 : -1))
          this.bones[b].quaternion.slerp(Q.setFromAxisAngle(AHEAD, sg * s.curl * (n ? 1.3 : 1)), this.riteK);
    });
  }
  /** 術の形へ移る間と戻る間、腕の骨が1コマで大きく回らないようにする。まだ追いついていなければ続ける */
  private calm(dt: number, snap: boolean) {
    const top = Math.max(0.02, 26 * dt),
      fresh = snap || !this.calming;
    let late = false;
    ARM.forEach((L, i) =>
      [L[4], L[5], L[6]].forEach((b, j) => {
        const q = this.bones[b].quaternion,
          was = this.armWas[i * 3 + j],
          far = was.angleTo(q);
        if (!fresh && far > top) {
          q.copy(was.slerp(q, top / far));
          late = true;
        }
        was.copy(q);
      }),
    );
    this.calming = late || this.riteK >= 0.004;
  }
  private calming = false;
  private armWas = Array.from({ length: 6 }, () => new THREE.Quaternion());
  /** 腰から line の終わりの骨までたどった、付け根の位置と向き（人物の座標） */
  private chainTo(line: number[], at: THREE.Vector3, q: THREE.Quaternion) {
    at.copy(this.at);
    at.y += this.rest[0].y;
    at.z += this.rest[0].z;
    q.copy(this.lean);
    for (let i = 1; i < line.length; i++) {
      at.add(V.copy(this.rest[line[i]]).applyQuaternion(q));
      q.multiply(this.bones[line[i]].quaternion);
    }
  }
  /** 腕を曲げ直して手首を to へ運び、手を turn の向きにする。k は強さ、pole はひじを逃がす向き */
  private grab(side: number, to: THREE.Vector3, turn: THREE.Quaternion, k: number, pole?: THREE.Vector3) {
    const L = ARM[side],
      sho = this.bones[L[4]].quaternion,
      elb = this.bones[L[5]].quaternion,
      wri = this.bones[L[6]].quaternion,
      keep = [sho, elb, wri].map((q, i) => WAS[i].copy(q));
    // 肩の付け根
    this.chainTo(L.slice(0, 4), VB, QA);
    const from = VF.copy(this.rest[L[4]]).applyQuaternion(QA).add(VB),
      base = QD.copy(QA),
      a = this.rest[L[5]].length(),
      b = this.rest[L[6]].length(),
      u = QA.multiply(sho),
      d = QC.copy(u).multiply(elb),
      A = VA.copy(this.rest[L[5]]).applyQuaternion(u),
      C = VB.copy(this.rest[L[6]]).applyQuaternion(d),
      axis = VC.crossVectors(A, C);
    if (axis.lengthSq() < 1e-7) axis.set(-1, 0, 0).applyQuaternion(u);
    axis.normalize();
    const reach = Math.max(Math.abs(a - b) + 0.03, soft((a + b) * 0.995, V.copy(to).sub(from).length())),
      bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - reach * reach) / (2 * a * b))));
    d.premultiply(Q.setFromAxisAngle(axis, bend - A.angleTo(C)));
    C.copy(this.rest[L[6]]).applyQuaternion(d).add(A).normalize();
    Q.setFromUnitVectors(C, V.copy(to).sub(from).normalize());
    u.premultiply(Q);
    d.premultiply(Q);
    if (pole) {
      // 肩から手首への線を軸に、ひじを pole の側へ回す
      const line = V.copy(to).sub(from).normalize(),
        now = A.copy(this.rest[L[5]]).applyQuaternion(u).projectOnPlane(line),
        aim = C.copy(pole).projectOnPlane(line);
      if (now.lengthSq() > 1e-8 && aim.lengthSq() > 1e-8) {
        const a = now.angleTo(aim) * Math.sign(now.cross(aim).dot(line) || 1);
        Q.setFromAxisAngle(line, a);
        u.premultiply(Q);
        d.premultiply(Q);
      }
    }
    sho.copy(base.invert().multiply(u));
    elb.copy(Q.copy(u).invert().multiply(d));
    wri.copy(Q.copy(d).invert().multiply(turn));
    if (pole) {
      // 手首のねじれの半分は、前腕で受け持つ
      const bone = A.copy(this.rest[L[6]]).normalize(),
        s = wri.w < 0 ? -1 : 1,
        raw = Math.atan2((wri.x * bone.x + wri.y * bone.y + wri.z * bone.z) * s, wri.w * s),
        // ねじれが半周を越えても、前のコマに近い側を選んで、前腕が急に裏返らないようにする
        near = raw + Math.PI * Math.round((this.wring[side] - raw) / Math.PI),
        half = (this.wring[side] = Math.abs(near) < 2.2 ? near : raw);
      elb.multiply(Q.setFromAxisAngle(bone, half));
      wri.premultiply(Q.invert());
    }
    keep.forEach((q, i) => {
      const o = [sho, elb, wri][i];
      // 真後ろを向くほど離れた手の向きは、回る側が決まらず裏返って見えるので、合わせるのをやめる
      const w = i === 2 ? Math.max(0, Math.min(1, (2.9 - q.angleTo(o)) / 0.9)) : 1;
      o.copy(q.slerp(o, k * w));
    });
  }
  /** その姿勢で、手足の先が体の中心より前へどこまで届くか（m）。踏み込む場所を決めるのに使う */
  ahead(name: string, t = 0) {
    motion(name, t, NEXT);
    let far = 0;
    for (const line of LIMBS) {
      const p = VA.set(0, 0, 0);
      Q.identity();
      line.forEach((b, i) => {
        if (i) p.add(V.copy(this.rest[b]).applyQuaternion(Q));
        Q.multiply(NEXT.q[b]);
      });
      far = Math.max(far, p.z);
    }
    return (far + NEXT.root[2] * this.leg) * this.scale;
  }
  /** 太ももとすねを、足首が to に来る角度にする。ひざの向きと足裏の向きは変えない */
  private reach([h, n, f]: number[], from: THREE.Vector3, to: THREE.Vector3) {
    const thigh = this.bones[h].quaternion,
      shin = this.bones[n].quaternion,
      sole = this.bones[f].quaternion,
      a = this.rest[n].length(),
      b = this.rest[f].length(),
      up = QA.copy(this.lean).multiply(thigh),
      dn = QB.copy(up).multiply(shin),
      keep = QC.copy(dn).multiply(sole),
      A = VA.copy(this.rest[n]).applyQuaternion(up),
      C = VB.copy(this.rest[f]).applyQuaternion(dn),
      axis = VC.crossVectors(A, C),
      // 脚が伸び切る所では、曲げる軸の向きが決まらない。ひざの曲がる向きへ寄せて、逆に折れないようにする
      knee = VD.set(1, 0, 0).applyQuaternion(up),
      sine = axis.length() / (A.length() * C.length());
    axis.addScaledVector(knee, a * b * 0.12);
    if (axis.dot(knee) < 0) axis.addScaledVector(knee, -2 * axis.dot(knee));
    axis.normalize();
    const now = A.angleTo(C) * (sine > 1e-6 && V.crossVectors(A, C).dot(axis) < 0 ? -1 : 1);
    const d = Math.max(Math.abs(a - b) + 0.02, soft((a + b) * 0.995, V.copy(to).sub(from).length())),
      bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b))));
    // ひざの曲がりを合わせてから、脚全体を足首の向きへ振る
    dn.premultiply(Q.setFromAxisAngle(axis, bend - now));
    C.copy(this.rest[f]).applyQuaternion(dn).add(A).normalize();
    Q.setFromUnitVectors(C, V.copy(to).sub(from).normalize());
    up.premultiply(Q);
    dn.premultiply(Q);
    thigh.copy(Q.copy(this.lean).invert().multiply(up));
    shin.copy(Q.copy(up).invert().multiply(dn));
    sole.copy(Q.copy(dn).invert().multiply(keep));
  }
  /** 切り替わる瞬間に、いまの姿勢と勢いを引き継ぐ。TO には新しい動きの最初の姿勢が入っている */
  private inherit(move: boolean, step: number, dt: number) {
    this.ease = Math.max(9, Math.min(22, this.rate * 0.55));
    this.gapT = 0;
    const h = this.wasDt,
      lim = (v: THREE.Vector3, m: number) => (v.length() > m ? v.setLength(m) : v);
    // 新しい動きの勢いを引いておくと、つないだ直後の速さが、直前の速さと一致する
    if (!move) this.read(this.poseName, this.poseT + 1 / 60, NEXT, this.braced);
    const pace = step > 0 && dt > 0 && step < 0.1 ? step / dt : 1;
    for (let i = 0; i < BONES.length; i++) {
      const now = this.now.q[i];
      log(Q.copy(TO.q[i]).invert().premultiply(now), this.gap[i]);
      const v = this.rush[i];
      if (h > 0) log(Q.copy(this.was.q[i]).invert().premultiply(now), v).multiplyScalar(1 / h);
      else v.set(0, 0, 0);
      if (!move) v.addScaledVector(log(Q.copy(TO.q[i]).invert().premultiply(NEXT.q[i]), V), -60 * pace);
      lim(v, SPIN);
    }
    const n = this.now.root,
      w = this.was.root;
    this.slip.set(n[0] - TO.root[0], n[1] - TO.root[1], n[2] - TO.root[2]);
    if (h > 0) lim(this.slipV.set(n[0] - w[0], n[1] - w[1], n[2] - w[2]).multiplyScalar(1 / h), 5);
    else this.slipV.set(0, 0, 0);
  }
  /** 両足のかかととつま先のうち、最も低い点の高さ */
  private lowest() {
    let low = Infinity;
    for (const [h, n, f, t] of LEGS) {
      const o = SOLE[0].copy(this.rest[h]).applyQuaternion(this.lean);
      Q.copy(this.lean).multiply(this.bones[h].quaternion);
      o.add(V.copy(this.rest[n]).applyQuaternion(Q));
      Q.multiply(this.bones[n].quaternion);
      o.add(V.copy(this.rest[f]).applyQuaternion(Q));
      Q.multiply(this.bones[f].quaternion);
      low = Math.min(low, o.y + V.set(0, -this.sole[0], -0.04).applyQuaternion(Q).y);
      o.add(V.copy(this.rest[t]).applyQuaternion(Q));
      Q.multiply(this.bones[t].quaternion);
      low = Math.min(low, o.y + V.set(0, -this.sole[1], 0.05).applyQuaternion(Q).y);
    }
    return low + this.rest[0].y;
  }
  /** 人の形をしていないロボットは、手で決めた角度で動かす */
  private hand(k: number) {
    const p: Pose = (POSES[this.poseName] ?? POSES.robot)(this.poseT);
    this.bones.forEach((b, i) => {
      if (i === 0) return;
      const r = p[b.name];
      b.quaternion.slerp(Q.setFromEuler(E.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0)), k);
    });
    const o = p.root ?? [0, 0, 0],
      z = this.off;
    this.off = z.map((v, i) => v + (o[i] - v) * Math.min(1, k * 1.6));
  }

  /** 歩く1周（rows 行）と立ち姿（最後の1行）の、骨の行列を書き出す */
  bakeWalk(rows: number, put: (row: number, bone: number, e: number[]) => void) {
    const sk = (this.group.children[0] as THREE.SkinnedMesh).skeleton,
      M = new THREE.Matrix4();
    let go = 1;
    for (let r = 0; r <= rows; r++) {
      go = gait('walk', r / rows, r < rows ? 1.2 : 0, 0.4, this.now);
      this.now.q.forEach((q, i) => {
        if (i) this.bones[i].quaternion.copy(q);
        else this.lean.copy(q);
      });
      this.at.fromArray(this.now.root).multiplyScalar(this.leg);
      this.at.y -= this.lowest() + this.at.y;
      const b = this.bones[0];
      b.position.set(this.at.x, this.rest[0].y + this.at.y, this.rest[0].z + this.at.z);
      b.quaternion.copy(this.lean);
      this.group.updateMatrixWorld(true);
      this.bones.forEach((q, i) => put(r, i, M.multiplyMatrices(q.matrixWorld, sk.boneInverses[i]).elements));
    }
    return go * this.leg;
  }

  /** 決まった姿勢を seconds 秒ぶん書き出す。最後の1行は同じ姿勢の始まり */
  bakePose(name: string, seconds: number, rows: number, put: (row: number, bone: number, e: number[]) => void) {
    const sk = (this.group.children[0] as THREE.SkinnedMesh).skeleton,
      M = new THREE.Matrix4();
    for (let r = 0; r <= rows; r++) {
      motion(name, r < rows ? (r / rows) * seconds : 0, this.now);
      this.now.q.forEach((q, i) => {
        if (i) this.bones[i].quaternion.copy(q);
        else this.lean.copy(q);
      });
      this.at.fromArray(this.now.root).multiplyScalar(this.leg);
      this.at.y -= this.lowest() + this.at.y;
      const b = this.bones[0];
      b.position.set(this.at.x, this.rest[0].y + this.at.y, this.rest[0].z + this.at.z);
      b.quaternion.copy(this.lean);
      this.group.updateMatrixWorld(true);
      this.bones.forEach((q, i) => put(r, i, M.multiplyMatrices(q.matrixWorld, sk.boneInverses[i]).elements));
    }
  }

  dispose() {
    this.body?.wear(null);
    this.group.removeFromParent();
    const m = this.group.children[0] as THREE.SkinnedMesh;
    if (!m.geometry.userData.shared) m.geometry.dispose();
    m.skeleton.dispose();
    this.toon.dispose();
    this.line.dispose();
    this.fluff?.dispose();
  }
}
