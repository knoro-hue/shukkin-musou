import * as THREE from 'three';
import { KINDS } from '../config/arms';
import type { GearId } from '../config/weapons';
import { gloveGeometry, tomeGeometry, weaponGeometry } from './arsenal';
import { metalMaterial, outlineMaterial } from './materials';
import { makeCanvas } from './textures';

/** 武器を1つだけ見せる：戦いで持つ物と同じ形を、画面の真ん中で映える向きに置く */
type V = [number, number, number];
/** at は置く所、turn は回す角度、base は形の軸を画面の向きへ直す行列（x, y, z の行き先） */
type Piece = { g: THREE.BufferGeometry; at?: V; turn?: V; base?: [V, V, V] };
const PIECES: Record<GearId, (kind: number, tier: number) => Piece[]> = {
  fists: (k, t) => [
    { g: gloveGeometry(1, k, t), at: [0.048, 0.018, 0.03], turn: [0.1, -0.35, -0.22] },
    { g: gloveGeometry(-1, k, t), at: [-0.052, -0.012, -0.03], turn: [0.1, 0.4, 0.3] },
  ],
  // 刃を上に、柄を交差させる
  rulers: (k, t) =>
    ([1, -1] as const).map((s) => ({
      g: weaponGeometry('rulers', k, t),
      at: [s * 0.16, -0.2, s * 0.03],
      turn: [0, 0, s * 0.62],
      base: s > 0 ? SIDE : BACK,
    })),
  harisen: (k, t) => [{ g: weaponGeometry('harisen', k, t), turn: [0, 0, -0.66], base: SIDE }],
  // 銃口を右上へ
  stapler: (k, t) => [
    {
      g: weaponGeometry('stapler', k, t),
      turn: [0, 0, 0.42],
      base: [
        [0, 0, -1],
        [1, 0, 0],
        [0, -1, 0],
      ],
    },
  ],
  psy: (k, t) => [{ g: tomeGeometry(k, t), turn: [-0.12, 0.42, -0.2] }],
};
/** 刀の腹を正面へ。刃（+z）を右・左へ向ける */
const SIDE: [V, V, V] = [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
  BACK: [V, V, V] = [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ];
/** 真ん中に置いた武器。いちばん長い所を size にそろえる */
export function weaponModel(g: GearId, kind: number, tier = 0, size = 2): THREE.Group {
  const inner = new THREE.Group(),
    out = new THREE.Group(),
    metal = metalMaterial(),
    parts = PIECES[g](kind, tier).map(({ g: geo, at, turn, base }) => {
      const m = new THREE.Mesh(geo, metal),
        [x, y, z] = (base ?? []).map((v) => new THREE.Vector3(...v));
      if (at) m.position.set(...at);
      if (base) m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      if (turn) m.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)));
      inner.add(m);
      return m;
    }),
    box = new THREE.Box3().setFromObject(inner, true),
    v = box.getSize(new THREE.Vector3()),
    k = size / Math.max(v.x, v.y),
    line = outlineMaterial(0.009 / k);
  for (const m of parts) m.add(new THREE.Mesh(m.geometry, line));
  inner.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-k);
  inner.scale.setScalar(k);
  out.add(inner);
  return out;
}
export function disposeModel(m: THREE.Object3D) {
  m.removeFromParent();
  m.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    (o.geometry as THREE.BufferGeometry).dispose();
    (o.material as THREE.Material).dispose();
  });
}

/** 武器の絵。戦いで持つ形を1度だけ写し、使い回す */
const icons = new Map<string, string>();
export function weaponIcon(r: THREE.WebGLRenderer, g: GearId, kind = 0, tier = 0): string {
  const key = `${g}-${kind}-${tier}`,
    had = icons.get(key);
  if (had) return had;
  if (!KINDS[g][kind]) return '';
  const S = 224,
    rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40),
    sun = new THREE.DirectionalLight(0xffffff, 2.6),
    back = new THREE.DirectionalLight(0x9fd0ff, 1.6),
    m = weaponModel(g, kind, tier);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  sun.position.set(-2, 3, 4);
  back.position.set(3, -1, 2);
  scene.add(sun, back, new THREE.HemisphereLight(0xffffff, 0x8090b0, 1.8), m);
  m.rotation.set(0.12, -0.22, 0);
  cam.position.set(0, 0, 5);
  const old = r.getRenderTarget(),
    clear = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha();
  r.setRenderTarget(rt);
  r.setClearColor(0, 0);
  r.clear();
  r.render(scene, cam);
  const px = new Uint8Array(S * S * 4),
    [cv, c] = makeCanvas(S, S),
    im = c.createImageData(S, S);
  r.readRenderTargetPixels(rt, 0, 0, S, S, px);
  for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  c.putImageData(im, 0, 0);
  r.setRenderTarget(old);
  r.setClearColor(clear, alpha);
  rt.dispose();
  sun.dispose();
  back.dispose();
  disposeModel(m);
  const url = cv.toDataURL();
  icons.set(key, url);
  return url;
}
