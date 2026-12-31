import * as THREE from 'three';
import { garment, readCode, topOf, type Garment, type Print, type SkirtCut } from '../config/wear';
import type { Raw } from './hair';
import { BONES } from './motion';
import type { Props } from './figure';
import { makeCanvas } from './textures';

/**
 * 部位ごとの着せ替え。上着とパンツを別々の一式から取り出して1つの形にまとめ、布の色と柄を塗り替える。
 * 名前は「型紙-一式+部位の服+…」（config/wear.ts の lookCode）
 */
type V3 = [number, number, number];
type G = CanvasRenderingContext2D;
/** 貼り絵の中の場所 [左, 上, 幅, 高さ]（0〜1）。tools/people/bake.py の RECT と同じ */
const TOPS = [0, 0, 0.4375, 0.4375],
  SLEEVE = [0, 0.3275, 0.4375, 0.11],
  BOTTOM = [0.4375, 0.3125, 0.3125, 0.25],
  TIE = [0.4375, 0.5625, 0.15625, 0.125],
  INNER = [0, 0.875, 0.4688, 0.125],
  INNER2 = [0.4688, 0.875, 0.4688, 0.125],
  /** スカートの下のタイツを塗る、空いている所 */ TIGHTS = [0.62, 0.58, 0.1, 0.09];
const within = (r: number[], u: number, v: number) => u >= r[0] && u < r[0] + r[2] && v >= r[1] && v < r[1] + r[3];
/** 上着なしで、シャツのそでが見える一式 */
const BARE = ['vest'];

/** ネクタイを締めない上着 */
const PLAIN = ['高級', 'カジュアル', '革', 'アウトドア', 'ミリタリー', 'スポーツ', 'ニット'];

export const isLook = (name: string) => name.includes('+');
/** 起毛の部屋着か */
export const isHome = (name: string) => {
  if (!isLook(name)) return false;
  const { top } = readCode(name.slice(2)).on;
  return !!top && !!garment(top).home;
};
const parts = (name: string) => ({ cut: name[0], code: name.slice(2), ...readCode(name.slice(2)) });
/** 形と揺れ方の元になる名前（上着の一式） */
export const baseOf = (name: string) => (isLook(name) ? `${name[0]}-${topOf(name.slice(2))}` : name);
/** 裾を詰めた上着か。揺れる裾が無い */
export const isShort = (name: string) => {
  const t = isLook(name) && parts(name).on.top;
  return !!t && garment(t).short !== undefined;
};
/** 要る素材の名前 */
export function needs(name: string): string[] {
  if (!isLook(name)) return [name];
  const { cut, outfit, on } = parts(name),
    b = on.bottom && garment(on.bottom);
  return [...new Set([baseOf(name), `${cut}-${b ? (b.from ?? 'suit') : outfit}`, ...(on.neck ? [`${cut}-suit`] : [])])];
}
export interface Sewn {
  raw: Raw;
  canvas: HTMLCanvasElement;
  /** スカートの裾の高さ。パンツなら 0 */ hem: number;
}
interface Cloth {
  raw: Raw;
  bones: Record<string, V3>;
  image: CanvasImageSource & { width: number };
}

const WIDE: Record<Exclude<keyof Raw, 'index' | 'far'>, number> = {
  pos: 3,
  nor: 3,
  uv: 2,
  sk: 4,
  wt: 4,
  out: 3,
  blink: 3,
  talk: 3,
};
const KEYS = Object.keys(WIDE) as (keyof typeof WIDE)[];
/** a で 0、b で 1。a のほうが大きくてもよい */
const smooth = (a: number, b: number, v: number) => {
  const k = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

/** 写している頂点。sk と wt は、付いて動く骨と重み */
interface Point {
  p: V3;
  n: V3;
  uv: [number, number];
  sk: number[];
  wt: number[];
}
/** 布を集めて1つの形にする */
class Sewing {
  private at = Object.fromEntries(KEYS.map((k) => [k, []])) as unknown as Record<keyof typeof WIDE, number[]>;
  private index: number[] = [];
  private far: number[] = [];
  /** take が真になる面だけを写す。shape で、写した頂点を動かす */
  take(r: Raw, take: (u: number, v: number) => boolean, shape?: (o: Point) => void) {
    const map = new Map<number, number>(),
      { at } = this,
      put = (i: number) => {
        let j = map.get(i);
        if (j !== undefined) return j;
        j = at.pos.length / 3;
        map.set(i, j);
        const o = {
          p: [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]] as V3,
          n: [r.nor[i * 3], r.nor[i * 3 + 1], r.nor[i * 3 + 2]] as V3,
          uv: [r.uv[i * 2], r.uv[i * 2 + 1]] as [number, number],
          sk: [...r.sk.subarray(i * 4, i * 4 + 4)],
          wt: [...r.wt.subarray(i * 4, i * 4 + 4)],
        };
        shape?.(o);
        at.pos.push(...o.p);
        at.nor.push(...o.n);
        at.uv.push(...o.uv);
        at.sk.push(...o.sk);
        at.wt.push(...o.wt);
        for (const k of ['out', 'blink', 'talk'] as const)
          for (let q = 0; q < WIDE[k]; q++) at[k].push(r[k][i * WIDE[k] + q]);
        return j;
      };
    for (const k of ['index', 'far'] as const) {
      const L = r[k];
      for (let i = 0; i < L.length; i += 3) {
        const u = (r.uv[L[i] * 2] + r.uv[L[i + 1] * 2] + r.uv[L[i + 2] * 2]) / 3,
          v = (r.uv[L[i] * 2 + 1] + r.uv[L[i + 1] * 2 + 1] + r.uv[L[i + 2] * 2 + 1]) / 3;
        if (take(u, v)) this[k].push(put(L[i]), put(L[i + 1]), put(L[i + 2]));
      }
    }
  }
  /** スカート。腰の形から、裾へ広がる筒を作る。裏も張る。over は上着の裾の高さで、そこまでは広げずに中へ収める */
  skirt(cloth: Cloth, s: SkirtCut, over: number) {
    const { raw: r, bones: b } = cloth,
      hip = b.legR1[1],
      knee = b.legR2[1],
      top = b.spine[1] + 0.02,
      hem = Math.max(b.footR[1] + 0.06, hip + 0.02 - s.long),
      from = Math.min(hip + 0.02, over + 0.012),
      A = 72,
      R = 18,
      zc = b.hips[2],
      // 向きごとの、腰から腿までの外側の半径
      ring = (y0: number, y1: number) => {
        const m = new Array<number>(A).fill(0);
        for (let i = 0; i < r.pos.length / 3; i++) {
          const y = r.pos[i * 3 + 1];
          if (y < y0 || y > y1 || !within(BOTTOM, r.uv[i * 2], r.uv[i * 2 + 1])) continue;
          const x = r.pos[i * 3],
            z = r.pos[i * 3 + 2] - zc;
          for (let a = 0; a < A; a++) {
            const t = (a / A) * Math.PI * 2;
            m[a] = Math.max(m[a], x * Math.sin(t) + z * Math.cos(t));
          }
        }
        return m;
      },
      rows: number[][] = [];
    let hang: number[] | null = null;
    for (let j = 0; j <= R; j++) {
      const y = top + (hem - top) * (j / R),
        own = y > hip - 0.12 ? ring(y - 0.02, y + 0.02) : null;
      // 腰で最も張った所から下は、まっすぐ落とす
      hang = own ? own.map((v, a) => (y < top - 0.05 && hang ? Math.max(v, hang[a]) : v)) : hang;
      rows.push(hang!.slice());
    }
    const { at } = this,
      side = (inside: boolean) => {
        const base = at.pos.length / 3;
        for (let j = 0; j <= R; j++) {
          const t = j / R,
            y = top + (hem - top) * t,
            down = Math.max(0, (from - y) / Math.max(0.05, from - hem)),
            step = s.tier ? ((t * s.tier) % 1) * 0.022 * (t > 0.12 ? 1 : 0) : 0;
          for (let a = 0; a <= A; a++) {
            const th = (a / A) * Math.PI * 2,
              ps = Math.sin(th),
              pc = Math.cos(th),
              fold = s.pleat ? s.pleat[1] * Math.min(1, down * 1.6) * Math.cos(th * s.pleat[0]) : 0,
              rad =
                rows[j][a % A] +
                0.006 -
                0.013 * smooth(from - 0.02, from + 0.03, y) +
                s.flare * down ** 1.2 +
                step +
                fold -
                (inside ? 0.004 : 0),
              k = inside ? -1 : 1;
            at.pos.push(ps * rad, y, zc + pc * rad);
            const lean = -s.flare / (hip - hem) - 0.05,
              side1 = s.pleat
                ? (s.pleat[1] * s.pleat[0] * Math.sin(th * s.pleat[0]) * Math.min(1, down * 1.6)) / rad
                : 0,
              n = new THREE.Vector3(ps + pc * side1, -lean * 0.6, pc - ps * side1).normalize().multiplyScalar(k);
            at.nor.push(n.x, n.y, n.z);
            // 裏は、暗い色を塗った所を指す
            at.uv.push(
              inside ? BOTTOM[0] + 0.006 : BOTTOM[0] + 0.012 + (BOTTOM[2] - 0.024) * (a / A),
              inside ? BOTTOM[1] + BOTTOM[3] - 0.006 : 0.332 + 0.216 * t,
            );
            // 上は腰に、下は左右の脚に付いて動く。前後に踏み出した脚に、布が付いていく
            const leg = 0.86 * smooth(hip + 0.05, hip - 0.13, y),
              l = THREE.MathUtils.clamp(0.5 + (ps * rad) / 0.17, 0, 1),
              shin = s.long > 0.5 ? 0.55 * smooth(knee + 0.04, knee - 0.16, y) : 0,
              id = (q: string) => BONES.indexOf(q);
            if (shin > 0.02) {
              at.sk.push(id('legL1'), id('legR1'), id('legL2'), id('legR2'));
              const u = 1 - shin;
              at.wt.push(l * u, (1 - l) * u, l * shin, (1 - l) * shin);
            } else {
              at.sk.push(id('hips'), id('legL1'), id('legR1'), 0);
              at.wt.push(1 - leg, leg * l, leg * (1 - l), 0);
            }
            at.out.push(inside ? 0 : n.x, inside ? 0 : n.y, inside ? 0 : n.z);
            at.blink.push(0, 0, 0);
            at.talk.push(0, 0, 0);
          }
        }
        for (let j = 0; j < R; j++)
          for (let a = 0; a < A; a++) {
            const p = base + j * (A + 1) + a,
              q = p + A + 1,
              f = inside ? [p, p + 1, q, p + 1, q + 1, q] : [p, q, p + 1, p + 1, q, q + 1];
            this.index.push(...f);
            this.far.push(...f);
          }
      };
    side(false);
    side(true);
    return hem;
  }
  done(): Raw {
    const { at } = this;
    return {
      pos: Float32Array.from(at.pos),
      nor: Float32Array.from(at.nor),
      uv: Float32Array.from(at.uv),
      sk: Uint16Array.from(at.sk),
      wt: Float32Array.from(at.wt),
      out: Float32Array.from(at.out),
      blink: Float32Array.from(at.blink),
      talk: Float32Array.from(at.talk),
      index: Uint16Array.from(this.index),
      far: Uint16Array.from(this.far),
    };
  }
}

/** 向きごとの、腰まわりの外側の半径を測る */
function girth(r: Raw, zc: number, y0: number, y1: number, n = 48) {
  const m = new Array<number>(n).fill(0.05);
  for (let i = 0; i < r.pos.length / 3; i++) {
    const y = r.pos[i * 3 + 1];
    if (y < y0 || y > y1 || !within(BOTTOM, r.uv[i * 2], r.uv[i * 2 + 1])) continue;
    const x = r.pos[i * 3],
      z = r.pos[i * 3 + 2] - zc;
    for (let a = 0; a < n; a++) {
      const t = (a / n) * Math.PI * 2;
      m[a] = Math.max(m[a], x * Math.sin(t) + z * Math.cos(t));
    }
  }
  return (t: number) => {
    const f = ((t / (Math.PI * 2) + 1) % 1) * n,
      a = Math.floor(f) % n;
    return m[a] + (m[(a + 1) % n] - m[a]) * (f % 1);
  };
}
/** 閉じた前の、真ん中の線 [高さ, 前後]。ファスナーを、この上に付ける（adorn） */
const zips = new Map<string, [number, number][]>();
/**
 * 上着の型紙を、ブルゾンの形に直す。胸の開きを閉じ、裾を腰まで詰めて、しぼった上に布をためる。
 * hem は元の裾の高さ
 */
function mold(A: Cloth, B: Cloth, top: Garment, hem: number) {
  const r = A.raw,
    b = A.bones,
    ny = b.neck[1],
    zc = b.hips[2],
    front = (u: number, v: number) => u < TOPS[2] / 2 && v < SLEEVE[1],
    body = (u: number, v: number) => u < TOPS[2] && v < SLEEVE[1],
    STEP = 0.01,
    gap: number[] = [];
  // 高さごとの、前の開きの半分の幅
  if (top.closed) {
    for (let i = 0; i < r.pos.length / 3; i++) {
      const y = r.pos[i * 3 + 1];
      if (!front(r.uv[i * 2], r.uv[i * 2 + 1]) || r.pos[i * 3 + 2] < b.neck[2] + 0.02 || y > ny + 0.03) continue;
      const k = Math.round((ny + 0.03 - y) / STEP);
      gap[k] = Math.min(gap[k] ?? 9, Math.abs(r.pos[i * 3]));
    }
    // 頂点はまばらなので、前後の段で小さいほうを取り、下へ行くほど狭まる形にならす
    const rough = Array.from(gap, (_, k) => Math.min(...[-2, -1, 0, 1, 2].map((q) => gap[k + q] ?? 9), 0.08));
    for (let k = 0; k < gap.length; k++) {
      const near = [-2, -1, 0, 1, 2].map((q) => rough[Math.max(0, Math.min(gap.length - 1, k + q))]);
      gap[k] = Math.min(k ? gap[k - 1] : 9, near.reduce((a, q) => a + q, 0) / 5);
    }
  }
  const open = (y: number) => {
      const f = Math.max(0, (ny + 0.03 - y) / STEP),
        k = Math.min(gap.length - 1, Math.floor(f)),
        q = Math.min(gap.length - 1, k + 1);
      return gap.length ? gap[k] + (gap[q] - gap[k]) * (f - k) : 0;
    },
    to = top.short === undefined ? hem : b.legL1[1] + top.short,
    from = b.torso[1] + 0.02,
    waist = girth(B.raw, zc, to - 0.03, to + 0.03),
    legs = ['legL1', 'legR1', 'legL2', 'legR2'].map((n) => BONES.indexOf(n)),
    hips = BONES.indexOf('hips');
  return {
    hem: to,
    shape: ({ p, n, uv, sk, wt }: Point) => {
      // 中のシャツは、襟だけを残して奥へ下げる
      if (top.closed && within(INNER, uv[0], uv[1])) {
        const k = 0.036 * smooth(ny - 0.03, ny - 0.06, p[1]);
        for (const i of [0, 2]) p[i] -= n[i] * k;
      }
      if (!within(TOPS, uv[0], uv[1])) return;
      // 型紙の継ぎ目で裂けないよう、動かす量は場所だけで決める
      if (top.closed && p[2] > b.neck[2] && Math.abs(p[0]) < 0.2) {
        const e = open(p[1]),
          x = Math.abs(p[0]),
          k =
            smooth(b.neck[2], b.neck[2] + 0.045, p[2]) *
            smooth(ny - 0.012, ny - 0.05, p[1]) *
            (1 - smooth(0.006, 0.1, x - e));
        p[0] = Math.sign(p[0]) * Math.max(0, x - (e + 0.008) * k);
        p[2] += (0.003 + e * 0.12) * k * smooth(0.001, 0.01, e);
        n[0] *= 1 - 0.6 * k;
      }
      if (top.short === undefined || p[1] > from || !body(uv[0], uv[1])) return;
      const y = to + ((p[1] - hem) / (from - hem)) * (from - to),
        t = (from - y) / (from - to),
        a = Math.atan2(p[0], p[2] - zc),
        was = Math.hypot(p[0], p[2] - zc),
        w = waist(a) + 0.009,
        // 腰のすぐ上に布がたまり、裾でしぼる
        puff = was + 0.014 * smooth(0.2, 0.7, t),
        rad = THREE.MathUtils.lerp(puff, Math.max(w, Math.min(puff, w + 0.004)), smooth(0.8, 0.97, t));
      p[0] = Math.sin(a) * rad;
      p[2] = zc + Math.cos(a) * rad;
      p[1] = y;
      // 裾は、脚ではなく腰に付いて動く
      let free = 0;
      for (let i = 0; i < 4; i++)
        if (legs.includes(sk[i])) {
          free += wt[i];
          wt[i] = 0;
          sk[i] = 0;
        }
      if (!free) return;
      const at = sk.findIndex((q, i) => q === hips && wt[i] > 0),
        j = at >= 0 ? at : wt.indexOf(0);
      sk[j] = hips;
      wt[j] += free;
    },
  };
}

/** 部位の服を合わせて、形と貼り絵を作る */
export function sew(name: string, cloth: (name: string) => Cloth): Sewn {
  const { cut, outfit, on } = parts(name),
    top = on.top ? garment(on.top) : null,
    low = on.bottom ? garment(on.bottom) : null,
    neck = on.neck ? garment(on.neck) : null,
    A = cloth(baseOf(name)),
    B = cloth(`${cut}-${low ? (low.from ?? 'suit') : outfit}`),
    W = new Sewing(),
    bow = neck?.genre === 'ネクタイ' && !!on.neck && /bow$/.test(on.neck),
    tie = neck?.genre === 'ネクタイ' && !bow,
    pants = (u: number, v: number) => within(BOTTOM, u, v),
    knot = (u: number, v: number) => within(TIE, u, v),
    b = A.bones;
  let bare = true,
    hem = 9;
  for (let i = 0; i < A.raw.uv.length / 2; i++) {
    if (knot(A.raw.uv[i * 2], A.raw.uv[i * 2 + 1])) bare = false;
    if (within(TOPS, A.raw.uv[i * 2], A.raw.uv[i * 2 + 1])) hem = Math.min(hem, A.raw.pos[i * 3 + 1]);
  }
  // くだけた上着では、ネクタイを外す。首もとに自分で選んだときだけ締める
  const hide = bow || neck?.genre === 'マフラー' || (!tie && !!top && PLAIN.includes(top.genre));
  const form = top && (top.closed || top.short !== undefined) ? mold(A, B, top, hem) : null;
  if (form) ({ hem } = form);
  const mid = new Map<number, number>();
  W.take(
    A.raw,
    (u, v) => !pants(u, v) && !(hide && knot(u, v)),
    form
      ? (o) => {
          form.shape(o);
          // 部屋では靴を脱いで、白い靴下
          if (top!.home && o.p[1] < b.legL2[1] && !within(TOPS, o.uv[0], o.uv[1])) {
            o.uv[0] = TIGHTS[0] + 0.05;
            o.uv[1] = TIGHTS[1] + 0.045;
          }
          if (!top!.zip || !top!.closed || o.uv[0] > TOPS[2] / 2 || o.uv[1] > SLEEVE[1] || Math.abs(o.p[0]) > 0.035)
            return;
          const k = Math.round(o.p[1] / 0.02);
          if (o.p[2] > b.torso[2]) mid.set(k, Math.max(mid.get(k) ?? -9, o.p[2]));
        }
      : undefined,
  );
  zips.set(
    name,
    [...mid]
      .map(([k, z]): [number, number] => [k * 0.02, z])
      .filter(([y]) => y < b.neck[1] - 0.045)
      .sort((p, q) => q[0] - p[0]),
  );
  // ネクタイの無い一式には、スーツの物を借りて締める
  if (tie && bare)
    W.take(cloth(`${cut}-suit`).raw, knot, ({ p, n }) => {
      p[2] += 0.013;
      p[0] += n[0] * 0.002;
    });
  const legs = (['L', 'R'] as const).map((s) => [b[`leg${s}1`], b[`leg${s}2`], b[`foot${s}`]]),
    /** 脚の軸から測った位置を k 倍にする */
    thin = (p: V3, k: (y: number, r: number) => number) => {
      const [h, m, f] = legs[p[0] > 0 === legs[0][0][0] > 0 ? 0 : 1],
        [s, e] = p[1] > m[1] ? [h, m] : [m, f],
        t = THREE.MathUtils.clamp((s[1] - p[1]) / (s[1] - e[1]), 0, 1.1),
        x = s[0] + (e[0] - s[0]) * t,
        z = s[2] + (e[2] - s[2]) * t,
        r = Math.hypot(p[0] - x, p[2] - z),
        q = k(p[1], r);
      p[0] = x + (p[0] - x) * q;
      p[2] = z + (p[2] - z) * q;
    },
    hip = b.legL1[1],
    knee = b.legL2[1],
    foot = b.footL[1];
  let edge = 0;
  if (low?.skirt) {
    // 下にはくタイツ。スーツのズボンを、脚の太さまで絞る
    W.take(B.raw, pants, ({ p, uv }) => {
      if (p[1] < hip - 0.02) {
        const s = smooth(hip - 0.02, hip - 0.12, p[1]);
        thin(p, (y, r) => {
          const want =
            y > knee
              ? THREE.MathUtils.lerp(0.047, 0.07, (y - knee) / (hip - knee))
              : THREE.MathUtils.lerp(0.03, 0.047, Math.sqrt(THREE.MathUtils.clamp((y - foot) / (knee - foot), 0, 1)));
          return 1 + ((want / Math.max(r, 0.01)) * 0.75 + 0.25 * Math.min(1, want / 0.062) - 1) * s;
        });
      } else {
        p[0] *= 0.93;
        p[2] = b.hips[2] + (p[2] - b.hips[2]) * 0.93;
      }
      uv[0] = TIGHTS[0] + 0.05;
      uv[1] = TIGHTS[1] + 0.045;
    });
    edge = W.skirt(B, low.skirt, hem < hip + 0.05 ? hem : 9);
  } else
    W.take(B.raw, pants, ({ p, n }) => {
      if (low?.width && p[1] < hip - 0.01)
        thin(p, () => THREE.MathUtils.lerp(1, low.width!, smooth(hip - 0.01, hip - 0.16, p[1])));
      // 別の上着の下に入る所は、少し内側へ寄せる
      if (B !== A && p[1] > hem + 0.01) {
        const k = 0.005 * smooth(hem + 0.01, hem + 0.05, p[1]);
        p[0] -= n[0] * k;
        p[2] -= n[2] * k;
      }
    });
  return {
    raw: W.done(),
    canvas: paint(A, B, top, low, tie ? neck : null, tie && bare ? cloth(`${cut}-suit`) : null),
    hem: edge,
  };
}

// --- 貼り絵 ---
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join()})`;
const shade = (hex: string, k: number) => hexOf(rgb(hex).map((v) => v * k));

/** 縫い目やしわの濃淡を残して、布の色を替える。keep は、金ボタンや胸の折り布を元の色のまま残すか */
function dye(g: G, r: number[], hex: string, keep = true, soft = 0.62) {
  const S = g.canvas.width,
    [x, y, w, h] = r.map((v) => Math.round(v * S)),
    im = g.getImageData(x, y, w, h),
    d = im.data,
    to = rgb(hex),
    sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4 * 37)
    if (d[i + 3] > 200) {
      n++;
      for (let j = 0; j < 3; j++) sum[j] += d[i + j];
    }
  const m = sum.map((v) => v / Math.max(1, n)),
    lum = (a: number, b: number, c: number) => a * 0.3 + b * 0.59 + c * 0.11,
    mean = Math.max(6, lum(m[0], m[1], m[2])),
    vivid = (a: number, b: number, c: number) => Math.max(a, b, c) - Math.min(a, b, c);
  for (let i = 0; i < d.length; i += 4) {
    const [a, b, c] = [d[i], d[i + 1], d[i + 2]],
      l = lum(a, b, c);
    if (keep) {
      // 布の色味から大きく外れた所は、金具や飾り
      const off = Math.abs(a - b - (m[0] - m[1])) + Math.abs(b - c - (m[1] - m[2]));
      if ((off > 95 && vivid(a, b, c) > 60 && l > mean * 0.9) || (l > 205 && mean < 130)) continue;
    }
    const k = Math.min(1.5, (l / mean) ** soft);
    for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, to[j] * k + (k > 1 ? (k - 1) * 14 : 0));
  }
  g.putImageData(im, x, y);
}
const noise = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
/** 柄を重ねる */
function print(g: G, r: number[], kind: Print, thread: string, across = false) {
  const S = g.canvas.width,
    [x, y, w, h] = r.map((v) => v * S),
    rand = noise(77),
    fill = (c: string, ...q: [number, number, number, number]) => {
      g.fillStyle = c;
      g.fillRect(...q);
    },
    /** 縦か横の線。そでは腕に沿うので向きが逆になる */
    lines = (c: string, gap: number, wide: number, up: boolean, from = 0) => {
      const v = up !== across;
      for (let p = from; p < (v ? w : h); p += gap)
        if (v) fill(c, x + p, y, wide, h);
        else fill(c, x, y + p, w, wide);
    };
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  if (kind === 'pin') lines('rgba(230,236,248,.42)', 13, 1.6, true, 4);
  else if (kind === 'stripe') lines('rgba(255,255,255,.5)', 22, 9, true);
  // 部屋着の太い横縞。上下の型紙は目の細かさが違うので、下は細く塗ってそろえる
  else if (kind === 'sleep') lines(thread, S * 0.084, S * 0.036, false, S * 0.03);
  else if (kind === 'sleep2') lines(thread, S * 0.05, S * 0.0215, false, S * 0.014);
  else if (kind === 'side')
    // 脚の外側の2本線。型紙の端が、体の横に当たる
    for (const f of [0, 0.5])
      for (const q of [0.028, 0.052, 0.434, 0.458])
        fill('rgba(244,246,250,.92)', x + w * (f + q), y + h * 0.06, w * 0.012, h);
  else if (kind === 'check') {
    lines('rgba(255,255,255,.2)', 18, 5, true);
    lines('rgba(255,255,255,.2)', 18, 5, false);
    lines('rgba(20,24,40,.22)', 54, 2, true, 11);
    lines('rgba(20,24,40,.22)', 54, 2, false, 11);
  } else if (kind === 'gingham') {
    lines('rgba(255,255,255,.4)', 24, 12, true);
    lines('rgba(255,255,255,.4)', 24, 12, false);
  } else if (kind === 'tartan') {
    for (const up of [true, false]) {
      lines('rgba(18,30,52,.42)', 56, 20, up);
      lines('rgba(18,56,40,.34)', 56, 9, up, 30);
      lines('rgba(246,226,150,.62)', 56, 1.8, up, 25);
      lines('rgba(250,250,250,.4)', 56, 1.4, up, 46);
    }
  } else if (kind === 'dot')
    for (let j = 0, q = 0; q < h; q += 15, j++)
      for (let p = j % 2 ? 8 : 0; p < w; p += 17) {
        g.fillStyle = 'rgba(250,250,252,.92)';
        g.beginPath();
        g.arc(x + p, y + q, 3.1, 0, 7);
        g.fill();
      }
  else if (kind === 'flower')
    for (let i = 0; i < (w * h) / 620; i++) {
      const a = x + rand() * w,
        b = y + rand() * h,
        s = 2.4 + rand() * 2,
        c = ['#f6e6ea', '#eeb0bc', '#f0d890', '#a8c8b0'][Math.floor(rand() * 4)];
      g.fillStyle = c;
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.arc(a + Math.cos(k * 1.257) * s, b + Math.sin(k * 1.257) * s, s * 0.72, 0, 7);
        g.fill();
      }
      g.fillStyle = '#c88a3c';
      g.beginPath();
      g.arc(a, b, s * 0.5, 0, 7);
      g.fill();
    }
  else if (kind === 'camo')
    for (const [c, n] of [
      ['rgba(52,62,40,.85)', 1500],
      ['rgba(120,100,66,.8)', 2100],
      ['rgba(30,34,28,.8)', 3000],
    ] as const)
      for (let i = 0; i < (w * h) / n; i++) {
        const a = x + rand() * w,
          b = y + rand() * h;
        g.fillStyle = c;
        g.beginPath();
        for (let k = 0; k < 9; k++) {
          const q = (k / 9) * 6.28,
            d = 9 + rand() * 15;
          g.lineTo(a + Math.cos(q) * d * 1.3, b + Math.sin(q) * d * 0.8);
        }
        g.fill();
      }
  else if (kind === 'denim') {
    for (let i = 0; i < (w * h) / 26; i++)
      fill(
        `rgba(${rand() > 0.5 ? '235,242,252' : '10,18,40'},${0.05 + rand() * 0.12})`,
        x + rand() * w,
        y + rand() * h,
        1.2,
        3 + rand() * 5,
      );
    // 色の落ちた所
    for (let i = 0; i < 8; i++) {
      const a = x + ((i % 4) + 0.5) * (w / 4),
        b = y + h * (i < 4 ? 0.3 : 0.6),
        q = g.createRadialGradient(a, b, 2, a, b, w * 0.09);
      q.addColorStop(0, 'rgba(226,236,250,.24)');
      q.addColorStop(1, 'rgba(226,236,250,0)');
      fill(q as unknown as string, x, y, w, h);
    }
  } else if (kind === 'brocade') {
    // 金糸の唐草。渦と葉を、1段ずつずらして並べる
    g.strokeStyle = g.fillStyle = thread;
    g.lineCap = 'round';
    const P = 46;
    for (let j = -1; j < h / P + 1; j++)
      for (let i = -1; i < w / P + 1; i++) {
        g.save();
        g.translate(x + (i + (j % 2 ? 0.5 : 0)) * P, y + j * P * 0.86);
        if (across) g.rotate(Math.PI / 2);
        if ((i + j) % 2) g.scale(-1, 1);
        g.lineWidth = 2;
        g.beginPath();
        for (let q = 0; q <= 20; q++) {
          const t = (q / 20) * 8.2,
            d = 2 + t * 1.75;
          g.lineTo(Math.cos(t) * d, Math.sin(t) * d);
        }
        g.quadraticCurveTo(-4, 24, -20, 22);
        g.stroke();
        for (const [a, b, c] of [
          [17, -6, 0.6],
          [-13, 14, 2.4],
          [4, 21, 1.4],
        ]) {
          g.beginPath();
          g.ellipse(a, b, 6.2, 2.7, c, 0, 7);
          g.fill();
        }
        g.restore();
      }
  } else if (kind === 'leather')
    for (let i = 0; i < 42; i++) {
      const a = x + rand() * w,
        b = y + rand() * h,
        q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, 'rgba(232,240,255,.1)');
      q.addColorStop(0.5, 'rgba(232,240,255,.04)');
      q.addColorStop(1, 'rgba(232,240,255,0)');
      g.save();
      g.translate(a, b);
      g.rotate((across ? 1.5 : 0.1) + (rand() - 0.5) * 0.7);
      g.scale(5 + rand() * 9, 26 + rand() * 46);
      g.fillStyle = q;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
  g.restore();
}

/** 前のファスナー・肩の切り替え・ゴム編み・ふくらみ */
function trims(g: G, t: Garment, sleeved: boolean) {
  const S = g.canvas.width,
    f = (v: number) => v * S,
    rect = (c: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = c;
      g.fillRect(f(x), f(y), f(w), f(h));
    },
    low = 0.3265;
  if (t.quilt)
    for (const [x, y, w, h, up] of [
      [0, 0, 0.4375, low, false],
      [0, 0.3285, 0.4375, 0.109, true],
    ] as [number, number, number, number, boolean][]) {
      const n = up ? 15 : 12;
      for (let i = 0; i < n; i++) {
        const [a, b] = up ? [x + (w * i) / n, x + (w * (i + 1)) / n] : [y + (h * i) / n, y + (h * (i + 1)) / n],
          q = up ? g.createLinearGradient(f(a), 0, f(b), 0) : g.createLinearGradient(0, f(a), 0, f(b));
        q.addColorStop(0, 'rgba(0,0,8,.6)');
        q.addColorStop(0.1, 'rgba(0,0,8,.1)');
        q.addColorStop(0.34, 'rgba(226,234,250,.26)');
        q.addColorStop(0.7, 'rgba(0,0,8,.04)');
        q.addColorStop(1, 'rgba(0,0,8,.5)');
        g.fillStyle = q;
        if (up) g.fillRect(f(a), f(y), f(b - a), f(h));
        else g.fillRect(f(x), f(a), f(w), f(b - a));
      }
    }
  if (t.yoke) {
    rect(t.yoke, 0, 0, 0.4375, 0.082);
    rect('rgba(0,0,10,.4)', 0, 0.082, 0.4375, 0.0016);
    if (sleeved) {
      rect(t.yoke, 0, 0.3285, 0.125, 0.109);
      rect('rgba(0,0,10,.4)', 0.125, 0.3285, 0.0016, 0.109);
    }
  }
  if (t.rib) {
    rect(t.rib, 0, 0.279, 0.4375, low - 0.279);
    for (let x = 0; x < 0.4375; x += 0.0036) rect('rgba(0,0,10,.24)', x, 0.279, 0.0014, low - 0.279);
    rect('rgba(0,0,10,.45)', 0, 0.278, 0.4375, 0.0016);
    if (sleeved) {
      rect(t.rib, 0.352, 0.3285, 0.0855, 0.109);
      for (let y = 0.3285; y < 0.4375; y += 0.0036) rect('rgba(0,0,10,.24)', 0.352, y, 0.0855, 0.0014);
      rect('rgba(0,0,10,.45)', 0.351, 0.3285, 0.0016, 0.109);
    }
  }
  if (t.zip) {
    const slant = t.from === 'double',
      run = (x0: number, y0: number, x1: number, y1: number, w: number) => {
        g.save();
        g.lineCap = 'butt';
        const line = (c: string, k: number, dash: number[] = []) => {
          g.strokeStyle = c;
          g.lineWidth = f(k);
          g.setLineDash(dash);
          g.beginPath();
          g.moveTo(f(x0), f(y0));
          g.lineTo(f(x1), f(y1));
          g.stroke();
        };
        line(shade(t.dye, 0.62), w);
        line('rgba(0,0,8,.55)', w * 0.52);
        line(t.zip!, w * 0.3, [f(0.0022), f(0.0014)]);
        g.restore();
      };
    if (slant) {
      run(0.136, 0.112, 0.088, low, 0.0095);
      for (const s of [-1, 1]) run(0.109 + s * 0.05, 0.226, 0.109 + s * 0.026, 0.252, 0.0066);
    } else {
      // ボタンの上に、前立ての布を重ねる
      rect(shade(t.dye, 0.94), 0.0975, 0.118, 0.023, (t.rib ? 0.279 : low) - 0.118);
      if (!t.closed) run(0.109, 0.116, 0.109, low, 0.0088);
    }
  }
}

function paint(A: Cloth, B: Cloth, top: Garment | null, low: Garment | null, tie: Garment | null, spare: Cloth | null) {
  const S = A.image.width,
    [cv, g] = makeCanvas(S, S),
    copy = (from: Cloth, r: number[]) => {
      const k = from.image.width,
        q = r.map((v) => Math.round(v * S)) as [number, number, number, number],
        p = r.map((v) => Math.round(v * k)) as [number, number, number, number];
      g.clearRect(...q);
      g.drawImage(from.image, ...p, ...q);
    };
  g.drawImage(A.image, 0, 0);
  if (B !== A) copy(B, BOTTOM);
  if (spare) copy(spare, TIE);
  if (top) {
    const sleeved = !BARE.includes(top.from!),
      body = sleeved ? [0, 0, 0.4375, 0.3265] : TOPS;
    // ファスナーの上着と革は、元の織り目と金具を目立たせない
    dye(g, TOPS, top.dye, !top.zip && top.genre !== '革', top.zip ? 0.36 : 0.62);
    if (top.from === 'three') dye(g, INNER2, shade2(top.dye));
    if (sleeved && top.sleeve) dye(g, SLEEVE, top.sleeve);
    if (top.shirt) {
      dye(g, INNER, top.shirt, false);
      if (!sleeved) dye(g, INNER2, top.shirt, false);
    }
    if (top.print) {
      print(g, body, top.print, top.dye2 ?? top.dye);
      if (sleeved && !top.sleeve) print(g, SLEEVE, top.print, top.dye2 ?? top.dye, true);
    }
    trims(g, top, sleeved);
    if (top.home) {
      g.fillStyle = '#eef1f7';
      g.fillRect(...(TIGHTS.map((v) => v * S) as [number, number, number, number]));
    }
  }
  if (low?.skirt) {
    const f = (v: number) => v * S,
      [x, y, w, h] = BOTTOM.map(f),
      { pleat, tier } = low.skirt;
    g.fillStyle = low.dye;
    g.fillRect(x, y, w, h);
    if (low.print) print(g, BOTTOM, low.print, low.dye2 ?? low.dye);
    // ひだの影
    if (pleat)
      for (let i = 0; i < pleat[0]; i++) {
        const a = f(BOTTOM[0] + 0.012) + (f(BOTTOM[2] - 0.024) * (i + 0.5)) / pleat[0],
          k = f(BOTTOM[2]) / pleat[0] / 2.4,
          q = g.createLinearGradient(a - k, 0, a + k, 0);
        q.addColorStop(0, 'rgba(8,8,24,0)');
        q.addColorStop(0.5, `rgba(8,8,24,${pleat[0] > 14 ? 0.4 : 0.24})`);
        q.addColorStop(1, 'rgba(8,8,24,0)');
        g.fillStyle = q;
        g.fillRect(a - k, f(0.35), k * 2, h);
      }
    for (let i = 1; i < (tier ?? 0); i++) {
      g.fillStyle = 'rgba(8,8,24,.34)';
      g.fillRect(x, f(0.332 + (0.216 * i) / tier!), w, f(0.004));
    }
    // 腰の帯と、裾の縫い目
    g.fillStyle = 'rgba(8,8,24,.3)';
    g.fillRect(x, f(0.3585), w, f(0.0018));
    g.fillRect(x, f(0.5405), w, f(0.0013));
    g.fillStyle = shade(low.dye, 0.34);
    g.fillRect(x, y + h - f(0.013), f(0.013), f(0.013));
    g.fillStyle = low.skirt.tights;
    g.fillRect(...(TIGHTS.map(f) as [number, number, number, number]));
  } else if (low) {
    // ベルトの帯は残して塗る
    const cloth = [BOTTOM[0], 0.3275, BOTTOM[2], BOTTOM[1] + BOTTOM[3] - 0.3275];
    dye(g, cloth, low.dye, true, low.from === 'tweed' ? 0.26 : 0.62);
    if (low.print) print(g, cloth, low.print, low.dye2 ?? low.dye);
    if (low.cargo)
      for (const c of [0.055, 0.103, 0.208, 0.256]) {
        const [x, y, w, h] = [BOTTOM[0] + c - 0.017, 0.412, 0.034, 0.036].map((v) => v * S);
        g.fillStyle = 'rgba(6,8,16,.35)';
        g.fillRect(x - 1, y + 2, w + 3, h + 2);
        g.fillStyle = shade(low.dye, 1.06);
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(6,8,16,.4)';
        g.fillRect(x, y + h * 0.3, w, 2);
        g.strokeStyle = 'rgba(6,8,16,.5)';
        g.lineWidth = 1.5;
        g.strokeRect(x, y, w, h);
      }
  }
  if (tie) dye(g, TIE, tie.dye, false, 0.5);
  return cv;
}
/** 中のベストは、上着より少し明るく */
const shade2 = (hex: string) =>
  `#${rgb(hex)
    .map((v) =>
      Math.min(255, Math.round(v * 1.12 + 6))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

// --- 体に付ける飾り ---
const num = (hex: string) => parseInt(hex.slice(1), 16);
const PI = Math.PI;
/** 上着のフード・首もと・小物を、骨に付ける。位置はモデルの座標（m） */
export function adorn(name: string, t: Props) {
  if (!isLook(name)) return;
  const { on } = parts(name),
    { rig, mark } = t,
    put = (
      bone: string,
      g: THREE.BufferGeometry,
      hex: string,
      p: V3,
      r: V3 = [0, 0, 0],
      s: V3 = [1, 1, 1],
      line = 0.6,
    ) => {
      const o = rig.origin(bone);
      rig.add(bone, g, num(hex), { p: [p[0] - o[0], p[1] - o[1], p[2] - o[2]], r, s, line });
    },
    [, ny, nz] = rig.origin('neck'),
    chest = (y: number) => {
      const [a, b, c] = mark.chest,
        k = (y - 1.1) / 0.1;
      return k < 1 ? a + (b - a) * Math.max(0, k) : b + (c - b) * Math.min(1, k - 1);
    },
    top = on.top && garment(on.top);
  if (top && top.hood) {
    const c = top.yoke ?? top.dye,
      in2 = `#${rgb(c)
        .map((v) =>
          Math.round(v * 0.5)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`;
    // 首の後ろで折り重なった布。左右から前へ、細くなって下りる
    put(
      'torso',
      new THREE.TorusGeometry(0.078, 0.034, 10, 26, PI * 1.24),
      c,
      [0, ny + 0.012, nz + 0.012],
      [PI / 2 + 0.26, 0, PI + PI * -0.12],
      [1.04, 1, 1.15],
    );
    put(
      'torso',
      new THREE.SphereGeometry(1, 22, 14),
      c,
      [0, ny - 0.032, nz - 0.094],
      [0.32, 0, 0],
      [0.108, 0.082, 0.046],
    );
    put(
      'torso',
      new THREE.SphereGeometry(1, 18, 8, 0, PI * 2, 0, PI * 0.5),
      in2,
      [0, ny + 0.026, nz - 0.07],
      [-0.2, 0, 0],
      [0.074, 0.012, 0.034],
      0,
    );
    for (const s of [1, -1])
      put(
        'torso',
        new THREE.CylinderGeometry(0.0028, 0.0028, 0.13, 6),
        top.zip ?? c,
        [0.036 * s, ny - 0.105, chest(ny - 0.105) + 0.014],
        [0.1, 0, 0.04 * s],
        [1, 1, 1],
        0.3,
      );
  }
  const L = zips.get(name) ?? [];
  if (top?.zip)
    for (let i = 1; i < L.length; i++) {
      const [y0, z0] = L[i - 1],
        [y1, z1] = L[i],
        long = Math.hypot(y0 - y1, z0 - z1) * 1.06,
        y = (y0 + y1) / 2,
        z = (z0 + z1) / 2 + 0.002,
        r: V3 = [-Math.atan2(z1 - z0, y0 - y1), 0, 0],
        bone = y > rig.origin('spine')[1] + 0.05 ? 'torso' : 'hips',
        dark = `#${rgb(top.dye)
          .map((v) =>
            Math.round(v * 0.6)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
      put(bone, new THREE.BoxGeometry(0.02, long, 0.005), dark, [0, y, z], r, [1, 1, 1], 0.15);
      put(bone, new THREE.BoxGeometry(0.0055, long, 0.0075), top.zip, [0, y, z], r, [1, 1, 1], 0);
      if (i === 1)
        put(
          'torso',
          new THREE.BoxGeometry(0.009, 0.026, 0.006),
          top.zip,
          [0, y0 - 0.016, z0 + 0.008],
          r,
          [1, 1, 1],
          0.2,
        );
    }
  if (top?.collar && !on.neck?.includes('scarf')) {
    // 立てた襟。前は少し開ける
    const g = 0.42;
    put(
      'torso',
      new THREE.CylinderGeometry(0.069, 0.08, 0.058, 30, 2, true, g, PI * 2 - g * 2),
      top.collar,
      [0, ny + 0.012, nz + 0.012],
      [0.24, 0, 0],
      [1.02, 1, 1.14],
    );
    put(
      'torso',
      new THREE.TorusGeometry(0.069, 0.0042, 6, 34, PI * 2 - g * 2),
      top.collar,
      [0, ny + 0.04, nz + 0.019],
      [PI / 2 + 0.24, 0, PI / 2 + g],
      [1.02, 1.14, 1],
    );
  }
  const neck = on.neck && garment(on.neck);
  if (neck && /bow$/.test(on.neck!)) {
    const y = ny - 0.012,
      z = nz + 0.078;
    for (const s of [1, -1])
      put(
        'torso',
        new THREE.ConeGeometry(0.026, 0.05, 4, 1).rotateY(PI / 4),
        neck.dye,
        [0.029 * s, y, z],
        [0, 0, (PI / 2) * s],
        [1, 1, 0.42],
      );
    put('torso', new THREE.SphereGeometry(0.0105, 10, 8), neck.dye, [0, y, z + 0.005]);
  }
  if (neck?.genre === 'マフラー') {
    put(
      'neck',
      new THREE.TorusGeometry(0.066, 0.031, 12, 30),
      neck.dye,
      [0, ny + 0.022, nz + 0.012],
      [PI / 2 + 0.2, 0, 0],
      [1.08, 1.12, 1.25],
    );
    put(
      'torso',
      new THREE.TorusGeometry(0.074, 0.026, 10, 30),
      neck.dye,
      [0, ny - 0.012, nz + 0.016],
      [PI / 2 + 0.3, 0.12, 0],
      [1.08, 1.1, 1.2],
    );
    // 胸の丸みに沿って、短い布をつないで垂らす
    const n = 7,
      long = 0.29,
      at = (k: number) => {
        const y = ny - 0.02 - long * k;
        return new THREE.Vector3(0.042 + 0.012 * k, y, chest(y) + (k < 0.1 ? 0.03 : 0.022));
      };
    for (let i = 0; i < n; i++) {
      const p = at(i / n),
        q = at((i + 1) / n),
        m = p.clone().add(q).multiplyScalar(0.5);
      put(
        'torso',
        new THREE.BoxGeometry(0.07, p.distanceTo(q) * 1.12, 0.017),
        neck.dye,
        [m.x, m.y, m.z],
        [-Math.atan2(q.z - p.z, p.y - q.y), 0, 0.04],
      );
    }
    const e = at(1);
    for (let i = 0; i < 6; i++)
      put(
        'torso',
        new THREE.CylinderGeometry(0.004, 0.003, 0.034, 5),
        neck.dye,
        [e.x - 0.027 + i * 0.0108, e.y - 0.016, e.z],
        [0, 0, 0],
        [1, 1, 1],
        0.3,
      );
  }
  if (neck?.genre && (on.neck === 'chain' || on.neck === 'diamond')) {
    // 首の付け根から胸の石まで、左右2本の鎖
    const stone = ny - 0.1,
      low = new THREE.Vector3(0, stone + 0.014, chest(stone) + 0.012);
    for (const s of [1, -1]) {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.052 * s, ny + 0.012, nz + 0.03),
        new THREE.Vector3(0.042 * s, ny - 0.03, (chest(ny - 0.03) + nz + 0.06) / 2 + 0.018),
        new THREE.Vector3(0.022 * s, ny - 0.07, chest(ny - 0.07) + 0.016),
        low,
      ]);
      put('torso', new THREE.TubeGeometry(c, 18, 0.0024, 6), neck.dye, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.2);
    }
    put(
      'torso',
      new THREE.OctahedronGeometry(on.neck === 'diamond' ? 0.017 : 0.0115),
      neck.dye2!,
      [0, stone, low.z],
      [0, 0, 0],
      [0.8, 1.35, 0.6],
      0.3,
    );
  }
  const hand = on.hand,
    h = hand && garment(hand);
  if (!h) return;
  const wrist = (s: 'L' | 'R', up: number): [V3, V3] => {
    const a = rig.origin(`arm${s}2`),
      b = rig.origin(`hand${s}`),
      d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
      e = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d),
      );
    return [
      [b[0] - d.x * up, b[1] - d.y * up, b[2] - d.z * up],
      [e.x, e.y, e.z],
    ];
  };
  if (hand === 'watch' || hand === 'goldwatch' || hand === 'tourbillon') {
    const [p, r] = wrist('L', 0.012);
    put(
      'handL',
      new THREE.TorusGeometry(0.0335, 0.0052, 8, 26).rotateX(PI / 2).scale(1, 1.7, 1),
      h.dye2!,
      p,
      r,
      [0.86, 1, 1.02],
      0.3,
    );
    const out = p[0] > 0 ? 1 : -1;
    put(
      'handL',
      new THREE.CylinderGeometry(0.0155, 0.0155, 0.009, 18).rotateZ(PI / 2),
      h.dye,
      [p[0] + 0.0325 * out, p[1], p[2]],
      r,
      [1, 1, 1],
      0.3,
    );
    put(
      'handL',
      new THREE.CylinderGeometry(0.012, 0.012, 0.0095, 16).rotateZ(PI / 2),
      hand === 'watch' ? '#f4f6fa' : hand === 'tourbillon' ? '#24439a' : '#f6ecca',
      [p[0] + 0.0332 * out, p[1], p[2]],
      r,
      [1, 1, 1],
      0,
    );
  }
  if (hand === 'bangle')
    for (const s of ['L', 'R'] as const) {
      const [p, r] = wrist(s, 0.01);
      put(
        `hand${s}`,
        new THREE.TorusGeometry(0.0345, 0.0056, 10, 28).rotateX(PI / 2).scale(1, 1.9, 1),
        h.dye,
        p,
        r,
        [0.88, 1, 1.04],
        0.3,
      );
    }
  if (hand === 'band') {
    const a = rig.origin('armL1'),
      b = rig.origin('armL2'),
      k = 0.42,
      d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
      e = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d),
      ),
      p = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as V3;
    put('armL1', new THREE.CylinderGeometry(0.064, 0.062, 0.078, 24, 1, true), h.dye, p, [e.x, e.y, e.z]);
    for (const y of [0.036, -0.036])
      put(
        'armL1',
        new THREE.CylinderGeometry(0.0648, 0.0648, 0.007, 24, 1, true),
        h.dye2!,
        [p[0], p[1] + y, p[2]],
        [e.x, e.y, e.z],
        [1, 1, 1],
        0,
      );
  }
  if (hand === 'pack') {
    const y = ny - 0.21,
      z = nz - 0.165;
    put('torso', new THREE.BoxGeometry(0.25, 0.34, 0.12, 3, 3, 2), h.dye, [0, y, z]);
    put('torso', new THREE.BoxGeometry(0.19, 0.13, 0.05), h.dye, [0, y - 0.08, z - 0.075]);
    put('torso', new THREE.BoxGeometry(0.17, 0.006, 0.006), h.dye2!, [0, y - 0.02, z - 0.1], [0, 0, 0], [1, 1, 1], 0.2);
    put('torso', new THREE.TorusGeometry(0.028, 0.006, 6, 14, PI), h.dye, [0, y + 0.17, z]);
    for (const s of [1, -1])
      put(
        'torso',
        new THREE.TorusGeometry(1, 0.075, 6, 30),
        h.dye,
        [0.098 * s, ny - 0.15, nz + 0.005],
        [0, PI / 2, 0],
        [0.142, 0.172, 0.2],
        0.4,
      );
  }
  if (hand === 'sling') {
    const y = (d: number) => ny - d,
      loop = new THREE.CatmullRomCurve3(
        [
          [0.085, y(0.035), nz + 0.01],
          [0.06, y(0.12), chest(y(0.12)) + 0.02],
          [-0.02, y(0.24), chest(y(0.24)) + 0.026],
          [-0.12, y(0.36), nz + 0.085],
          [-0.165, y(0.4), nz + 0.0],
          [-0.1, y(0.33), nz - 0.105],
          [0.02, y(0.19), nz - 0.125],
          [0.075, y(0.08), nz - 0.07],
        ].map((p) => new THREE.Vector3(...p)),
        true,
      );
    put('torso', new THREE.TubeGeometry(loop, 60, 0.0085, 6, true), h.dye, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.4);
    put('hips', new THREE.BoxGeometry(0.07, 0.16, 0.21), h.dye, [-0.19, ny - 0.42, nz - 0.02], [0, 0, 0.04]);
    put('hips', new THREE.BoxGeometry(0.074, 0.075, 0.214), h.dye, [-0.192, ny - 0.375, nz - 0.02], [0, 0, 0.04]);
    put(
      'hips',
      new THREE.BoxGeometry(0.012, 0.022, 0.026),
      h.dye2!,
      [-0.232, ny - 0.415, nz - 0.02],
      [0, 0, 0],
      [1, 1, 1],
      0.3,
    );
  }
}
