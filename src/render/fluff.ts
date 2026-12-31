import * as THREE from 'three';
import { characterMaterial, HAIR_MARK } from './materials';
import type { Sway } from './spring';

/** 起毛の部屋着。布の上に、毛足の途中で切った薄い層を重ね、外へ行くほど毛先を細らせて、ふわふわに見せる */
const LAYERS = 5,
  /** 毛足の長さ（m） */ PILE = 0.017,
  /** 毛束の太さの細かさ（1mあたりの数） */ FINE = 150;
/** 毛を生やす布の、貼り絵の中の場所 [左, 上, 右, 下]（render/closet.ts の TOPS と BOTTOM） */
const CLOTH = [
  [0, 0, 0.4375, 0.4375],
  [0.4375, 0.3275, 0.75, 0.5625],
];
export const onCloth = (u: number, v: number) => CLOTH.some(([l, t, r, b]) => u >= l && u < r && v >= t && v < b);

/** 毛束の並び。元の形での場所から決めるので、体が動いても毛は布に付いたまま。近い8つの束だけを見る */
const TUFT = /* glsl */ `
vec4 hashT(vec3 p) { vec4 q = fract(p.xyzx * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float tuftAt(vec3 p) {
  vec3 i = floor(p - .5); float best = 0.;
  for (int k = 0; k < 8; k++) { vec3 c = i + vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)); vec4 h = hashT(c + 200.);
    vec3 d = c + .5 + (h.xyz - .5) * .6 - p; best = max(best, (.6 + .4 * h.w) * (1. - dot(d, d) * 1.5)); }
  return best; }
`;

const mats = (map: THREE.Texture, sway: Sway | undefined, k: number) => {
  const m = characterMaterial(map, sway),
    base = m.onBeforeCompile,
    lift = { value: k };
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    sh.uniforms.uLift = lift;
    // 毛は面の向きへ伸び、先は重みで少し垂れる
    sh.vertexShader =
      'uniform float uLift;\n' +
      sh.vertexShader.replace(
        '#include <skinning_vertex>',
        `transformed += normalize(objectNormal) * uLift * ${PILE.toFixed(4)}; transformed.y -= uLift * uLift * ${(PILE * 0.35).toFixed(4)};\n#include <skinning_vertex>`,
      );
    sh.fragmentShader =
      `uniform float uLift;\n${TUFT}` +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `float pile = tuftAt(vPlace * ${FINE.toFixed(1)}); if (pile < uLift * .92) discard;\n#include <map_fragment>\n// 根元は影に沈み、毛先は光を含んで明るい\ndiffuseColor.rgb *= mix(.8, 1.1, uLift);`,
        )
        // 毛の1本ずつに輪郭線が出ないよう、髪と同じ目印を付ける
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (uMark > .5) gl_FragColor.a = .5;');
    sh.uniforms.uMark = HAIR_MARK;
  };
  m.customProgramCacheKey = () => (sway ? 'fluff-sway' : 'fluff');
  return m;
};

const cut = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** 布の面だけを取り出した形。頂点は元の形と共有する */
function clothOf(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const old = cut.get(g);
  if (old) return old;
  const out = new THREE.BufferGeometry(),
    uv = g.getAttribute('uv'),
    I = g.index!.array,
    keep: number[] = [];
  for (let i = 0; i < I.length; i += 3) if (onCloth(uv.getX(I[i]), uv.getY(I[i]))) keep.push(I[i], I[i + 1], I[i + 2]);
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, g.getAttribute(k));
  out.setIndex(keep);
  cut.set(g, out);
  return out;
}

export class Fluff {
  readonly layers: THREE.SkinnedMesh[];
  constructor(mesh: THREE.SkinnedMesh, shape: THREE.BufferGeometry, map: THREE.Texture, sway?: Sway) {
    this.layers = Array.from({ length: LAYERS }, (_, i) => {
      const m = new THREE.SkinnedMesh(clothOf(shape), mats(map, sway, (i + 1) / LAYERS));
      m.receiveShadow = true;
      // 外の層から先に描き、隠れる内側の塗りを省く
      m.renderOrder = -1 - i;
      m.boundingSphere = mesh.boundingSphere;
      m.bind(mesh.skeleton, mesh.bindMatrix);
      return m;
    });
  }
  /** 本体の形や骨が差し替わったら、合わせ直す。shape は面を細かくする前の形（毛に隠れて差は見えない） */
  follow(mesh: THREE.SkinnedMesh, shape: THREE.BufferGeometry, on: boolean) {
    const g = clothOf(shape);
    for (const m of this.layers) {
      m.geometry = g;
      m.visible = on;
      if (m.skeleton !== mesh.skeleton) m.bind(mesh.skeleton, mesh.bindMatrix);
    }
  }
  dispose() {
    for (const m of this.layers) (m.material as THREE.Material).dispose();
  }
}
