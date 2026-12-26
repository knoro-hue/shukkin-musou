import * as THREE from 'three';
import { painted } from './paint';

const band = (v: number[]) => { const t = new THREE.DataTexture(new Uint8Array(v), v.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
/** 人物は影の境目をくっきり1本、物は少しやわらかく */
const CEL = band([120, 120, 120, 120, 120, 126, 250, 255, 255, 255, 255, 255]), SOFT = band([128, 140, 205, 250, 255]);

/** 影の部分を青紫に寄せ、日なたとの色の差で立体を見せる（セル画の塗り） */
const tintShade = (sh: { fragmentShader: string }, k: number) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
    { float lit = clamp(dot(outgoingLight, vec3(.34)) / max(dot(diffuseColor.rgb, vec3(.34)), .02), 0., 1.2); outgoingLight = mix(outgoingLight * vec3(.86, .9, 1.16), outgoingLight * vec3(1.03, 1.0, .96), smoothstep(.45, .95, lit) ); outgoingLight = mix(vec3(dot(outgoingLight, vec3(.3, .59, .11))), outgoingLight, ${k.toFixed(2)}); }
    #include <opaque_fragment>`);
};

/** 物・備品のセル塗り */
export function toonMaterial(_hatch = true, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: SOFT, side }); return painted(m, 0.8);
}
/** 人物のセル塗り。userData.face は (まばたき, 口開き) の量 */
export function characterMaterial(map: THREE.Texture): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ map, vertexColors: true, gradientMap: CEL, side: THREE.DoubleSide, alphaTest: 0.5 }), face = { value: new THREE.Vector2() }; m.userData.face = face.value;
  m.onBeforeCompile = (sh) => { sh.uniforms.uFace = face; sh.vertexShader = 'uniform vec2 uFace; attribute vec3 aBlink; attribute vec3 aTalk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aBlink * uFace.x + aTalk * uFace.y;'); tintShade(sh, 1.06); };
  m.customProgramCacheKey = () => 'character'; return m;
}

/** 大勢の通行人用。骨の行列の画像を頂点側で読み、1人ずつ違う歩みの位相で動かす。aWalk は (位相 0〜1, 立ち止まり 0〜1) */
export function walkerMaterial(map: THREE.Texture, bones: THREE.DataTexture): THREE.MeshToonMaterial {
  const m = characterMaterial(map), base = m.onBeforeCompile, rows = bones.image.height - 1;  m.userData.bones = bones;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r); sh.uniforms.uBones = { value: bones };
    sh.vertexShader = `uniform highp sampler2D uBones; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec2 aWalk;
mat4 rowAt(int b, int y) { return mat4(texelFetch(uBones, ivec2(b, y), 0), texelFetch(uBones, ivec2(b + 1, y), 0), texelFetch(uBones, ivec2(b + 2, y), 0), vec4(0., 0., 0., 1.)); }
mat4 walkBone(int i) { int b = i * 3; float f = fract(aWalk.x) * ${rows}.; int y = int(f); mat4 w = rowAt(b, y) * (1. - fract(f)) + rowAt(b, (y + 1) % ${rows}) * fract(f); return aWalk.y > 0. ? w * (1. - aWalk.y) + rowAt(b, ${rows}) * aWalk.y : w; }
` + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
mat4 wb = mat4(0.); for (int i = 0; i < 4; i++) if (skinWeight[i] > 0.01) wb += walkBone(int(skinIndex[i])) * skinWeight[i]; wb /= wb[3][3]; objectNormal = (vec4(objectNormal, 0.) * wb).xyz;`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (vec4(transformed, 1.) * wb).xyz;');
  };
  m.customProgramCacheKey = () => 'walker' + rows; return m;
}

/** 裏面を膨らませて描く輪郭線 */
export function outlineMaterial(width = 0.03, color = 0x2e1c22, map?: THREE.Texture): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const w = { value: width };
  // 透けた飾り（レースなど）には線を出さない
  if (map) { m.map = map; m.alphaTest = 0.5; m.customProgramCacheKey = () => 'outline-map'; }
  m.onBeforeCompile = (sh) => {
    if (map) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(map, vMapUv).a;');
    sh.uniforms.uOutline = w;
    sh.vertexShader = 'attribute vec3 aOut;\nuniform float uOutline;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aOut * uOutline;');
  };
  return m;
}

/** 影の判定を、補間つきの参照1回にする。標準の5回は電話の描画に重く、ざらつきも出る */
export function cheapShadows() {
  const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k], out = src.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0[\s\S]*?\) \* 0\.2;/, 'shadow = texture( shadowMap, shadowCoord.xyz );');
  if (out !== src) THREE.ShaderChunk[k] = out;
}

/** 大きな1枚の形を升目で分け、画面外の部分を描かずに済ませる。頂点は共有する */
export function splitByArea(geo: THREE.BufferGeometry, cell: number): THREE.BufferGeometry[] {
  const p = geo.getAttribute('position'), n = geo.index ? geo.index.count : p.count, at = (i: number) => (geo.index ? geo.index.getX(i) : i), map = new Map<string, number[]>();
  for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), k = `${Math.floor((p.getX(a) + p.getX(b) + p.getX(c)) / 3 / cell)},${Math.floor((p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 / cell)}`; let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(a, b, c); }
  return [...map.values()].map((l) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(l); const box = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) box.expandByPoint(v.fromBufferAttribute(p, i)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g; });
}
