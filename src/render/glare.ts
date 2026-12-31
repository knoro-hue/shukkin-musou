import { GRAIN } from './noise';
import * as THREE from 'three';
import { GRIP } from '../config/stance';

/**
 * 握っている手の周りだけ、光の足し算を弱める。技の光・軌跡・にじみのすべてが、同じ値を読む。
 * xy＝画面での位置（0〜1）、z＝半径（画面の高さに対する割合）、w＝弱める強さ
 */
export const SPARE = {
  ...GRAIN,
  uSpare: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  /** 描く先の画素数 */ uFrame: { value: new THREE.Vector2(1, 1) },
};
export const SPARE_GLSL = `uniform vec4 uSpare[2]; uniform vec2 uFrame;
float spareAt(vec2 u){ float k = 1.; for (int i = 0; i < 2; i++) { vec2 d = (u - uSpare[i].xy) * vec2(uFrame.x / uFrame.y, 1.); k *= 1. - uSpare[i].w * smoothstep(1., .3, length(d) / max(uSpare[i].z, 1e-4)); } return k; }
`;
const V = new THREE.Vector3(),
  C = new THREE.Vector3();
/** 守る場所を決める。hands は手の骨。空なら何もしない */
export function spare(hands: THREE.Object3D[], cam: THREE.PerspectiveCamera, w: number, h: number) {
  SPARE.uFrame.value.set(w, h);
  SPARE.uSpare.value.forEach((q, i) => {
    q.w = 0;
    const o = hands[i];
    if (!o) return;
    // 手首ではなく、握りの中心
    o.localToWorld(V.set(0, -0.06, 0));
    const far = V.distanceTo(cam.getWorldPosition(C));
    V.project(cam);
    if (V.z > 1) return;
    q.set(
      V.x * 0.5 + 0.5,
      V.y * 0.5 + 0.5,
      GRIP.glare.radius / (2 * far * Math.tan((cam.fov * Math.PI) / 360)),
      GRIP.glare.cut,
    );
  });
}
