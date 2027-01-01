import * as THREE from 'three';
import type { HairDef } from '../config/hairs';

/**
 * 散髪。毛束は、貼り絵の上で縦に長い帯になっている。帯を根元から毛先への輪切りとして読み、
 * 通り道に沿って毛先を引き上げる。根元の形と、細くとがった毛先は、元のまま残る
 */
const CUT = {
  /** これより上で終わる束は切らない（m） */ slack: 0.008,
  /** 束ごとの長さの散らし（m） */ jag: 0.022,
  /** これより上は動かさない高さと、切り口まで残す最小の長さ（m） */ hold: 1.37,
  least: 0.05,
  /** 毛先を細くし始める所。0＝根元、1＝毛先 */ taper: 0.66,
  /** 内へ巻き始める高さと、巻く中心の奥行き（m） */ curl: 1.35,
  axis: 0.02,
  /** 頭と首に埋まらない太さ（m）と、頭から首へ細くなる高さ */ head: 0.118,
  neck: 0.078,
  nape: [1.27, 1.34] as const,
};
const V = new THREE.Vector3();
/** 帯の1段 */
interface Row {
  ids: number[];
  c: THREE.Vector3;
  /** 根元からの道のり */ at: number;
}
/** 面がつながっている頂点の組 */
function islands(index: ArrayLike<number>, n: number): number[][] {
  const up = Int32Array.from({ length: n }, (_, i) => i),
    top = (i: number) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  for (let i = 0; i < index.length; i += 3) {
    up[top(index[i + 1])] = top(index[i]);
    up[top(index[i + 2])] = top(index[i]);
  }
  const sets = new Map<number, number[]>();
  for (const i of new Set(Array.from(index))) {
    const k = top(i);
    (sets.get(k) ?? sets.set(k, []).get(k)!).push(i);
  }
  return [...sets.values()];
}
/** 帯を、根元から毛先への段に分ける */
function rowsOf(ids: number[], pos: THREE.BufferAttribute, uv: THREE.BufferAttribute): Row[] {
  const sets = new Map<number, number[]>();
  for (const i of ids) {
    const k = Math.round(uv.getY(i) * 400);
    (sets.get(k) ?? sets.set(k, []).get(k)!).push(i);
  }
  const rows = [...sets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, L]): Row => {
      const c = new THREE.Vector3();
      for (const i of L) c.add(V.fromBufferAttribute(pos, i));
      return { ids: L, c: c.divideScalar(L.length), at: 0 };
    });
  // 高いほうを根元にする
  if (rows[0].c.y < rows[rows.length - 1].c.y) rows.reverse();
  rows.forEach((r, k) => k && (r.at = rows[k - 1].at + r.c.distanceTo(rows[k - 1].c)));
  return rows;
}
/** 頂点を、いちばん強く動かしている骨 */
const strongest = (sk: THREE.BufferAttribute, wt: THREE.BufferAttribute, i: number) => {
  let best = 0;
  for (let k = 1; k < 4; k++) if (wt.getComponent(i, k) > wt.getComponent(i, best)) best = k;
  return sk.getComponent(i, best);
};
export function haircut(m: THREE.SkinnedMesh, tips: NonNullable<HairDef['tips']>) {
  /** 短くして、なくなった頂点 */ const gone = new Set<number>();
  const g = m.geometry,
    pos = g.getAttribute('position') as THREE.BufferAttribute,
    uv = g.getAttribute('uv') as THREE.BufferAttribute,
    sk = g.getAttribute('skinIndex') as THREE.BufferAttribute,
    wt = g.getAttribute('skinWeight') as THREE.BufferAttribute,
    to = pos.clone(),
    sk2 = sk.clone(),
    wt2 = wt.clone();
  for (const ids of islands(g.index!.array, pos.count)) {
    const rows = rowsOf(ids, pos, uv);
    if (rows.length < 4) continue;
    const end = rows[rows.length - 1],
      all = end.at,
      // 左右と表裏で同じ長さになるよう、毛先の場所から散らしを決める
      seed = Math.abs(Math.sin(Math.round(Math.abs(end.c.x) * 60) * 12.99 + Math.round(end.c.z * 60) * 78.2)) % 1,
      // 1本の毛束が途中で分かれていることがあるので、どの骨に付いているかで見分ける
      bone = m.skeleton.bones[strongest(sk, wt, end.ids[0])].name,
      kind = /Side/.test(bone) ? 'side' : /Back_[34]/.test(bone) ? 'nape' : 'back',
      goal = tips[kind] + (seed - 0.5) * CUT.jag;
    if (end.c.y > goal - CUT.slack) continue;
    if (rows[0].c.y < goal + 0.012) {
      for (const i of ids) gone.add(i);
      continue;
    }
    /** 道のり s での、帯の真ん中と、いちばん近い段 */
    const along = (s: number, out: THREE.Vector3) => {
      let k = 1;
      while (k < rows.length - 1 && rows[k].at < s) k++;
      const a = rows[k - 1],
        b = rows[k],
        f = THREE.MathUtils.clamp((s - a.at) / Math.max(1e-6, b.at - a.at), 0, 1);
      out.lerpVectors(a.c, b.c, f);
      return f < 0.5 ? a : b;
    };
    /** 高さ y まで下りる道のり */
    const reach = (y: number) => {
      for (let k = 1; k < rows.length; k++)
        if (rows[k].c.y <= y) {
          const a = rows[k - 1],
            b = rows[k];
          return a.at + THREE.MathUtils.clamp((a.c.y - y) / Math.max(1e-6, a.c.y - b.c.y), 0, 1) * (b.at - a.at);
        }
      return all;
    };
    // 頭に沿う所は動かさない。となりの束とずれて、地肌がのぞくため
    const held = reach(Math.max(CUT.hold, goal + CUT.least)),
      most = Math.max(reach(goal) - held, 0.02),
      rest = all - held;
    const c = new THREE.Vector3();
    for (const r of rows) {
      if (r.at <= held) continue;
      const x = (r.at - held) / rest,
        // 動かす所の始まりは元の速さで進み、先へ行くほど詰まる
        s = held + most * (1 - (1 - x) ** Math.max(1, rest / most)),
        near = along(s, c),
        thin = 1 - THREE.MathUtils.smoothstep((s - held) / most, CUT.taper, 1) * 0.85;
      for (const i of r.ids) {
        V.fromBufferAttribute(pos, i).sub(r.c).multiplyScalar(thin).add(c);
        // 毛先を、首のほうへ巻く
        const z = V.z - CUT.axis,
          wide = Math.hypot(V.x, z),
          k = tips.curl * THREE.MathUtils.smoothstep(CUT.curl - V.y, 0, CUT.curl - goal);
        const least = THREE.MathUtils.lerp(CUT.neck, CUT.head, THREE.MathUtils.smoothstep(V.y, ...CUT.nape));
        if (wide > least) {
          const q = Math.max(least, wide * (1 - k)) / wide;
          V.set(V.x * q, V.y, CUT.axis + z * q);
        }
        to.setXYZ(i, V.x, V.y, V.z);
        // 揺れの骨も、移った先のものに付け替える
        let best = near.ids[0];
        for (const q of near.ids)
          if (Math.abs(uv.getX(q) - uv.getX(i)) < Math.abs(uv.getX(best) - uv.getX(i))) best = q;
        for (let k = 0; k < 4; k++) {
          sk2.setComponent(i, k, sk.getComponent(best, k));
          wt2.setComponent(i, k, wt.getComponent(best, k));
        }
      }
    }
  }
  if (gone.size) {
    const left: number[] = [],
      old = g.index!.array;
    for (let i = 0; i < old.length; i += 3) if (!gone.has(old[i])) left.push(old[i], old[i + 1], old[i + 2]);
    g.setIndex(left);
  }
  g.setAttribute('position', to);
  g.setAttribute('skinIndex', sk2);
  g.setAttribute('skinWeight', wt2);
}
