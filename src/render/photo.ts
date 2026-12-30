import * as THREE from 'three';
import { kitIn, takeKit } from '../save/kit';

/** 実写の質感（Poly Haven、CC0）。-n は凹凸 */
const IMG = new Map<string, HTMLImageElement>(),
  TEX = new Map<string, THREE.Texture>();
/** 画像の中身から、すぐ描ける絵を作る */
export async function decode(body: BlobPart): Promise<HTMLImageElement> {
  const im = new Image(),
    src = URL.createObjectURL(new Blob([body], { type: 'image/webp' }));
  im.src = src;
  await im.decode().finally(() => URL.revokeObjectURL(src));
  return im;
}
export async function loadPhotos() {
  await Promise.all(kitIn('photo', '.webp').map(async (k) => void IMG.set(k.slice(6, -5), await decode(takeKit(k)))));
}
export const photo = (name: string) => IMG.get(name)!;
/** 使い回すので、破棄しない */
export function photoTexture(name: string): THREE.Texture {
  let t = TEX.get(name);
  if (t) return t;
  t = new THREE.Texture(photo(name));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (!name.endsWith('-n')) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = name === 'wall' ? 1 : name.endsWith('-n') ? 2 : 4;
  t.needsUpdate = true;
  t.userData.keep = true;
  TEX.set(name, t);
  return t;
}
/** いまの場所で使わない、街の写真。街では、もう一方の空だけ */
export const streetPhotos = (out: boolean) =>
  [...TEX].filter(([n, t]) => (out ? /^(sky|dusk)$/.test(n) && t !== SKY.map.value : n !== 'wall')).map(([, t]) => t);
/** 空。画像は地平線の少し下までの上半分だけ */
export const SKY = { map: { value: null as THREE.Texture | null }, tint: { value: new THREE.Color(0xbcd4ea) } };
const CUT = 0.48;
export function skyTexture(evening: boolean): THREE.Texture {
  const t = photoTexture(evening ? 'dusk' : 'sky');
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 1;
  t.repeat.set(1, 1 / (1 - CUT));
  t.offset.set(0, -CUT / (1 - CUT));
  SKY.map.value = t;
  SKY.tint.value.set(evening ? 0xd8a898 : 0xb4d0ea);
  return t;
}
/** 向き d の空の色を読む GLSL */
export const SKY_AT = `vec3 skyAt(sampler2D m, vec3 d){ vec2 u = vec2(atan(d.z, -d.x) / 6.28318 + .5, asin(clamp(d.y, -1., 1.)) / 3.14159 + .5); return textureLod(m, vec2(u.x, max(.02, (u.y - ${CUT}) / ${(1 - CUT).toFixed(2)})), 2.).rgb; }`;
