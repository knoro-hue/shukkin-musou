import { Beauty, embellish } from './beauty';
import * as THREE from 'three';
import { recut } from './haircut';
import { Face, type Mien } from './mien';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VRM, VRMHumanBoneName, VRMSpringBoneJoint } from '@pixiv/three-vrm';
import { GLOSS, GONE_CUT, GONE_MIX, GONE_PARS, HAIR_FLOW, HAIR_MARK } from './materials';
import type { CharModel } from './rig';
import { caster } from './shade';
import { Springs, still, type Sway } from './spring';
import { bundles } from './strands';
import { luma, mean } from './people';
import { makeCanvas } from './textures';
import { AVATARS, TRIMS, type AvatarDef, type AvatarId, type Colors } from '../config/avatars';
import { isTouch } from './tier';
import type { WearId } from '../config/wear';
import { headgear, type Skullcap } from './headgear';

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
  /**
   * 体つき。脚を長く、胴を短くし、腰から下の布を細く見せる。
   * waist はくびれ、hips は腰の太さ。型紙（f / m）ごとに変える
   */
  FIGURE = {
    leg: 1.2,
    trunk: 0.82,
    thigh: 0.78,
    shin: 0.76,
    f: { waist: 0.8, hips: 0.88 },
    m: { waist: 0.86, hips: 0.87 },
  },
  /** 髪の骨に足す風の強さ、束ごとのやわらかさの幅 */ BREEZE = { wind: 5, soft: [0.85, 1.25], drag: [1.05, 1.5] },
  /** 体の移動のうち、揺れに伝えない割合。[髪, 服] */ CARRY = [0.8, 0.92],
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
  U2 = new THREE.Matrix4(),
  /** 半回転 */ HALF = new THREE.Quaternion(0, 1, 0, 0);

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
/** 立ち方。draw は足を真ん中へ寄せる割合、most はその上限（m）、knee はひざを、toe はつま先を正面へ向け直す割合 */
const STANCE = { draw: 0.42, most: 0.075, knee: 0.85, toe: 0.65 },
  UP = new THREE.Vector3(0, 1, 0);
/** 付け根と先をそのままに、外へ開いたひざだけを正面へ回す（がにまたを防ぐ） */
function straighten(
  a: THREE.Object3D,
  b: THREE.Object3D,
  c: THREE.Object3D,
  side: THREE.Vector3,
  ahead: THREE.Vector3,
  k: number,
) {
  a.getWorldPosition(A);
  b.getWorldPosition(B);
  c.getWorldPosition(C);
  const axis = C.clone().sub(A).normalize(),
    knee = B.clone().sub(A);
  knee.addScaledVector(axis, -knee.dot(axis));
  if (knee.lengthSq() < 1e-7) return;
  const x = knee.dot(side),
    z = knee.dot(ahead);
  // 後ろへ折れる形は直さない
  if (z <= 0) return;
  const to = knee
    .clone()
    .addScaledVector(side, -x * k)
    .addScaledVector(axis, 0);
  to.addScaledVector(axis, -to.dot(axis));
  if (to.lengthSq() < 1e-7) return;
  turn(a, Q.setFromUnitVectors(knee.normalize(), to.normalize()));
}
/** 口の形の名前。あ・い・う・え・お */
const VOWELS = ['aa', 'ih', 'ou', 'ee', 'oh'] as const;

/** 毛束に骨を入れる条件。top は動き始めの高さ（頭の付け根から、m）、short はこれより短い束を飛ばす長さ、whole は束とみなさない頂点数、fat は束とみなさない太さ、most・phone は束の数の上限 */
const SOW = { top: 0.13, short: 0.035, whole: 2500, fat: 0.13, most: 140, phone: 90 };
const nameOf = (m: THREE.SkinnedMesh) => [m.name, ...[m.material].flat().map((q) => q.name)].join();
/**
 * 同じ材質の毛束を1つの形にまとめ、描く回数を減らす。揺れの骨は束ごとのまま残し、番号だけを付け替える。
 * 表情を持つ形や、置き方の違う形は、まとめない
 */
function fuse(meshes: readonly THREE.SkinnedMesh[]): THREE.SkinnedMesh[] {
  const out: THREE.SkinnedMesh[] = [],
    sets = new Map<string, THREE.SkinnedMesh[]>();
  for (const m of meshes) {
    const g = m.geometry;
    if (!m.isSkinnedMesh || Array.isArray(m.material) || !isHairPart(m) || Object.keys(g.morphAttributes).length) {
      out.push(m);
      continue;
    }
    m.updateWorldMatrix(true, false);
    const kind = Object.keys(g.attributes)
        .sort()
        .map(
          (k) =>
            `${k}${g.attributes[k].itemSize}${g.attributes[k].normalized}${g.attributes[k].array.constructor.name}`,
        )
        .join(),
      place = [...m.bindMatrix.elements, ...m.matrixWorld.elements].map((v) => v.toFixed(5)).join(),
      key = [m.material.uuid, !!g.index, m.visible, m.layers.mask, m.renderOrder, kind, place].join('|');
    sets.set(key, [...(sets.get(key) ?? []), m]);
  }
  for (const L of sets.values()) {
    if (L.length < 2) {
      out.push(...L);
      continue;
    }
    const bones: THREE.Bone[] = [],
      inverses: THREE.Matrix4[] = [],
      seat = new Map<string, number>(),
      parts = L.map((m) => {
        const g = m.geometry.clone(),
          old = g.attributes.skinIndex,
          idx = new Uint16Array(old.count * 4);
        g.clearGroups();
        const to = m.skeleton.bones.map((b, i) => {
          const inv = m.skeleton.boneInverses[i],
            k = b.uuid + inv.elements.map((v) => v.toFixed(5)).join();
          if (!seat.has(k)) {
            seat.set(k, bones.length);
            bones.push(b);
            inverses.push(inv.clone());
          }
          return seat.get(k)!;
        });
        for (let i = 0; i < old.count; i++)
          for (let j = 0; j < 4; j++) idx[i * 4 + j] = to[old.getComponent(i, j)] ?? 0;
        g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
        return g;
      }),
      whole = mergeGeometries(parts);
    if (!whole) {
      out.push(...L);
      continue;
    }
    const one = new THREE.SkinnedMesh(whole, L[0].material);
    one.name = L[0].name;
    one.layers.mask = L[0].layers.mask;
    one.renderOrder = L[0].renderOrder;
    one.frustumCulled = false;
    one.position.copy(L[0].position);
    one.quaternion.copy(L[0].quaternion);
    one.scale.copy(L[0].scale);
    L[0].parent!.add(one);
    one.bind(new THREE.Skeleton(bones, inverses), L[0].bindMatrix);
    for (const m of L) m.removeFromParent();
    out.push(one);
  }
  return out;
}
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
type MToon = THREE.ShaderMaterial & { color?: THREE.Color; shadeColorFactor?: THREE.Color; map?: THREE.Texture | null };
/** 色を替えられる材質か */
const PAINTED = /hair|髪|FaceBrow|EyeIris|Tops|Bottoms|Onepiece|Dress|Pants|Skirt/i;
/** 貼り絵に元の色を掛けた、だいたいの明るさ */
const lightOf = (q: MToon) => {
  const c = q.map?.image
    ? new THREE.Color().setRGB(...sample(q.map, 0, 0, 1, 1), THREE.SRGBColorSpace)
    : new THREE.Color(1, 1, 1);
  return luma(c.multiply(q.color ?? new THREE.Color(1, 1, 1)));
};
const texturesOf = (m: THREE.Mesh): THREE.Texture[] =>
  [m.material ?? []]
    .flat()
    .flatMap((q) => [
      ...Object.values(q),
      ...Object.values((q as THREE.ShaderMaterial).uniforms ?? {}).map((u) => (u as THREE.IUniform).value as unknown),
    ])
    .filter((t): t is THREE.Texture => !!(t as THREE.Texture | null)?.isTexture);
/** 貼り絵を、画像の元データごと消す */
const drop = (t: THREE.Texture) => {
  t.dispose();
  (t.image as ImageBitmap | null)?.close?.();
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
/** 使う部品。all＝全部、head＝首から上（体には主人公の服を着せる） */
export type Part = 'all' | 'head';
const isHairPart = (m: THREE.SkinnedMesh) => /hair|髪/i.test(nameOf(m));
/** VRM の1体から、使う部品だけを取り出した層。ゲームの骨の動きを写して動かす */
export class VrmBody {
  /** ゲームのモデルの下に入れる入れ物。行列を更新するたびに、骨の動きを写す */
  readonly group = new THREE.Group();
  /** いま着ているモデル */ host: CharModel | null = null;
  readonly name: string;
  /** カットインの顔の描き込み */ beauty!: Beauty;
  private flash = { value: new THREE.Vector4() };
  private glow = { value: new THREE.Color(0) };
  private dark = { value: 0 };
  /** 束ごとのしなり。ゲームの骨に付いたばね（spring.ts）の値を借りる */ private sway = {
    uHair: { value: still().hair.value },
    uLag: { value: still().lag.value },
    uBreath: { value: 0 },
    uTurned: { value: 1 },
    uWave: { value: 0.6 },
    uTuft: { value: 0 },
    uRush: { value: 0 },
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
  /** 走る速さ（0〜1）。髪をあおる風の強さ */ private rush = 0;
  /** 髪を落ち着かせる残りのコマ数 */ calmN = 0;
  private pending = 0;
  private last = new THREE.Vector3(NaN);
  private busy = false;
  private wind: Sway | null = null;
  private old: boolean;
  private bones: { from: string; name: string; to: THREE.Object3D; pre: THREE.Quaternion; post: THREE.Quaternion }[];
  private tips: { to: THREE.Object3D; axis: THREE.Vector3; open: number; shut: number }[];
  private limbs: [THREE.Object3D, THREE.Object3D, THREE.Object3D, string][];
  private hips: THREE.Object3D;
  private rest: THREE.Vector3;
  /** 立ち姿での関節の場所 */ private stand = new Map<THREE.Object3D, THREE.Vector3>();
  private headY: number;
  private ankle: number;

  /** 毛束ごとに入れた骨の数 */ added = 0;

  constructor(
    private vrm: VRM,
    private Joint: typeof VRMSpringBoneJoint,
    readonly part: Part = 'all',
    /** 用意したモデルの id */ readonly id = '',
    tall = 1,
  ) {
    // 端末から選んだモデルは、元の体つきのまま
    if (id) this.stretch(tall);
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
              name: n,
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
    for (const o of [this.hips, ...this.bones.map((b) => b.to)])
      this.stand.set(o, o.getWorldPosition(new THREE.Vector3()));
    this.headY = at('head')!.getWorldPosition(A).y;
    this.ankle = at('leftFoot')!.getWorldPosition(A).y;
    this.group.add(vrm.scene);
    this.prune();
    this.cap = this.gauge();
    if (id) this.barber();
    this.sow();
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

  /**
   * 頭と髪はそのままに、首から下だけを伸ばして頭身を上げる。腕は横、足と胴は縦に k 倍、太さは控えめに。
   * 関節の場所を動かし、皮の付き方（元の姿勢の逆行列）にも同じ伸びを入れる
   */
  private stretch(k: number) {
    const h = this.vrm.humanoid,
      root = this.vrm.scene,
      w = k ** 0.55,
      human = new Map<THREE.Object3D, VRMHumanBoneName>(),
      was = new Map<THREE.Object3D, THREE.Matrix4>(),
      now = new Map<THREE.Object3D, THREE.Matrix4>(),
      at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(was.get(o)!),
      size = (n: string) =>
        /Eye|jaw|head/.test(n)
          ? new THREE.Vector3(1, 1, 1)
          : /UpperArm|LowerArm/.test(n)
            ? new THREE.Vector3(k, w, w)
            : /Leg/.test(n)
              ? new THREE.Vector3(w, k * FIGURE.leg, w)
              : /hips|spine|hest|neck/.test(n)
                ? new THREE.Vector3(w, k * FIGURE.trunk, w)
                : new THREE.Vector3(w, w, w);
    root.updateMatrixWorld(true);
    root.traverse((o) => was.set(o, o.matrixWorld.clone()));
    for (const n of Object.keys(h.humanBones) as VRMHumanBoneName[]) {
      const o = h.getRawBoneNode(n);
      if (o) human.set(o, n);
    }
    const first = h.getRawBoneNode('hips')!,
      hip = at(first);
    // 足首より下は足の伸びに合わせる。床の高さは変えない
    const foot = h.getRawBoneNode('leftFoot')!,
      ankle = at(foot).y,
      rise = (hip.y - ankle) * k * FIGURE.leg + ankle * w;
    const walk = (o: THREE.Object3D, up: THREE.Matrix4 | null) => {
      const n = human.get(o);
      let m = up;
      if (n) {
        const p = at(o),
          q = up ? p.clone().applyMatrix4(up) : new THREE.Vector3(p.x, rise, p.z),
          s = size(n);
        m = new THREE.Matrix4().compose(q.sub(p.multiply(s)), new THREE.Quaternion(), s);
      }
      if (m) {
        now.set(o, m);
        o.position.copy(o.parent!.worldToLocal(at(o).applyMatrix4(m)));
        o.updateMatrixWorld(true);
      }
      for (const c of [...o.children]) walk(c, m);
    };
    walk(first, null);
    // 動きを渡すための骨（向きのそろった骨組み）も、同じ場所へ
    root.updateMatrixWorld(true);
    const line = [...human].map(([raw, n]) => ({ raw, node: h.getNormalizedBoneNode(n)! }));
    const deep = (o: THREE.Object3D) => {
      let d = 0;
      for (let q = o.parent; q; q = q.parent) d++;
      return d;
    };
    for (const { raw, node } of line.sort((a, b) => deep(a.node) - deep(b.node))) {
      node.position.copy(node.parent!.worldToLocal(raw.getWorldPosition(new THREE.Vector3())));
      node.updateMatrixWorld(true);
    }
    const done = new Set<THREE.Skeleton>();
    root.traverse((o) => {
      const sk = (o as THREE.SkinnedMesh).skeleton;
      if (!sk || done.has(sk)) return;
      done.add(sk);
      sk.boneInverses = sk.bones.map((b, i) => {
        const m = now.get(b);
        return m
          ? b.matrixWorld.clone().invert().multiply(m).multiply(was.get(b)!).multiply(sk.boneInverses[i])
          : sk.boneInverses[i];
      });
    });
    this.vrm.springBoneManager?.setInitState();
  }

  /** 体つきの倍率。自分のVRMは女性用の値 */
  private get shape() {
    return FIGURE[AVATARS[this.id as AvatarId]?.cut ?? 'f'];
  }
  /** 頭の寸法 */ private cap!: Skullcap;
  private decks: Partial<Record<'face' | 'ear', { id: WearId; o: THREE.Group }>> = {};
  /** 立ち姿のうちに、目の位置と髪の大きさを測る */
  private gauge(): Skullcap {
    const h = this.vrm.humanoid,
      head = h.getRawBoneNode('head')!.getWorldPosition(new THREE.Vector3()),
      eyeAt = h.getRawBoneNode('leftEye')?.getWorldPosition(new THREE.Vector3()).sub(head),
      // 目のある側を正面とみなす
      f = (eyeAt?.z ?? 1) < 0 ? -1 : 1,
      eye = eyeAt ? new THREE.Vector3(Math.abs(eyeAt.x), eyeAt.y, eyeAt.z * f) : new THREE.Vector3(0.018, 0.063, 0.037),
      face: number[] = [],
      up: number[] = [],
      out: number[] = [],
      deep: number[] = [],
      lobe: THREE.Vector3[] = [];
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const hair = isHairPart(m),
        skin = /_Face_\d+_SKIN|^Face/.test(nameOf(m));
      if (!hair && !skin) return;
      const n = m.geometry.getAttribute('position').count;
      for (let i = 0; i < n; i += hair ? 3 : 1) {
        m.localToWorld(m.getVertexPosition(i, V)).sub(head);
        const x = Math.abs(V.x),
          y = V.y - eye.y,
          z = V.z * f;
        if (skin && !hair && Math.abs(y) < 0.012 && x < eye.x * 2.4 && x > eye.x * 0.8) face.push(z);
        // 耳は、顔の面のいちばん外へ張り出した所
        if (skin && !hair && y < 0.03 && y > -0.05 && z < eye.z) lobe.push(new THREE.Vector3(x, V.y, z));
        if (!hair) continue;
        if (x < 0.05) up.push(V.y);
        if (Math.abs(y) < 0.03 && Math.abs(z) < 0.07) out.push(x);
        if (Math.abs(y) < 0.06) deep.push(z);
      }
    });
    const at = (L: number[], k: number, no: number) =>
      L.length ? L.sort((p, q) => p - q)[Math.min(L.length - 1, Math.floor(L.length * k))] : no;
    const most = Math.max(0.06, ...lobe.map((p) => p.x)),
      // 耳の下の端が耳たぶ
      edge = lobe.filter((p) => p.x > most * 0.86).sort((p, q) => p.y - q.y),
      ear = edge.length
        ? edge
            .slice(0, 5)
            .reduce((p, q) => p.add(q), new THREE.Vector3())
            .divideScalar(Math.min(5, edge.length))
        : new THREE.Vector3(most, eye.y - 0.03, 0);
    return {
      eye,
      ear,
      face: at(face, 0.9, eye.z + 0.045),
      top: at(up, 0.97, 0.22),
      wide: at(out, 0.93, 0.1),
      mid: (at(deep, 0.04, -0.09) + at(deep, 0.96, 0.09)) / 2,
    };
  }
  /** 頭と顔、耳の飾りを替える */
  deck(on: Partial<Record<'face' | 'ear', WearId>>) {
    for (const p of ['face', 'ear'] as const) {
      const id = on[p] ?? null,
        old = this.decks[p];
      if (id === (old?.id ?? null)) continue;
      if (old) {
        old.o.removeFromParent();
        const [m, line] = old.o.children as THREE.Mesh[];
        m.geometry.dispose();
        for (const q of [m, line]) (q.material as THREE.Material).dispose();
        delete this.decks[p];
      }
      if (!id) continue;
      const o = headgear(id, this.cap);
      if (this.old) o.rotation.y = Math.PI;
      this.vrm.humanoid.getNormalizedBoneNode('head')!.add(o);
      this.decks[p] = { id, o };
    }
  }

  /** 顔の肌の色 */ readonly skin = new THREE.Color(1, 1, 1);
  /** 使わない部品と、その揺れの骨を外す */
  private prune() {
    const head = this.vrm.humanoid.getRawBoneNode('head'),
      neck = this.vrm.humanoid.getRawBoneNode('neck'),
      gone: THREE.SkinnedMesh[] = [];
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const name = nameOf(m),
        hair = isHairPart(m),
        face = /^Face|FACE|EYE|_Face_/.test(name),
        body = /Body_\d+_SKIN/.test(name);
      if (/_Face_\d+_SKIN/.test(name)) {
        this.skin.copy(tintOf(m));
      }
      if (this.part === 'all') return;
      if (!face && !body && !hair) gone.push(m);
      else if (body) this.behead(m, head!, neck);
    });
    for (const m of gone) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.freeUnused(gone);
    if (this.part === 'all') return;
    const springs = this.vrm.springBoneManager,
      onHead = (b: THREE.Object3D) => {
        for (let o = b.parent; o; o = o.parent) if (o === head) return true;
        return false;
      };
    for (const j of [...(springs?.joints ?? [])]) if (!onHead(j.bone)) springs!.deleteJoint(j);
  }
  /** 使わなくなった部品の貼り絵を、メモリから消す。残した部品と共有しているものは残す */
  private freeUnused(gone: THREE.SkinnedMesh[]) {
    // 別の貼り絵が同じ画像を分け合うことがあるので、画像で見分ける
    const used = new Set<unknown>();
    this.vrm.scene.traverse((o) => texturesOf(o as THREE.Mesh).forEach((t) => used.add(t.image)));
    for (const t of new Set(gone.flatMap(texturesOf))) if (!used.has(t.image)) drop(t);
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
  /** 髪・目・服の色を替える。空なら元の色 */
  paint(c: Colors) {
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      for (const q of [m.material].flat() as MToon[]) {
        const v = q.userData.tint as { value: THREE.Vector4 } | undefined;
        if (!v) continue;
        const n = q.name,
          hair = /hair|髪/i.test(n) && !TRIMS.test(`${this.id}-${n}`),
          brow = /FaceBrow/i.test(n),
          hex =
            hair || brow
              ? c.hair
              : /EyeIris/i.test(n)
                ? c.eye
                : /Tops|Onepiece|Dress/i.test(n)
                  ? c.coat
                  : /Bottoms|Pants|Skirt/i.test(n)
                    ? c.pants
                    : '',
          k = brow ? 0.55 : /HairBack/i.test(n) ? 0.8 : /HAIR_02/.test(n) ? 0.88 : 1,
          t = new THREE.Color(hex || '#000').multiplyScalar(k);
        // w は元の模様の明るさ。割って明暗だけを残す
        v.value.set(t.r, t.g, t.b, hex ? (q.userData.ref ??= lightOf(q)) : 0);
        // 素材の照りは元の髪の色をしている。染めたら、その色の照りに替える
        const un = (q as THREE.ShaderMaterial).uniforms;
        if (hair)
          for (const [k, strong] of [
            ['emissive', 0.9],
            ['matcapFactor', 0.15],
          ] as const) {
            const now = un?.[k]?.value as THREE.Color | undefined;
            if (!now) continue;
            const own = ((q.userData.shine ??= {})[k] ??= now.clone()) as THREE.Color;
            now.copy(own);
            if (!hex) continue;
            const lit = (own.r * 0.3 + own.g * 0.59 + own.b * 0.11) * strong,
              top = Math.max(t.r, t.g, t.b, 0.02);
            // 髪の色を明るくした光。白さを少しだけ混ぜる
            now.setRGB(...([t.r, t.g, t.b].map((c) => lit * (0.25 + (0.75 * c) / top)) as [number, number, number]));
          }
      }
    });
  }

  /** 素材の太い毛束を、細い束に編み直す */
  private barber() {
    const head = this.vrm.humanoid.getRawBoneNode('head') as THREE.Bone | null,
      done: THREE.SkinnedMesh[] = [];
    if (!head || !(AVATARS[this.id as AvatarId] as AvatarDef | undefined)?.recut) return;
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && isHairMesh(m) && !TRIMS.test(`${this.id}-${nameOf(m)}`)) done.push(m);
    });
    done.forEach((m, k) => {
      const i = m.skeleton.bones.indexOf(head);
      // 形を作ったときの座標での、頭の真ん中
      const mid =
        i >= 0
          ? new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert())
          : m.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
      mid.y += 0.085;
      const eye = this.vrm.humanoid.getRawBoneNode('leftEye') as THREE.Bone | null,
        j = eye ? m.skeleton.bones.indexOf(eye) : -1,
        trim = (AVATARS[this.id as AvatarId] as AvatarDef).trim;
      recut(
        m,
        mid,
        k + 1,
        trim && j >= 0
          ? { ...trim, eye: new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[j].clone().invert()) }
          : undefined,
      );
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
    // 長い束から順に、上限まで。細く分けた束は、どの帯からも1本ずつ先に選び、残りはその骨に付ける
    locks.sort((a, b) => b.hi - b.lo - (a.hi - a.lo));
    const turnOf = new Map<THREE.SkinnedMesh, number>(),
      rank = new Map(locks.map((q) => [q, (turnOf.set(q.m, (turnOf.get(q.m) ?? 0) + 1), turnOf.get(q.m)!)]));
    locks.sort((a, b) => rank.get(a)! - rank.get(b)!);
    const rest = locks.splice(isTouch() ? SOW.phone : SOW.most),
      chains: { m: THREE.SkinnedMesh; first: number; n: number; hi: number; lo: number; mid: THREE.Vector3[] }[] = [];
    const grown = new Map<THREE.SkinnedMesh, { root: number; bones: THREE.Bone[]; inv: THREE.Matrix4[] }>();
    /** 束の頂点を、骨の列に付ける */
    const hang = (
      m: THREE.SkinnedMesh,
      ids: number[],
      at: Float32Array,
      { first, n, hi, lo }: { first: number; n: number; hi: number; lo: number },
    ) => {
      // 頂点は、前後2つの骨の間でなめらかに受け持つ。根元は頭に固定
      const sk = m.geometry.getAttribute('skinIndex'),
        wt = m.geometry.getAttribute('skinWeight'),
        root = grown.get(m)!.root;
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
    };
    let turn = 0;
    for (const { m, ids, at, hi: crown, lo } of locks) {
      // 揺れ始める高さと硬さを、束ごとに変える。頭の上からうなじまで、ばらばらの高さでなびき、1枚の板にならない。
      // 前髪は、顔をふさがないよう元のまま
      const r = (turn += 0.61803) % 1,
        r2 = (turn * 3.7) % 1,
        face = ids.reduce((q, i) => q + at[i * 3 + 2], 0) / ids.length - base.z,
        ahead = this.old ? -face : face,
        loose = ahead < 0.03 && crown - lo > 0.08,
        hi = loose ? crown - (crown - lo) * 0.52 * r ** 1.4 : crown,
        // 短い髪は、急に向きを変えても逆立たないよう硬めにする
        firm =
          ahead > 0.03
            ? 1
            : (loose ? 1.15 + 1.5 * r2 : 1.2) *
              THREE.MathUtils.lerp(2.3, 1, THREE.MathUtils.smoothstep(crown - lo, 0.14, 0.36));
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
              (k ? 1 : 1.9) *
              firm,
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
        // 合わせて何度まで曲がってよいか。短い髪ほど小さく、節の数で分ける
        if (ahead <= 0.03)
          this.bends.push([
            chain[k],
            THREE.MathUtils.lerp(0.75, 1.5, THREE.MathUtils.smoothstep(hi - lo, 0.1, 0.34)) / n,
          ]);
      }
      this.added += n;
      chains.push({ m, first, n, hi, lo, mid });
      hang(m, ids, at, { first, n, hi, lo });
    }
    // 骨を入れ切れなかった束は、いちばん近い束の骨に付ける。元の太い骨のままだと、何本もまとまって板のように動く
    for (const { m, ids, at, hi, lo } of rest) {
      const c = V.set(0, 0, 0);
      for (const i of ids) c.add(U.fromArray(at, i * 3));
      c.divideScalar(ids.length);
      let best: (typeof chains)[number] | null = null,
        far = 0.09;
      for (const q of chains) {
        if (q.m !== m) continue;
        const d = Math.min(...q.mid.map((p) => p.distanceTo(c))) + Math.abs(q.lo - lo) * 0.3;
        if (d < far) [far, best] = [d, q];
      }
      if (best) hang(m, ids, at, { ...best, hi: Math.min(best.hi, hi + 0.02) });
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
      // 走る風。束ごとに、上へ・横へ・下へと、ばらばらの拍子であおられる
      if (this.rush > 0.01) {
        const q = this.rush * (0.35 + 0.65 * depth),
          w = time * (7 + 6 * ((seed * 7.3) % 1));
        V.add(
          U.set(
            Math.sin(w + seed * 40) * 0.05 + (((seed * 11.7) % 1) - 0.5) * 0.05,
            Math.sin(w * 1.37 + seed * 71) * 0.03 + (((seed * 5.9) % 1) - 0.85) * 0.09,
            Math.cos(w * 0.83 + seed * 23) * 0.04,
          ).multiplyScalar(Math.min(q, 1.4)),
        );
      }
      V.multiplyScalar(BREEZE.wind).add(pull);
      set.gravityPower = V.length();
      if (set.gravityPower > 1e-6) set.gravityDir.copy(V).divideScalar(set.gravityPower);
    }
  }
  /** 番号を付けた毛束の数。束ごとに別の部品になっているので、部品をまたいで数える */ private strand = 0;
  /** 髪の面を1束ずつに分け、根元からの割合と個体差を書き込む（aHair）。頭に沿う上のほうは負の値、髪でない頂点は 0 */
  private comb(m: THREE.SkinnedMesh) {
    const g = m.geometry,
      pos = g.getAttribute('position'),
      n = pos.count,
      out = new Float32Array(n * 4),
      core = new Float32Array(n * 4),
      head = this.vrm.humanoid.getRawBoneNode('head'),
      sk = g.getAttribute('skinIndex'),
      wt = g.getAttribute('skinWeight'),
      springy = new Set([...(this.vrm.springBoneManager?.joints ?? [])].map((j) => j.bone)),
      eyes = new Set<THREE.Object3D | null>(
        (['leftEye', 'rightEye'] as const).map((k) => this.vrm.humanoid.getRawBoneNode(k)),
      ),
      // 頭から生えた、揺れる骨。髪飾りや耳もここに入る。目の玉は、髪として揺らさない
      onHead = m.skeleton.bones.map((b) => {
        for (let o: THREE.Object3D | null = b; o; o = o.parent)
          if (o === head) return springy.has(b) || (b !== head && !eyes.has(b));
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
    for (let i = 0; i < n; i++) core.set(at.subarray(i * 3, i * 3 + 3), i * 4);
    head.getWorldPosition(A);
    // 形は、骨を付けたときの座標。頭の位置も同じ座標へ直す
    A.applyMatrix4(U2.copy(m.matrixWorld).invert()).applyMatrix4(m.bindMatrix);
    for (const s of bundles(at, g.index.array, hair)) {
      const ys = s.map((i) => at[i * 3 + 1]),
        hi = Math.max(...ys.slice(0, 4000)),
        lo = Math.min(...ys.slice(0, 4000)),
        // 頭の丸みに沿う上のほうは動かさない。目の高さあたりから先だけを揺らす
        free = Math.min(hi, A.y + 0.1),
        len = free - lo,
        tip = s[ys.indexOf(lo)] ?? s[0],
        seed = (++this.strand * 0.61803) % 1;
      if (s.length < 5 || len < 0.02) continue;
      const turn = (Math.atan2(at[tip * 3] - A.x, at[tip * 3 + 2] - A.z) / (Math.PI * 2) + (this.old ? 1.5 : 1)) % 1;
      // 高さごとの束の芯。細い束に分けるときと、下地を内側へ寄せるときに使う
      const N = 12,
        at12 = (i: number) => Math.min(N, Math.max(0, ((hi - at[i * 3 + 1]) / Math.max(1e-4, hi - lo)) * N)),
        mid = new Float32Array((N + 1) * 3);
      for (const i of s) {
        const k = Math.round(at12(i)) * 3;
        mid[k] += at[i * 3];
        mid[k + 1] += at[i * 3 + 2];
        mid[k + 2]++;
      }
      for (const i of s) {
        const u = at12(i),
          a = Math.floor(u),
          b = Math.min(N, a + 1),
          p = mid[a * 3 + 2] ? 1 - (u - a) : 0,
          q = mid[b * 3 + 2] ? u - a : 0,
          sum = p + q || 1,
          of = (k: number) =>
            (p * (mid[a * 3 + k] / (mid[a * 3 + 2] || 1)) + q * (mid[b * 3 + k] / (mid[b * 3 + 2] || 1))) / sum;
        core.set(p + q ? [of(0), at[i * 3 + 1], of(1)] : [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]], i * 4);
      }
      for (const i of s)
        out.set(
          [
            free >= at[i * 3 + 1] ? (free - at[i * 3 + 1]) / len : (free - at[i * 3 + 1]) / 0.13,
            Math.min(len, 0.45),
            seed,
            turn,
          ],
          i * 4,
        );
    }
    g.setAttribute('aHair', new THREE.BufferAttribute(out, 4));
    g.setAttribute('aCore', new THREE.BufferAttribute(core, 4));
  }
  /** 材質に、打たれた光・影絵・髪の印を足す。影だけに写す形も作る */
  private dress() {
    this.sway.uTurned.value = this.old ? -1 : 1;
    // 毛束ごとに骨が入っていれば、面のなびきは仕上げの分だけにする
    this.sway.uWave.value = this.added ? 0.35 : 0.6;
    const tuft = (AVATARS[this.id as AvatarId] as AvatarDef | undefined)?.tuft ?? 0;
    this.sway.uTuft.value = tuft;
    if (tuft) this.sway.uWave.value = 0.9;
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
      Object.assign(s.uniforms, {
        uHit: this.flash,
        uGlowUp: this.glow,
        uDark: this.dark,
        uMark: HAIR_MARK,
        uGone: this.gone,
      });
      const lash = (AVATARS[this.id as AvatarId] as AvatarDef | undefined)?.lash;
      if (lash && /FaceEye(line|lash)/.test(s.name)) {
        (s as MToon).color?.set(lash);
        (s as MToon).shadeColorFactor?.set(lash);
      }
      const end = s.fragmentShader.lastIndexOf('}');
      s.fragmentShader =
        'uniform vec4 uHit; uniform vec3 uGlowUp; uniform float uDark, uMark;\n' +
        GONE_PARS +
        s.fragmentShader
          .slice(0, end)
          .replace(/void main\(\) ?\{/, (q) => `${q}\n${GONE_CUT}`)
          .replace(
            '#include <tonemapping_fragment>',
            `{ vec3 c = gl_FragColor.rgb * ${TONE.gain}; float m = max(c.r, max(c.g, c.b)), k = ${TONE.knee}, top = ${TONE.top}; if (m > k) c *= (k + (top - k) * (1. - exp(-(m - k) / (top - k)))) / m; gl_FragColor.rgb = c; }
` +
              'gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - uDark) + uGlowUp, uHit.rgb, uHit.a);\n' +
              GONE_MIX +
              '\n#include <tonemapping_fragment>',
          ) +
        // 房や服の重なりに、仕上げの線を引かせない
        `${s.transparent ? '' : 'if (uMark > .5) gl_FragColor.a = .5;'}\n}`;
      if (PAINTED.test(q.name)) {
        const hair = /hair|髪/i.test(q.name),
          // 髪は、模様の暗い毛先まで選んだ色が見えるように、濃淡を弱める
          soft = hair ? '.62' : '.6';
        s.userData.tint = s.uniforms.uTint = { value: new THREE.Vector4(0, 0, 0, 0) };
        s.fragmentShader =
          `uniform vec4 uTint;\nvec3 tinted(vec3 c) { return min(uTint.rgb * pow(max(dot(c, vec3(.3, .59, .11)), .0004) / uTint.w, ${soft}), vec3(1.)); }\n` +
          s.fragmentShader
            .replace(
              '  // #include <color_fragment>',
              '  if (uTint.w > 0.) diffuseColor.rgb = tinted(diffuseColor.rgb);\n  // #include <color_fragment>',
            )
            .replace(
              '  material.shadingShift = shadingShiftFactor;',
              '  if (uTint.w > 0.) material.shadeColor = pow(diffuseColor.rgb, vec3(1.25)) * vec3(.62, .58, .66);\n  material.shadingShift = shadingShiftFactor;',
            );
        if (hair) {
          // 束ごとの明るさの違いと、根元から毛先への濃淡。1色のかたまりに見せない
          const trim = TRIMS.test(`${this.id}-${q.name}`);
          if (!trim)
            s.fragmentShader = s.fragmentShader
              .replace(
                '  // #include <color_fragment>',
                '  diffuseColor.rgb *= mix(1., (.8 + .34 * vLock.x) * mix(.78, 1.16, smoothstep(-1., .9, vLock.y)), vLock.z);\n  // #include <color_fragment>',
              )
              .replace(
                '#include <tonemapping_fragment>',
                `#ifndef OUTLINE
                if (vLock.z > .5) { // 頭の丸みを巡る光の輪。束ごとに高さがずれて、切れ切れに光る
                  vec3 hn = normalize(gNormal), hv = normalize(vViewPosition), hu = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
                  float a = dot(hn, hu) - .58 - (vLock.x - .5) * .2, b = a + .3, f = smoothstep(.1, .75, dot(hn, hv)), g = exp(-a * a / .009) + .3 * exp(-b * b / .006);
                  gl_FragColor.rgb += (gBase * 1.5 + .035) * g * f * (.35 + .65 * fract(vLock.x * 7.3)) * uShine.y; }
                #endif
                #include <tonemapping_fragment>`,
              );
          s.uniforms.uShine = GLOSS;
          s.fragmentShader = 'varying vec3 vLock; uniform vec3 uShine;\n' + s.fragmentShader;
          // 細い毛束は縁の光に全体が覆われ、白い線に見えるので弱める
          (s.uniforms.parametricRimColorFactor?.value as THREE.Color | undefined)?.multiplyScalar(0.25);
          (s.uniforms.matcapFactor?.value as THREE.Color | undefined)?.multiplyScalar(0.4);
        }
      }
      Object.assign(s.uniforms, this.sway);
      s.vertexShader =
        `attribute vec4 aHair, aCore; uniform float uBreath, uTurned, uWave, uTuft, uRush; varying float vCut; varying vec3 vLock;\n${HAIR_FLOW}` +
        s.vertexShader
          .replace(
            '#include <skinbase_vertex>',
            `#include <skinbase_vertex>
            // 1枚目は、頭に沿って動かない下地。束がなびいても、地肌や隙間を見せない
            bool under = aCore.w > 0. && gl_InstanceID == 1; if (under) { boneMatX = getBoneMatrix(aCore.w - 1.); boneMatY = boneMatX; boneMatZ = boneMatX; boneMatW = boneMatX; }`,
          )
          .replace(
            '#include <morphtarget_vertex>',
            `#include <morphtarget_vertex>
          vCut = 0.; vLock = vec3(fract(aHair.z * 5.17), aHair.x, step(.0001, abs(aHair.x) + aHair.z));
          if (under) { // 先を細くとがらせて終わらせる。前髪は地肌が出ないので、下地を出さない
            float end = .84 + .2 * fract(aHair.z * 23.1), x = max(aHair.x, 0.); transformed = mix(aCore.xyz, transformed, (1. - .12 * x) * (1. - smoothstep(end - .2, end, x))); vCut = max(x - end, cos(aHair.w * 6.28319) - .8); }
          else if (aHair.x > 0.) { float s = aHair.x; vec4 hair = aHair;
          if (aCore.w > 0.) { // 走る間は、1束を細い束に分けて、少しずつずらして重ねる
            float n = gl_InstanceID == 0 ? 1. : 2., m = smoothstep(.0, .35, uRush) * smoothstep(0., .6, s) * (1. - smoothstep(.1, .5, cos(aHair.w * 6.28319))); hair.z = fract(aHair.z + .371 * (n - 1.));
            vec3 wide = transformed - aCore.xyz; transformed = aCore.xyz + wide * (1. - .4 * m); vec2 w2 = vec2(sin(aHair.w * 6.28319), cos(aHair.w * 6.28319));
            transformed.xz += vec2(w2.y, -w2.x) * (n - 1.5) * .016 * m * vec2(uTurned); }
          // 止まっている間は、全部の束がそろって揺れる。走り出すと、束ごとにばらける
          float go = smoothstep(0., .25, uRush); vec4 same = vec4(hair.xy, .618, hair.w);
          vec3 d = hairFlow(same, uBreath, .25); if (go > 0.) d = mix(d, hairFlow(hair, uBreath, .25), go); d *= s * s * uWave;
          if (uTuft > 0.) { float a = fract(.618 * 7.31 + .17), b = fract(.618 * 13.7 + .53), e = s * s * uTuft * min(hair.y / .16, 1.); vec2 way = vec2(sin(hair.w * 6.28319), cos(hair.w * 6.28319));
            a = mix(a, fract(hair.z * 7.31 + .17), go); b = mix(b, fract(hair.z * 13.7 + .53), go);
            // 毛先の長さと向きを、束ごとに散らす。顔の前だけは控えめ
            e *= mix(1., .35, smoothstep(.45, .8, way.y)); d.xz += (way * (a - .2) * .03 + vec2(way.y, -way.x) * (b - .5) * .034) * e; d.y += (b * 1.1 - .25) * .03 * e; }
          if (uRush > .01) { // 走る風。束ごとに、ばらばらの高さと向きへあおられる
            float a = fract(hair.z * 17.3 + .31), b = fract(hair.z * 29.9 + .11), c = fract(hair.z * 41.7 + .73), w = uBreath * (7. + 6. * b) - s * 3.; vec2 way = vec2(sin(hair.w * 6.28319), cos(hair.w * 6.28319));
            float e = uRush * s * min(hair.y / .12, 1.2) * .028 * mix(1., .3, smoothstep(.2, .8, way.y));
            d.xz += way * (a * 1.5 - .25 + .5 * sin(w + a * 40.)) * e + vec2(way.y, -way.x) * ((b - .5) * 1.5 + .7 * sin(w * .8 + b * 50.)) * e; d.y += ((c - .7) * 1.5 + .5 * sin(w * 1.3 + c * 30.)) * e; }
          transformed += d * vec3(uTurned, 1., uTurned); }
          else if (aHair.x < 0. && uRush > .01) { // 頭の上の毛も、ところどころ浮いてさざめく
            float a = fract(aHair.z * 17.3 + .31), b = fract(aHair.z * 29.9 + .11), k = sin(3.14159 * min(-aHair.x, 1.)), w = uBreath * (6. + 5. * b) + aHair.x * 4.; vec2 way = vec2(sin(aHair.w * 6.28319), cos(aHair.w * 6.28319));
            float e = uRush * k * max(a - .35, 0.) * (.75 + .5 * sin(w + a * 40.)) * .03 * (1. - smoothstep(.3, .9, way.y)); transformed += vec3(way.x * e * uTurned, e * .7, way.y * e * uTurned); }`,
          );
      s.fragmentShader = s.fragmentShader.replace(
        /void main\(\)\s*\{/,
        'varying float vCut;\nvoid main() {\n  if (vCut > 0.) discard;',
      );
      embellish(s);
      s.needsUpdate = true;
    }
    this.beauty = new Beauty(meshes.filter((m) => m.isSkinnedMesh));
    for (const m of meshes) if (m.isSkinnedMesh && !m.geometry.hasAttribute('aHair')) this.comb(m);
    for (const m of fuse(meshes)) {
      if (!m.isSkinnedMesh) continue;
      const c = caster(new THREE.SkinnedMesh(m.geometry));
      c.bind(m.skeleton, m.bindMatrix);
      c.frustumCulled = false;
      m.parent!.add(c);
      this.layer(m);
    }
  }
  /** 足した髪の骨と、曲がってよい角度（rad） */ private bends: [THREE.Bone, number][] = [];
  /** 急に向きを変えても、髪が逆立たないよう、曲がる角度をなめらかに抑える */
  private tame() {
    for (const [b, most] of this.bends) {
      const a = 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w)));
      if (a > most * 0.3) b.quaternion.slerp(END.identity(), 1 - (most * Math.tanh(a / most)) / a);
    }
  }
  /** 重ねて描く髪。1枚目が元の髪、2枚目が下地、3枚目が足した束 */ private layers: THREE.InstancedBufferGeometry[] = [];
  /** 髪を、下地と動く束に分けて重ねて描く。描く命令は1回のまま */
  private layer(m: THREE.SkinnedMesh) {
    const g = m.geometry,
      core = g.getAttribute('aCore'),
      head = this.vrm.humanoid.getRawBoneNode('head') as THREE.Bone | null,
      // sow で足した、髪の根元を受け持つ頭の骨
      at = head ? m.skeleton.bones.lastIndexOf(head) : -1;
    if (!core || at < 0 || !isHairMesh(m)) return;
    for (let i = 0; i < core.count; i++) core.setW(i, at + 1);
    const q = new THREE.InstancedBufferGeometry();
    q.index = g.index;
    for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a);
    for (const r of g.groups) q.addGroup(r.start, r.count, r.materialIndex);
    q.morphAttributes = g.morphAttributes;
    q.boundingSphere = g.boundingSphere;
    q.instanceCount = 1;
    m.geometry = q;
    this.layers.push(q);
  }

  /** ゲームのモデルに重ねる。null なら外す */
  attach(m: CharModel | null) {
    this.host = m;
    this.group.removeFromParent();
    const s: Sway | null = m?.swaying ?? null;
    if (s) {
      this.sway.uHair.value = s.hair.value;
      this.sway.uLag.value = s.lag.value;
    }
    this.wind = s;
    this.last.set(NaN, 0, 0);
    if (!m) return;
    // 頭の高さをゲームの人物にそろえる。カメラと相手との目線が合う
    this.group.scale.setScalar(m.jointY('head') / this.headY);
    this.measure(m);
    m.group.add(this.group);
  }
  /** 服の骨ごとの伸び縮み（服の型紙に対する、このモデルの体の比） */ private sizes: {
    from: string;
    to: THREE.Object3D;
    back: THREE.Quaternion;
    size: THREE.Vector3;
  }[] = [];
  /** 服の足首の高さ */ private heel = 0;
  /** モデルの立ち姿の関節から、体型の比を求める */
  private measure(m: CharModel) {
    const at = new Map<string, THREE.Vector3>(),
      k = this.group.scale.x,
      node = new Map<string, THREE.Object3D>([
        ['hips', this.hips],
        ...this.bones.map((b): [string, THREE.Object3D] => [b.from, b.to]),
      ]),
      post = new Map(this.bones.map((b) => [b.from, b.post]));
    // 4本の指は、中指を代表にする
    for (const b of this.bones) if (/Middle/.test(b.name)) node.set(b.from, b.to);
    for (const [n, o] of node) at.set(n, this.stand.get(o)!.clone().multiplyScalar(k));
    const ratio = (a: string, b: string, from = 0.7, to = 1.35) => {
        const [p, q] = [at.get(a), at.get(b)];
        return p && q ? THREE.MathUtils.clamp(p.distanceTo(q) / Math.max(0.01, m.span(a, b)), from, to) : 1;
      },
      // 横幅は肩幅、手足の太さは肩幅と長さの間を取る
      wide = ratio('armL1', 'armR1'),
      arm = ratio('armL1', 'armL2'),
      fore = ratio('armL2', 'handL'),
      thigh = ratio('legL1', 'legL2'),
      shin = ratio('legL2', 'footL'),
      hip = Math.sqrt(wide * ratio('legL1', 'legR1', 0.8, 1.25)),
      hand = ratio('handL', 'fingL1'),
      foot = ratio('footL', 'toeL'),
      mid = (a: number) => Math.sqrt(a * wide),
      size: Record<string, [number, number, number]> = {
        hips: [hip, ratio('hips', 'spine'), hip],
        spine: [mid(hip), ratio('spine', 'torso'), mid(hip)],
        torso: [wide, ratio('torso', 'neck'), mid(1)],
        neck: [mid(1), 1, mid(1)],
        head: [1, 1, 1],
        clav: [wide, mid(1), mid(1)],
        arm1: [mid(arm), arm, mid(arm)],
        arm2: [mid(fore), fore, mid(fore)],
        hand: [hand, hand, hand],
        fing1: [hand, hand, hand],
        fing2: [hand, hand, hand],
        leg1: [mid(thigh), thigh, mid(thigh)],
        leg2: [mid(shin), shin, mid(shin)],
        foot: [foot, foot, foot],
        toe: [foot, foot, foot],
      };
    // 腕は細身のモデルに合わせて少し詰め、手は頭に合わせて小さくする。ゆとりは型紙の側にある（people.ts の drape）
    for (const [n, k] of [
      ['arm1', 0.83],
      ['arm2', 0.82],
      ['hand', 0.9],
      ['fing1', 0.9],
      ['fing2', 0.9],
      ['hips', this.shape.hips],
      ['spine', this.shape.waist],
      ['leg1', FIGURE.thigh],
      ['leg2', FIGURE.shin],
    ] as const) {
      size[n][0] *= k;
      size[n][2] *= k;
    }
    this.heel = m.jointY('footL') * foot;
    this.sizes = [...node].map(([from, to]) => ({
      from,
      to,
      back: (post.get(from) ?? new THREE.Quaternion()).clone().invert(),
      size: new THREE.Vector3(...size[from.replace(/^(clav|arm|hand|fing|leg|foot|toe)[LR]/, '$1')]).multiplyScalar(
        m.scale,
      ),
    }));
  }
  /** 服の骨を、いまのモデルの関節に合わせて置く */
  private tailor(m: CharModel) {
    for (const { from, to, back, size } of this.sizes) {
      to.getWorldPosition(T);
      to.getWorldQuaternion(Q);
      if (this.old) Q.multiply(HALF);
      m.place3(from, U2.compose(T, Q.multiply(back), size));
    }
  }
  private mien: Face | null = null;
  private gone = { value: 0 };
  private gaze: Mien['gaze'] | null = null;
  /** 1コマ進める。表情と光を写し、揺れに使う時間をためる */
  tick(
    dt: number,
    look: {
      blink: number;
      talk: number;
      speech?: { vowels: readonly number[]; mien: Mien } | null;
      gone?: number;
      hit: THREE.Color;
      hitK: number;
      glow: THREE.Color;
      dark: boolean;
    },
  ) {
    this.pending = Math.min(0.05, this.pending + dt);
    const e = this.vrm.expressionManager;
    e?.setValue('blink', look.blink);
    VOWELS.forEach((n, i) => e?.setValue(n, look.speech ? look.speech.vowels[i] : i ? 0 : look.talk));
    const mien = look.speech?.mien ?? null;
    this.mien ??= new Face(this.vrm.scene, this.old ? -1 : 1);
    this.mien.set(mien);
    e?.setValue('angry', mien && !this.mien.able && mien.brow > 0.3 ? 0.4 : 0);
    e?.setValue('blinkLeft', mien?.squintL ?? 0);
    e?.setValue('blinkRight', mien?.squintR ?? 0);
    this.gaze = mien?.gaze ?? null;
    this.flash.value.set(look.hit.r, look.hit.g, look.hit.b, look.hitK);
    this.glow.value.copy(look.glow);
    this.dark.value = look.dark ? 1 : 0;
    this.gone.value = look.gone ?? 0;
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
    redo();
    // 手は武器を握る位置へ、足は床の位置へ届かせる
    const lift = (this.part === 'all' ? this.ankle * size : this.heel) - m.jointY('footL');
    // 腰の向きから見た、右と前
    this.hips.getWorldQuaternion(Q);
    if (this.old) Q.multiply(HALF);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(Q),
      upright = THREE.MathUtils.smoothstep(new THREE.Vector3(0, 1, 0).applyQuaternion(Q).y, 0.6, 0.92),
      mid = this.hips.getWorldPosition(new THREE.Vector3()),
      floor = this.group.getWorldPosition(new THREE.Vector3()).y;
    side.setY(0).normalize();
    const ahead = new THREE.Vector3(-side.z, 0, side.x);
    for (const [a, b, c, g] of this.limbs) {
      m.bone[g].getWorldPosition(T);
      const leg = g.startsWith('foot');
      if (leg) T.add(U.set(0, lift * m.scale, 0));
      c.getWorldQuaternion(END);
      const keep = END.clone(),
        // 蹴り上げた足と、倒れているときは、動きのまま
        k = leg ? upright * (1 - THREE.MathUtils.smoothstep(T.y - floor, 0.3, 0.6)) : 0;
      if (k > 0) {
        // 足を体の真ん中へ寄せる。狭い立ち方ほど強く、大きく踏み開いた構えは少しだけ
        const x = U.copy(T).sub(mid).dot(side),
          w = Math.abs(x);
        T.addScaledVector(side, -Math.sign(x) * Math.min(w * STANCE.draw, STANCE.most) * k);
      }
      reachTo(a, b, c, T);
      if (k > 0) {
        straighten(a, b, c, side, ahead, STANCE.knee * k);
        // つま先の開きを、正面へ戻す
        const f = new THREE.Vector3(0, 0, this.old ? -1 : 1).applyQuaternion(keep),
          yaw = Math.atan2(f.dot(side), f.dot(ahead)),
          fix = -yaw * STANCE.toe * k * (1 - THREE.MathUtils.smoothstep(Math.abs(yaw), 0.6, 1.2));
        keep.premultiply(Q.setFromAxisAngle(UP, fix));
      }
      c.quaternion.copy(c.parent!.getWorldQuaternion(Q).invert().multiply(keep));
    }
    redo();
    this.tailor(m);
    const dt = this.pending;
    this.pending = 0;
    this.group.getWorldPosition(A);
    const gone = A.distanceTo(this.last),
      far = !(gone < JUMP);
    if (dt) this.rush += ((far ? 0 : Math.min(1, gone / dt / 6)) - this.rush) * Math.min(1, dt * 6);
    this.last.copy(A);
    this.bases.forEach((b, i) => {
      b.position.copy(A).multiplyScalar(CARRY[i]);
      b.updateMatrixWorld(true);
    });
    if (far) this.vrm.springBoneManager?.reset();
    this.sway.uBreath.value = this.wind?.bust.value.w ?? 0;
    this.sway.uRush.value = this.rush;
    // 止まっている間は、元の髪だけ。走る間だけ、下地と細い束を足す
    for (const q of this.layers) q.instanceCount = this.rush > 0.02 ? 3 : 1;
    if (dt) this.blow(this.sway.uBreath.value);
    if (this.calmN > 0 && dt) {
      // 姿勢を一瞬で替えた後。前の姿勢から振られた髪を見せず、落ち着いた所から始める
      this.calmN--;
      this.vrm.springBoneManager?.reset();
      for (let i = 0; i < 30; i++) this.vrm.update(1 / 60);
    } else this.vrm.update(far ? 0 : dt);
    this.tame();
    if (this.gaze) {
      const [yaw, up] = this.gaze,
        k = Math.PI / 180;
      for (const n of ['leftEye', 'rightEye'] as const)
        this.vrm.humanoid.getRawBoneNode(n)?.rotation.set(up * k * (this.old ? 1 : -1), yaw * k, 0);
    }
    redo();
  }

  dispose() {
    this.attach(null);
    this.vrm.scene.traverse((o) => texturesOf(o as THREE.Mesh).forEach(drop));
    void import('@pixiv/three-vrm').then(({ VRMUtils }) => VRMUtils.deepDispose(this.vrm.scene));
  }
}

/** 主人公が着ているモデル */
export class Avatar {
  /** いま着ている人物 */ private host: CharModel | null = null;
  /** ふだん着せておく人物（操作する主人公） */ home: CharModel | null = null;
  constructor(private body: VrmBody) {}
  /** 体に主人公の服を着せるか */
  get suit() {
    return this.body.part === 'head';
  }
  get beauty() {
    return this.body.beauty;
  }
  get skin() {
    return this.body.skin;
  }
  get name() {
    return this.body.name;
  }
  get id() {
    return this.body.id;
  }
  /** 着せる人物を替える。null なら脱がせる */
  wear(m: CharModel | null) {
    if (this.host === m) return;
    this.host?.cover(null);
    this.host = m;
    m?.cover(this);
    this.body.attach(m);
  }
  /** 頭と顔、耳の飾り */
  deck(on: Partial<Record<'face' | 'ear', WearId>>) {
    this.body.deck(on);
  }
  goHome() {
    this.wear(this.home);
  }
  /** 姿勢を一瞬で替えるとき、髪を落ち着かせる */
  calm() {
    this.body.calmN = 3;
  }
  tick(...a: Parameters<VrmBody['tick']>) {
    this.body.tick(...a);
  }
  paint(c: Colors) {
    this.body.paint(c);
  }
  dispose() {
    this.wear(null);
    this.home = null;
    this.body.dispose();
  }
}
/** いま着ているモデルと、選んだ色 */
export const AVATAR: { body: Avatar | null; colors: Colors } = {
  body: null,
  colors: { hair: '', eye: '', coat: '', pants: '' },
};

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
export async function parseVrm(data: ArrayBuffer, part: Part = 'all', id = '', tall = 1): Promise<VrmBody> {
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
  // 表情の部品の名前は、読み込みでは拾われないことがある。元のデータから付け直す
  gltf.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh,
      from = gltf.parser.associations.get(m) as { meshes?: number; primitives?: number } | undefined,
      prim = gltf.parser.json.meshes?.[from?.meshes ?? -1]?.primitives?.[from?.primitives ?? 0],
      names = prim?.extras?.targetNames as string[] | undefined;
    if (names && m.morphTargetInfluences) m.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i]));
  });
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  if (isTouch()) shrink(gltf.scene, 1024);
  return new VrmBody(vrm, VRMSpringBoneJoint, part, id, tall);
}
