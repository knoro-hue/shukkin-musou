import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { frame, shoulder, tallFov } from '../../src/render/framing';

const ASPECT = 390 / 844;
/** 求めた構図でカメラを置き、点の画面上の位置（-1〜1）を返す */
const eye = (f: ReturnType<typeof frame>, yaw: number, fov: number) => {
  const c = new THREE.PerspectiveCamera(tallFov(fov, ASPECT), ASPECT, 0.1, 100);
  c.position.set(f.x + Math.sin(yaw) * f.dist, f.height, f.z + Math.cos(yaw) * f.dist);
  c.lookAt(f.x, f.y, f.z);
  c.updateMatrixWorld();
  return (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(c);
};
describe('戦いのカメラ', () => {
  it('近くても離れても、宙に浮いても、主人公と相手の頭から足元までが画面に入る', () => {
    for (const gap of [0.9, 1.6, 3, 5])
      for (const [hy, fy] of [
        [0, 0],
        [4, 0],
        [0, 5],
        [8, 5],
      ])
        for (const pitch of [0.24, 1])
          for (const menu of [false, true]) {
            const yaw = Math.PI + shoulder(gap),
              who = [
                { x: 0, y: hy, z: 0, h: 1.65 },
                { x: 0, y: fy, z: gap, h: 1.8 },
              ],
              at = eye(frame(who, yaw, pitch, 50, ASPECT, { max: 40, menu }), yaw, 50);
            for (const b of who)
              for (const y of [b.y, b.y + b.h]) {
                const p = at(b.x, y, b.z),
                  id = `${gap} ${hy} ${fy} ${pitch} ${menu}`;
                expect(Math.abs(p.x), id).toBeLessThan(0.82);
                expect(p.y, id).toBeLessThan(menu ? 0.44 : 0.54);
                expect(p.y, id).toBeGreaterThan(menu ? -0.44 : -0.65);
              }
          }
  });
  it('引き切っても2人が入らないときは、相手を画面に残す', () => {
    const yaw = Math.PI + shoulder(3),
      f = frame(
        [
          { x: 0, y: 0, z: 0, h: 1.65 },
          { x: 0, y: 20, z: 3, h: 1.8 },
        ],
        yaw,
        0.24,
        50,
        ASPECT,
      ),
      p = eye(f, yaw, 50)(0, 20.9, 3);
    expect(Math.abs(p.x)).toBeLessThan(0.8);
    expect(Math.abs(p.y)).toBeLessThan(0.65);
  });
  it('どんな間合いでも、真横や正面へは回り込まない', () => {
    for (let g = 0; g < 9; g += 0.5) {
      expect(shoulder(g)).toBeGreaterThan(0.4);
      expect(shoulder(g)).toBeLessThan(1);
    }
  });
});
