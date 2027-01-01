import * as THREE from 'three';
import type { Element } from '../config/look';
import type { Effects } from './effects';

/**
 * 武器の出現と消滅に、武器の属性をまとわせる。
 * 炎は刃から燃え上がり、氷は結晶が育って砕け、風は刃のまわりを巻き、雷は刃を走って空から落ち、
 * 魔導書は闇の玉と術式の輪が回る。形は、技で使うものと同じ部品で作る
 */
export type Span = [THREE.Vector3, THREE.Vector3];
const rand = (a: number, b: number) => a + Math.random() * (b - a),
  P = new THREE.Vector3(),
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
  for (const h of hands) if (Math.random() < dt * 30) B.converge(h.x, h.y, h.z, 9, 1.3, el);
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
    else if (el.kind === 'water') {
      F.smoke({
        x: px,
        y: 0.12,
        z: pz,
        v: [v[0], 0.2, v[2]],
        life: rand(0.5, 0.9),
        size: rand(0.25, 0.45),
        rise: 0,
        tint: 0xb4d8ee,
      });
      B.puff(px, rand(0.1, 1.6), pz, [v[0], 0.5, v[2]], 0.6, rand(0.02, 0.05), 0xffffff, 2, 0, 0, 0, 0.6);
    } else if (el.kind === 'wind') {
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
      if (i % 4 === 0) {
        const b = a + rand(0.5, 1.1);
        M.bolt(
          { x: px, y: 0.05, z: pz },
          { x: x + Math.cos(b) * r * 0.8, y: rand(0.1, 0.5), z: z + Math.sin(b) * r * 0.8 },
          el,
          0.14,
          0.14,
        );
      }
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
      // 冷気が刃から流れ落ち、氷の粒がきらめく
      for (let i = count(13 * k * len * share, dt); i > 0; i--) {
        const p = at(s, rand(0, to));
        F.smoke({
          x: p.x,
          y: p.y,
          z: p.z,
          v: [rand(-0.3, 0.3), rand(-0.9, -0.2), rand(-0.3, 0.3)],
          life: rand(0.5, 1),
          size: rand(0.07, 0.15),
          rise: -0.3,
          tint: i % 2 ? 0xc4e4f6 : 0x8cc4ea,
        });
      }
      for (let i = count(130 * k * len * share, dt); i > 0; i--) {
        const p = at(s, rand(0, to));
        B.puff(
          p.x + rand(-0.07, 0.07),
          p.y + rand(-0.07, 0.07),
          p.z + rand(-0.07, 0.07),
          [rand(-0.3, 0.3), rand(-0.6, 0.5), rand(-0.3, 0.3)],
          rand(0.3, 0.7),
          rand(0.02, 0.055),
          i % 3 ? 0xdff4ff : el.a,
          2.4,
          i % 4 ? 0 : 2,
          0,
          0.6,
          1,
        );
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
      // 稲妻が刃を走り、ときどき床へ逃げる
      if (Math.random() < dt * 34 * k) {
        const a = rand(0, 0.5) * to,
          b = rand(0.5, 1) * to;
        M.bolt(at(s, a).clone(), at(s, b).clone(), el, 0.09, 0.1);
      }
      if (Math.random() < dt * 12 * k) M.crackle(at(s, rand(0.2, 1) * to).clone(), 1, 0.3 + 0.16 * k, el, 0.1);
      if (Math.random() < dt * 5 * k) {
        const p = at(s, to).clone();
        M.bolt(p, { x: p.x + rand(-0.7, 0.7), y: 0.03, z: p.z + rand(-0.7, 0.7) }, el, 0.24, 0.16);
      }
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
    // 刃を包んだ氷が砕け、冷気が床を走る
    for (const s of spans)
      for (let i = 0; i < 9; i++) {
        const p = at(s, i / 8);
        B.shards(p.x, p.y, p.z, Math.round(5 * k), { kind: 'water', a: 0xbfe6ff, b: 0xffffff }, 4.2);
      }
    fx.powder(mid.x, mid.y, mid.z, Math.round(60 * k), 5);
    fx.chill(x, 0.15, z, Math.round(9 * k), 5.2, 0.5);
    if (k >= 1) fx.ice.open(x, z, 2.6, 1);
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
    // 空から武器へ落ちる雷
    for (const s of spans) {
      const t = s[1];
      for (let i = 0; i < 3 * k; i++)
        M.bolt(
          { x: t.x + rand(-0.8, 0.8), y: 7, z: t.z + rand(-0.8, 0.8) },
          { x: t.x, y: t.y, z: t.z },
          el,
          0.26,
          0.26,
        );
      M.crackle({ x: t.x, y: t.y, z: t.z }, Math.round(4 * k), 0.9, el, 0.2);
    }
    for (let i = 0; i < 6 * k; i++) {
      const a = rand(0, 6.283);
      M.bolt({ x, y: 0.06, z }, { x: x + Math.cos(a) * 2.1, y: 0.04, z: z + Math.sin(a) * 2.1 }, el, 0.3, 0.34);
    }
    if (k >= 1) B.bolt(bx, bz, 8, el, 1.3, 0.28);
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
