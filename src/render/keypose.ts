import * as THREE from 'three';
import { gunned, poseAt, type KeyId } from '../config/keys';
import { BONES, type Sample } from './motion';

/**
 * 手付けの姿勢（config/keys.ts）を、25本の骨の角度に直す。
 * 腰と背骨を先に置き、足首と手首が指定の場所へ届くように、脚と腕の曲げを逆算する
 */
const B = (n: string) => BONES.indexOf(n),
  SIDE = ['L', 'R'] as const,
  LEG = SIDE.map((s) => [`leg${s}1`, `leg${s}2`, `foot${s}`, `toe${s}`].map(B)),
  ARM = SIDE.map((s) => [`clav${s}`, `arm${s}1`, `arm${s}2`, `hand${s}`].map(B)),
  [HIPS, SPINE, TORSO, NECK, HEAD] = ['hips', 'spine', 'torso', 'neck', 'head'].map(B),
  /** 姿勢を書いた人の、脚の長さ（m） */ BODY = 0.85;
const E = new THREE.Euler(),
  V = new THREE.Vector3(),
  M1 = new THREE.Matrix4(),
  M2 = new THREE.Matrix4(),
  vec = () => new THREE.Vector3(),
  quat = () => new THREE.Quaternion(),
  /** 先に体をひねり、それから進む方向へ倒す。ひねっていても、前傾は必ず前へ倒れる */
  spin = (r: readonly number[]) => quat().setFromEuler(E.set(r[1], r[0], r[2], 'XZY'));

/** 骨の向き dir と、曲がる軸 axis を、そのまま行列にする */
const frame = (m: THREE.Matrix4, dir: THREE.Vector3, axis: THREE.Vector3) => {
  const y = dir.clone().normalize(),
    x = axis.clone().addScaledVector(y, -axis.dot(y)).normalize();
  return m.makeBasis(x, y, vec().crossVectors(x, y));
};
/** 立ち姿の骨 rest を、向き dir・曲げの軸 axis へ回す */
const aim = (rest: THREE.Vector3, rest0: THREE.Vector3, dir: THREE.Vector3, axis: THREE.Vector3) =>
  quat().setFromRotationMatrix(frame(M1, dir, axis).multiply(frame(M2, rest, rest0).transpose()));

/** 付け根 from から2本の骨を曲げ、先を to へ届かせる。返すのは、世界での2本の向き */
function bend(
  a: THREE.Vector3,
  b: THREE.Vector3,
  hinge: THREE.Vector3,
  from: THREE.Vector3,
  to: THREE.Vector3,
  pole: THREE.Vector3,
) {
  const la = a.length(),
    lb = b.length(),
    line = to.clone().sub(from),
    d = Math.min((la + lb) * 0.992, Math.max(Math.abs(la - lb) + 0.02, line.length()));
  line.normalize();
  const out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize(),
    cos = Math.min(1, Math.max(-1, (la * la + d * d - lb * lb) / (2 * la * d))),
    mid = line
      .clone()
      .multiplyScalar(cos * la)
      .addScaledVector(out, Math.sqrt(1 - cos * cos) * la),
    end = line.clone().multiplyScalar(d).sub(mid),
    axis = vec().crossVectors(out, line);
  return [aim(a, hinge, mid, axis), aim(b, hinge, end, axis)] as const;
}
/** 手の骨から見た、握った刃の向き。stance.ts の握りと同じ */
const BLADE = new THREE.Vector3(0, Math.cos(Math.PI / 2 + 0.12), Math.sin(Math.PI / 2 + 0.12)),
  /** 手の骨から見た、銃口の向き */ MUZZLE = new THREE.Vector3(0, Math.cos(Math.PI + 0.23), Math.sin(Math.PI + 0.23)),
  /** 手首だけで曲げてよい角度 */ WRIST = 2.1,
  /** 前腕を、自然な向きへ引き戻す強さ。1 でねじりの半分 */ EASE = 1.05;
const ELBOW = new THREE.Vector3(-1, 0, 0),
  KNEE = new THREE.Vector3(1, 0, 0);

/** leg は脚の長さ、sole は立ち姿での足首とつま先の高さ */
export function solve(id: KeyId, t: number, rest: readonly THREE.Vector3[], leg: number, sole: number[], out: Sample) {
  const k = poseAt(id, t),
    s = leg / BODY,
    world: THREE.Quaternion[] = [],
    set = (b: number, parent: THREE.Quaternion, q: THREE.Quaternion) => {
      world[b] = q;
      out.q[b].copy(parent).invert().multiply(q);
    };
  for (const q of out.q) q.identity();
  k.hip.forEach((v, i) => (out.root[i] = v / BODY));
  const hip = rest[HIPS].clone().add(V.set(...k.hip).multiplyScalar(s));
  out.q[HIPS].copy((world[HIPS] = spin(k.turn)));
  // 背骨で半分、胸で残りを回す
  const upto = (n: number) => spin(k.turn.map((v, i) => v + k.chest[i] * n));
  set(SPINE, world[HIPS], upto(0.5));
  set(TORSO, world[SPINE], upto(1));
  const face = spin(k.head);
  set(NECK, world[TORSO], world[TORSO].clone().slerp(face, 0.45));
  set(HEAD, world[NECK], face);

  const chest = hip
    .clone()
    .add(V.copy(rest[SPINE]).applyQuaternion(world[HIPS]))
    .add(V.copy(rest[TORSO]).applyQuaternion(world[SPINE]));
  SIDE.forEach((n, i) => {
    const m = i ? -1 : 1;
    // 脚
    const [h, q, f, toe] = LEG[i],
      step = n === 'L' ? k.fL : k.fR,
      flat = spin([m * (0.22 + k.toe[i]), 0, 0]),
      foot = flat.clone().multiply(spin([0, step[2], 0])),
      hipAt = hip.clone().add(V.copy(rest[h]).applyQuaternion(world[HIPS])),
      tip = vec().copy(rest[toe]).applyQuaternion(foot),
      // かかとを上げても、つま先は床に残す
      ankle = vec().set(step[0] * s, Math.max(sole[1] - tip.y, sole[0] * 0.7) + (k.up + k.lift[i]) * s, step[1] * s),
      // 立っている間はつま先の向き、倒れるほど腰の向きに、ひざを合わせる
      knee = vec()
        .set(m * (0.22 + k.toe[i] * 0.6), 0, 1)
        .applyQuaternion(quat().slerp(world[HIPS], 0.35 + 0.65 * Math.min(1, Math.abs(k.turn[1]) / 1.1))),
      [up, dn] = bend(rest[q], rest[f], KNEE, hipAt, ankle, knee);
    set(h, world[HIPS], up);
    set(q, up, dn);
    set(f, dn, foot);
    set(toe, foot, flat);
    // 腕。拳を前へ出すほど、肩も前へ出す
    const [c, a1, a2, hand] = ARM[i],
      to = vec()
        .set(...(n === 'L' ? k.L : k.R))
        .multiplyScalar(s),
      e = n === 'L' ? k.eL : k.eR,
      base = chest.clone().add(V.copy(rest[c]).applyQuaternion(world[TORSO])),
      local = to.clone().sub(base).applyQuaternion(world[TORSO].clone().invert()),
      far = Math.max(-1, Math.min(1, local.z / (rest[a2].length() + rest[hand].length())));
    set(c, world[TORSO], world[TORSO].clone().multiply(spin([-m * far * 0.42, 0, 0])));
    const sho = base.add(V.copy(rest[a1]).applyQuaternion(world[c])),
      [ua, fa] = bend(rest[a2], rest[hand], ELBOW, sho, to, vec().set(e[0] * m, e[1], e[2]));
    set(a1, world[c], ua);
    const b = V.set(...(n === 'L' ? k.bL : k.bR)),
      wrist = fa.clone();
    if (b.lengthSq() > 0.04) {
      b.normalize();
      // まず前腕をねじり、残りを手首で合わせる
      const bone = vec().copy(rest[hand]).applyQuaternion(fa).normalize(),
        now = vec()
          .copy(gunned(id) ? MUZZLE : BLADE)
          .applyQuaternion(fa),
        u = now.clone().projectOnPlane(bone),
        v = b.clone().projectOnPlane(bone);
      // 自然な向きへ半分だけ引き戻し、刃が腕と重なる所を通っても、前腕が裏返らないようにする
      v.addScaledVector(u.normalize(), EASE);
      if (v.lengthSq() > 1e-4) {
        const roll = u.angleTo(v) * Math.sign(u.cross(v).dot(bone) || 1);
        fa.premultiply(quat().setFromAxisAngle(bone, roll));
        wrist.copy(fa);
        now.applyAxisAngle(bone, roll);
      }
      const bend = quat().setFromUnitVectors(now, b),
        much = 2 * Math.acos(Math.min(1, Math.abs(bend.w)));
      wrist.premultiply(quat().slerp(bend, Math.min(1, WRIST / Math.max(0.01, much))));
    }
    set(a2, ua, fa);
    set(hand, fa, wrist);
  });
  if (k.tilt[0] || k.tilt[1])
    out.q[HIPS].premultiply(
      quat()
        .setFromAxisAngle(KNEE, k.tilt[0])
        .multiply(quat().setFromAxisAngle(V.set(0, 1, 0), k.tilt[1])),
    );
  return out;
}
