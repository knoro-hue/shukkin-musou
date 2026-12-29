import * as THREE from 'three';
import type { VRM, VRMHumanBoneName, VRMSpringBoneJoint } from '@pixiv/three-vrm';
import { HAIR_FLOW, HAIR_MARK } from './materials';
import type { CharModel } from './rig';
import { caster } from './shade';
import { Springs, still, type Sway } from './spring';
import { bundles } from './strands';
import { mean, type Bare } from './people';
import { makeCanvas } from './textures';
import { TRIMS } from '../config/avatars';
import { isTouch } from './tier';

/**
 * 主人公に着せる VRM モデル。ゲームの骨（rig.ts）の動きを毎コマ VRM の人型の骨へ写し、手と足の位置を合わせる。
 * 歩く・走る・技・武器の握り・カメラは元の骨のまま動くので、どの VRM でも同じ動きになる。
 * 髪や服の揺れは VRM に入っている設定（SpringBone）を vrm.update() で動かす
 */
const SIDES = [
    ['L', 'left'],
    ['R', 'right'],
  ] as const,
  Z = new THREE.Vector3(0, 0, 1),
  /** 腕を下ろしたゲームの基準姿勢から、VRM の T ポーズへ直す角度（rad）。素材を作ったときの角度と同じ（tools/people/bake.py） */
  DOWN = { clav: 0.16, arm1: 1.46, arm2: 1.53, hand: 1.53, fing1: 1.62, fing2: 1.84 },
  /** ゲームの骨 → VRM の骨。角度は [親, 自分] の、下ろした分 */
  MAP: [string, VRMHumanBoneName, number, number][] = [
    ['spine', 'spine', 0, 0],
    ['torso', 'chest', 0, 0],
    ['neck', 'neck', 0, 0],
    ['head', 'head', 0, 0],
    ...SIDES.flatMap(([s, side]): [string, VRMHumanBoneName, number, number][] => {
      const k = s === 'L' ? -1 : 1,
        D = Object.fromEntries(Object.entries(DOWN).map(([n, a]) => [n, a * k])) as typeof DOWN;
      return [
        [`clav${s}`, `${side}Shoulder`, 0, D.clav],
        [`arm${s}1`, `${side}UpperArm`, D.clav, D.arm1],
        [`arm${s}2`, `${side}LowerArm`, D.arm1, D.arm2],
        [`hand${s}`, `${side}Hand`, D.arm2, D.hand],
        [`leg${s}1`, `${side}UpperLeg`, 0, 0],
        [`leg${s}2`, `${side}LowerLeg`, 0, 0],
        [`foot${s}`, `${side}Foot`, 0, 0],
        [`toe${s}`, `${side}Toes`, 0, 0],
        ...(['Index', 'Middle', 'Ring', 'Little'] as const).flatMap(
          (f): [string, VRMHumanBoneName, number, number][] => [
            [`fing${s}1`, `${side}${f}Proximal`, D.hand, D.fing1],
            [`fing${s}2`, `${side}${f}Intermediate`, D.fing1, D.fing2],
          ],
        ),
      ];
    }),
  ],
  /** ゲームの骨にない指先と親指。[骨, 回す軸, ゆるめたとき, 握ったとき]（左手での角度） */
  TIPS: [string, THREE.Vector3, number, number][] = [
    ...['Index', 'Middle', 'Ring', 'Little'].map((f): [string, THREE.Vector3, number, number] => [
      `${f}Distal`,
      Z,
      -0.22,
      -0.75,
    ]),
    ['ThumbMetacarpal', new THREE.Vector3(1, 0, 0), 0.1, 0.45],
    ['ThumbProximal', new THREE.Vector3(0, 1, 0), 0.12, 0.5],
    ['ThumbDistal', new THREE.Vector3(0, 1, 0), 0.15, 0.8],
  ],
  /** 手足の3つの骨。[付け根, 中, 先]、ゲーム側の先の骨 */
  LIMBS = SIDES.flatMap(([s, side]): [VRMHumanBoneName, VRMHumanBoneName, VRMHumanBoneName, string][] => [
    [`${side}UpperArm`, `${side}LowerArm`, `${side}Hand`, `hand${s}`],
    [`${side}UpperLeg`, `${side}LowerLeg`, `${side}Foot`, `foot${s}`],
  ]),
  /** 街の強い日差しで白飛びさせないための、明るさの倍率と上限。色味は変えない */ TONE = {
    gain: '.68',
    knee: '.46',
    top: '.93',
  },
  /** 髪の骨に足す風の強さ、束ごとのやわらかさの幅 */ BREEZE = { wind: 5, soft: [0.85, 1.25], drag: [1.05, 1.5] },
  /** 体の移動のうち、揺れに伝えない割合。[髪, 服] */ CARRY = [0.68, 0.92],
  /** これより大きく離れたら、飛んだとみなして揺れを止める（m） */ JUMP = 0.8,
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  T = new THREE.Vector3(),
  U = new THREE.Vector3(),
  V = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  END = new THREE.Quaternion(),
  U2 = new THREE.Matrix4();

/** 世界の向きで dq だけ回す */
const turn = (o: THREE.Object3D, dq: THREE.Quaternion) => {
  o.getWorldQuaternion(Q2).premultiply(dq);
  o.quaternion.copy(o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(Q2));
  o.updateMatrixWorld(true);
};
/** 付け根 a・中 b を回し、先 c を to へ届かせる。曲がる面は変えない */
export function reachTo(a: THREE.Object3D, b: THREE.Object3D, c: THREE.Object3D, to: THREE.Vector3) {
  a.getWorldPosition(A);
  b.getWorldPosition(B);
  c.getWorldPosition(C);
  const p = A.distanceTo(B),
    q = B.distanceTo(C),
    d = Math.min(Math.max(A.distanceTo(to), Math.abs(p - q) + 1e-4), (p + q) * 0.9995),
    now = U.copy(A).sub(B).angleTo(V.copy(C).sub(B)),
    want = Math.acos(THREE.MathUtils.clamp((p * p + q * q - d * d) / (2 * p * q), -1, 1));
  U.cross(V);
  // まっすぐ伸びていて曲がる面が決まらないときは、そのまま向きだけを合わせる
  if (U.lengthSq() > 1e-10) turn(b, Q.setFromAxisAngle(U.normalize(), want - now));
  a.getWorldPosition(A);
  c.getWorldPosition(C);
  turn(a, Q.setFromUnitVectors(C.sub(A).normalize(), V.copy(to).sub(A).normalize()));
}

/** 毛束に骨を入れる条件。top は動き始めの高さ（頭の付け根から、m）、short はこれより短い束を飛ばす長さ、whole は束とみなさない頂点数、fat は束とみなさない太さ、most・phone は束の数の上限 */
const SOW = { top: 0.13, short: 0.035, whole: 2500, fat: 0.13, most: 140, phone: 90 };
const nameOf = (m: THREE.SkinnedMesh) => [m.name, ...[m.material].flat().map((q) => q.name)].join();
/** 頭皮に貼った下地の髪（VRoid の HairBack）は、揺らさない */
const isHairMesh = (m: THREE.SkinnedMesh) => /hair|髪/i.test(nameOf(m)) && !/hairback/i.test(nameOf(m));
/** 束の頂点を、いちばん強く動かしている骨 */
const strongest = (m: THREE.SkinnedMesh, ids: number[]) => {
  const sk = m.geometry.getAttribute('skinIndex'),
    wt = m.geometry.getAttribute('skinWeight');
  let best = 0,
    at = 0;
  for (let k = 0; k < 4; k++)
    if (wt.getComponent(ids[0], k) > best) ((best = wt.getComponent(ids[0], k)), (at = sk.getComponent(ids[0], k)));
  return at;
};
/** 染めた髪の模様の濃さ。1 で元のまま、小さいほど毛先まで明るい */
const DYE_LIFT = 0.42;
type MToon = THREE.ShaderMaterial & { color?: THREE.Color; shadeColorFactor?: THREE.Color; map?: THREE.Texture | null };
/** 貼り絵の、だいたいの明るさ */
const lightOf = (t?: THREE.Texture | null) => {
  if (!t?.image) return 1;
  const [r, g, b] = sample(t, 0, 0, 1, 1);
  return Math.max(0.15, new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace).g);
};
const sample = (t: THREE.Texture, x: number, y: number, w: number, h: number) => {
  const im = t.image as HTMLImageElement,
    [, g] = makeCanvas(8, 8);
  g.drawImage(im, im.width * x, im.height * y, im.width * w, im.height * h, 0, 0, 8, 8);
  return mean(g.getImageData(0, 0, 8, 8).data);
};
/** 顔の貼り絵の、ひたいの肌の色 */
const tintOf = (m: THREE.SkinnedMesh) => {
  const q = [m.material].flat()[0] as MToon;
  if (!q.map?.image) return new THREE.Color(1, 1, 1);
  return new THREE.Color()
    .setRGB(...sample(q.map, 0.42, 0.22, 0.16, 0.12), THREE.SRGBColorSpace)
    .multiply(q.color ?? new THREE.Color(1, 1, 1));
};
/** 使う部品。all＝全部、body＝髪のほか全部、head＝顔と髪、face＝顔、hair＝髪 */
export type Part = 'all' | 'body' | 'head' | 'face' | 'hair';
const isHairPart = (m: THREE.SkinnedMesh) => /hair|髪/i.test(nameOf(m));
/** VRM の1体から、使う部品だけを取り出した層。ゲームの骨の動きを写して動かす */
export class VrmBody {
  /** ゲームのモデルの下に入れる入れ物。行列を更新するたびに、骨の動きを写す */
  readonly group = new THREE.Group();
  /** いま着ているモデル */ host: CharModel | null = null;
  readonly name: string;
  private flash = { value: new THREE.Vector4() };
  private glow = { value: new THREE.Color(0) };
  private dark = { value: 0 };
  /** 束ごとのしなり。ゲームの骨に付いたばね（spring.ts）の値を借りる */ private sway = {
    uHair: { value: still().hair.value },
    uLag: { value: still().lag.value },
    uBreath: { value: 0 },
    uTurned: { value: 1 },
    uWave: { value: 0.6 },
  };
  /** 髪の揺れの骨と、元の重力、風の受け方 */
  private locks: {
    set: { gravityPower: number; gravityDir: THREE.Vector3 };
    pull: THREE.Vector3;
    seed: number;
    depth: number;
  }[] = [];
  /** 揺れを数える基準の場所。体の移動の一部だけ付いて動かし、走っても髪と服が暴れないようにする。[髪, 服] */
  private bases = [new THREE.Object3D(), new THREE.Object3D()];
  private pending = 0;
  private last = new THREE.Vector3(NaN);
  private busy = false;
  private wind: Sway | null = null;
  private old: boolean;
  private bones: { from: string; to: THREE.Object3D; pre: THREE.Quaternion; post: THREE.Quaternion }[];
  private tips: { to: THREE.Object3D; axis: THREE.Vector3; open: number; shut: number }[];
  private limbs: [THREE.Object3D, THREE.Object3D, THREE.Object3D, string][];
  private hips: THREE.Object3D;
  private rest: THREE.Vector3;
  private headY: number;
  private ankle: number;

  /** 毛束ごとに入れた骨の数 */ added = 0;

  constructor(
    private vrm: VRM,
    private Joint: typeof VRMSpringBoneJoint,
    readonly part: Part = 'all',
    /** 用意したモデルの id */ readonly id = '',
  ) {
    const h = vrm.humanoid,
      at = (n: VRMHumanBoneName) => h.getNormalizedBoneNode(n),
      meta = vrm.meta as { metaVersion?: string; title?: string; name?: string };
    this.old = meta.metaVersion === '0';
    this.name = (this.old ? meta.title : meta.name)?.trim() || 'VRM';
    this.bones = MAP.flatMap(([from, n, up, own]) => {
      const to = at(n);
      return to
        ? [
            {
              from,
              to,
              pre: new THREE.Quaternion().setFromAxisAngle(Z, -up),
              post: new THREE.Quaternion().setFromAxisAngle(Z, own),
            },
          ]
        : [];
    });
    this.tips = SIDES.flatMap(([s, side]) =>
      TIPS.flatMap(([n, axis, open, shut]) => {
        const to = at(`${side}${n}` as VRMHumanBoneName),
          // 右手は左右を入れ替える。前後の軸と縦の軸は、回る向きが逆になる
          k = s === 'R' && axis.x === 0 ? -1 : 1;
        return to ? [{ to, axis, open: open * k, shut: shut * k }] : [];
      }),
    );
    this.limbs = LIMBS.map(([a, b, c, g]) => [at(a)!, at(b)!, at(c)!, g]);
    this.hips = at('hips')!;
    this.rest = this.hips.position.clone();
    vrm.scene.updateMatrixWorld(true);
    this.headY = at('head')!.getWorldPosition(A).y;
    this.ankle = at('leftFoot')!.getWorldPosition(A).y;
    this.group.add(vrm.scene);
    this.prune();
    if (part !== 'face' && part !== 'body') this.sow();
    this.loosen();
    this.dress();
    // 描く直前の行列の更新に合わせて、骨を写す。元の骨は先に更新済み（rig.ts で前に入れてある）
    this.group.updateMatrixWorld = (force?: boolean) => {
      THREE.Group.prototype.updateMatrixWorld.call(this.group, force);
      if (this.busy || !this.host) return;
      this.busy = true;
      this.follow(this.host);
      this.busy = false;
    };
  }

  /** 頭の付け根から頭頂まで */ private top = 0.2;
  /** 顔の肌の色 */ readonly skin = new THREE.Color(1, 1, 1);
  /** 使わない部品と、その揺れの骨を外す */
  private prune() {
    const head = this.vrm.humanoid.getRawBoneNode('head'),
      neck = this.vrm.humanoid.getRawBoneNode('neck'),
      from = head!.getWorldPosition(new THREE.Vector3()).y,
      gone: THREE.SkinnedMesh[] = [];
    let hi = 0;
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const name = nameOf(m),
        hair = isHairPart(m),
        face = /^Face|FACE|EYE|_Face_/.test(name),
        body = /Body_\d+_SKIN/.test(name);
      if (/_Face_\d+_SKIN/.test(name)) {
        this.skin.copy(tintOf(m));
        m.geometry.computeBoundingBox();
      }
      if (body || face) {
        const p = m.geometry.getAttribute('position'),
          idx = m.geometry.index!.array;
        for (let i = 0; i < idx.length; i += 9) hi = Math.max(hi, p.getY(idx[i]));
      }
      const want =
        this.part === 'all' ||
        (this.part === 'body' && !hair) ||
        (this.part === 'hair' && hair) ||
        (this.part === 'face' && (face || body)) ||
        (this.part === 'head' && (face || body || hair));
      if (!want) gone.push(m);
      else if (body && (this.part === 'face' || this.part === 'head')) this.behead(m, head!, neck);
    });
    if (hi > from) this.top = hi - from;
    for (const m of gone) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    if (this.part === 'all') return;
    const springs = this.vrm.springBoneManager,
      onHead = (b: THREE.Object3D) => {
        for (let o = b.parent; o; o = o.parent) if (o === head) return true;
        return false;
      };
    for (const j of [...(springs?.joints ?? [])])
      if (onHead(j.bone) ? this.part === 'face' || this.part === 'body' : this.part !== 'body') springs!.deleteJoint(j);
  }
  /** 体の肌のうち、首から上だけを残す */
  private behead(m: THREE.SkinnedMesh, head: THREE.Object3D, neck: THREE.Object3D | null) {
    const g = m.geometry,
      idx = g.index!.array,
      sk = g.getAttribute('skinIndex'),
      wt = g.getAttribute('skinWeight'),
      up = m.skeleton.bones.map((b) => {
        for (let o: THREE.Object3D | null = b; o; o = o.parent) if (o === head || o === neck) return true;
        return false;
      }),
      share = (i: number) => {
        let w = 0;
        for (let k = 0; k < 4; k++) if (up[sk.getComponent(i, k)]) w += wt.getComponent(i, k);
        return w;
      },
      out: number[] = [];
    for (let i = 0; i < idx.length; i += 3)
      if (share(idx[i]) + share(idx[i + 1]) + share(idx[i + 2]) > 0.75) out.push(idx[i], idx[i + 1], idx[i + 2]);
    // 首の切り口に、輪郭の線を出さない
    for (const q of [m.material].flat()) {
      const w = (q as THREE.ShaderMaterial).uniforms?.outlineWidthFactor;
      if (w) w.value = 0;
    }
    g.setIndex(out);
    g.clearGroups();
    if (Array.isArray(m.material)) m.material.forEach((_, i) => g.addGroup(0, out.length, i));
  }
  /** 髪とまゆを染める。空なら元の色 */
  dye(hex: string) {
    const c = new THREE.Color(hex || '#fff');
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      for (const q of [m.material].flat() as MToon[]) {
        const key = `${this.id}-${q.name}`,
          brow = /FaceBrow/i.test(q.name);
        if (!q.color || !q.shadeColorFactor || !(brow || /hair|髪/i.test(q.name)) || TRIMS.test(key)) continue;
        const was = (q.userData.was ??= [q.color.clone(), q.shadeColorFactor.clone()]) as THREE.Color[];
        const lift = q.userData.lift as { value: number } | undefined;
        if (lift) lift.value = hex ? DYE_LIFT : 0;
        if (!hex) {
          q.color.copy(was[0]);
          q.shadeColorFactor.copy(was[1]);
          continue;
        }
        // 用意したモデルの模様は白黒。色の付いた模様のモデルは、元の明るさで割ってから掛ける
        const k =
          (brow ? 0.55 : /HairBack/i.test(q.name) ? 0.72 : /HAIR_02/.test(q.name) ? 0.86 : 1) /
          (this.id ? 1 : lightOf(q.map));
        q.color.copy(c).multiplyScalar(k);
        // 影は、同じ色みのまま少し鮮やかに沈める
        q.shadeColorFactor.setRGB(c.r ** 1.25 * 0.62 * k, c.g ** 1.4 * 0.58 * k, c.b ** 1.2 * 0.66 * k);
      }
    });
  }

  /**
   * 毛束の1本ごとに、揺れの骨を入れ直す。素材の骨は十数本しかなく、何本もの毛束がひとまとめに動くため。
   * 毛束の中心に沿って骨を並べ、近くにある元の骨から硬さと当たり判定を受け継ぐ
   */
  private sow() {
    const springs = this.vrm.springBoneManager,
      head = this.vrm.humanoid.getRawBoneNode('head');
    if (!springs || !head) return;
    this.vrm.scene.updateMatrixWorld(true);
    const under = (o: THREE.Object3D | null) => {
        for (let q = o?.parent; q; q = q.parent) if (q === head) return true;
        return false;
      },
      own = [...springs.joints].filter((j) => under(j.bone)),
      base = head.getWorldPosition(new THREE.Vector3()),
      spots = own.map((j) => j.bone.getWorldPosition(new THREE.Vector3())),
      meshes: THREE.SkinnedMesh[] = [],
      kept = new Set<THREE.Object3D>();
    if (!own.length) return;
    this.vrm.scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
    /** 1束ぶん：長さと、中心の道筋を求めるための頂点 */
    const locks: { m: THREE.SkinnedMesh; ids: number[]; at: Float32Array; hi: number; lo: number }[] = [];
    for (const m of meshes) {
      const g = m.geometry,
        pos = g.getAttribute('position');
      if (!g.index || !isHairMesh(m)) continue;
      const at = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) m.localToWorld(m.getVertexPosition(i, V)).toArray(at, i * 3);
      for (const ids of bundles(at, g.index.array, () => true)) {
        let hi = -9,
          lo = 9;
        for (const i of ids) {
          hi = Math.max(hi, at[i * 3 + 1]);
          lo = Math.min(lo, at[i * 3 + 1]);
        }
        hi = Math.min(hi, base.y + SOW.top);
        // 頭を包む土台や、短い毛は、元の骨のままにする
        const xs = ids.map((i) => at[i * 3]),
          zs = ids.map((i) => at[i * 3 + 2]),
          fat = Math.max(...xs) - Math.min(...xs) > SOW.fat && Math.max(...zs) - Math.min(...zs) > SOW.fat;
        if (fat || ids.length > SOW.whole || ids.length < 8 || hi - lo < SOW.short) continue;
        locks.push({ m, ids, at, hi, lo });
      }
    }
    // 長い束から順に、上限まで
    locks.sort((a, b) => b.hi - b.lo - (a.hi - a.lo));
    locks.length = Math.min(locks.length, isTouch() ? SOW.phone : SOW.most);
    const grown = new Map<THREE.SkinnedMesh, { root: number; bones: THREE.Bone[]; inv: THREE.Matrix4[] }>();
    for (const { m, ids, at, hi, lo } of locks) {
      const n = hi - lo > 0.26 ? 4 : hi - lo > 0.12 ? 3 : 2,
        mid = Array.from({ length: n + 1 }, () => new THREE.Vector3()),
        sum = new Array<number>(n + 1).fill(0);
      for (const i of ids) {
        const u = ((hi - at[i * 3 + 1]) / (hi - lo)) * n;
        for (let k = 0; k <= n; k++) {
          const w = Math.max(0, 1 - Math.abs(u - k) * 1.6);
          if (w) mid[k].addScaledVector(V.fromArray(at, i * 3), w);
          sum[k] += w;
        }
      }
      // 頂点の少ない段は、前後からつなぐ
      mid.forEach((p, k) =>
        sum[k] > 0 ? p.divideScalar(sum[k]) : p.copy(mid[Math.max(0, k - 1)]).setY(hi - ((hi - lo) * k) / n),
      );
      if (mid.some((p, k) => k && p.distanceTo(mid[k - 1]) < 0.004)) continue;
      // 頭の骨と同じ「形 → 立ち姿」の変換を、新しい骨にも持たせる
      const h = strongest(m, ids),
        bind = new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[h].matrixWorld, m.skeleton.boneInverses[h]);
      let set = grown.get(m);
      if (!set) {
        const g = m.geometry,
          sk = g.getAttribute('skinIndex'),
          wt = g.getAttribute('skinWeight'),
          // ほかの部品と共有していることがあるので、書き込む前に自分の分を作る
          sk2 = new Uint16Array(sk.count * 4),
          wt2 = new Float32Array(sk.count * 4);
        for (let i = 0; i < sk.count; i++)
          for (let k = 0; k < 4; k++) {
            sk2[i * 4 + k] = sk.getComponent(i, k);
            wt2[i * 4 + k] = wt.getComponent(i, k);
          }
        g.setAttribute('skinIndex', new THREE.BufferAttribute(sk2, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(wt2, 4));
        set = {
          root: m.skeleton.bones.length,
          bones: [...m.skeleton.bones, head as THREE.Bone],
          inv: [...m.skeleton.boneInverses.map((q) => q.clone()), head.matrixWorld.clone().invert().multiply(bind)],
        };
        grown.set(m, set);
      }
      let near = 0;
      spots.forEach((p, k) => p.distanceToSquared(mid[1]) < spots[near].distanceToSquared(mid[1]) && (near = k));
      const like = own[near],
        first = set.bones.length,
        chain: THREE.Bone[] = [];
      let up: THREE.Object3D = head;
      for (const p of mid) {
        const b = new THREE.Bone();
        up.add(b);
        up.updateMatrixWorld(true);
        b.position.copy(up.worldToLocal(V.copy(p)));
        b.updateMatrixWorld(true);
        chain.push(b);
        up = b;
      }
      for (const b of chain) {
        set.bones.push(b);
        set.inv.push(b.matrixWorld.clone().invert().multiply(bind));
      }
      for (let k = 0; k < n; k++) {
        const j = new this.Joint(
          chain[k],
          chain[k + 1],
          {
            ...like.settings,
            // 短い毛束ほど硬く、根元は先より硬い。短髪がめくれたり、前髪が顔をふさいだりしない
            stiffness:
              Math.max(0.6, like.settings.stiffness) *
              THREE.MathUtils.lerp(4.2, 1, THREE.MathUtils.smoothstep(hi - lo, 0.06, 0.34)) *
              (k ? 1 : 1.9),
            dragForce: Math.max(
              like.settings.dragForce,
              THREE.MathUtils.lerp(0.62, 0.4, THREE.MathUtils.smoothstep(hi - lo, 0.06, 0.34)),
            ),
            hitRadius: Math.min(like.settings.hitRadius, 0.012) * 0.5,
            gravityDir: like.settings.gravityDir.clone(),
          },
          like.colliderGroups,
        );
        j.setInitState();
        springs.addJoint(j);
      }
      this.added += n;
      // 頂点は、前後2つの骨の間でなめらかに受け持つ。根元は頭に固定
      const sk = m.geometry.getAttribute('skinIndex'),
        wt = m.geometry.getAttribute('skinWeight'),
        { root } = set;
      for (const i of ids) {
        const u = Math.max(0, (hi - at[i * 3 + 1]) / (hi - lo)) * n,
          k = Math.min(n - 1, Math.floor(u)),
          f = u - k,
          a = f < 0.5 ? k - 1 : k,
          w = f < 0.5 ? 0.5 + f : k === n - 1 ? 1 : 1.5 - f,
          [p, q, x] = f < 0.5 ? [a, k, 1 - w] : [k, k + 1, w],
          held = at[i * 3 + 1] >= hi;
        sk.setXYZW(i, p < 0 || held ? root : first + p, held ? root : first + Math.min(q, n - 1), 0, 0);
        wt.setXYZW(i, held ? 1 : x, held ? 0 : 1 - x, 0, 0);
      }
      sk.needsUpdate = wt.needsUpdate = true;
    }
    for (const [m, { bones, inv }] of grown) m.bind(new THREE.Skeleton(bones, inv), m.bindMatrix);
    // もう何も動かしていない元の髪の骨は、計算から外す
    for (const m of meshes) {
      const sk = m.geometry.getAttribute('skinIndex'),
        wt = m.geometry.getAttribute('skinWeight');
      for (let i = 0; i < sk.count; i++)
        for (let k = 0; k < 4; k++) if (wt.getComponent(i, k) > 0.01) kept.add(m.skeleton.bones[sk.getComponent(i, k)]);
    }
    for (const j of own) {
      let used = false;
      j.bone.traverse((o) => (used ||= kept.has(o)));
      if (!used) springs.deleteJoint(j);
    }
  }
  /** 髪の揺れの骨に、房ごとの個体差を付ける。頭より下に付く、胸や服の設定は変えない */
  private loosen() {
    const head = this.vrm.humanoid.getRawBoneNode('head'),
      seeds = new Map<THREE.Object3D, number>(),
      limbs = new Set(
        (['Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot'] as const).flatMap((n) =>
          SIDES.map(([, side]) => this.vrm.humanoid.getRawBoneNode(`${side}${n}`)),
        ),
      ),
      limbOf = (b: THREE.Object3D) => {
        for (let o = b.parent; o; o = o.parent) if (limbs.has(o as THREE.Bone)) return o;
        return null;
      };
    for (const j of this.vrm.springBoneManager?.joints ?? []) {
      let top: THREE.Object3D = j.bone,
        depth = 0;
      while (top.parent && top.parent !== head) {
        top = top.parent;
        depth++;
      }
      const ours = !!head && top.parent === head;
      // 袖や裾のように手足に付く布は、その手足を基準にする。速く振っても、取り残されて裂けない
      if (!j.center) j.center = ours ? this.bases[0] : (limbOf(j.bone) ?? this.bases[1]);
      if (!ours) continue;
      const seed = seeds.get(top) ?? ((seeds.size + 1) * 0.61803) % 1,
        { settings: q } = j;
      seeds.set(top, seed);
      q.stiffness *= THREE.MathUtils.lerp(BREEZE.soft[0], BREEZE.soft[1], seed);
      // 速く動いても跳ね回らないよう、抵抗は少し強める
      q.dragForce = Math.min(
        0.85,
        Math.max(0.3, q.dragForce) * THREE.MathUtils.lerp(BREEZE.drag[0], BREEZE.drag[1], (seed * 5.3) % 1),
      );
      this.locks.push({ set: q, pull: q.gravityDir.clone().multiplyScalar(q.gravityPower), seed, depth });
    }
  }
  /** 風。房ごとに時刻をずらし、根元の骨から先の骨へ伝わらせる */
  private blow(time: number) {
    const a = Springs.air,
      up = Springs.gale;
    for (const { set, pull, seed, depth } of this.locks) {
      const t = time * (0.85 + 0.4 * seed) - depth * 0.5 + seed * 6.28,
        gust = 0.5 + 0.5 * Math.sin(t * 0.9) + 0.35 * Math.sin(t * 2.3 + seed * 9);
      V.set(a.x * gust + 0.006 * Math.sin(t * 1.7), a.y * gust, a.z * gust + 0.006 * Math.cos(t * 1.3));
      if (up)
        V.add(U.set(0.05 * Math.sin(t * 5), 0.09 + 0.03 * Math.sin(t * 6), 0.05 * Math.cos(t * 4)).multiplyScalar(up));
      V.multiplyScalar(BREEZE.wind).add(pull);
      set.gravityPower = V.length();
      if (set.gravityPower > 1e-6) set.gravityDir.copy(V).divideScalar(set.gravityPower);
    }
  }
  /** 髪の面を1束ずつに分け、根元からの割合と個体差を書き込む（aHair）。髪でない頂点は 0 */
  private comb(m: THREE.SkinnedMesh) {
    const g = m.geometry,
      pos = g.getAttribute('position'),
      n = pos.count,
      out = new Float32Array(n * 4),
      head = this.vrm.humanoid.getRawBoneNode('head'),
      sk = g.getAttribute('skinIndex'),
      wt = g.getAttribute('skinWeight'),
      springy = new Set([...(this.vrm.springBoneManager?.joints ?? [])].map((j) => j.bone)),
      // 頭から生えた、揺れる骨。髪飾りや耳もここに入る
      onHead = m.skeleton.bones.map((b) => {
        for (let o: THREE.Object3D | null = b; o; o = o.parent) if (o === head) return springy.has(b) || b !== head;
        return false;
      }),
      named = isHairMesh(m),
      hair = (i: number) => {
        if (named) return true;
        let w = 0;
        for (let k = 0; k < 4; k++) if (onHead[sk.getComponent(i, k)]) w += wt.getComponent(i, k);
        return w > 0.3;
      };
    if (!head || !g.index || /hairback/i.test(nameOf(m)))
      return void g.setAttribute('aHair', new THREE.BufferAttribute(out, 4));
    const at = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) at.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
    head.getWorldPosition(A);
    // 形は、骨を付けたときの座標。頭の位置も同じ座標へ直す
    A.applyMatrix4(U2.copy(m.matrixWorld).invert()).applyMatrix4(m.bindMatrix);
    let id = 0;
    for (const s of bundles(at, g.index.array, hair)) {
      const ys = s.map((i) => at[i * 3 + 1]),
        hi = Math.max(...ys.slice(0, 4000)),
        lo = Math.min(...ys.slice(0, 4000)),
        // 頭の丸みに沿う上のほうは動かさない。目の高さあたりから先だけを揺らす
        free = Math.min(hi, A.y + 0.1),
        len = free - lo,
        tip = s[ys.indexOf(lo)] ?? s[0],
        seed = (++id * 0.61803) % 1;
      if (s.length < 5 || len < 0.02) continue;
      const turn = (Math.atan2(at[tip * 3] - A.x, at[tip * 3 + 2] - A.z) / (Math.PI * 2) + (this.old ? 1.5 : 1)) % 1;
      for (const i of s) out.set([Math.max(0, free - at[i * 3 + 1]) / len, Math.min(len, 0.45), seed, turn], i * 4);
    }
    g.setAttribute('aHair', new THREE.BufferAttribute(out, 4));
  }
  /** 材質に、打たれた光・影絵・髪の印を足す。影だけに写す形も作る */
  private dress() {
    this.sway.uTurned.value = this.old ? -1 : 1;
    // 毛束ごとに骨が入っていれば、面のなびきは仕上げの分だけにする
    this.sway.uWave.value = this.added ? 0.35 : 0.6;
    const seen = new Set<THREE.Material>(),
      meshes: THREE.SkinnedMesh[] = [];
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      // 激しく動くので、素材の決めた大きさで画面外と判定させない
      m.frustumCulled = false;
      meshes.push(m);
      for (const q of [m.material].flat()) seen.add(q);
    });
    for (const q of seen) {
      const s = q as THREE.ShaderMaterial;
      if (!s.isShaderMaterial) continue;
      Object.assign(s.uniforms, { uHit: this.flash, uGlowUp: this.glow, uDark: this.dark, uMark: HAIR_MARK });
      const end = s.fragmentShader.lastIndexOf('}');
      s.fragmentShader =
        'uniform vec4 uHit; uniform vec3 uGlowUp; uniform float uDark, uMark;\n' +
        s.fragmentShader.slice(0, end).replace(
          '#include <tonemapping_fragment>',
          `{ vec3 c = gl_FragColor.rgb * ${TONE.gain}; float m = max(c.r, max(c.g, c.b)), k = ${TONE.knee}, top = ${TONE.top}; if (m > k) c *= (k + (top - k) * (1. - exp(-(m - k) / (top - k)))) / m; gl_FragColor.rgb = c; }
` +
            'gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - uDark) + uGlowUp, uHit.rgb, uHit.a);\n#include <tonemapping_fragment>',
        ) +
        // 房や服の重なりに、仕上げの線を引かせない
        `${s.transparent ? '' : 'if (uMark > .5) gl_FragColor.a = .5;'}\n}`;
      // 染めた髪は、模様の暗い毛先を持ち上げて、選んだ色を毛先まで見せる
      if (/hair|髪|FaceBrow/i.test(q.name)) {
        s.userData.lift = s.uniforms.uLift = { value: 0 };
        s.fragmentShader =
          'uniform float uLift;\n' +
          s.fragmentShader
            .replace(
              'diffuseColor *= sampledDiffuseColor;',
              'if (uLift > 0.) sampledDiffuseColor.rgb = pow(max(sampledDiffuseColor.rgb, vec3(.0005)), vec3(uLift));\n    diffuseColor *= sampledDiffuseColor;',
            )
            .replace(
              'texture2D( shadeMultiplyTexture, shadeMultiplyTextureUv ).rgb',
              'pow(max(texture2D( shadeMultiplyTexture, shadeMultiplyTextureUv ).rgb, vec3(.0005)), vec3(uLift > 0. ? uLift : 1.))',
            );
        // 細い毛束は縁の光に全体が覆われ、白い線に見えるので弱める
        const rim = s.uniforms.parametricRimColorFactor?.value as THREE.Color | undefined;
        rim?.multiplyScalar(0.25);
        (s.uniforms.matcapFactor?.value as THREE.Color | undefined)?.multiplyScalar(0.4);
      }
      Object.assign(s.uniforms, this.sway);
      s.vertexShader =
        `attribute vec4 aHair; uniform float uBreath, uTurned, uWave;\n${HAIR_FLOW}` +
        s.vertexShader.replace(
          '#include <morphtarget_vertex>',
          `#include <morphtarget_vertex>
          if (aHair.x > 0.) { vec3 d = hairFlow(aHair, uBreath, .25) * aHair.x * aHair.x * uWave; transformed += d * vec3(uTurned, 1., uTurned); }`,
        );
      s.needsUpdate = true;
    }
    for (const m of meshes) {
      if (!m.isSkinnedMesh) continue;
      if (!m.geometry.hasAttribute('aHair')) this.comb(m);
      const c = caster(new THREE.SkinnedMesh(m.geometry));
      c.bind(m.skeleton, m.bindMatrix);
      c.frustumCulled = false;
      m.parent!.add(c);
    }
  }

  /** 重ねる相手の層。髪だけの層は、下の層の頭に合わせる */ private mate: VrmBody | null = null;
  /** ゲームのモデルに重ねる。null なら外す */
  attach(m: CharModel | null, mate: VrmBody | null = null) {
    this.host = m;
    this.mate = mate;
    this.group.removeFromParent();
    const s: Sway | null = m?.swaying ?? null;
    if (s) {
      this.sway.uHair.value = s.hair.value;
      this.sway.uLag.value = s.lag.value;
    }
    this.wind = s;
    this.last.set(NaN, 0, 0);
    if (!m) return;
    // 全身なら頭の高さを、頭だけなら頭の大きさを、合わせる相手にそろえる
    this.group.scale.setScalar(
      this.full ? m.jointY('head') / this.headY : (mate ? mate.top * mate.group.scale.x : m.headTop) / this.top,
    );
    m.group.add(this.group);
  }
  private get full() {
    return this.part === 'all' || this.part === 'body';
  }
  /** 1コマ進める。表情と光を写し、揺れに使う時間をためる */
  tick(
    dt: number,
    look: { blink: number; talk: number; hit: THREE.Color; hitK: number; glow: THREE.Color; dark: boolean },
  ) {
    this.pending = Math.min(0.05, this.pending + dt);
    const e = this.vrm.expressionManager;
    e?.setValue('blink', look.blink);
    e?.setValue('aa', look.talk);
    this.flash.value.set(look.hit.r, look.hit.g, look.hit.b, look.hitK);
    this.glow.value.copy(look.glow);
    this.dark.value = look.dark ? 1 : 0;
  }

  /** 頭の付け根を、重ねる相手の頭の付け根に合わせる */
  private align(m: CharModel) {
    const own = this.vrm.humanoid.getNormalizedBoneNode('head')!,
      to = this.mate ? this.mate.vrm.humanoid.getNormalizedBoneNode('head')! : m.bone.head;
    this.group.worldToLocal(to.getWorldPosition(T));
    this.group.worldToLocal(own.getWorldPosition(U));
    this.vrm.scene.position.copy(T.sub(U));
    THREE.Group.prototype.updateMatrixWorld.call(this.group, true);
  }
  /** ゲームの骨の姿勢を写す */
  private follow(m: CharModel) {
    const put = (o: THREE.Object3D, q: THREE.Quaternion) =>
      // VRM 0.x は後ろ向きに作られているので、前後と左右を入れ替える
      this.old ? o.quaternion.set(-q.x, q.y, -q.z, q.w) : o.quaternion.copy(q);
    const hip = m.bones[0],
      k = m.jointY('hips'),
      size = this.group.scale.x,
      tall = this.rest.y / k;
    put(this.hips, hip.quaternion);
    const x = hip.position.x / size,
      z = hip.position.z / size;
    this.hips.position.set(
      this.rest.x + (this.old ? -x : x),
      this.rest.y + (hip.position.y - k) * tall,
      this.rest.z + (this.old ? -z : z),
    );
    for (const b of this.bones) put(b.to, END.copy(b.pre).multiply(m.bone[b.from].quaternion).multiply(b.post));
    for (const t of this.tips) put(t.to, END.setFromAxisAngle(t.axis, THREE.MathUtils.lerp(t.open, t.shut, m.gripped)));
    const redo = () => THREE.Group.prototype.updateMatrixWorld.call(this.group, true);
    this.vrm.scene.position.set(0, 0, 0);
    redo();
    if (!this.full) this.align(m);
    // 手は武器を握る位置へ、足は床の位置へ届かせる
    const lift = this.ankle * size - m.jointY('footL');
    for (const [a, b, c, g] of this.full ? this.limbs : []) {
      m.bone[g].getWorldPosition(T);
      if (g.startsWith('foot')) T.add(U.set(0, lift * m.scale, 0));
      c.getWorldQuaternion(END);
      const keep = END.clone();
      reachTo(a, b, c, T);
      c.quaternion.copy(c.parent!.getWorldQuaternion(Q).invert().multiply(keep));
    }
    redo();
    const dt = this.pending;
    this.pending = 0;
    this.group.getWorldPosition(A);
    const far = !(A.distanceTo(this.last) < JUMP);
    this.last.copy(A);
    this.bases.forEach((b, i) => {
      b.position.copy(A).multiplyScalar(CARRY[i]);
      b.updateMatrixWorld(true);
    });
    if (far) this.vrm.springBoneManager?.reset();
    this.sway.uBreath.value = this.wind?.bust.value.w ?? 0;
    if (dt) this.blow(this.sway.uBreath.value);
    this.vrm.update(far ? 0 : dt);
    redo();
  }

  dispose() {
    this.attach(null);
    void import('@pixiv/three-vrm').then(({ VRMUtils }) => VRMUtils.deepDispose(this.vrm.scene));
  }
}

/** 主人公に重ねる層のまとまり */
export class Avatar {
  /** いま着ているモデル */ host: CharModel | null = null;
  /** ふだん着せておくモデル（操作する主人公） */ home: CharModel | null = null;
  constructor(
    private layers: VrmBody[],
    /** 主人公の体の、隠す所 */ readonly hide: Bare | 'all',
    readonly name: string,
  ) {}
  /** 顔の肌の色。主人公の手などを合わせる */
  get skin() {
    return this.layers.find((l) => l.part === 'head' || l.part === 'face')?.skin ?? null;
  }
  get added() {
    return this.layers.reduce((n, l) => n + l.added, 0);
  }
  /** 着るモデルを替える。null なら脱ぐ */
  wear(m: CharModel | null) {
    if (this.host === m) return;
    this.host?.cover(null);
    this.host = m;
    m?.cover(this);
    this.layers.forEach((l, i) => l.attach(m, i ? this.layers[0] : null));
  }
  goHome() {
    this.wear(this.home);
  }
  tick(...a: Parameters<VrmBody['tick']>) {
    for (const l of this.layers) l.tick(...a);
  }
  dye(hex: string) {
    for (const l of this.layers) l.dye(hex);
  }
  dispose() {
    this.wear(null);
    this.home = null;
    for (const l of this.layers) l.dispose();
  }
}
/** いま着ているもの。なければ null。dye は髪の色 */
export const AVATAR: { body: Avatar | null; dye: string } = { body: null, dye: '' };

/** VRM（中身は glTF のひとまとめの形式）か */
export const isVrm = (b: ArrayBuffer) => b.byteLength > 20 && new DataView(b).getUint32(0, true) === 0x46546c67;

/** 電話では、大きすぎる貼り絵を縮めてメモリを節約する */
function shrink(root: THREE.Object3D, most: number) {
  const done = new Set<THREE.Texture>();
  const fit = (t: unknown) => {
    const x = t as THREE.Texture | null;
    if (!x?.isTexture || done.has(x)) return;
    done.add(x);
    const im = x.image as { width: number; height: number; close?: () => void } | null,
      k = im ? most / Math.max(im.width, im.height) : 1;
    if (!im || k >= 1) return;
    const cv = document.createElement('canvas');
    cv.width = Math.round(im.width * k);
    cv.height = Math.round(im.height * k);
    cv.getContext('2d')!.drawImage(im as unknown as CanvasImageSource, 0, 0, cv.width, cv.height);
    x.source = new THREE.Source(cv);
    x.needsUpdate = true;
  };
  root.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
      Object.values(m).forEach(fit);
      for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) fit(u.value);
    }
  });
}

/** VRM を読み込んで、着せられる形にする。使うときだけライブラリを取りに行く */
export async function parseVrm(data: ArrayBuffer, part: Part = 'all', id = ''): Promise<VrmBody> {
  if (!isVrm(data)) throw new Error('VRMファイルではありません');
  const [{ GLTFLoader }, { VRMLoaderPlugin, VRMSpringBoneJoint, VRMUtils }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('@pixiv/three-vrm'),
  ]);
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.parseAsync(data, ''),
    vrm = gltf.userData.vrm as VRM | undefined;
  if (!vrm?.humanoid) throw new Error('人型のVRMではありません');
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  if (isTouch()) shrink(gltf.scene, 2048);
  return new VrmBody(vrm, VRMSpringBoneJoint, part, id);
}
