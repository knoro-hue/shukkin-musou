import * as THREE from 'three';
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import { HAIR_MARK } from './materials';
import type { CharModel } from './rig';
import { caster } from './shade';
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
  /** これより大きく離れたら、飛んだとみなして揺れを止める（m） */ JUMP = 0.8,
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  T = new THREE.Vector3(),
  U = new THREE.Vector3(),
  V = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  END = new THREE.Quaternion();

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

export class VrmBody {
  /** ゲームのモデルの下に入れる入れ物。行列を更新するたびに、骨の動きを写す */
  readonly group = new THREE.Group();
  /** いま着ているモデル */ host: CharModel | null = null;
  /** ふだん着せておくモデル（操作する主人公） */ home: CharModel | null = null;
  readonly name: string;
  private flash = { value: new THREE.Vector4() };
  private glow = { value: new THREE.Color(0) };
  private dark = { value: 0 };
  private pending = 0;
  private last = new THREE.Vector3(NaN);
  private busy = false;
  private old: boolean;
  private bones: { from: string; to: THREE.Object3D; pre: THREE.Quaternion; post: THREE.Quaternion }[];
  private tips: { to: THREE.Object3D; axis: THREE.Vector3; open: number; shut: number }[];
  private limbs: [THREE.Object3D, THREE.Object3D, THREE.Object3D, string][];
  private hips: THREE.Object3D;
  private rest: THREE.Vector3;
  private headY: number;
  private ankle: number;

  constructor(private vrm: VRM) {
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

  /** 材質に、打たれた光・影絵・髪の印を足す。影だけに写す形も作る */
  private dress() {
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
      s.needsUpdate = true;
    }
    for (const m of meshes) {
      if (!m.isSkinnedMesh) continue;
      const c = caster(new THREE.SkinnedMesh(m.geometry));
      c.bind(m.skeleton, m.bindMatrix);
      c.frustumCulled = false;
      m.parent!.add(c);
    }
  }

  /** 着るモデルを替える。null なら脱ぐ */
  wear(m: CharModel | null) {
    if (this.host === m) return;
    this.host?.cover(null);
    this.host = m;
    this.last.set(NaN, 0, 0);
    if (!m) {
      this.group.removeFromParent();
      return;
    }
    // 頭の高さをゲームの人物にそろえる。カメラと相手との目線が合う
    this.group.scale.setScalar(m.jointY('head') / this.headY);
    m.cover(this);
  }
  goHome() {
    this.wear(this.home);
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
    const lift = this.ankle * size - m.jointY('footL');
    for (const [a, b, c, g] of this.limbs) {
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
    if (far) this.vrm.springBoneManager?.reset();
    this.vrm.update(far ? 0 : dt);
    redo();
  }

  dispose() {
    this.wear(null);
    this.home = null;
    void import('@pixiv/three-vrm').then(({ VRMUtils }) => VRMUtils.deepDispose(this.vrm.scene));
  }
}

/** いま着ている VRM。なければ null */
export const AVATAR: { body: VrmBody | null } = { body: null };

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
export async function parseVrm(data: ArrayBuffer): Promise<VrmBody> {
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
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  if (isTouch()) shrink(gltf.scene, 2048);
  return new VrmBody(vrm);
}
