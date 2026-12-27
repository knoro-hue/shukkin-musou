import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STYLES, type StyleId } from '../../src/config/moves';
import { AIR, CATEGORY, POSTURES, postureOf } from '../../src/config/posture';
import { bladeOf, SWINGS, timeOf, type SwingRef } from '../../src/config/swings';
import { WEAPONS } from '../../src/config/weapons';
import { BONES, motion, sample } from '../../src/render/motion';
import { clampPosture, pitchOf, shun } from '../../src/render/posture';

const I = (n: string) => BONES.indexOf(n),
  TRUNK = ['spine', 'torso', 'neck', 'head'];
const refs = (id: StyleId) => {
  const s = STYLES[id];
  return [...new Set<SwingRef>([s.attack, ...s.techs].flatMap((m) => m.hits).concat(s.open, s.counter))];
};

describe('姿勢の上限', () => {
  it('全ての武器に系統があり、知らない武器は大太刀ではなく素手になる', () => {
    for (const id of Object.keys(WEAPONS)) expect(CATEGORY[id as StyleId], id).toBeTruthy();
    expect(postureOf('no-such-weapon')).toBe(POSTURES.unarmed);
  });
  it('技の振りは、その武器の系統の動きだけを使う', () => {
    const bad: string[] = [];
    for (const id of Object.keys(STYLES) as StyleId[])
      for (const ref of refs(id))
        for (const part of ref.replace('~', '').split('+')) {
          const n = part as keyof typeof SWINGS;
          if (!AIR.includes(n) && !postureOf(id).swings.includes(n)) bad.push(`${id} ${ref}`);
        }
    expect(bad).toEqual([]);
  });
  it('全武器の全ての振りで、胸と顔の倒れが上限を超えない', () => {
    const s = sample();
    for (const id of Object.keys(STYLES) as StyleId[]) {
      const p = postureOf(id);
      for (const ref of refs(id)) {
        const d = bladeOf(ref),
          T = timeOf(d, 1);
        if (d.s.air) continue;
        for (let t = -T.lead; t < T.tail; t += 1 / 30) {
          motion(`swing:${ref}`, T.read(t), s);
          const chain = TRUNK.map((n) => s.q[I(n)]);
          clampPosture(s.q[0], chain, p);
          const q = s.q[0].clone();
          q.multiply(chain[0]).multiply(chain[1]);
          const chest = pitchOf(q);
          q.multiply(chain[2]).multiply(chain[3]);
          expect(chest, `${id} ${ref} ${t.toFixed(2)} 胸`).toBeLessThan(p.trunk + 0.06);
          expect(pitchOf(q), `${id} ${ref} ${t.toFixed(2)} 顔`).toBeLessThan(p.head + 0.06);
        }
      }
    }
  });
  it('まっすぐな姿勢には触らない', () => {
    const chain = [0.05, 0.05, 0, 0].map((a) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a, 0.3, 0)));
    const was = chain.map((q) => q.clone());
    clampPosture(new THREE.Quaternion(), chain, POSTURES.great);
    chain.forEach((q, i) => expect(q.angleTo(was[i])).toBeLessThan(1e-3));
  });
  it('目線をふさぐ武器を外へ傾け、離れた武器には触らない', () => {
    const face = new THREE.Vector3(0, 1.6, 0),
      look = new THREE.Vector3(0, 1.55, 0.55),
      hand = new THREE.Vector3(0.1, 1.1, 0.3),
      dir = new THREE.Vector3(0, 1, 0),
      out = new THREE.Vector3();
    shun(face, look, hand, dir, 1.2, 0.26, 0.6, out);
    expect(out.length()).toBeGreaterThan(0.1);
    const tip = dir.clone().applyAxisAngle(out.clone().normalize(), out.length());
    expect(tip.x).toBeGreaterThan(0.1);
    expect(shun(face, look, hand, new THREE.Vector3(1, 0, 0), 1.2, 0.26, 0.6, out).length()).toBe(0);
  });
});
