import * as THREE from 'three';
import type { Posture } from '../config/posture';

const Q = new THREE.Quaternion(),
  W = new THREE.Quaternion(),
  V = new THREE.Vector3(),
  X = new THREE.Vector3(1, 0, 0);
/** 前へ倒れている角度。まっすぐなら 0 */
export const pitchOf = (q: THREE.Quaternion) => {
  V.set(0, 1, 0).applyQuaternion(q);
  return Math.atan2(V.z, V.y);
};
/** 上限の7割までは元のまま。その先は、上限に近づくほど曲がりにくくする */
const soft = (v: number, most: number) => {
  const free = most * 0.7,
    rest = most - free;
  return v <= free ? v : free + rest * Math.tanh((v - free) / rest);
};
/** 親の向き up の下にある骨 q を、体の左右の軸まわりに a だけ起こす */
const raise = (q: THREE.Quaternion, up: THREE.Quaternion, a: number) => {
  Q.setFromAxisAngle(X, -a);
  q.premultiply(Q.multiply(up).premultiply(W.copy(up).invert()));
};
const A = [0, 1, 2, 3].map(() => new THREE.Quaternion());
/**
 * 姿勢の上限。腰と脚の踏み込みには触らず、背骨・胸・首・頭だけを起こして、おじぎの形をなくす。
 * chain は [背骨, 胸, 首, 頭] の、親に対する向き。k は効かせる強さ
 */
export function clampPosture(hips: THREE.Quaternion, chain: THREE.Quaternion[], p: Posture, k = 1) {
  const [spine, torso, neck, head] = chain,
    base = pitchOf(hips),
    chest = () => A[1].copy(A[0].copy(hips).multiply(spine)).multiply(torso);
  // 1. 胸の倒れ。半分を背骨、残りを胸で起こす
  let now = pitchOf(chest()),
    over = (now - soft(now, p.trunk)) * k;
  if (over > 1e-4) {
    raise(spine, hips, over * 0.5);
    now = pitchOf(chest());
    raise(torso, A[0], Math.max(0, now - soft(now, p.trunk)) * k);
  }
  // 2. 顔。下を向く角度と、腰からの折れの合計の、きつい方に合わせる
  const face = () => A[3].copy(A[2].copy(chest()).multiply(neck)).multiply(head),
    most = Math.min(p.head, Math.max(0, base) + p.bend);
  now = pitchOf(face());
  over = (now - soft(now, most)) * k;
  if (over > 1e-4) {
    raise(neck, A[1], over * 0.5);
    now = pitchOf(face());
    raise(head, A[2], Math.max(0, now - soft(now, most)) * k);
  }
}

const D = new THREE.Vector3(),
  L = new THREE.Vector3(),
  P1 = new THREE.Vector3(),
  P2 = new THREE.Vector3(),
  RAY = new THREE.Line3(),
  SEG = new THREE.Line3();
/**
 * 顔と目線の線（face から look へ）に、武器（hand から向き dir・長さ len）が clear より近いとき、
 * 手を中心に外へ逃がす回転を、軸×角度で返す。上限は most
 */
export function shun(
  face: THREE.Vector3,
  look: THREE.Vector3,
  hand: THREE.Vector3,
  dir: THREE.Vector3,
  len: number,
  clear: number,
  most: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  out.set(0, 0, 0);
  RAY.set(face, look);
  SEG.set(hand, D.copy(dir).multiplyScalar(len).add(hand));
  // 2本の線の、いちばん近い所。交互に寄せて求める
  P2.copy(hand);
  for (let i = 0; i < 6; i++) {
    RAY.closestPointToPoint(P2, true, P1);
    SEG.closestPointToPoint(P1, true, P2);
  }
  const arm = P2.distanceTo(hand),
    gap = P2.distanceTo(P1);
  // 手のすぐそばは、武器を回しても離れない
  if (gap >= clear || arm < 0.12) return out;
  L.copy(P2).sub(P1);
  L.addScaledVector(dir, -L.dot(dir));
  if (L.lengthSq() < 1e-6) L.crossVectors(dir, look.clone().sub(face));
  if (L.lengthSq() < 1e-6) L.set(0, 1, 0).cross(dir);
  return out
    .crossVectors(dir, L)
    .normalize()
    .multiplyScalar(Math.min(most, (clear - gap) / arm));
}
