import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** 姿見の立つ所 [x, z, 正面の向き] と、その前に立つ所 [x, z, 向き] */
export const MIRROR = { at: [-0.08, -0.35, 0], stand: [-0.52, 0.6, -3.0] } as const;
const W = 0.84,
  H = 1.86;

/** 朝の身支度に使う姿見。出している間だけ、映り込みを描く */
export class Glass {
  readonly group = new THREE.Group();
  private face: Reflector;
  constructor() {
    const g = this.group,
      wood = new THREE.MeshLambertMaterial({ color: 0x23262c }),
      box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
        m.position.set(x, y, z);
        g.add(m);
      };
    this.face = new Reflector(new THREE.PlaneGeometry(W, H), {
      textureWidth: 512,
      textureHeight: 1024,
      // 0.5 で、そのままの明るさ
      color: new THREE.Color(0.5, 0.5, 0.5).getHex(),
      multisample: 4,
    });
    this.face.position.set(0, 0.12 + H / 2, 0.03);
    g.add(this.face);
    for (const s of [1, -1]) {
      box(0.04, H + 0.08, 0.05, (s * (W + 0.04)) / 2, 0.12 + H / 2, 0);
      box(W + 0.08, 0.04, 0.05, 0, 0.12 + H / 2 + (s * (H + 0.04)) / 2, 0);
      box(0.05, 0.1, 0.42, (s * (W + 0.04)) / 2, 0.05, 0);
    }
    box(W, H, 0.02, 0, 0.12 + H / 2, -0.01);
    g.position.set(MIRROR.at[0], 0, MIRROR.at[1]);
    g.rotation.y = MIRROR.at[2];
    // 手前の抜けた壁の代わり。鏡の中にだけ見える
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 2.7).rotateY(Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xe6e2da }),
    );
    wall.position.set(0, 1.35, 5.2);
    g.add(wall);
    g.visible = false;
  }
  dispose() {
    this.face.dispose();
  }
}
