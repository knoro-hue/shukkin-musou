import * as THREE from 'three';
import { GRIP } from '../config/stance';

/** 手の形。人物の頂点から測る。座標は右手首が原点で、+x が手のひら側、+z が親指側、-y が指先 */
export interface Palm {
  /** 親指を除いた手のひらの幅 */ w: number;
  /** 4本の指が並ぶ範囲の端 [小指側, 人差し指側] */ band: [number, number];
  /** 柄の芯が通る場所 */ at: THREE.Vector3;
  /** 柄の太さ（半径） */ r: number;
  /** 指の付け根と第2関節の曲げ。柄に巻き付く角度 */ curl: [number, number];
  /** 第2関節から先を柄に沿って丸める。半径と、関節の y・x */ roll: [number, number, number];
}
const X = (v: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, k: number) => v.getComponent(i, k);

/** 指の骨 from（長さと向き len）を、中心 c から R 離して巻き付けたときの向き（角度） */
function wrap(from: THREE.Vector2, c: THREE.Vector2, R: number): number {
  const d = c.clone().sub(from),
    D = Math.max(d.length(), R * 1.001);
  return Math.atan2(d.y, d.x) - Math.asin(R / D);
}
const seen = new WeakMap<THREE.BufferGeometry, Palm>();
/** abs は、手首の基準の位置。knuckle と joint は、指の付け根と第2関節の親からのずれ */
export function palmOf(
  geo: THREE.BufferGeometry,
  ids: { f1: number },
  abs: THREE.Vector3,
  knuckle: THREE.Vector3,
  joint: THREE.Vector3,
): Palm {
  const old = seen.get(geo);
  if (old) return old;
  const P = geo.attributes.position,
    I = geo.attributes.skinIndex,
    W = geo.attributes.skinWeight,
    one: THREE.Vector3[] = [];
  for (let i = 0; i < P.count; i++) {
    let b = 0,
      most = 0;
    for (let k = 0; k < 4; k++)
      if (X(W, i, k) > most) {
        most = X(W, i, k);
        b = X(I, i, k);
      }
    // 右手は x が負の側。手のひら（体の側）が +x になる
    if (b === ids.f1) one.push(new THREE.Vector3(X(P, i, 0), X(P, i, 1), X(P, i, 2)).sub(abs));
  }
  const lo = Math.min(...one.map((p) => p.z)),
    hi = Math.max(...one.map((p) => p.z)),
    w = hi - lo,
    r = w * GRIP.girth,
    mid = (lo + hi) / 2,
    slope = joint.x / joint.y,
    line = (y: number) => knuckle.x + slope * (y - knuckle.y),
    // 骨から指の腹までの厚み。親指の付け根を含めないよう、指だけで測る
    pad = Math.max(...one.filter((p) => p.y < knuckle.y - w * 0.12).map((p) => p.x - line(p.y))),
    // 柄は、指の付け根の腹に乗せる
    y = knuckle.y - w * GRIP.seat,
    R = r + pad,
    at = new THREE.Vector3(line(y) + R, y, mid),
    c = new THREE.Vector2(at.x, at.y),
    K = new THREE.Vector2(knuckle.x, knuckle.y),
    a1 = wrap(K, c, R),
    K2 = K.clone().add(new THREE.Vector2(Math.cos(a1), Math.sin(a1)).multiplyScalar(Math.hypot(joint.x, joint.y))),
    a2 = wrap(K2, c, R),
    rest = Math.atan2(joint.y, joint.x),
    b1 = a1 - rest;
  const palm: Palm = {
    w,
    band: [lo, hi],
    at,
    r,
    curl: [b1, a2 - a1],
    roll: [R, knuckle.y + joint.y, knuckle.x + joint.x],
  };
  seen.set(geo, palm);
  return palm;
}
