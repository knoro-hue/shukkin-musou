import * as THREE from 'three';
import { STYLES } from '../../src/config/moves';
import { bladeOf, phaseOf, timeOf, type SwingRef } from '../../src/config/swings';
import { GRIP, RECOIL, STANCES, victoryAt } from '../../src/config/stance';
import { HILT, weaponGeometry } from '../../src/render/arsenal';
import { palmOf } from '../../src/render/grip';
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
      for (const m of [s.attack, ...s.techs]) for (const h of m.hits) seen.add(`${h}|${s.quick}`);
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

describe('構えと技の段階', () => {
  it('武器の構えは、素手の構えを流用しない', () => {
    for (const [id, s] of Object.entries(STANCES)) {
      expect(MOVES, id).toContain(s.idle);
      if (id !== 'fists' && id !== 'legs') expect(s.idle, id).not.toBe('idle');
      expect(!!s.gripOffset, id).toBe(!['fists', 'legs', 'psy'].includes(id));
    }
  });
  it('刃物の技は、続けて同じ向きに斬らない', () => {
    for (const id of ['rulers', 'harisen', 'hammer'] as const)
      for (const m of STYLES[id].techs) {
        const cuts = m.hits.map((h) => bladeOf(h)).map((b) => (b.flip ? -b.s.tilt : b.s.tilt));
        for (let i = 1; i < cuts.length; i++)
          expect(Math.abs(cuts[i] - cuts[i - 1]), `${id} ${m.name} ${i + 1}撃目`).toBeGreaterThan(0.1);
      }
  });
  it('どの技も、溜め → 振り抜き → 当たり → 余韻 → 構え直しの順に進み、溜めは振り抜きより長い', () => {
    const order = ['ANTICIPATION', 'STRIKE', 'IMPACT', 'FOLLOW_THROUGH', 'RECOVERY'];
    for (const [id, s] of Object.entries(STYLES))
      for (const m of [s.attack, ...s.techs.filter((q) => q.hits.length)]) {
        const q = timeOf(bladeOf(m.hits[0]), s.quick),
          seen: string[] = [];
        for (let t = -q.lead; t < q.tail; t += 1 / 120) {
          const f = phaseOf(t, q.whip, q.tail);
          if (seen.at(-1) !== f) seen.push(f);
        }
        expect(seen, `${id} ${m.name}`).toEqual(order);
        expect(q.lead - q.whip, `${id} ${m.name}`).toBeGreaterThan(q.whip);
      }
  });
  it('勝った後は、しまう → 決めの姿勢 → 戦績 と進み、しまう物がなければ飛ばす', () => {
    const run = (armed: boolean) => {
      const seen: string[] = [];
      for (let t = 0; t < 6; t += 0.05) if (seen.at(-1) !== victoryAt(t, armed)[0]) seen.push(victoryAt(t, armed)[0]);
      return seen;
    };
    expect(run(true)).toEqual(['WAIT', 'VICTORY_SHEATHE', 'VICTORY_POSE', 'RESULT_UI']);
    expect(run(false)).toEqual(['WAIT', 'VICTORY_POSE', 'RESULT_UI']);
  });
  it('のけぞりは、決めた角度より後ろへ反らない', () => {
    const s = sample(),
      e = new THREE.Euler();
    for (const n of MOVES.filter((q) => q.startsWith('hurt')))
      for (let t = 0; t < 0.8; t += 1 / 30) {
        motion(n, t, s);
        for (const [b, most] of Object.entries(RECOIL))
          expect(e.setFromQuaternion(s.q[I(b)], 'XYZ').x, `${n} ${b}`).toBeGreaterThan(-most - 1e-3);
      }
  });
});

describe('握り', () => {
  const w = GRIP.hand,
    thumb = GRIP.thumb.out;
  it('柄の長さは、手1つにつき手のひらの幅の1.2〜1.5倍', () => {
    for (const [id, { span, hands }] of Object.entries(HILT)) {
      const k = (span[1] - span[0]) / w / hands;
      expect(k, id).toBeGreaterThanOrEqual(GRIP.length[0]);
      expect(k, id).toBeLessThanOrEqual(GRIP.length[1]);
    }
  });
  it('指と親指が通る範囲に、鍔・柄頭・飾りの輪が入らない', () => {
    // 武器の側の、握りの芯からの半径。どの種類・ランクでも確かめる
    const holds = { rulers: [0], harisen: [0, -w * GRIP.pair], umbrella: [0], hammer: [0] } as const;
    for (const [id, at] of Object.entries(holds))
      for (let kind = 0; kind < 4; kind++)
        for (let tier = 0; tier < 6; tier++) {
          const P = weaponGeometry(id as 'rulers', kind, tier).attributes.position;
          for (const y of at) {
            // 親指は、いちばん鍔に近い手の外へ出る
            const lo = y - w * (0.5 + GRIP.gap * 0.6),
              hi = y + w * (0.5 + (y ? 0 : thumb));
            let most = 0;
            for (let i = 0; i < P.count; i++)
              if (P.getY(i) > lo && P.getY(i) < hi) most = Math.max(most, Math.hypot(P.getX(i), P.getZ(i)));
            expect(most, `${id} 種類${kind} 段階${tier}`).toBeLessThan(w * GRIP.girth * 1.35);
          }
        }
  });
  it('手の幅を頂点から測り、柄の芯を指の腹に乗せる', () => {
    // 幅 0.08、厚み 0.02 の板を指に見立てる
    const pos: number[] = [];
    for (let y = -0.07; y > -0.12; y -= 0.005)
      for (const z of [-0.04, 0, 0.04]) for (const x of [-0.01, 0.01]) pos.push(x, y, z);
    const g = new THREE.BufferGeometry(),
      n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(7), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n).fill([1, 0, 0, 0]).flat(), 4));
    const p = palmOf(g, { f1: 7 }, new THREE.Vector3(), new THREE.Vector3(0, -0.07, 0), new THREE.Vector3(0, -0.04, 0));
    expect(p.w).toBeCloseTo(0.08, 4);
    expect(p.r).toBeCloseTo(0.08 * GRIP.girth, 4);
    // 芯から指の面までが、ちょうど柄の半径
    expect(p.at.x - 0.01).toBeCloseTo(p.r, 4);
    expect(p.at.z).toBeCloseTo(0, 4);
  });
});
