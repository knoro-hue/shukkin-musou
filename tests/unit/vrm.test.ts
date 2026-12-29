import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { isVrm, reachTo } from '../../src/render/vrm';

describe('VRM', () => {
  it('中身が glTF のまとまりでないファイルは断る', () => {
    const b = new ArrayBuffer(32);
    expect(isVrm(b)).toBe(false);
    new DataView(b).setUint32(0, 0x46546c67, true);
    expect(isVrm(b)).toBe(true);
    expect(isVrm(new ArrayBuffer(4))).toBe(false);
  });
  it('腕の長さが違っても、手が目標の場所に届く。届かないときは伸ばし切って向きを合わせる', () => {
    const [root, a, b, c] = [0, 1, 2, 3].map(() => new THREE.Object3D());
    root.rotation.y = 1;
    root.scale.setScalar(1.3);
    a.position.set(0.1, 1.4, 0);
    b.position.set(0.3, 0, 0);
    b.rotation.y = -0.4;
    c.position.set(0.25, 0, 0);
    root.add(a.add(b.add(c)));
    for (const [to, near] of [
      [new THREE.Vector3(0.4, 1.7, 0.3), true],
      [new THREE.Vector3(-0.1, 2.2, 0.2), true],
      [new THREE.Vector3(3, 1.6, 0), false],
    ] as const) {
      root.updateMatrixWorld(true);
      reachTo(a, b, c, to);
      const at = c.getWorldPosition(new THREE.Vector3()),
        from = a.getWorldPosition(new THREE.Vector3());
      if (near) expect(at.distanceTo(to)).toBeLessThan(1e-3);
      else {
        expect(at.distanceTo(from)).toBeCloseTo(0.55 * 1.3, 2);
        expect(at.sub(from).angleTo(to.clone().sub(from))).toBeLessThan(1e-3);
      }
    }
  });
});
