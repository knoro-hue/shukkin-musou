import { Beauty, embellish } from './beauty';
import * as THREE from 'three';
import { haircut } from './haircut';
import { Face, type Mien } from './mien';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import { GLOSS, GONE_CUT, GONE_MIX, GONE_PARS, HAIR_FLOW, HAIR_MARK, WIPE_CUT, WIPE_MIX, WIPE_PARS } from './materials';
import type { CharModel } from './rig';
import type { GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { caster } from './shade';
import { Springs, still, type Sway } from './spring';
import { bundles } from './strands';
import { luma, mean } from './people';
import { makeCanvas } from './textures';
import { AVATARS, type AvatarId, type Colors } from '../config/avatars';
import { SHORT } from '../config/hairs';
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
  /** 何も持たない手の、指の曲げ（rad）。小指へ行くほど深く曲げる */ EASE: [string, number][] = [
    ['IndexProximal', 0.2],
    ['MiddleProximal', 0.3],
    ['RingProximal', 0.38],
    ['LittleProximal', 0.44],
    ['IndexIntermediate', 0.34],
    ['MiddleIntermediate', 0.42],
    ['RingIntermediate', 0.48],
    ['LittleIntermediate', 0.5],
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
   * 服の太さ。型紙は、元のモデルの体より太く作ってある。その差を戻し、元の体の線に合わせる割合。
   * 骨の長さ（頭身・脚と胴の比）は、元のモデルのまま変えない
   */
  GIRTH = {
    thigh: 0.8,
    shin: 0.78,
    f: { waist: 0.82, hips: 0.88 },
    m: { waist: 0.84, hips: 0.86 },
  },
  /** 髪の骨に足す風の強さ、束ごとのやわらかさの幅 */ BREEZE = { wind: 0.7, soft: [0.85, 1.25], drag: [1.05, 1.5] },
  /** 体の移動のうち、揺れに伝えない割合。[髪, 服] */ CARRY = [0.8, 0.92],
  /** 揺れの骨が、元の向きから曲がってよい角度（rad）。上から順に当てはめる */
  LEASH: [RegExp, number][] = [
    [/Hair_Bang/, 0.1],
    [/Hair_Ahoge/, 0.16],
    [/Hair_Side/, 0.16],
    [/Hair_Back/, 0.3],
    [/SleeveFrill/, 0.14],
    [/Sleeve/, 0.14],
    [/Bust/, 0.1],
    [/Skirt_\d_1/, 0.6],
    [/Skirt/, 0.4],
    [/Boots/, 0.08],
  ],
  /** 太ももを後ろへ送る量と、裾のあたりでなじませる高さ（素材の座標、m） */ TUCK = { back: 0.09, hem: [0.47, 0.58] },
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
/** 姿。ふだんはスーツ、戦うときは元のモデルの衣装 */
export type Form = 'suit' | 'armed';
/** 使う部品。all＝全部、head＝首から上（体には主人公の服を着せる） */
export type Part = 'all' | 'head';
const isHairPart = (m: THREE.SkinnedMesh) => /hair|髪/i.test(nameOf(m));
/**
 * 描画の命令（プログラム）は、同じ書き方の材質が1つでも残っていれば、次のモデルで使い回せる。
 * 全部捨てると、組み直すたびに別物として作られ、古い分もたまり続ける。書き方ごとに1つだけ、中身を空にして残す
 */
const SEEDS = new Map<string, THREE.Material>();
function release(m: THREE.ShaderMaterial) {
  const key = `${m.vertexShader}\n${m.fragmentShader}\n${m.customProgramCacheKey()}`;
  if (!m.isShaderMaterial || SEEDS.has(key)) {
    m.dispose();
    return;
  }
  SEEDS.set(key, m);
  for (const u of Object.values(m.uniforms)) if ((u.value as THREE.Texture | null)?.isTexture) u.value = null;
  m.onBeforeCompile = () => {};
  m.userData = {};
}
/** 部屋着に替わる布：材質の名前、種類、ふくらみ（m） */
const PLUSH: [RegExp, number, number][] = [
  [/^Suit_Jacket/, 1, 0.012],
  [/^Suit_Trousers/, 2, 0.01],
  [/^Suit_Shirt/, 0, 0],
  [/^Acc_Boots/, 3, 0.004],
];
/** 生成りに桜色の太い縞。細かな毛の束で、明るさをむらにする */
const PLUSH_GLSL = `
float pHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float pNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1., 0., 0.)), f.x), mix(pHash(i + vec3(0., 1., 0.)), pHash(i + vec3(1., 1., 0.)), f.x), f.y),
    mix(mix(pHash(i + vec3(0., 0., 1.)), pHash(i + vec3(1., 0., 1.)), f.x), mix(pHash(i + vec3(0., 1., 1.)), pHash(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
vec3 plush(vec3 p, vec3 was, float kind) {
  float fur = pNoise(p * 420.) * .6 + pNoise(p * 160.) * .4, x = abs(p.x);
  vec3 milk = vec3(.93, .87, .79), rose = vec3(.86, .50, .55);
  // 袖は腕に沿って、胴と脚は高さに沿って数える
  float at = kind == 1. && x > .135 ? x - .135 + .03 : p.y, wave = fract((at + (fur - .5) * .006) / .088),
    band = smoothstep(.5, .54, wave) * (1. - smoothstep(.95, .99, wave));
  vec3 c = kind == 3. ? mix(rose, milk, step(.07, p.y)) : kind < .5 ? milk : mix(milk, rose, band);
  return c * mix(.84, 1.06, fur);
}
`;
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
  /** 決めの場面の照明の強さ（0〜1） */ readonly stage = { value: 0 };
  /** 変身の境目の高さと色 */ private edge = { value: -99 };
  private edgeC = { value: new THREE.Color(0) };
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
  /** 髪を落ち着かせる残りのコマ数 */ calmN = 0;
  private pending = 0;
  private last = new THREE.Vector3(NaN);
  private busy = false;
  private wind: Sway | null = null;
  private old: boolean;
  private bones: { from: string; name: string; to: THREE.Object3D; pre: THREE.Quaternion; post: THREE.Quaternion }[];
  private tips: { to: THREE.Object3D; axis: THREE.Vector3; open: number; shut: number }[];
  private ease: [THREE.Object3D, number][];
  /** 指の付け根。[左, 右] */ private knuckles: THREE.Object3D[][];
  private limbs: [THREE.Object3D, THREE.Object3D, THREE.Object3D, string][];
  private hips: THREE.Object3D;
  private rest: THREE.Vector3;
  /** 立ち姿での関節の場所 */ private stand = new Map<THREE.Object3D, THREE.Vector3>();
  private headY: number;
  private ankle: number;

  constructor(
    private vrm: VRM,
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
    this.ease = SIDES.flatMap(([s, side]) =>
      EASE.flatMap(([n, a]) => {
        const to = at(`${side}${n}` as VRMHumanBoneName);
        return to ? [[to, s === 'R' ? a : -a] as [THREE.Object3D, number]] : [];
      }),
    );
    this.limbs = LIMBS.map(([a, b, c, g]) => [at(a)!, at(b)!, at(c)!, g]);
    this.knuckles = SIDES.map(([, side]) =>
      ['Index', 'Middle', 'Ring', 'Little'].flatMap((f) => at(`${side}${f}Proximal` as VRMHumanBoneName) ?? []),
    );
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
    this.lips();
    this.split();
    this.loosen();
    this.leash();
    this.dress();
    // 描く直前の行列の更新に合わせて、骨を写す。元の骨は先に更新済み（rig.ts で前に入れてある）
    this.group.updateMatrixWorld = (force?: boolean) => {
      THREE.Group.prototype.updateMatrixWorld.call(this.group, force);
      if (this.busy || !this.host || this.settled(this.host)) return;
      this.busy = true;
      this.follow(this.host);
      this.busy = false;
    };
  }

  /** 前に写したときの、ゲームの骨と立ち位置 */ private seen = new Float32Array(128);
  /** 時間も姿勢も、前に写したときから変わっていないか。1コマに何度も描くうちの、2回目からを省く */
  private settled(m: CharModel) {
    const S = this.seen;
    let n = 0,
      same = this.pending === 0 && this.calmN === 0;
    const put = (v: number) => {
      const f = Math.fround(v);
      if (S[n] !== f) {
        S[n] = f;
        same = false;
      }
      n++;
    };
    for (const b of m.bones) {
      const { x, y, z, w } = b.quaternion;
      put(x);
      put(y);
      put(z);
      put(w);
    }
    const p = m.bones[0].position;
    put(p.x);
    put(p.y);
    put(p.z);
    for (const v of this.group.matrixWorld.elements) put(v);
    return same;
  }

  /** 体つきの倍率。自分のVRMは女性用の値 */
  private get shape() {
    return GIRTH[AVATARS[this.id as AvatarId]?.cut ?? 'f'];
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
        face = /_Face|_Eye/.test(name),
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
          hair = /hair|髪/i.test(n),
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
          k = brow ? 0.55 : /HairBack/i.test(n) ? 0.8 : 1,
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

  /**
   * 閉じた口の線は、幅0.3mmほどの板でできていて、離れると1画素より細くなり、点々に途切れる。上下に少し広げておく。
   * 鼻先の小さな板も、黒い点1つにしか見えないので外す。鼻の形は、顔の絵のほうに描いてある
   */
  private lips() {
    const wide = 0.0008,
      ahead = this.old ? -1 : 1;
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || !/FaceMouth|Face_\d+_SKIN/.test(nameOf(m)) || !m.geometry.index) return;
      const g = m.geometry,
        p = g.getAttribute('position'),
        I = g.index!.array,
        seat = new Map<string, number>(),
        at: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join();
        if (!seat.has(k)) seat.set(k, seat.size);
        at[i] = seat.get(k)!;
      }
      const top = at.map((_, i) => i),
        root = (i: number): number => (top[i] === i ? i : (top[i] = root(top[i]))),
        size = new Map<number, number>();
      for (let i = 0; i < I.length; i += 3) for (const k of [1, 2]) top[root(at[I[i]])] = root(at[I[i + k]]);
      for (let i = 0; i < I.length; i++) size.set(root(at[I[i]]), (size.get(root(at[I[i]])) ?? 0) + 1);
      g.setIndex([...I].filter((i) => size.get(root(at[i]))! > 6));
      if (!/FaceMouth/.test(nameOf(m))) return;
      // 絵の黒い所を使う面が、口の線
      const uv = g.getAttribute('uv'),
        map = ([m.material].flat()[0] as MToon).map,
        L = new Set<number>();
      if (!map?.image || !uv) return;
      const [, c] = makeCanvas(256, 256);
      c.drawImage(map.image as CanvasImageSource, 0, 0, 256, 256);
      const px = c.getImageData(0, 0, 256, 256).data,
        pick = (v: number) => Math.min(255, Math.max(0, Math.floor(v * 256)));
      for (let i = 0; i < I.length; i += 3) {
        const T = [I[i], I[i + 1], I[i + 2]],
          u = T.reduce((n, k) => n + uv.getX(k), 0) / 3,
          v = T.reduce((n, k) => n + uv.getY(k), 0) / 3,
          k = (pick(v) * 256 + pick(u)) * 4;
        if (px[k] + px[k + 1] + px[k + 2] < 300) T.forEach((q) => L.add(q));
      }
      // 横の同じ所に並ぶ点の、真ん中から上下へ分ける。端へ行くほど細くする
      const mid = new Map<number, [number, number]>(),
        far = Math.max(...[...L].map((i) => Math.abs(p.getX(i))), 1e-6),
        seatOf = (i: number) => Math.round(p.getX(i) / 0.0002);
      for (const i of L) {
        const [n, y] = mid.get(seatOf(i)) ?? [0, 0];
        mid.set(seatOf(i), [n + 1, y + p.getY(i)]);
      }
      for (const i of L) {
        const [n, y] = mid.get(seatOf(i))!,
          half = (wide / 2) * Math.max(0.25, 1 - (Math.abs(p.getX(i)) / far) ** 4);
        p.setY(i, y / n + (p.getY(i) < y / n ? -half : half));
        p.setZ(i, p.getZ(i) + ahead * 0.0005);
      }
      // 元の形は正面が空いているので、手前の上下の点をつないでふさぐ
      const rows = new Map<number, { up: number; low: number }>();
      for (const i of [...L].sort((a, b) => (p.getZ(a) - p.getZ(b)) * ahead)) {
        const k = seatOf(i),
          q = rows.get(k) ?? { up: i, low: i };
        // 後ろから順に見るので、最後に残るのは、いちばん手前の点
        if (p.getY(i) > mid.get(k)![1] / mid.get(k)![0]) q.up = i;
        else q.low = i;
        rows.set(k, q);
      }
      const R = [...rows.values()].filter((q) => q.up !== q.low).sort((a, b) => p.getX(a.up) - p.getX(b.up)),
        more = [...g.index!.array];
      for (let i = 1; i < R.length; i++) {
        const [a, b] = [R[i - 1], R[i]];
        for (const [x, y, z] of [
          [a.up, a.low, b.up],
          [b.up, a.low, b.low],
        ])
          more.push(x, y, z, x, z, y);
      }
      g.setIndex(more);
      p.needsUpdate = true;
    });
  }
  /** 姿ごとの部品。suit はスーツと短い髪、armed は元のモデルの衣装と長い髪 */
  private forms: Record<Form, THREE.Object3D[]> = { suit: [], armed: [] };
  /** いまの姿 */ form: Form = 'suit';
  /** 短い髪を作り、どの部品がどちらの姿のものかを分ける */
  private split() {
    const all: THREE.SkinnedMesh[] = [];
    this.vrm.scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && all.push(o as THREE.SkinnedMesh));
    for (const m of all) {
      const n = nameOf(m);
      // 顔と前髪は、どちらの姿でも同じ
      if (/_Face|_Eye|Hair_Front/.test(n)) continue;
      if (/Suit_/.test(m.name)) {
        this.forms.suit.push(m);
        continue;
      }
      this.forms.armed.push(m);
      if (!/hair/i.test(n)) continue;
      const cut = new THREE.SkinnedMesh(m.geometry.clone(), m.material);
      cut.name = `Suit_${m.name}`;
      cut.position.copy(m.position);
      cut.quaternion.copy(m.quaternion);
      cut.scale.copy(m.scale);
      m.parent!.add(cut);
      cut.bind(m.skeleton, m.bindMatrix);
      haircut(cut, SHORT);
      this.forms.suit.push(cut);
    }
    this.turn(this.form);
  }
  /** 姿を替える */
  turn(form: Form) {
    this.edge.value = -99;
    this.form = form;
    this.relax(this.resting);
    for (const f of ['suit', 'armed'] as const) for (const o of this.forms[f]) o.visible = f === form;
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
  /** 番号を付けた毛束の数。束ごとに別の部品になっているので、部品をまたいで数える */ private strand = 0;
  /** 髪の面を1束ずつに分け、根元からの割合と個体差を書き込む（aHair）。頭に沿う上のほうは負の値、髪でない頂点は 0 */
  private comb(m: THREE.SkinnedMesh) {
    const g = m.geometry,
      pos = g.getAttribute('position'),
      n = pos.count,
      out = new Float32Array(n * 4),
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
  }
  /** 材質に、打たれた光・影絵・髪の印を足す。影だけに写す形も作る */
  private dress() {
    this.sway.uTurned.value = this.old ? -1 : 1;
    // 髪の骨が細かく入っているので、面のなびきは仕上げの分だけにする
    this.sway.uWave.value = 0.12;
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
        uStage: this.stage,
        uMark: HAIR_MARK,
        uGone: this.gone,
        uWipe: this.edge,
        uWipeC: this.edgeC,
      });
      // 素材の輪郭線は髪の毛より細く、離れると黒い点々にちらつく。ふだんは描かず、カットインの顔でだけ描く（beauty.ts）
      if ((s as MToon & { isOutline?: boolean }).isOutline) s.visible = false;
      const end = s.fragmentShader.lastIndexOf('}');
      s.fragmentShader =
        'uniform vec4 uHit; uniform vec3 uGlowUp; uniform float uDark, uMark, uStage;\n' +
        GONE_PARS +
        WIPE_PARS +
        s.fragmentShader
          .slice(0, end)
          .replace(/void main\(\) ?\{/, (q) => `${q}\n${GONE_CUT}\n${WIPE_CUT}`)
          .replace(
            '#include <tonemapping_fragment>',
            `{ vec3 c = gl_FragColor.rgb * ${TONE.gain}; float m = max(c.r, max(c.g, c.b)), k = ${TONE.knee}, top = ${TONE.top}; if (m > k) c *= (k + (top - k) * (1. - exp(-(m - k) / (top - k)))) / m; gl_FragColor.rgb = c; }
` +
              // 決めの場面の照明。左の斜め上からの温かい光で面を立て、右のふちに涼しい光を沿わせる
              `#ifndef OUTLINE
if (uStage > 0.) { vec3 sn = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), sv = normalize(vViewPosition); float key = smoothstep(-.25, .85, dot(sn, normalize(vec3(-.55, .72, .5)))), rim = pow(1. - max(dot(sn, sv), 0.), 3.) * smoothstep(-.1, .6, sn.x);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * mix(vec3(.80, .78, .88), vec3(1.10, 1.07, 1.02), key) + vec3(.34, .44, .58) * rim, uStage); }
#endif
` +
              'gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - uDark) + uGlowUp, uHit.rgb, uHit.a);\n' +
              GONE_MIX +
              '\n' +
              WIPE_MIX +
              '\n#include <tonemapping_fragment>',
          ) +
        // 房や服の重なりに、仕上げの線を引かせない
        `${s.transparent ? '' : 'if (uMark > .5) gl_FragColor.a = .5;'}\n}`;
      // 口の線は細く、黒いままだと点々に見える。肌になじむ赤茶にする
      if (/FaceMouth/.test(q.name))
        s.fragmentShader = s.fragmentShader.replace(
          '  // #include <color_fragment>',
          '  diffuseColor.rgb = mix(vec3(.46, .19, .18), diffuseColor.rgb, smoothstep(.05, .16, dot(diffuseColor.rgb, vec3(.333))));\n  // #include <color_fragment>',
        );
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
      const plush = PLUSH.find(([re]) => re.test(q.name));
      if (plush) this.knit(s, plush[1], plush[2]);
      s.vertexShader =
        `attribute vec4 aHair; attribute float aForm; uniform float uBreath, uTurned, uWave; varying vec3 vLock; varying float vForm;\n${HAIR_FLOW}` +
        s.vertexShader.replace(
          '#include <morphtarget_vertex>',
          `#include <morphtarget_vertex>
          vForm = aForm;
          vLock = vec3(fract(aHair.z * 5.17), aHair.x, step(.0001, abs(aHair.x) + aHair.z));
          // 全部の束がそろって、毛先だけわずかに揺れる
          if (aHair.x > 0.) transformed += hairFlow(vec4(aHair.xy, .618, aHair.w), uBreath, .25) * aHair.x * aHair.x * uWave * vec3(uTurned, 1., uTurned);`,
        );
      // スカートに隠れる太ももは、奥行きだけを少し後ろへ送る。踏み込んでも、脚が布を突き抜けて見えない
      if (this.part === 'all' && /Body_\d+_SKIN/.test(s.name)) {
        const end = s.vertexShader.lastIndexOf('}');
        s.vertexShader = `${s.vertexShader.slice(0, end)}
          float tucked = ${TUCK.back.toFixed(3)} * smoothstep(${TUCK.hem[0].toFixed(3)}, ${TUCK.hem[1].toFixed(3)}, position.y) * (1. - smoothstep(.9, 1., position.y));
          if (tucked > 0.) { vec4 deep = projectionMatrix * (mvPosition - vec4(0., 0., tucked, 0.)); gl_Position.z = deep.z / deep.w * gl_Position.w; }
        ${s.vertexShader.slice(end)}`;
      }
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
      for (const L of Object.values(this.forms)) if (L.includes(m)) L.push(c);
    }
    // 描く順を決めるだけの大きさ。任せると、全部の頂点を骨で動かして測り、初めて見せる瞬間に止まる
    this.vrm.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh)
        (o as THREE.SkinnedMesh).boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2);
    });
    // どちらの姿の部品か。変身の境目で、片方ずつ描くのに使う（書いていない部品は 0 で、いつも描く）
    for (const [f, n] of [
      ['suit', 1],
      ['armed', 2],
    ] as const)
      for (const o of this.forms[f]) {
        const g = (o as THREE.SkinnedMesh).geometry;
        if (!g || g.hasAttribute('aForm') || !meshes.includes(o as THREE.SkinnedMesh)) continue;
        g.setAttribute('aForm', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1));
      }
    this.turn(this.form);
  }
  /** 縮める前の絵（圧縮したまま）。縮めた絵から引く */ full = new Map<unknown, Blob>();
  /** 縮める前の大きさで開いた絵 */ private clear: Map<unknown, THREE.Texture> | null = null;
  private clearT = 0;
  private ended = false;
  /**
   * カットインを描く前に、顔と髪の絵を元の大きさで開いておく。ふだんの画面では使わないので、しばらく使わなければ手放す。
   * 描画装置へは1枚ずつ、間を空けて送る
   */
  async sharpen(r: THREE.WebGLRenderer) {
    this.linger();
    // 開いている途中なら、終わるまで待つ
    return (this.opening ??= this.open(r));
  }
  private opening: Promise<void> | null = null;
  private async open(r: THREE.WebGLRenderer) {
    const L = (this.clear = new Map<unknown, THREE.Texture>()),
      like = new Map<unknown, THREE.Texture>();
    for (const u of this.slots()) like.set(u.value.source, u.value);
    try {
      for (const [src, blob] of this.full) {
        const was = like.get(src);
        if (!was) continue;
        const im = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        if (this.ended || this.clear !== L) return im.close();
        const t = was.clone();
        t.source = new THREE.Source(im);
        t.needsUpdate = true;
        r.initTexture(t);
        // 送り終えたら、手元の分は閉じる
        im.close();
        L.set(src, t);
        await new Promise((done) => setTimeout(done, 30));
      }
    } catch (e) {
      console.warn(e);
    }
  }
  private linger() {
    window.clearTimeout(this.clearT);
    this.clearT = window.setTimeout(() => this.keen || this.blunt(), 4000);
  }
  /** 近くで見せている間か。その間は、細かい絵のまま描く */ private keen: { back?: () => void } | null = null;
  /** 近くで見せる間だけ、細かい絵にする */
  async vivid(r: THREE.WebGLRenderer, on: boolean) {
    if (!on) {
      if (!this.keen) return;
      this.keen.back?.();
      this.keen = null;
      this.linger();
      return;
    }
    if (this.keen) return;
    const k: { back?: () => void } = (this.keen = {});
    await this.sharpen(r);
    if (this.keen === k) k.back = this.sharp();
  }
  /** 細かい絵に差し替える。返り値を呼ぶと、元へ戻る */
  sharp() {
    const undo: (() => void)[] = [];
    for (const u of this.slots()) {
      const was = u.value,
        t = this.clear?.get(was.source);
      if (!t) continue;
      u.value = t;
      undo.push(() => (u.value = was));
    }
    return () => {
      undo.forEach((f) => f());
      this.linger();
    };
  }
  private blunt() {
    this.opening = null;
    for (const t of this.clear?.values() ?? []) t.dispose();
    this.clear = null;
  }
  /** 絵を差す所ぜんぶ */
  private slots() {
    const out = new Set<{ value: THREE.Texture }>();
    this.vrm.scene.traverse((o) => {
      for (const q of [(o as THREE.Mesh).material ?? []].flat())
        for (const u of Object.values((q as THREE.ShaderMaterial).uniforms ?? {}))
          if ((u.value as THREE.Texture | null)?.isTexture) out.add(u as { value: THREE.Texture });
    });
    return out;
  }
  /** 部屋着か（0か1）。スーツの型のまま、布だけを起毛の縞に替える。モデルを作り直さないので、待たせない */
  private plush = { value: 0 };
  private resting = false;
  relax(on: boolean) {
    this.resting = on;
    this.plush.value = +(on && this.form === 'suit');
  }
  /** 布を起毛に描き替える命令を足す。puff はふくらませる厚み（m）、kind は 0 無地、1 上着、2 ズボン、3 室内履き */
  private knit(s: THREE.ShaderMaterial, kind: number, puff: number) {
    s.uniforms.uPlush = this.plush;
    s.vertexShader = `uniform float uPlush; varying vec3 vPlush;\n${s.vertexShader.replace(
      '#include <morphtarget_vertex>',
      `#include <morphtarget_vertex>
      vPlush = position;
      transformed += normalize(normal) * uPlush * ${puff.toFixed(3)};`,
    )}`;
    s.fragmentShader = `uniform float uPlush; varying vec3 vPlush;\n${PLUSH_GLSL}${s.fragmentShader
      .replace(
        '  // #include <color_fragment>',
        `  if (uPlush > .5) diffuseColor.rgb = plush(vPlush, diffuseColor.rgb, ${kind.toFixed(1)});\n  // #include <color_fragment>`,
      )
      .replace(
        '  material.shadingShift = shadingShiftFactor;',
        '  if (uPlush > .5) material.shadeColor = diffuseColor.rgb * vec3(.80, .70, .76);\n  material.shadingShift = shadingShiftFactor;',
      )}`;
  }
  /** スーツから戦う姿へ、y の高さまで下から変える */
  wipe(y: number, color: number) {
    this.edge.value = y;
    this.edgeC.value.set(color);
    for (const f of ['suit', 'armed'] as const) for (const o of this.forms[f]) o.visible = true;
  }
  /** 揺れの骨と、元の向き、そこから曲がってよい角度（rad） */
  private bends: [THREE.Object3D, THREE.Quaternion, number][] = [];
  private leash() {
    for (const j of this.vrm.springBoneManager?.joints ?? []) {
      const most = LEASH.find(([r]) => r.test(j.bone.name))?.[1];
      if (most) this.bends.push([j.bone, j.bone.quaternion.clone(), most]);
    }
  }
  /** 速く動いても、前髪が額を出したり、袖が裏返ったりしないよう、曲がる角度をなめらかに抑える */
  private tame() {
    for (const [b, rest, most] of this.bends) {
      const a = b.quaternion.angleTo(rest);
      if (a > most * 0.4) b.quaternion.slerp(rest, 1 - (most * Math.tanh(a / most)) / a);
      // 揺れの骨は、自分では行列を作り直さない（matrixAutoUpdate が切ってある）。ここで作らないと、次に描くときまで効かない
      b.updateMatrix();
    }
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
      ['leg1', GIRTH.thigh],
      ['leg2', GIRTH.shin],
    ] as const) {
      size[n][0] *= k;
      size[n][2] *= k;
    }
    this.heel = m.jointY('footL') * foot;
    const long = (...n: string[]) => {
      let own = 0,
        doll = 0;
      for (let i = 1; i < n.length; i++) {
        const [p, q] = [at.get(n[i - 1]), at.get(n[i])];
        if (!p || !q) return 1;
        own += p.distanceTo(q);
        doll += m.span(n[i - 1], n[i]);
      }
      return THREE.MathUtils.clamp(own / Math.max(0.01, doll), 0.7, 1.4);
    };
    this.reach = { arm: long('armL1', 'armL2', 'handL'), leg: long('legL1', 'legL2', 'footL') };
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

  /** ゲームの人形に対する、腕と脚の長さの比 */ private reach = { arm: 1, leg: 1 };
  /**
   * 脚の伸び具合を、ゲームの姿勢とそろえる高さへ、腰を上下させる。
   * 脚の長さや靴底の厚みはモデルごとに違い、足だけを床に合わせると、膝が余って曲がる
   */
  private settle(m: CharModel, lift: number, upright: number, size: number) {
    if (upright <= 0) return;
    let up = 9;
    for (const [a, , , g] of this.limbs) {
      if (!g.startsWith('foot')) continue;
      const foot = m.bone[g].getWorldPosition(T),
        want = foot.distanceTo(m.bone[`leg${g.slice(-1)}1`].getWorldPosition(U)) * this.reach.leg;
      foot.y += lift * m.scale;
      a.getWorldPosition(U);
      const flat = Math.hypot(foot.x - U.x, foot.z - U.z);
      up = Math.min(up, foot.y + Math.sqrt(Math.max(0, want * want - flat * flat)) - U.y);
    }
    up = THREE.MathUtils.clamp(up, -0.1, 0.1) * upright;
    if (Math.abs(up) < 1e-4) return;
    this.hips.position.y += up / size / m.scale;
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
    // 手に何も持たない間は、指を自然にゆるめる。元の動きの指は、ほとんど握りこぶしになっている
    const loose = this.part === 'all' ? 1 - m.gripped : 0;
    if (loose > 0.01)
      for (const [o, angle] of this.ease) {
        o.quaternion.slerp(
          this.old ? END.set(0, 0, -Math.sin(angle / 2), Math.cos(angle / 2)) : END.setFromAxisAngle(Z, angle),
          loose,
        );
      }
    // 細い握りには、指先を深く巻き付ける
    const deep = 1 + 0.4 * Math.max(m.clasp[0].k, m.clasp[1].k);
    for (const t of this.tips)
      put(t.to, END.setFromAxisAngle(t.axis, THREE.MathUtils.lerp(t.open, t.shut * deep, m.gripped)));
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
    this.settle(m, lift, upright, size);
    side.setY(0).normalize();
    const ahead = new THREE.Vector3(-side.z, 0, side.x);
    // 両手で柄を握る・腕を組むなど、手どうしが近い間は、ゲームの手の位置をそのまま使う
    const apart = THREE.MathUtils.smoothstep(
      m.bone.handL.getWorldPosition(T).distanceTo(m.bone.handR.getWorldPosition(U)),
      0.28,
      0.5,
    );
    for (const [a, b, c, g] of this.limbs) {
      m.bone[g].getWorldPosition(T);
      const leg = g.startsWith('foot');
      if (leg) {
        T.add(U.set(0, lift * m.scale, 0));
        // 体を下げて座っているときは、足が床へ沈まない
        if (m.floor > 0) T.y = Math.max(T.y, floor + m.floor + this.heel * m.scale);
      } else if (apart > 0) {
        // 手が離れている間は、肩から見た伸び具合をそろえる。腕の長さの違いで、ひじが余って曲がるのを防ぐ
        const s = g.slice(-1);
        m.bone[`arm${s}1`].getWorldPosition(U);
        const way = T.clone().sub(U).multiplyScalar(this.reach.arm);
        T.lerp(a.getWorldPosition(U).add(way), apart);
      }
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
      if (!leg) {
        // 握りのある武器は、ゲームの手ではなく、武器のほうへ手を合わせる。手の大きさと腕の長さの違いで、握りが手の外へ出るのを防ぐ
        const i = g.endsWith('R') ? 1 : 0,
          hold = m.clasp[i],
          roots = this.knuckles[i];
        if (hold.to && hold.k > 0 && roots.length) {
          const from = new THREE.Vector3();
          for (const o of roots) from.add(o.getWorldPosition(U));
          from.divideScalar(roots.length).sub(c.getWorldPosition(U));
          T.lerp(hold.to.localToWorld(U.copy(hold.at)).sub(from), hold.k);
        }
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
    this.last.copy(A);
    this.bases.forEach((b, i) => {
      b.position.copy(A).multiplyScalar(CARRY[i]);
      b.updateMatrixWorld(true);
    });
    if (far) this.vrm.springBoneManager?.reset();
    this.sway.uBreath.value = this.wind?.bust.value.w ?? 0;
    if (dt) this.blow(this.sway.uBreath.value);
    if (this.calmN > 0 && dt) {
      // 姿勢を一瞬で替えた後。前の姿勢から振られた髪を見せず、落ち着いた所から始める
      this.calmN--;
      this.vrm.springBoneManager?.reset();
      for (let i = 0; i < 30; i++) this.vrm.update(1 / 60);
    } else this.vrm.update(far ? 0 : dt);
    // 1コマに影・輪郭・本番と何度も呼ばれる。時間が進んだ1回だけ抑える。呼ばれるたびに抑えると、コマごとに形が変わる
    if (dt || far) this.tame();
    if (this.gaze) {
      const [yaw, up] = this.gaze,
        k = Math.PI / 180;
      for (const n of ['leftEye', 'rightEye'] as const)
        this.vrm.humanoid.getRawBoneNode(n)?.rotation.set(up * k * (this.old ? 1 : -1), yaw * k, 0);
    }
    redo();
  }

  dispose() {
    this.ended = true;
    window.clearTimeout(this.clearT);
    this.blunt();
    this.attach(null);
    const mats = new Set<THREE.ShaderMaterial>(),
      seen = new Set<THREE.Texture>();
    this.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      texturesOf(m).forEach((t) => seen.add(t));
      for (const q of [m.material].flat()) mats.add(q as THREE.ShaderMaterial);
      m.geometry.dispose();
      m.skeleton?.dispose();
    });
    seen.forEach(drop);
    mats.forEach(release);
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
  get form() {
    return this.body.form;
  }
  /** 姿を替える */
  turn(form: Form) {
    this.body.turn(form);
  }
  /** 下から y の高さまで、戦う姿に変える。終わったら turn で決める */
  wipe(y: number, color: number) {
    this.body.wipe(y, color);
  }
  sharpen(r: THREE.WebGLRenderer) {
    return this.body.sharpen(r);
  }
  sharp() {
    return this.body.sharp();
  }
  vivid(r: THREE.WebGLRenderer, on: boolean) {
    return this.body.vivid(r, on);
  }
  /** 決めの場面の照明 */
  light(k: number) {
    if (k > 0) this.body.beauty.anchor();
    this.body.stage.value = k;
    this.body.beauty.swell(k);
  }
  /** 部屋着に替える・戻す */
  relax(on: boolean) {
    this.body.relax(on);
  }
  get id() {
    return this.body.id;
  }
  /** 組み立てた部品の根元 */
  get root() {
    return this.body.group;
  }
  /** その人物が着ているか */
  worn(m: CharModel) {
    return this.host === m;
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
  const small = new Map<unknown, THREE.Texture['source']>();
  // 1枚の絵を、いくつもの部品が使い回している。縮めた絵も1枚だけ作り、描画装置へ何度も送らない
  const done = new Set<THREE.Texture>();
  const fit = (t: unknown) => {
    const x = t as THREE.Texture | null;
    if (!x?.isTexture || done.has(x)) return;
    done.add(x);
    const im = x.image as { width: number; height: number; close?: () => void } | null,
      k = im ? most / Math.max(im.width, im.height) : 1;
    if (!im || k >= 1) return;
    const old = small.get(im);
    if (old) {
      x.source = old;
      x.needsUpdate = true;
      return;
    }
    const cv = document.createElement('canvas');
    cv.width = Math.round(im.width * k);
    cv.height = Math.round(im.height * k);
    cv.getContext('2d')!.drawImage(im as unknown as CanvasImageSource, 0, 0, cv.width, cv.height);
    x.source = new THREE.Source(cv);
    small.set(im, x.source);
    x.needsUpdate = true;
  };
  root.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
      Object.values(m).forEach(fit);
      for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) fit(u.value);
    }
  });
  return small;
}

/** 読み込んだ絵 → 圧縮したままの元データ。most より大きい絵だけ */
async function packed(parser: GLTFParser, most: number) {
  const out = new Map<unknown, Blob>(),
    { images = [], textures = [] } = parser.json as {
      images?: { bufferView?: number; mimeType?: string }[];
      textures?: { source?: number; extensions?: Record<string, { source?: number }> }[];
    };
  for (const [i, q] of textures.entries()) {
    const from = images[q.extensions?.EXT_texture_webp?.source ?? q.source ?? -1];
    if (from?.bufferView === undefined) continue;
    const im = ((await parser.getDependency('texture', i)) as THREE.Texture | null)?.image as { width: number } | null;
    if (!im || im.width <= most || out.has(im)) continue;
    out.set(
      im,
      new Blob([(await parser.getDependency('bufferView', from.bufferView)) as ArrayBuffer], { type: from.mimeType }),
    );
  }
  return out;
}

/** VRM を読み込んで、着せられる形にする。使うときだけライブラリを取りに行く */
export async function parseVrm(data: ArrayBuffer, part: Part = 'all', id = '', most = 1024): Promise<VrmBody> {
  if (!isVrm(data)) throw new Error('VRMファイルではありません');
  const [{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([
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
  const full = new Map<unknown, Blob>();
  if (isTouch()) {
    const own = id in AVATARS ? await packed(gltf.parser, most) : null,
      small = shrink(gltf.scene, most);
    // 主人公だけは、カットインのために元の絵も、圧縮したまま持っておく
    for (const [im, blob] of own ?? []) if (small.has(im)) full.set(small.get(im), blob);
  }
  const body = new VrmBody(vrm, part, id);
  body.full = full;
  return body;
}
