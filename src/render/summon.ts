import * as THREE from 'three';
import type { Element } from '../config/look';
import { SNOW, type Effects } from './effects';

/**
 * 武器の出現と消滅に、武器の属性をまとわせる。
 * 炎は刃から燃え上がり、氷は結晶が育って砕け、風は刃のまわりを巻き、雷は刃を走って短く弾け、
 * 魔導書は闇の玉と術式の輪が回る。形は、技で使うものと同じ部品で作る
 */
export type Span = [THREE.Vector3, THREE.Vector3];
const rand = (a: number, b: number) => a + Math.random() * (b - a),
  P = new THREE.Vector3(),
  /** 氷の薄い青 */ PALE = { kind: 'water' as const, a: 0x6cc4ff, b: 0xe6f6ff },
  VOID = { kind: 'light' as const, a: 0x5a1ee0, b: 0xe6ccff };
const at = ([a, b]: Span, k: number, out = P) => out.copy(a).lerp(b, k);
/** 1コマに出す数を、端数も含めて決める */
const count = (rate: number, dt: number) => Math.floor(rate * dt + Math.random());

/** 現れる前。体のまわり全体から、属性の力が手元へ集まる。k は 0〜1 */
export function gather(
  fx: Effects,
  x: number,
  z: number,
  hands: readonly THREE.Vector3[],
  el: Element,
  k: number,
  dt: number,
) {
  const { blaze: B, fire: F, magic: M } = fx,
    r = 1.5 - k * 0.7;
  for (const h of hands) if (Math.random() < dt * 30) B.converge(h.x, h.y, h.z, 9, el.kind === 'water' ? 0.5 : 1.3, el);
  // 氷は、手元と刃だけに出す。床や体のまわりには出さない
  if (el.kind === 'water') return;
  for (let i = count(70, dt); i > 0; i--) {
    // 床の上を、円を描きながら内へ巻き込む
    const a = rand(0, 6.283),
      px = x + Math.cos(a) * r,
      pz = z + Math.sin(a) * r,
      v = [-Math.cos(a) * 1.5 - Math.sin(a) * 3.2, rand(0.6, 1.8), -Math.sin(a) * 1.5 + Math.cos(a) * 3.2] as [
        number,
        number,
        number,
      ];
    if (el.kind === 'fire')
      F.lick({ x: px, y: 0.08, z: pz, v, life: rand(0.3, 0.55), size: rand(0.14, 0.26), rise: 2.5 });
    else if (el.kind === 'wind') {
      B.puff(
        px,
        rand(0.1, 1.9),
        pz,
        [v[0] * 1.6, 1.4, v[2] * 1.6],
        0.45,
        rand(0.02, 0.05),
        i % 2 ? el.a : el.b,
        2.2,
        0,
        0,
        0,
        0.3,
      );
    } else if (el.kind === 'bolt') {
      // 手元へ寄る短い放電だけ。足元には走らせない
      const h = hands[i % hands.length];
      if (i % 5 === 0)
        M.bolt(
          { x: h.x + Math.cos(a) * 0.5, y: h.y + rand(-0.15, 0.5), z: h.z + Math.sin(a) * 0.5 },
          { x: h.x, y: h.y, z: h.z },
          el,
          0.08,
          0.1,
        );
    } else F.lick({ x: px, y: 0.08, z: pz, v, life: rand(0.35, 0.6), size: rand(0.16, 0.28), rise: 2, tint: VOID.a });
  }
}

/** まとう。毎コマ呼ぶ。k は勢い（0〜1）、to は武器が形になっている所まで（0〜1） */
export function wreathe(
  fx: Effects,
  spans: readonly Span[],
  el: Element,
  k: number,
  to: number,
  time: number,
  dt: number,
) {
  const { blaze: B, fire: F, magic: M } = fx,
    // 武器が多いほど、1つあたりを減らす
    share = 1 / Math.sqrt(spans.length);
  for (const s of spans) {
    const long = s[0].distanceTo(s[1]),
      len = 0.6 + long * 0.55;
    if (el.kind === 'fire') {
      // 拳は顔のすぐ近くにある。顔を隠さないよう、小さく短い炎を、外へ流す
      for (let i = count(70 * k * share, dt); i > 0; i--) {
        const p = at(s, rand(0, to));
        F.lick({
          x: p.x + rand(-0.03, 0.03),
          y: p.y,
          z: p.z + rand(-0.03, 0.03),
          v: [rand(-0.35, 0.35), rand(0.1, 0.7), rand(-0.35, 0.35)],
          life: rand(0.14, 0.28),
          size: rand(0.06, 0.12) * (0.7 + k * 0.5),
          rise: 1.2,
        });
      }
      for (let i = count(60 * k * share, dt); i > 0; i--) {
        const p = at(s, rand(0, to));
        F.spark({
          x: p.x,
          y: p.y,
          z: p.z,
          v: [rand(-1.3, 1.3), rand(0.6, 2.8), rand(-1.3, 1.3)],
          life: rand(0.5, 1.1),
          size: rand(0.012, 0.028),
          rise: 1.4,
        });
      }
    } else if (el.kind === 'water') {
      // 薄い青の光が刃に沿って流れ、細かい氷の粒が刃の上だけできらめく
      const axis = s[1].clone().sub(s[0]).normalize();
      for (let i = count(120 * k * len * share, dt); i > 0; i--) {
        const p = at(s, rand(0.12, 1) * to),
          v = rand(0.3, 1.1),
          j = () => rand(-0.035, 0.035);
        B.puff(
          p.x + j(),
          p.y + j(),
          p.z + j(),
          [axis.x * v + j() * 3, axis.y * v + j() * 3, axis.z * v + j() * 3],
          rand(0.18, 0.4),
          rand(0.016, 0.042),
          [PALE.a, PALE.b, 0x8fd0ff][i % 3],
          2.6,
          i % 5 ? 0 : 2,
          0,
          0,
          1,
        );
      }
      for (let i = count(9 * k * len * share, dt); i > 0; i--) {
        const p = at(s, rand(0.15, 1) * to);
        F.lick({
          x: p.x,
          y: p.y,
          z: p.z,
          v: [axis.x * 0.5, axis.y * 0.5, axis.z * 0.5],
          life: rand(0.16, 0.3),
          size: rand(0.07, 0.12),
          rise: 0.2,
          tint: PALE.a,
        });
      }
    } else if (el.kind === 'wind') {
      // 刃を軸に、らせんの風が握りから先へ走る
      const axis = s[1].clone().sub(s[0]).normalize(),
        u = new THREE.Vector3(0, 1, 0).cross(axis);
      if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
      u.normalize();
      const w = axis.clone().cross(u);
      // 刃を囲む、薄い風の輪
      if (Math.random() < dt * 16 * k) {
        const p = at(s, rand(0.15, 1) * to);
        B.slash(
          p.x,
          p.y,
          p.z,
          rand(0, 6.283),
          rand(0.2, 0.34),
          rand(1, 2.2),
          rand(-0.7, 0.7),
          { kind: 'light', a: el.a, b: el.b },
          0.2,
          0.8,
        );
      }
      for (let i = count(230 * k * len * share, dt); i > 0; i--) {
        const q = rand(0, 1),
          a = time * 15 + q * 11 + (i % 2) * Math.PI,
          r = 0.09 + q * 0.1,
          p = at(s, q * to),
          c = Math.cos(a),
          n = Math.sin(a),
          // 輪の接線の向きへ流す
          f = (j: 'x' | 'y' | 'z') => (-u[j] * n + w[j] * c) * 1.9 + axis[j] * 1.1;
        B.puff(
          p.x + (u.x * c + w.x * n) * r,
          p.y + (u.y * c + w.y * n) * r,
          p.z + (u.z * c + w.z * n) * r,
          [f('x'), f('y'), f('z')],
          rand(0.12, 0.24),
          rand(0.02, 0.045),
          i % 3 ? el.a : el.b,
          2.8,
        );
      }
    } else if (el.kind === 'bolt') {
      // 稲妻が刃を走り、まわりへ短く弾ける
      if (Math.random() < dt * 34 * k) {
        const a = rand(0, 0.5) * to,
          b = rand(0.5, 1) * to;
        M.bolt(at(s, a).clone(), at(s, b).clone(), el, 0.09, 0.1);
      }
      if (Math.random() < dt * 12 * k) M.crackle(at(s, rand(0.2, 1) * to).clone(), 1, 0.3 + 0.16 * k, el, 0.1);
      for (let i = count(30 * k * share, dt); i > 0; i--) {
        const p = at(s, rand(0, to));
        B.puff(
          p.x,
          p.y,
          p.z,
          [rand(-1.6, 1.6), rand(-0.6, 2), rand(-1.6, 1.6)],
          rand(0.15, 0.35),
          rand(0.02, 0.045),
          i % 2 ? el.a : el.b,
          3.4,
          0,
          0,
          5,
        );
      }
    } else {
      // 闇の炎が本の縁からこぼれ落ち、光の玉が回る。上へは立てず、顔を隠さない
      for (let i = count(52 * k * share, dt); i > 0; i--) {
        const p = at(s, rand(0, 1));
        F.lick({
          x: p.x + rand(-0.1, 0.1),
          y: p.y - 0.04,
          z: p.z + rand(-0.1, 0.1),
          v: [rand(-0.7, 0.7), rand(-1.1, 0.1), rand(-0.7, 0.7)],
          life: rand(0.25, 0.5),
          size: rand(0.06, 0.13),
          rise: 0,
          tint: i % 3 ? VOID.a : el.a,
        });
      }
      const c = at(s, 0.5).clone();
      for (let i = 0; i < 3; i++) {
        const a = time * 4.4 + (i * Math.PI * 2) / 3;
        B.puff(
          c.x + Math.cos(a) * 0.36,
          c.y + Math.sin(time * 3 + i * 2) * 0.12,
          c.z + Math.sin(a) * 0.36,
          [0, 0.1, 0],
          0.22,
          0.075 * (0.4 + k),
          i % 2 ? el.b : el.a,
          3.4,
        );
      }
    }
  }
}

/**
 * 氷の刀が、吹雪になって消える。毎コマ呼ぶ。k は崩れた度合い（1 を超えたら、残りの雪が流れ去るだけ）。
 * 雪は刃の欠けた所から生まれ、体の後ろを吹き抜ける
 */
export function blizzard(
  fx: Effects,
  x: number,
  z: number,
  dir: number,
  spans: readonly Span[],
  k: number,
  time: number,
  dt: number,
) {
  const { blaze: B, magic: M } = fx,
    // 風は、刀の側から体の後ろを回って、反対の側へ吹き抜ける。顔の前は通さない
    // 手元に近い雪だけは、刀の側の外へ逃がしてから後ろへ流す。胸や顔の前を横切らせない
    grip = Math.max(0, Math.min(1, (0.5 - Math.max(0, 1 - k)) / 0.3)),
    over = -1.9 + 3.4 * grip,
    back = 2.7 - 0.9 * grip,
    wx = Math.cos(dir) * over - Math.sin(dir) * back,
    wz = -Math.sin(dir) * over - Math.cos(dir) * back,
    fade = Math.max(0, 1 - Math.max(0, k - 1) / 0.25),
    front = Math.max(0, 1 - k);
  // 背中で渦を巻く粉雪。顔と体の前には通さない。始めの1コマで流し始め、あとは自分で消える
  if (k < 0.3 && !M.snowing)
    M.storm({ x: x - Math.sin(dir) * 1.75, y: 0, z: z - Math.cos(dir) * 1.75 }, 1.5, 2.8, 2.4, SNOW, {
      spin: 2.6,
      rise: 0.8,
      size: 0.017,
      long: 0.5,
      side: 0.3,
      solid: 0.85,
    });
  for (const s of spans) {
    // 多くは欠けた所から、残りはまだ形のある刃の肌からはがれる
    const from = (i: number) =>
      at(s, k < 1 && i % 4 === 0 ? rand(0, front) : Math.min(1, Math.max(0, front + rand(-0.03, 0.14))));
    // 粉雪。丸くやわらかい粒が、うねる風に乗って、ひとかたまりずつ振れながら流れる
    for (let i = count(640 * fade, dt); i > 0; i--) {
      const p = from(i),
        v = rand(0.3, 1.2),
        g = Math.sin(time * 8 + i) * 0.35;
      B.puff(
        p.x + rand(-0.03, 0.03),
        p.y + rand(-0.03, 0.03),
        p.z + rand(-0.03, 0.03),
        [wx * v + rand(-0.35, 0.35), rand(-0.1, 1) + g, wz * v + rand(-0.35, 0.35)],
        rand(0.8, 1.8),
        // ときどき、ぼたん雪
        i % 9 ? rand(0.016, 0.042) : rand(0.05, 0.075),
        i % 3 ? 0xffffff : 0xcdeafc,
        1.5,
        3,
        0,
        -0.3,
        0.8,
      );
    }
    // 雪けむり。粒の間を埋め、帯になって流れる
    for (let i = count(40 * fade, dt); i > 0; i--) {
      const p = from(1),
        v = rand(0.4, 0.95);
      B.puff(
        p.x,
        p.y,
        p.z,
        [wx * v, rand(0.1, 0.6), wz * v],
        rand(0.6, 1.2),
        rand(0.2, 0.46),
        i % 2 ? 0xffffff : 0xd6eefc,
        1.3,
        3,
        1,
        -0.2,
        0.8,
      );
    }
  }
}

/** 形になった瞬間の光。k は強さ（1 で出現、消えるときは弱める） */
export function erupt(fx: Effects, x: number, z: number, dir: number, spans: readonly Span[], el: Element, k: number) {
  const { blaze: B, fire: F, magic: M } = fx;
  if (!spans.length) return;
  // 光の強い向き：主人公の後ろ。体を隠さずに、背中から吹き上げる
  const bx = x - Math.sin(dir) * 0.75,
    bz = z - Math.cos(dir) * 0.75;
  B.light(x, z, 4 + 3 * k, el.a, 1.4 + k);
  for (const s of spans) {
    const m = at(s, 0.6).clone(),
      tip = s[1];
    B.flare(m.x, m.y, m.z, 0.6 * k, el, 0.3);
    B.sparks(tip.x, tip.y, tip.z, Math.round((26 * k) / Math.sqrt(spans.length)), el, 6, 1);
  }
  const mid = at(spans[0], 0.5).clone();
  if (el.kind === 'fire') {
    for (const s of spans) {
      const m = at(s, 0.5);
      F.burst(m.x, m.y, m.z, Math.round(12 * k), 1.9 * k, 2.4 * k, 0.28 * k);
    }
    for (let i = 0; i < 46 * k; i++) {
      // 背後に、扇の形の火柱
      const a = rand(-1, 1),
        px = bx + Math.cos(dir) * a * 1.3,
        pz = bz - Math.sin(dir) * a * 1.3;
      F.lick({
        x: px,
        y: rand(0.05, 0.3),
        z: pz,
        v: [Math.cos(dir) * a * 1.2, rand(2.6, 6) * (1.2 - Math.abs(a) * 0.6), -Math.sin(dir) * a * 1.2],
        life: rand(0.45, 0.95),
        size: rand(0.3, 0.6),
        rise: 3,
      });
    }
  } else if (el.kind === 'water') {
    // 刃を包んだ薄い氷が、刃の上で砕ける
    for (const s of spans) {
      for (let i = 0; i < 9; i++) {
        const p = at(s, 0.1 + i * 0.1);
        B.shards(p.x, p.y, p.z, Math.round(3 * k), PALE, 1.7);
        B.sparks(p.x, p.y, p.z, Math.round(4 * k), PALE, 1.5, 0.5);
      }
      B.trace(s[0], s[1], { kind: 'light', a: PALE.a, b: PALE.b }, 0.35, 0.07);
    }
  } else if (el.kind === 'wind') {
    fx.gale(x, 0.9, z, Math.round(26 * k), 1.5);
    B.twister(bx, bz, 1.25 * k, 3.4 * k, el, 0.85);
    for (let i = 0; i < 4 * k; i++)
      B.slash(
        x,
        0.7 + i * 0.28,
        z,
        dir + i * 1.7,
        1.15 + i * 0.12,
        1.5,
        rand(-0.35, 0.35),
        { kind: 'light', a: el.a, b: el.b },
        0.34,
        0.82,
      );
    B.dome(x, 0.9, z, 2.4 * k, el, 0.4);
  } else if (el.kind === 'bolt') {
    // 銃のまわりだけで短く弾ける。顔や体にはかけない
    for (const s of spans) {
      const t = s[1].clone();
      for (let i = 0; i < 2 * k; i++)
        M.bolt(s[0].clone(), { x: t.x, y: t.y + rand(0.05, 0.2), z: t.z }, el, 0.07, 0.16);
      M.crackle({ x: t.x, y: t.y, z: t.z }, Math.round(3 * k), 0.4, el, 0.16);
    }
  } else {
    // 背後に術式の輪が重なり、闇が吹き上がる
    const o = { x: bx, y: 1.25, z: bz };
    B.wheel(o, 1.25 * k, dir, Math.PI / 2, el, 1.3, 0, [0.4, 1.1]);
    B.wheel(o, 0.8 * k, dir, Math.PI / 2, VOID, 1.5, 0, [1.3, 0.95]);
    B.pillar(bx, bz, 0.85 * k, 6, el, 0.7);
    M.gather(mid.x, mid.y, mid.z, Math.round(22 * k), 1.6, el, 0.5);
    for (let i = 0; i < 34 * k; i++) {
      const a = rand(0, 6.283);
      F.lick({
        x: x + Math.cos(a) * 0.9,
        y: 0.1,
        z: z + Math.sin(a) * 0.9,
        v: [Math.cos(a) * 0.6, rand(1.8, 4.6), Math.sin(a) * 0.6],
        life: rand(0.45, 0.9),
        size: rand(0.24, 0.46),
        rise: 2.6,
        tint: i % 3 ? VOID.a : el.a,
      });
    }
  }
}
