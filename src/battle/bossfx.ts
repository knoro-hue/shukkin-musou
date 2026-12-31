import { audio, vibrate } from '../audio/audio';
import type { World } from '../combat/world';
import type { BossLook } from '../config/bossarts';
import type { Element } from '../config/look';
import { dirTo, rand } from '../core/math';

/** 名のある相手の固有技の光。相手ごとに形が違い、大技では全てを重ねて大きくする */
type At = { x: number; z: number };

/** 大技の溜め：周りが暗くなり、足もとに陣が開いて、光が吸い寄せられる */
export function unleash(w: World, f: At, p: At, el: Element) {
  const B = w.fx.blaze;
  w.fx.shroud(1.3, 0.7);
  B.circle(f.x, 0.02, f.z, 3.2, el, 1.6, 2);
  B.circle(p.x, 0.02, p.z, 1.8, el, 1.5, -2);
  B.converge(f.x, 1.4, f.z, 46, 4, el);
  B.sign({ x: f.x, y: 1.9, z: f.z }, 1.9, 6, dirTo(f.x, f.z, p.x, p.z), el, 1.3);
  B.light(f.x, f.z, 8, el.a, 2);
  w.fx.punch(0.5);
}
/** 当たる瞬間 */
export function signature(w: World, f: At, p: At, el: Element, look: BossLook, grand: boolean) {
  const B = w.fx.blaze,
    k = grand ? 1.6 : 1,
    dir = dirTo(f.x, f.z, p.x, p.z);
  if (look === 'seal') {
    // 幾重もの輪が、相手を閉じ込める
    for (let i = 0; i < (grand ? 4 : 2); i++)
      B.circle(p.x, 0.03 + i * 0.7, p.z, (2 - i * 0.25) * k, el, 1.3, i % 2 ? -3 : 3);
    B.cage({ x: p.x, y: 1.1, z: p.z }, 1.5 * k, el, 1.1, [1.5, 0.8]);
    w.fx.papers(p.x, 2.2, p.z, grand ? 30 : 12, 0xffffff, 6);
  } else if (look === 'chain') {
    // 奪った光が、相手の手もとへ流れる
    for (let i = 0; i < (grand ? 12 : 6); i++)
      B.trace(
        { x: p.x + rand(-0.8, 0.8), y: rand(0.4, 2), z: p.z + rand(-0.4, 0.4) },
        { x: f.x + rand(-0.3, 0.3), y: 1.3, z: f.z },
        el,
        0.6,
        0.04 * k,
        6,
      );
    B.converge(f.x, 1.3, f.z, 30 * k, 2.4, el);
    B.shards(p.x, 1.2, p.z, 18 * k, el, 8);
  } else if (look === 'fire') {
    for (let i = 0; i < (grand ? 7 : 3); i++) {
      const a = (i / (grand ? 7 : 3)) * Math.PI * 2,
        r = 1.5 * k;
      B.pillar(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 0.5 * k, 4.5 * k, el, 0.7);
    }
    B.crack(p.x, p.z, 2.2 * k, el, 1.6);
    w.fx.debris(p.x, p.z, 1.2, grand ? 26 : 12, 0x7a4a30);
    B.sparks(p.x, 0.8, p.z, 40 * k, el, 11, 1.4);
  } else if (look === 'throne') {
    // 天から、裁きの光が落ちる
    for (let i = 0; i < (grand ? 7 : 3); i++) {
      const a = i * 2.4,
        r = i ? 0.9 * Math.sqrt(i) : 0;
      B.bolt(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 9, el, 1.6 * k, 0.4);
    }
    B.pillar(p.x, p.z, 1 * k, 9, el, 0.8);
    B.sign({ x: p.x, y: 3.4, z: p.z }, 1.8 * k, 8, dir, el, 0.9);
  } else if (look === 'blade') {
    for (const t of grand ? [0.9, -0.9, 0.1, 1.57] : [0.7, -0.7])
      B.slash(f.x, 1.2, f.z, dir, 3 * k, 1.5, t, el, 0.45, 0.8);
    for (let i = 0; i < 3 * k; i++) B.streak(p.x, rand(0.6, 2), p.z, 5 * k, rand(-0.7, 0.7), el, 0.4, 0.05);
    B.crack(p.x, p.z, 2 * k, el, 1.8);
  } else {
    B.twister(p.x, p.z, 1.2 * k, 4 * k, el, 0.8);
    B.smoke(p.x, 0.8, p.z, 14 * k, el, 1.1, 1.3);
    B.shards(p.x, 1.3, p.z, 22 * k, el, 8);
  }
  B.light(p.x, p.z, 7 * k, el.a, 1.8);
  audio.sfx(grand ? 'break' : 'heavy');
  if (!grand) return;
  B.dome(p.x, 0.2, p.z, 4.6, el, 0.7);
  w.fx.shock(p.x, 1.2, p.z);
  w.fx.addShake(0.8);
  w.fx.flash = 0.35;
  vibrate([60, 30, 120]);
}
