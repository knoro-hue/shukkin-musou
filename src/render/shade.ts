import * as THREE from 'three';
import { depthOnly } from './thrift';

/**
 * 人物・武器・猫・備品の、動く影。日の向きから見た奥行きを毎コマ1枚描き、
 * 床にも、人物自身（髪から顔、腕から胴、武器から腕）にも同じ影を落とす。
 * 動かない街の影は three の影を使い、こちらとは別に1回だけ描く
 */
export const CASTER = 1;
const map = { value: null as THREE.Texture | null },
  matrix = { value: new THREE.Matrix4() },
  on = { value: 0 };

/** 影を受ける材質に足す宣言と関数。castAt(場所, 面の向き) は 1=日なた、0=影 */
export const CAST = /* glsl */ `
uniform highp sampler2DShadow uCast; uniform mat4 uCastM; uniform float uCastOn;
float castAt(vec3 p, vec3 n) {
  if (uCastOn < .5) return 1.;
  vec3 q = (uCastM * vec4(p + n * .02, 1.)).xyz; vec2 e = abs(q.xy - .5) * 2.;
  float edge = max(e.x, e.y);
  if (edge > .99 || q.z > .999) return 1.;
  q.z -= .0006;
  vec2 t = 1.1 / vec2(textureSize(uCast, 0));
  float s = texture(uCast, q + vec3(-t.x, -t.y * .4, 0.)) + texture(uCast, q + vec3(t.x * .4, -t.y, 0.)) + texture(uCast, q + vec3(t.x, t.y * .4, 0.)) + texture(uCast, q + vec3(-t.x * .4, t.y, 0.));
  return mix(smoothstep(.36, .64, s * .25), 1., smoothstep(.86, .99, edge));
}
`;
export const castUniforms = (u: Record<string, THREE.IUniform>) => {
  u.uCast = map;
  u.uCastM = matrix;
  u.uCastOn = on;
};

/** 影だけに写す形。画面には出ない */
const inks = new Map<string, THREE.MeshBasicMaterial>();
export const caster = <T extends THREE.Mesh>(m: T): T => {
  // 骨・群れ・表情の有無が違う形で材質を共有すると、描くたびに命令を選び直すことになる。種類ごとに分ける
  const q = m as unknown as THREE.SkinnedMesh & THREE.InstancedMesh,
    kind = `${!!q.isSkinnedMesh}/${!!q.isInstancedMesh}/${m.geometry.morphAttributes.position?.length ?? 0}`;
  let ink = inks.get(kind);
  if (!ink) inks.set(kind, (ink = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false })));
  m.material = ink;
  m.layers.set(CASTER);
  return m;
};

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
  X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  Z = new THREE.Vector3(),
  C = new THREE.Vector3();

export class Shade {
  private target: THREE.WebGLRenderTarget | null = null;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 21, 60);
  /** 光の側へ 9m より離れた物（ビルの屋根など）は写さない */
  /** 影の1辺の画素数。0 なら影を描かない */
  size = 2048;

  private beat = false;
  private was = new THREE.Vector3(1e9, 0, 0);

  constructor(private r: THREE.WebGLRenderer) {
    this.cam.layers.set(CASTER);
  }
  /** at を中心に半径 reach の範囲の影を描く。dir は床から光へ向かう向き */
  render(scene: THREE.Scene, at: THREE.Vector3, reach: number, dir: THREE.Vector3) {
    if (!this.size) {
      on.value = 0;
      return;
    }
    const ready = this.target?.width === this.size;
    if (!ready) this.make();
    // 影は2コマに1回だけ描く。大きく移った時は、すぐ描き直す
    this.beat = !this.beat;
    if (ready && !this.beat && this.was.distanceToSquared(at) < 0.09) {
      on.value = 1;
      return;
    }
    this.was.copy(at);
    const c = this.cam,
      cell = (reach * 2) / this.size;
    Z.copy(dir).normalize();
    X.set(0, 1, 0).cross(Z).normalize();
    Y.copy(Z).cross(X);
    // 画素の刻みに合わせて動かし、歩いても影のふちが揺れないようにする
    const x = Math.round(at.dot(X) / cell) * cell,
      y = Math.round(at.dot(Y) / cell) * cell;
    C.set(0, 0, 0)
      .addScaledVector(X, x)
      .addScaledVector(Y, y)
      .addScaledVector(Z, at.dot(Z) + 30);
    c.position.copy(C);
    c.quaternion.setFromRotationMatrix(BASE.makeBasis(X, Y, Z));
    c.left = c.bottom = -reach;
    c.right = c.top = reach;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    matrix.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const r = this.r,
      old = r.getRenderTarget(),
      back = scene.background,
      fog = scene.fog;
    scene.background = null;
    r.setRenderTarget(this.target);
    r.clear(false, true, false);
    r.render(scene, c);
    r.setRenderTarget(old);
    depthOnly(r, this.target);
    scene.background = back;
    scene.fog = fog;
    on.value = 1;
  }
  /** 影を使わない絵（人物紹介や奥義の映像）を描く前に切る */
  off() {
    on.value = 0;
  }
  private make() {
    this.dispose();
    const d = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(this.size, this.size, { depthTexture: d });
    map.value = d;
  }
  dispose() {
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.target = null;
  }
}
const BASE = new THREE.Matrix4();
