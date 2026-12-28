import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CRAFT, CRAFTS } from '../../src/config/crafts';
import { KEYS, poseAt, type Key, type KeyId } from '../../src/config/keys';
import { STYLES } from '../../src/config/moves';
import { solve } from '../../src/render/keypose';
import { BONES, PARENT, sample } from '../../src/render/motion';

/** 腕を下げて立つ、脚の長さ 0.85m の人 */
const P: Record<string, [number, number, number]> = {
  hips: [0, 0.94, 0],
  spine: [0, 0.1, 0],
  torso: [0, 0.16, 0],
  neck: [0, 0.24, 0],
  head: [0, 0.09, 0],
};
for (const [s, m] of [
  ['L', 1],
  ['R', -1],
] as const)
  Object.assign(P, {
    [`clav${s}`]: [0.03 * m, 0.19, 0],
    [`arm${s}1`]: [0.11 * m, 0, 0],
    [`arm${s}2`]: [0, -0.26, 0],
    [`hand${s}`]: [0, -0.25, 0],
    [`fing${s}1`]: [0, -0.09, 0],
    [`fing${s}2`]: [0, -0.04, 0],
    [`leg${s}1`]: [0.09 * m, 0, 0],
    [`leg${s}2`]: [0, -0.42, 0],
    [`foot${s}`]: [0, -0.43, 0],
    [`toe${s}`]: [0, -0.06, 0.13],
  });
const rest = BONES.map((b) => new THREE.Vector3(...P[b])),
  LEG = 0.85,
  SOLE = [0.09, 0.03];
const place = (id: KeyId, t: number) => {
  const o = solve(id, t, rest, LEG, SOLE, sample()),
    at: Record<string, THREE.Vector3> = {},
    q: Record<string, THREE.Quaternion> = {};
  BONES.forEach((b, i) => {
    const up = PARENT[b];
    q[b] = up ? q[up].clone().multiply(o.q[i]) : o.q[i].clone();
    at[b] = up
      ? rest[i].clone().applyQuaternion(q[up]).add(at[up])
      : rest[i].clone().add(new THREE.Vector3(...(o.root as [number, number, number])).multiplyScalar(LEG));
  });
  return { at, o };
};
const IDS = Object.keys(KEYS) as KeyId[];

describe('手付けの姿勢', () => {
  it('要所の姿勢を必ず通る', () => {
    for (const id of IDS)
      for (const k of KEYS[id] as readonly Key[]) {
        const p = poseAt(id, k.t);
        k.L.forEach((v, i) => expect(p.L[i], `${id} ${k.t}`).toBeCloseTo(v, 5));
        k.hip.forEach((v, i) => expect(p.hip[i], `${id} ${k.t}`).toBeCloseTo(v, 5));
      }
  });
  it('どの時刻でも骨の角度が壊れず、足が床に潜らない', () => {
    for (const id of IDS)
      for (let t = 0; t < 1.7; t += 1 / 60) {
        const { at, o } = place(id, t);
        for (const q of o.q) expect(q.length(), `${id} ${t}`).toBeCloseTo(1, 3);
        for (const s of ['L', 'R']) expect(at[`toe${s}`].y, `${id} ${t}`).toBeGreaterThan(SOLE[1] - 0.02);
      }
  });
  it('1コマで関節が飛ばない', () => {
    for (const id of IDS) {
      let was = place(id, 0).o;
      for (let t = 1 / 60; t < 1.7; t += 1 / 60) {
        const { o } = place(id, t);
        o.q.forEach((q, i) => expect(q.angleTo(was.q[i]), `${id} ${t.toFixed(2)} ${BONES[i]}`).toBeLessThan(1));
        was = o;
      }
    }
  });
});

describe('手付けの技', () => {
  const crafted = Object.values(STYLES).flatMap((s) => s.techs.filter((m) => m.craft));
  it('当たりの数が、技の振りの数と合う', () => {
    expect(crafted.length).toBeGreaterThan(0);
    for (const m of crafted) expect(CRAFTS[m.craft!].hits.length, m.name).toBe(m.hits.length);
  });
  it('当たる瞬間、打つ側の拳が相手の体に届いている', () => {
    for (const m of crafted) {
      const c = CRAFTS[m.craft!];
      for (const h of c.hits) {
        const { at } = place(c.keys, h.at),
          far = Math.max(at.handL.z, at.handR.z);
        expect(c.gap - far, `${m.name} ${h.at}`).toBeLessThan(0.3);
        expect(c.gap - far, `${m.name} ${h.at}`).toBeGreaterThan(0);
      }
    }
  });
  it('やられ動作が、次の一撃まで途切れない', () => {
    for (const { hits, end } of Object.values(CRAFTS)) {
      for (let i = 1; i < hits.length; i++) expect(hits[i].at - hits[i - 1].at).toBeLessThan(CRAFT.hold);
      expect(end).toBeGreaterThan(hits[hits.length - 1].at);
    }
  });
});
