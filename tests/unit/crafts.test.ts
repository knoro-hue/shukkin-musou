import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BLADE_KEYS } from '../../src/config/bladekeys';
import { FIST_KEYS } from '../../src/config/fistkeys';
import { GREAT_KEYS } from '../../src/config/greatkeys';
import { GUN_KEYS } from '../../src/config/gunkeys';
import { STAGES, track, type Stage } from '../../src/config/acts';
import { ARTES } from '../../src/config/artes';
import { SPECIALS } from '../../src/config/specials';
import { CRAFT, CRAFTS, type CraftHit } from '../../src/config/crafts';
import { KEYS, poseAt, type Key, type KeyId } from '../../src/config/keys';
import { FLING } from '../../src/config/turns';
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
/** 舞台の技の姿勢。腕の裏返りは、人物の側（rig.ts）で数コマに分ける */
/** 2倍の速さに詰めた技。1コマで動く量も大きい */
const TWICE: string[] = ['fusatsu', 'kaijin', 'yasha'];
const FAST = { ...BLADE_KEYS, ...FIST_KEYS, ...GREAT_KEYS, ...GUN_KEYS };
const IDS = Object.keys(KEYS) as (keyof typeof KEYS)[];

describe('手付けの姿勢', () => {
  it('要所の姿勢を通る。部位ごとの時間のずれは、わずかな差に収まる', () => {
    for (const id of IDS)
      for (const k of KEYS[id] as readonly Key[]) {
        const p = poseAt(id, k.t);
        k.L.forEach((v, i) =>
          expect(Math.abs(p.L[i] - v), `${id} ${k.t}`).toBeLessThan(TWICE.includes(id) ? 0.34 : 0.16),
        );
        k.hip.forEach((v, i) =>
          expect(Math.abs(p.hip[i] - v), `${id} ${k.t}`).toBeLessThan(TWICE.includes(id) ? 0.17 : 0.1),
        );
      }
  });
  it('どの時刻でも骨の角度が壊れず、足が床に潜らない', () => {
    for (const id of IDS)
      for (let t = 0; t < 1.7; t += 1 / 60) {
        const { at, o } = place(id, t);
        for (const q of o.q) expect(q.length(), `${id} ${t}`).toBeCloseTo(1, 3);
        for (const s of ['L', 'R'])
          // 横倒しで回る間は、体ごと宙にいる
          if (!poseAt(id, t).tilt[0]) expect(at[`toe${s}`].y, `${id} ${t}`).toBeGreaterThan(SOLE[1] - 0.02);
      }
  });
  it('1コマで関節が飛ばない', () => {
    for (const id of IDS) {
      let was = place(id, 0).o;
      for (let t = 1 / 60; t < 1.7; t += 1 / 60) {
        const { o } = place(id, t);
        // 双刀は、振り抜きの数コマで腕の向きが大きく返る。胴と脚だけを確かめる
        o.q.forEach(
          (q, i) =>
            (id in FAST && /^(arm|hand|fing|leg|foot|toe)/.test(BONES[i])) ||
            expect(q.angleTo(was.q[i]), `${id} ${t.toFixed(2)} ${BONES[i]}`).toBeLessThan(
              TWICE.includes(id) ? 2.3 : 1.4,
            ),
        );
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
  it('当たる瞬間、打つ部位が相手の体に届いている', () => {
    for (const m of crafted) {
      const c = CRAFTS[m.craft!];
      // 途中の一撃で滑った分だけ、相手は遠くにいる
      let slid = 0;
      for (const h of c.hits as readonly CraftHit[]) {
        const { at } = place(c.keys, h.at),
          left = c.gap + slid - at[h.by].z;
        expect(left, `${m.name} ${h.at}`).toBeLessThan(0.42);
        expect(left, `${m.name} ${h.at}`).toBeGreaterThan(0);
        slid += (h.push ?? 0) / FLING.floor;
      }
    }
  });
  it('走り込みの終わりと、技の始まりで、体の位置が飛ばない', () => {
    for (const c of Object.values(CRAFTS)) expect(KEYS[c.keys][0].hip[2] + c.run).toBeCloseTo(0, 5);
  });
  it('当たる瞬間には、部位のずれがなく、決めた姿勢ちょうどになる', () => {
    for (const c of Object.values(CRAFTS))
      for (const h of c.hits) {
        const k = (KEYS[c.keys] as readonly Key[]).find((q) => q.t === h.at)!,
          p = poseAt(c.keys, h.at);
        k.L.forEach((v, i) => expect(p.L[i]).toBeCloseTo(v, 5));
        k.R.forEach((v, i) => expect(p.R[i]).toBeCloseTo(v, 5));
      }
  });
  it('当たる瞬間、体が前へ乗っている', () => {
    for (const c of Object.values(CRAFTS))
      for (const h of c.hits) {
        const { at } = place(c.keys, h.at),
          back = Math.min(at.footL.z, at.footR.z);
        expect(at.head.z - back, `${h.at}`).toBeGreaterThan(0.5);
        // 頭は、打つ部位より前に出ない
        expect(at[h.by].z - at.head.z, `${h.at}`).toBeGreaterThan(0.1);
      }
  });
  it('やられ動作が、次の一撃まで途切れない', () => {
    for (const { hits, end } of Object.values(CRAFTS)) {
      for (let i = 1; i < hits.length; i++) expect(hits[i].at - hits[i - 1].at).toBeLessThan(CRAFT.hold);
      expect(end).toBeGreaterThan(hits[hits.length - 1].at);
    }
  });
});

describe('舞台の技', () => {
  const every = Object.entries(STAGES) as [string, Stage][],
    rulers = STYLES.rulers.techs;
  it('感想をもらった技と奥義が、全て舞台で動く', () => {
    expect(rulers.map((m) => m.stage ?? m.tail ?? null)).toEqual(['rasen', 'senjin', 'yasha', 'todome', 'fusatsu']);
    expect(SPECIALS.rulers.stage).toBe('soei');
    const of = (id: 'fists' | 'harisen' | 'stapler') => STYLES[id].techs.map((m) => m.stage ?? m.craft ?? null);
    expect(of('fists')).toEqual(['kaijin', 'tettsui', 'shoten', 'zero', 'zetsu']);
    expect(of('harisen')).toEqual(['tsubame', 'yuki', 'kabuto', 'mikazuki', 'koori']);
    expect(STYLES.psy.techs.map((m) => m.stage ?? null)).toEqual([
      'mijin',
      'sabaku',
      'kairitsu',
      'fuyujin',
      'danpen',
      'shoku',
      'hankyo',
    ]);
    expect([ARTES.fists.stage, ARTES.rulers.stage]).toEqual(['mumyo', 'tsukumo']);
    expect([SPECIALS.psy.stage, ARTES.psy.stage]).toEqual(['crimson', 'kokuryu']);
    expect(of('stapler')).toEqual(['sanren', 'senmen', 'soukyu', 'kage', 'setsuna']);
    expect([SPECIALS.fists.stage, SPECIALS.harisen.stage, SPECIALS.stapler.stage, ARTES.harisen.stage]).toEqual([
      'tenro',
      'issen',
      'shokei',
      'kuyo',
    ]);
  });
  it('印・当たり・カット・光は時刻の順に並び、終わりまでに収まる', () => {
    for (const [id, s] of every)
      for (const L of [s.path, s.foe ?? [], s.hits.map((h) => ({ t: h.at })), s.cuts, s.cues.map(([t]) => ({ t }))]) {
        for (let i = 1; i < L.length; i++) expect(L[i].t, `${id} ${i}`).toBeGreaterThanOrEqual(L[i - 1].t);
        expect(L[L.length - 1]?.t ?? 0, id).toBeLessThanOrEqual(s.end);
      }
  });
  it('走り込みを終えた所から始まり、床に潜らない', () => {
    for (const [id, s] of every) {
      if (!s.pin) expect(track(s.path, 0, 'z'), id).toBeCloseTo(-s.gap, 5);
      for (let t = 0; t < s.end; t += 1 / 60) {
        expect(track(s.path, t, 'y'), `${id} ${t}`).toBeGreaterThanOrEqual(0);
        if (s.foe) expect(track(s.foe, t, 'y'), `${id} ${t}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('近くで打つ一撃は、刃の届く距離で当たる', () => {
    for (const [id, s] of every)
      for (const h of s.hits) {
        // 爆発・落下・銃は、離れていても当たる
        if (h.shot || h.lie || (['soei', 'issen', 'kuyo', 'tenro'].includes(id) && h === s.hits.at(-1))) continue;
        const lift = s.foe && h.at >= s.foe[0].t ? s.foe : null,
          d = Math.hypot(
            track(s.path, h.at, 'z') - (lift ? track(lift, h.at, 'z') : 0),
            track(s.path, h.at, 'x') - (lift ? track(lift, h.at, 'x') : 0),
          );
        expect(d, `${id} ${h.at}`).toBeLessThan(1.6);
      }
  });
  it('絶脈・鎖骨砕は、飛び蹴りから馬乗りで15連打。拳と蹴りの一撃は、どれも打つ部位が決まっている', () => {
    expect(STAGES.zetsu.hits.length).toBe(16);
    for (const id of ['tettsui', 'shoten', 'zero', 'zetsu'] as const)
      for (const h of STAGES[id].hits as Stage['hits']) expect(h.by, `${id} ${h.at}`).toBeTruthy();
  });
  it('天翔兜割は、前の倍の高さから、相手の真上へ落ちる', () => {
    const P: Stage['path'] = STAGES.kabuto.path;
    expect(Math.max(...P.map((m) => m.y ?? 0))).toBeGreaterThanOrEqual(5.2);
    expect(Math.abs(track(P, 1.22, 'z'))).toBeLessThan(0.6);
  });
  it('千刃・旋風輪は、相手を20mの高さまで巻き上げる', () => {
    const s: Stage = STAGES.senjin;
    expect(Math.max(...s.foe!.map((m) => m.y ?? 0))).toBeGreaterThanOrEqual(20);
  });
  it('終焉掌は、主人公が動かずに幻影が2.5秒殴り続け、それから空へ跳んで投げ落とす', () => {
    const S: Stage = STAGES.mumyo,
      blows = S.hits.slice(0, -1);
    expect(blows.every((h) => h.shot && !h.by)).toBe(true);
    expect(track(S.path, blows.at(-1)!.at, 'z')).toBe(S.path[0].z);
    expect(blows.length).toBeGreaterThan(30);
    expect(blows.at(-1)!.at - blows[0].at).toBeCloseTo(2.82, 1);
    expect(Math.max(...S.path.map((m) => m.y ?? 0))).toBeGreaterThan(6);
  });
  it('その場で撃つ技は、立ち位置を動かさない。扇面・掃射は宙に浮かない', () => {
    for (const id of ['setsuna'] as const)
      for (const m of (STAGES[id] as Stage).path) expect(m.z ?? STAGES[id].path[0].z, id).toBe(STAGES[id].path[0].z);
    for (const m of STAGES.senmen.path as Stage['path']) expect(m.y ?? 0).toBe(0);
  });
  it('十殺陣は10回斬り、そのたびに相手の反対側へ抜ける', () => {
    const { hits, path } = STAGES.fusatsu,
      at = (t: number) => [track(path, t, 'x'), track(path, t, 'z')];
    expect(hits.length).toBe(10);
    for (const h of hits) {
      const [p, q] = [at(h.at - 0.065), at(h.at + 0.065)];
      expect(p[0] * q[0] + p[1] * q[1], `${h.at}`).toBeLessThan(0);
    }
  });
});
describe('十殺陣の締め', () => {
  it('左右から振り下ろして交差する間、手首も腕も裏返らない', () => {
    const hands = (t: number) => {
      const o = solve('fusatsu', t, rest, LEG, SOLE, sample()),
        q: Record<string, THREE.Quaternion> = {};
      BONES.forEach((b, i) => (q[b] = PARENT[b] ? q[PARENT[b]!].clone().multiply(o.q[i]) : o.q[i].clone()));
      return ['handL', 'handR', 'armL2', 'armR2'].map((b) => q[b]);
    };
    let was = hands(1.73);
    for (let t = 1.74; t < 2.35; t += 1 / 120) {
      const now = hands(t);
      now.forEach((q, i) => expect((q.angleTo(was[i]) * 180) / Math.PI, `${t.toFixed(2)} ${i}`).toBeLessThan(50));
      was = now;
    }
  });
});
