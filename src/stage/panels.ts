import * as THREE from 'three';
import { painted } from '../render/paint';
import type { UV } from '../render/textures';

/** 板ポリゴンをアトラス1枚でまとめて描く */
export class Panels {
  private pos: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private col: number[] = [];
  /** 中心(x,y,z)、向き ry（0 で手前 +z を向く）。shade は面の明るさ */
  add(x: number, y: number, z: number, w: number, h: number, uv: UV, ry = 0, shade = 1) {
    const cx = (Math.cos(ry) * w) / 2,
      sz = (-Math.sin(ry) * w) / 2;
    this.quad(
      [x - cx, y - h / 2, z - sz],
      [x + cx, y - h / 2, z + sz],
      [x + cx, y + h / 2, z + sz],
      [x - cx, y + h / 2, z - sz],
      uv,
      shade,
    );
  }
  /** 左下・右下・右上・左上の4点で張る */
  quad(a: number[], b: number[], c: number[], d: number[], uv: UV, shade = 1) {
    const n = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    for (let i = 0; i < 4; i++) this.col.push(shade, shade, shade);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** lit にすると日なた・日陰の影響を受ける */
  mesh(tex: THREE.Texture, transparent = false, lit = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    if (lit) {
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, painted(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }), 0.7));
      m.receiveShadow = true;
      return m;
    }
    return new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        map: tex,
        vertexColors: true,
        transparent,
        depthWrite: !transparent,
        polygonOffset: transparent,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
  }
}
export function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) {
      (mat as THREE.MeshBasicMaterial).map?.dispose();
      mat.userData.bones?.dispose();
      mat.dispose();
    }
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
}
