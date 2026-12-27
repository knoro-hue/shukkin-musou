import * as THREE from 'three';
import { STYLES } from '../../src/config/moves';
import { bladeOf, timeOf, type SwingRef } from '../../src/config/swings';
import { describe, expect, it } from 'vitest';
import { BONES, CLIP_INFO, clip, gait, motion, MOVES, sample, type Sample } from '../../src/render/motion';

// 人物の動きが人の体の範囲に収まっているかを、全コマで調べる
const I = (n: string) => BONES.indexOf(n),
  v = new THREE.Vector3(),
  DEG = 180 / Math.PI,
  ID = new THREE.Quaternion();
const along = (s: Sample, b: string) => v.set(0, -1, 0).applyQuaternion(s.q[I(b)]);
function body(s: Sample, at: string) {
  for (const side of ['L', 'R']) {
    // ひざは後ろへ、ひじは前へしか曲がらない
    const knee = along(s, `leg${side}2`);
    expect(knee.z, `${at} ひざが逆 ${side}`).toBeLessThan(0.2);
    expect(Math.abs(knee.x), `${at} ひざが横 ${side}`).toBeLessThan(0.45);
    expect(s.q[I(`leg${side}2`)].angleTo(ID) * DEG, `${at} ひざの曲げすぎ`).toBeLessThan(165);
    const elbow = along(s, `arm${side}2`);
    expect(elbow.y > -0.9 ? elbow.z : 0, `${at} ひじが逆 ${side}`).toBeGreaterThan(-0.3);
    expect(s.q[I(`foot${side}`)].angleTo(ID) * DEG, `${at} 足首 ${side}`).toBeLessThan(95);
    expect(s.q[I(`hand${side}`)].angleTo(ID) * DEG, `${at} 手首 ${side}`).toBeLessThan(100);
  }
  expect(s.q[I('neck')].clone().multiply(s.q[I('head')]).angleTo(ID) * DEG, `${at} 首`).toBeLessThan(85);
  expect(s.q[I('spine')].clone().multiply(s.q[I('torso')]).angleTo(ID) * DEG, `${at} 背骨`).toBeLessThan(100);
}
const jump = (a: Sample, b: Sample) => Math.max(...a.q.map((q, i) => q.angleTo(b.q[i]) * DEG));

describe('人物の動き', () => {
  it('どのモーションの関節も、人の可動域に収まる', () => {
    const s = sample();
    for (const n of Object.keys(CLIP_INFO))
      for (let t = 0; t <= CLIP_INFO[n].dur; t += 1 / 30) body(clip(n, t, s), `${n} ${t.toFixed(2)}`);
  });
  it('ゲームで使う動きは、1コマ（1/60秒）で大きく飛ばない', () => {
    const a = sample(),
      b = sample();
    for (const n of MOVES) {
      motion(n, 0, a);
      for (let t = 1 / 60; t < 0.9; t += 1 / 60) {
        motion(n, t, b);
        expect(jump(a, b), `${n} ${t.toFixed(2)}`).toBeLessThan(50);
        motion(n, t, a);
      }
    }
  });
  it('どの技のひと振りも、1コマで大きく飛ばず、人の速さを超えない', () => {
    const seen = new Set<string>();
    for (const s of Object.values(STYLES))
      for (const m of [...s.chain, ...s.techs, ...s.chase]) for (const h of m.hits) seen.add(`${h}|${s.quick}`);
    const a = sample(),
      b = sample();
    for (const k of seen) {
      const [ref, quick] = k.split('|'),
        d = bladeOf(ref as SwingRef),
        T = timeOf(d, Number(quick));
      expect(d.s.rate * Number(quick), `${k} 速すぎる早回し`).toBeLessThan(1.45);
      motion(`swing:${ref}`, T.read(-T.lead), a);
      for (let t = -T.lead; t < T.tail; t += 1 / 60) {
        motion(`swing:${ref}`, T.read(t + 1 / 60), b);
        expect(jump(a, b), `${k} ${t.toFixed(2)}`).toBeLessThan(50);
        motion(`swing:${ref}`, T.read(t + 1 / 60), a);
      }
      // 引きつけの前半は、振り抜きよりずっとゆっくり動く
      expect((T.read(-T.whip) - T.read(-T.lead)) / (T.lead - T.whip), `${k} ため`).toBeLessThan(
        (-T.read(-T.whip) / T.whip) * 0.8,
      );
    }
  });
  it('歩き・走りの継ぎ目が飛ばない', () => {
    const a = sample(),
      b = sample();
    for (const sp of [0.6, 1.3, 3, 6.6, 9])
      for (let p = 0; p < 1; p += 0.02) {
        gait('run', p, sp, 0, a);
        gait('run', p + 0.02, sp, 0, b);
        expect(jump(a, b), `速さ${sp} 位相${p.toFixed(2)}`).toBeLessThan(40);
      }
  });
  it('歩くとき、床についた足が滑らない', () => {
    const s = sample(),
      sp = 1.25,
      N = 60,
      Q = new THREE.Quaternion(),
      foot = (side: string) => {
        const o = new THREE.Vector3(0, 0, s.root[2]);
        Q.copy(s.q[0]);
        for (const [b, y, z] of [
          [`leg${side}1`, -0.5, 0],
          [`leg${side}2`, -0.5, 0],
          [`foot${side}`, -0.08, 0.14],
        ] as [string, number, number][]) {
          Q.multiply(s.q[I(b)]);
          o.add(new THREE.Vector3(0, y, z).applyQuaternion(Q));
        }
        return o;
      };
    let slip = 0,
      n = 0;
    let prev = [foot('L'), foot('R')];
    for (let i = 0; i <= N; i++) {
      const go = gait('walk', i / N, sp, 0, s),
        now = [foot('L'), foot('R')],
        k = now[0].y < now[1].y ? 0 : 1;
      if (i) {
        slip += Math.abs(now[k].z - prev[k].z + go / N);
        n += go / N;
      }
      prev = now;
    }
    expect(slip / n).toBeLessThan(0.3);
  });
});
