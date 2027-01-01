import * as THREE from 'three';

/**
 * 髪の編み直し。素材の髪は、1本が数cm幅の太い帯で、先が箱の形に切れている。40本ほどしかなく、かつらに見える。
 * 帯の通り道・幅・向きだけを読み取り、同じ流れに沿う細い束へ分ける。先は細くとがらせ、長さと厚みを少しずつ散らす
 */
const CUT = {
  /** 細い束の幅（m） */ wide: 0.0075,
  /** 1本の帯から作る束の数の上限 */ most: 6,
  /** 長さ方向の刻み（m）と、その数の範囲 */ step: 0.021,
  rows: [6, 13] as const,
  /** となりの束と重ねる割合 */ lap: 1.75,
  /** 短くする割合の最大。前髪は目にかからない程度に散らす */ short: 0.13,
};
const A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  smooth = THREE.MathUtils.smoothstep,
  lerp = THREE.MathUtils.lerp;
/** 帯を輪切りにした1段 */
interface Ring {
  /** 真ん中 */ c: THREE.Vector3;
  /** 幅の向きと、その半分の長さ */ a: THREE.Vector3;
  half: number;
  /** 貼り絵の縦の位置 */ v: number;
  /** 骨の付き方を写す、元の頂点 */ i: number;
}
/** 帯を、根元から毛先への輪切りに直す。形が帯でなければ null */
function slices(g: THREE.BufferGeometry, mid: THREE.Vector3): { rings: Ring[]; u: [number, number] } | null {
  const pos = g.getAttribute('position'),
    uv = g.getAttribute('uv'),
    sets = new Map<number, number[]>();
  let lo = 9,
    hi = -9;
  for (const i of new Set(g.index!.array)) {
    const k = Math.round(uv.getY(i) * 2000);
    (sets.get(k) ?? sets.set(k, []).get(k)!).push(i);
    lo = Math.min(lo, uv.getX(i));
    hi = Math.max(hi, uv.getX(i));
  }
  const keys = [...sets.keys()].sort((p, q) => p - q);
  if (keys.length < 10 || keys.some((k) => sets.get(k)!.length > 16)) return null;
  const rings = keys.map((k): Ring => {
    const L = sets.get(k)!,
      c = new THREE.Vector3(),
      a = new THREE.Vector3();
    for (const i of L) c.add(A.fromBufferAttribute(pos, i));
    c.divideScalar(L.length);
    // いちばん離れた2点を、幅の向きとみなす
    let far = 0;
    for (const i of L)
      for (const j of L) {
        A.fromBufferAttribute(pos, i).sub(B.fromBufferAttribute(pos, j));
        if (A.length() > far) {
          far = A.length();
          a.copy(A);
        }
      }
    return { c, a: far > 1e-5 ? a.normalize() : a.set(0, 0, 0), half: far / 2, v: k / 2000, i: L[0] };
  });
  // 幅の向きが、段ごとに裏返らないようにそろえる
  for (let k = 1; k < rings.length; k++) {
    if (!rings[k].a.lengthSq()) rings[k].a.copy(rings[k - 1].a);
    if (rings[k].a.dot(rings[k - 1].a) < 0) rings[k].a.negate();
  }
  for (let k = rings.length - 2; k >= 0; k--) if (!rings[k].a.lengthSq()) rings[k].a.copy(rings[k + 1].a);
  // 頭の上にある側が根元
  const [p, q] = [rings[0].c, rings[rings.length - 1].c];
  if (p.y < q.y || (Math.abs(p.y - q.y) < 0.01 && p.distanceTo(mid) > q.distanceTo(mid))) rings.reverse();
  return { rings, u: [lo, hi] };
}
/** 1枚の帯を、細い束の集まりに替える。front は顔の向く側（+1 か -1）。替えられない形なら false */
export function recut(
  m: THREE.SkinnedMesh,
  mid: THREE.Vector3,
  seed: number,
  /** 目の位置（形を作ったときの座標）と、切り方 */ trim?: { eye: THREE.Vector3; back: number; eyes: number },
): boolean {
  const g = m.geometry,
    made = g.index && slices(g, mid);
  if (!made) return false;
  const { rings, u } = made,
    sk = g.getAttribute('skinIndex'),
    wt = g.getAttribute('skinWeight'),
    at: number[] = [0],
    ahead = trim ? Math.sign(trim.eye.z - mid.z) : 0;
  // 後ろへトゲのように突き出した束は、頭の丸みに寄せる
  if (trim)
    for (const q of rings) {
      const d = (mid.z - q.c.z) * ahead;
      if (d > trim.back) q.c.z = mid.z - ahead * (trim.back + (d - trim.back) * 0.22);
    }
  const last = rings[rings.length - 1].c,
    // 目の前に下りる束だけ、少し短くする
    fringe =
      trim && (last.z - mid.z) * ahead > 0.05 && Math.abs(last.x - mid.x) < 0.06 && last.y < trim.eye.y + 0.012
        ? trim.eyes
        : 1;
  for (let k = 1; k < rings.length; k++) at.push(at[k - 1] + rings[k].c.distanceTo(rings[k - 1].c));
  const long = at[at.length - 1],
    wide = Math.max(...rings.map((r) => r.half)) * 2;
  if (long < 0.05) return false;
  let n = 0;
  const dice = () => {
      const x = Math.sin(seed * 127.1 + ++n * 311.7) * 43758.5453;
      return x - Math.floor(x);
    },
    blunt = rings[rings.length - 1].half > 0.002,
    // 長い髪ほど太めに束ねる。細すぎる先は、遠目に点線のように途切れて見える
    bulk = CUT.wide * lerp(1.1, 1.9, smooth(long, 0.24, 0.42)),
    count = Math.max(wide < bulk * 1.3 ? 1 : 2, Math.min(CUT.most, Math.round(wide / bulk))),
    rows = Math.max(CUT.rows[0], Math.min(CUT.rows[1], Math.round(long / CUT.step))),
    // 帯の上の、根元から t（0〜1）の所
    look = (t: number) => {
      const d = t * long;
      let k = 1;
      while (k < at.length - 1 && at[k] < d) k++;
      const [p, q] = [rings[k - 1], rings[k]],
        f = THREE.MathUtils.clamp((d - at[k - 1]) / Math.max(1e-6, at[k] - at[k - 1]), 0, 1);
      return {
        c: p.c.clone().lerp(q.c, f),
        a: p.a.clone().lerp(q.a, f).normalize(),
        half: lerp(p.half, q.half, f),
        v: lerp(p.v, q.v, f),
        i: (f < 0.5 ? p : q).i,
        to: q.c.clone().sub(p.c).normalize(),
      };
    },
    outward = (p: THREE.Vector3, to: THREE.Vector3, a: THREE.Vector3) => {
      const d = p.clone().sub(mid);
      d.addScaledVector(to, -d.dot(to));
      return d.addScaledVector(a, -d.dot(a)).normalize();
    },
    P: number[] = [],
    N: number[] = [],
    U: number[] = [],
    S: number[] = [],
    W: number[] = [],
    I: number[] = [],
    // 裏に1列、半分ずらした短めの束を足す。すき間から地肌や額が見えすぎない
    lanes = [
      ...Array.from({ length: count }, (_, j) => ({ o: (j + 0.5) / count, deep: 0 })),
      ...(blunt && count > 2 ? Array.from({ length: count - 1 }, (_, j) => ({ o: (j + 1) / count, deep: 1 })) : []),
    ];
  for (const { o, deep } of lanes) {
    const r1 = dice(),
      r2 = dice(),
      r3 = dice(),
      side = (o - 0.5) * 2,
      end = fringe * (1 - (blunt ? CUT.short * (deep ? 0.35 + 0.65 * r1 : r1 ** 1.5) : 0.1 * r1)),
      base = P.length / 3,
      taper = blunt ? lerp(0.6, 0.78, r2) : 0.55;
    for (let j = 0; j <= rows; j++) {
      const s = j / rows,
        q = look(s * end),
        // 先は、自分の幅だけで細くしていく
        slim = Math.sqrt(Math.max(0, 1 - smooth(s, taper, 1.01) ** 1.8)),
        full = Math.max(q.half, wide * 0.11),
        w = ((full * CUT.lap) / count) * slim * lerp(0.9, 1.15, r3),
        // 外へ向く側。頭の丸みの外
        out = outward(q.c, q.to, q.a),
        drift = (r2 - 0.5) * 0.006 * smooth(s, 0.5, 1),
        lift = (deep ? -0.0022 : (r3 - 0.35) * 0.0026) * smooth(s, 0.04, 0.3) + (r1 - 0.5) * 0.004 * smooth(s, 0.6, 1),
        c = q.c
          .clone()
          .addScaledVector(q.a, side * Math.max(0, full - w * 0.6) * (1 - 0.1 * smooth(s, 0.7, 1)) + drift)
          .addScaledVector(out, lift),
        thick = Math.min(0.0028, w * 0.55) + 0.0002,
        head = B.copy(c).sub(mid).normalize().clone();
      for (const [x, z] of [
        [-1, 0],
        [0, 1],
        [1, 0],
      ] as const) {
        C.copy(c)
          .addScaledVector(q.a, x * w)
          .addScaledVector(out, z * thick);
        P.push(C.x, C.y, C.z);
        // 束ごとの丸みと、頭全体の丸みを混ぜる。面の粗さを光に出さない
        C.copy(out)
          .multiplyScalar(z || 0.35)
          .addScaledVector(q.a, x * 0.8);
        if (z >= 0) C.addScaledVector(head, 1.1);
        C.normalize();
        N.push(C.x, C.y, C.z);
        U.push(lerp(u[0], u[1], THREE.MathUtils.clamp(o + (x * 0.5) / count, 0.01, 0.99)), q.v);
        for (let k = 0; k < 4; k++) {
          S.push(sk.getComponent(q.i, k));
          W.push(wt.getComponent(q.i, k));
        }
      }
      if (!j) continue;
      const [p0, q0] = [base + (j - 1) * 3, base + j * 3];
      // 外から見える2面だけを張る。裏は両面塗りで足りる
      for (let k = 0; k < 2; k++) {
        const e = k + 1;
        I.push(p0 + k, q0 + k, p0 + e, p0 + e, q0 + k, q0 + e);
      }
    }
  }
  // 面の表が外を向く順か、最初の1枚で確かめる
  const tri = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(P, I[k] * 3)),
    face = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0]));
  if (face.dot(C.fromArray(N, I[2] * 3)) < 0) for (let k = 0; k < I.length; k += 3) [I[k], I[k + 1]] = [I[k + 1], I[k]];
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  q.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4));
  q.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
  q.setIndex(I);
  for (const r of g.groups) q.addGroup(0, I.length, r.materialIndex);
  m.geometry = q;
  return true;
}
