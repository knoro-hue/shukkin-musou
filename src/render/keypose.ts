import * as THREE from 'three';
import { gunned, poseAt, reversed, type KeyId } from '../config/keys';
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
  /** 逆手に握った刃の向き */ BACKHAND = BLADE.clone().negate(),
  /** 手の骨から見た、銃口の向き */ MUZZLE = new THREE.Vector3(0, Math.cos(Math.PI + 0.23), Math.sin(Math.PI + 0.23)),
  /** 手首を曲げてよい角度。これより先は、折れて見える */ WRIST = 0.62,
  /** 手の中で、柄を傾けてよい角度 */ TILT = 0.42,
  /** 前腕をねじってよい角度 */ ROLL = 1.7;
/** いま解いた姿勢の、手の中での柄の傾き（左、右）。手の骨の座標 */
export const SLACK = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
/** 刃を b へ向けるのに要る、前腕のねじりと、残りの角度 */
function twist(fa: THREE.Quaternion, hand: THREE.Vector3, grip: THREE.Vector3, b: THREE.Vector3) {
  const bone = vec().copy(hand).applyQuaternion(fa).normalize(),
    now = vec().copy(grip).applyQuaternion(fa),
    u = now.clone().projectOnPlane(bone),
    v = b.clone().projectOnPlane(bone);
  let roll = 0;
  if (v.lengthSq() > 1e-4 && u.lengthSq() > 1e-4) {
    const a = u.angleTo(v),
      sign = Math.sign(u.cross(v).dot(bone) || 1);
    // 真裏へ向くときは、裏返らないよう、ねじりを戻す
    roll =
      sign * Math.min(a, ROLL) * (1 - Math.max(0, (a - 2.5) / (Math.PI - 2.5)) ** 2) * Math.min(1, v.length() * 2.2);
  }
  return { bone, roll, left: now.applyAxisAngle(bone, roll).angleTo(b) };
}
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
      pole = vec().set(e[0] * m, e[1], e[2]),
      b = vec().set(...(n === 'L' ? k.bL : k.bR)),
      held = b.lengthSq() > 0.04,
      grip = gunned(id) ? MUZZLE : reversed(id, t) ? BACKHAND : BLADE;
    // 刃の向きに手首を合わせるのではなく、手首が楽になる所へ、ひじを逃がす
    if (held) {
      b.normalize();
      const line = to.clone().sub(sho).normalize();
      let sum = 0,
        turn = 0;
      for (let q = -4; q <= 4; q++) {
        const d = q * 0.24,
          f = bend(rest[a2], rest[hand], ELBOW, sho, to, pole.clone().applyAxisAngle(line, d))[1],
          w = Math.exp(-7 * (twist(f, rest[hand], grip, b).left + 0.32 * Math.abs(d)));
        sum += w;
        turn += w * d;
      }
      pole.applyAxisAngle(line, turn / sum);
    }
    const [ua, fa] = bend(rest[a2], rest[hand], ELBOW, sho, to, pole);
    set(a1, world[c], ua);
    const wrist = fa.clone();
    SLACK[i].identity();
    if (held) {
      // 前腕のねじり → 手首 → 手の中での柄の傾き、の順に、人の動く範囲だけで合わせる。届かない分は刃がそれる
      const { bone, roll } = twist(fa, rest[hand], grip, b);
      fa.premultiply(quat().setFromAxisAngle(bone, roll));
      wrist.copy(fa);
      const need = quat().setFromUnitVectors(vec().copy(grip).applyQuaternion(fa), b),
        much = 2 * Math.acos(Math.min(1, Math.abs(need.w)));
      wrist.premultiply(quat().slerp(need, Math.min(1, WRIST / Math.max(0.01, much))));
      const inHand = b.clone().applyQuaternion(wrist.clone().invert()),
        rest_ = quat().setFromUnitVectors(grip, inHand),
        more = 2 * Math.acos(Math.min(1, Math.abs(rest_.w)));
      // 腕の先へ伸ばす向きには、指を緩めて大きく倒せる
      const along = Math.max(0, b.dot(vec().copy(rest[hand]).applyQuaternion(fa).normalize()));
      SLACK[i].slerp(rest_, Math.min(1, (TILT + along * 0.62) / Math.max(0.01, more)));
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
