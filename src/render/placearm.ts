import * as THREE from 'three';
import type { CharModel } from './rig';

type V3 = [number, number, number];
/** 片腕の形。x は体の外側、y は上、z は前（m、背丈1.6の人を基準） */
export interface Limb {
  /** 肩の関節から見た、ひじを張る向きと、手首を置く所 */ elbow: V3;
  wrist: V3;
  /** 指先の向き */ point: V3;
  /** 手のひらの向き。腕の軸まわりの回り（rad） */ roll: number;
  /** 指の曲げ（rad） */ curl: number;
}
const AHEAD = new THREE.Vector3(0, 0, 1);
const A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  Q1 = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion();
/** 骨を、世界の向きで q だけ回す */
function turn(b: THREE.Object3D, q: THREE.Quaternion) {
  b.parent!.getWorldQuaternion(Q2);
  b.quaternion.premultiply(Q2.clone().invert().multiply(q).multiply(Q2));
  b.updateWorldMatrix(false, true);
}
const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
/** 決めの姿の両腕を置く。k は効かせる度合い。手首の場所とひじの向きから、2本の骨の長さを保って曲げる */
export function placeArms(m: CharModel, limbs: Record<'L' | 'R', Limb>, k = 1) {
  const moved = (['L', 'R'] as const).flatMap((s) =>
      [`arm${s}1`, `arm${s}2`, `hand${s}`, `fing${s}1`, `fing${s}2`].map((n) => m.bone[n]),
    ),
    was = moved.map((b) => b.quaternion.clone());
  m.group.updateMatrixWorld(true);
  const turned = m.group.getWorldQuaternion(new THREE.Quaternion()),
    size = m.height / 1.6;
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1,
      { elbow, wrist, point, roll, curl } = limbs[side],
      way = (v: V3, k = size) => new THREE.Vector3(v[0] * s, v[1], v[2]).multiplyScalar(k).applyQuaternion(turned),
      [up, low, hand] = [m.bone[`arm${side}1`], m.bone[`arm${side}2`], m.bone[`hand${side}`]],
      o = at(up),
      e = at(low),
      w = at(hand),
      a = o.distanceTo(e),
      b = e.distanceTo(w),
      pole = o.clone().add(way(elbow)),
      goal = o.clone().add(way(wrist)),
      to = A.copy(goal).sub(o),
      d = Math.min(to.length(), (a + b) * 0.999);
    to.normalize();
    // 3辺の長さから、ひじの位置を決める
    const along = (a * a + d * d - b * b) / (2 * d),
      out = Math.sqrt(Math.max(0, a * a - along * along)),
      bend = B.copy(pole).sub(o);
    bend.addScaledVector(to, -bend.dot(to)).normalize();
    const knee = o.clone().addScaledVector(to, along).addScaledVector(bend, out);
    turn(up, Q1.setFromUnitVectors(e.clone().sub(o).normalize(), knee.clone().sub(o).normalize()));
    const e2 = at(low);
    turn(low, Q1.setFromUnitVectors(at(hand).sub(e2).normalize(), goal.clone().sub(e2).normalize()));
    // 指は、腕に沿わせて軽く曲げる
    for (const n of [1, 2]) m.bone[`fing${side}${n}`].quaternion.setFromAxisAngle(AHEAD, -s * curl);
    low.updateWorldMatrix(false, true);
    // 手は前腕のひねりを受け継ぎ、指先だけを腕に沿わせる
    const tip = m.bone[`fing${side}1`];
    const dir = way(point, 1).normalize();
    turn(hand, Q1.setFromUnitVectors(at(tip).sub(at(hand)).normalize(), dir));
    turn(hand, Q1.setFromAxisAngle(dir, roll * s));
  }
  // 動き始めは、いまの姿勢からなめらかに移る
  if (k < 1) moved.forEach((b, i) => b.quaternion.slerp(was[i], 1 - k));
}
