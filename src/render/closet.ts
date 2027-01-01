import * as THREE from 'three';
import { garment, readCode, topOf, type Closet, type Garment, type Print, type SkirtCut } from '../config/wear';
import type { Raw } from './hair';
import { BONES } from './motion';
import type { Props } from './figure';
import {
  bareArms,
  camisole,
  CLOTH,
  SKIN,
  crew,
  finger,
  gapOf,
  pendant,
  bibOf,
  buttonOf,
  throat,
  hemline,
  shirtCollar,
  tailOf,
  shoes,
  SHOES,
  smooth,
  SPOTS,
  Surface,
  SWATCH,
  trench,
  trim,
  type Point,
  type V3,
} from './blouson';
import { dropOf, LAPEL, lapels as lapel, outline, shadeShirt, shirtFront } from './lapel';

/**
 * 部位ごとの着せ替え。上着とパンツを別々の一式から取り出して1つの形にまとめ、布の色と柄を塗り替える。
 * 名前は「型紙-一式+部位の服+…」（config/wear.ts の lookCode）
 */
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

/** 靴の貼り絵の場所 */
const SHOE = [0.25, 0.4375, 0.1875, 0.1875];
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
/** 裾を詰めた上着の、裾の高さ（腰の関節から）と、風のはらみ方。open は前を開けて着る服 */
export function driftOf(name: string): { drop: number; flow: number; open: boolean } | null {
  const id = isLook(name) && parts(name).on.top,
    t = id ? garment(id) : null;
  if (!t || t.short === undefined || t.cami) return null;
  const open = t.style?.front === 'open';
  return { drop: t.short, flow: t.loose ? (open ? 1.25 : 0.7) : open ? 0.75 : t.genre === '革' ? 0.3 : 0.4, open };
}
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
/** 布を集めて1つの形にする */
class Sewing {
  private at = Object.fromEntries(KEYS.map((k) => [k, []])) as unknown as Record<keyof typeof WIDE, number[]>;
  private index: number[] = [];
  private far: number[] = [];
  add(o: Point, line = true) {
    const { at } = this,
      j = at.pos.length / 3;
    at.pos.push(...o.p);
    at.nor.push(...o.n);
    at.uv.push(...o.uv);
    at.sk.push(...o.sk);
    at.wt.push(...o.wt);
    at.out.push(...(line ? o.n : [0, 0, 0]));
    at.blink.push(0, 0, 0);
    at.talk.push(0, 0, 0);
    return j;
  }
  face(a: number, b: number, c: number) {
    this.index.push(a, b, c);
    this.far.push(a, b, c);
  }
  /** take が真になる面だけを写す。shape で、写した頂点を動かす */
  /** take には、面の真ん中の、貼り絵の位置と高さ・前後を渡す */
  take(r: Raw, take: (u: number, v: number, y: number, z: number, x: number) => boolean, shape?: (o: Point) => void) {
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
        const at = (q: number) => (r.pos[L[i] * 3 + q] + r.pos[L[i + 1] * 3 + q] + r.pos[L[i + 2] * 3 + q]) / 3;
        if (take(u, v, at(1), at(2), at(0))) this[k].push(put(L[i]), put(L[i + 1]), put(L[i + 2]));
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
            step = s.tier ? ((t * s.tier) % 1) * 0.022 * smooth(from, from - 0.03, y) : 0;
          for (let a = 0; a <= A; a++) {
            const th = (a / A) * Math.PI * 2,
              ps = Math.sin(th),
              pc = Math.cos(th),
              fold = s.pleat ? s.pleat[1] * Math.min(1, down * 1.6) * Math.cos(th * s.pleat[0]) : 0,
              rad =
                rows[j][a % A] +
                0.006 -
                0.02 * smooth(from - 0.02, from + 0.03, y) +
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
function girth(r: Raw, zc: number, y0: number, y1: number, where = BOTTOM, n = 48) {
  const m = new Array<number>(n).fill(0.05);
  for (let i = 0; i < r.pos.length / 3; i++) {
    const y = r.pos[i * 3 + 1];
    if (y < y0 || y > y1 || !within(where, r.uv[i * 2], r.uv[i * 2 + 1])) continue;
    if (where === TOPS && armShare(r.sk, r.wt, i * 4) > 0.3) continue;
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
const ARMS = ['armL1', 'armL2', 'handL', 'armR1', 'armR2', 'handR'].map((n) => BONES.indexOf(n));
const armShare = (sk: ArrayLike<number>, wt: ArrayLike<number>, i = 0) => {
  let w = 0;
  for (let k = 0; k < 4; k++) if (ARMS.includes(sk[i + k])) w += wt[i + k];
  return w;
};
/** くびれの骨（spine）の重みを、胸と腰へ分ける。体の線を拾わず、上から下へ落ちる布にする。k は胸へ渡す割合 */
function unwaist(sk: number[], wt: number[], k: number) {
  const [spine, torso, hips] = ['spine', 'torso', 'hips'].map((n) => BONES.indexOf(n));
  if (!sk.some((q, i) => q === spine && wt[i] > 0)) return;
  const m = new Map<number, number>(),
    give = (q: number, w: number) => m.set(q, (m.get(q) ?? 0) + w);
  sk.forEach((q, i) => {
    if (q !== spine) return give(q, wt[i]);
    give(torso, wt[i] * k);
    give(hips, wt[i] * (1 - k));
  });
  [...m]
    .sort((u, v) => v[1] - u[1])
    .concat([0, 1, 2, 3].map((): [number, number] => [0, 0]))
    .slice(0, 4)
    .forEach(([q, w], i) => ((sk[i] = q), (wt[i] = w)));
}
/** 太いそでの下側は、胴の型紙に割り当てられている。そでの型紙へ移して、柄や縁の布が混ざらないようにする */
function sleeveMap(r: Raw, b: Record<string, V3>) {
  // 腕に沿った長さと、型紙の横位置の関係を、正しく割り当てられた所から求める
  const along = (p: ArrayLike<number>, i: number) => {
      const s = p[i] * b.armL1[0] > 0 ? 'L' : 'R',
        L = [b[`arm${s}1`], b[`arm${s}2`], b[`hand${s}`]].map((q) => new THREE.Vector3(...q)),
        P = new THREE.Vector3(p[i], p[i + 1], p[i + 2]),
        d = L[1].clone().sub(L[0]),
        e = L[2].clone().sub(L[1]),
        t = P.clone().sub(L[0]).dot(d) / d.lengthSq();
      return t < 1 ? t : 1 + Math.max(0, P.sub(L[1]).dot(e) / e.lengthSq());
    },
    N = 24,
    sum = new Float64Array(N),
    cnt = new Float64Array(N),
    bin = (t: number) => Math.max(0, Math.min(N - 1, Math.floor((t / 2.2) * N)));
  for (let i = 0; i < r.pos.length / 3; i++) {
    if (!within(SLEEVE, r.uv[i * 2], r.uv[i * 2 + 1]) || armShare(r.sk, r.wt, i * 4) < 0.6) continue;
    const k = bin(along(r.pos, i * 3));
    sum[k] += r.uv[i * 2];
    cnt[k]++;
  }
  const mean = [...sum].map((v, i) => (cnt[i] ? v / cnt[i] : 0)),
    has = mean.flatMap((v, i) => (v ? [i] : []));
  return (o: Point) => {
    // 襟やポケットの布見本（CLOTH）には、身ごろを重ねない
    if (o.uv[0] > CLOTH[0] - 0.003 && o.uv[0] < TOPS[2] / 2 && o.uv[1] < SLEEVE[1]) o.uv[0] = CLOTH[0] - 0.003;
    if (!has.length || !within(TOPS, ...o.uv) || within(SLEEVE, ...o.uv) || armShare(o.sk, o.wt) < 0.6) return;
    // 肩先は、胴の型紙のままで続いている
    if (along(o.p, 0) < 0.3) return;
    const f = (along(o.p, 0) / 2.2) * N - 0.5,
      lo = has.filter((i) => i <= f).pop() ?? has[0],
      hi = has.find((i) => i > f) ?? has[has.length - 1],
      t = hi === lo ? 0 : Math.max(0, Math.min(1, (f - lo) / (hi - lo)));
    o.uv[0] = mean[lo] + (mean[hi] - mean[lo]) * t;
    o.uv[1] = SLEEVE[1] + SLEEVE[3] - 0.004;
  };
}
/**
 * 胴の大きな面を割って細かくする。粗いままだと、曲げたときに布と上の部品（ファスナーなど）の沈み方がずれて、
 * 部品が布にうもれる
 */
const FINE = new WeakMap<Raw, Raw>();
function dense(r: Raw, most = 0.026, times = 3): Raw {
  for (let n = 0; n < times; n++) {
    const W = new Sewing(),
      N = r.pos.length / 3,
      mid = new Map<number, number>(),
      get = (i: number): Point => ({
        p: [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]],
        n: [r.nor[i * 3], r.nor[i * 3 + 1], r.nor[i * 3 + 2]],
        uv: [r.uv[i * 2], r.uv[i * 2 + 1]],
        sk: [...r.sk.subarray(i * 4, i * 4 + 4)],
        wt: [...r.wt.subarray(i * 4, i * 4 + 4)],
      }),
      arm = Array.from({ length: N }, (_, i) => armShare(r.sk, r.wt, i * 4) > 0.5);
    for (let i = 0; i < N; i++) W.add(get(i));
    const half = (a: number, b: number) => {
        if (arm[a] || arm[b]) return -1;
        const l = Math.hypot(...[0, 1, 2].map((k) => r.pos[a * 3 + k] - r.pos[b * 3 + k]));
        if (l < most) return -1;
        const key = Math.min(a, b) * 65536 + Math.max(a, b),
          old = mid.get(key);
        if (old !== undefined) return old;
        const [p, q] = [get(a), get(b)],
          mean = (u: number[], v: number[]) => u.map((w, k) => (w + v[k]) / 2),
          m = new Map<number, number>();
        for (const o of [p, q]) o.sk.forEach((bone, k) => o.wt[k] && m.set(bone, (m.get(bone) ?? 0) + o.wt[k] / 2));
        const L = [...m].sort((u, v) => v[1] - u[1]).slice(0, 4),
          sum = L.reduce((u, v) => u + v[1], 0) || 1;
        while (L.length < 4) L.push([0, 0]);
        const j = W.add({
          p: mean(p.p, q.p) as V3,
          n: mean(p.n, q.n) as V3,
          uv: mean(p.uv, q.uv) as [number, number],
          sk: L.map((v) => v[0]),
          wt: L.map((v) => v[1] / sum),
        });
        mid.set(key, j);
        return j;
      },
      split = (src: Uint16Array | Uint32Array) => {
        const out: number[] = [];
        for (let q = 0; q < src.length; q += 3) {
          let T = [src[q], src[q + 1], src[q + 2]],
            M = [half(T[0], T[1]), half(T[1], T[2]), half(T[2], T[0])];
          const cut = M.filter((v) => v >= 0).length,
            turn = () => {
              T = [T[1], T[2], T[0]];
              M = [M[1], M[2], M[0]];
            };
          if (!cut) out.push(...T);
          else if (cut === 3) out.push(T[0], M[0], M[2], M[0], T[1], M[1], M[2], M[1], T[2], M[0], M[1], M[2]);
          else if (cut === 1) {
            while (M[0] < 0) turn();
            out.push(T[0], M[0], T[2], M[0], T[1], T[2]);
          } else {
            while (M[2] >= 0) turn();
            out.push(T[0], M[0], M[1], M[0], T[1], M[1], T[0], M[1], T[2]);
          }
        }
        return Uint16Array.from(out);
      };
    const index = split(r.index),
      far = split(r.far);
    if (!mid.size) return r;
    r = { ...W.done(), index, far };
  }
  return r;
}
/** 形を変えた布の、面の向きを求め直す。型紙の継ぎ目で頂点が分かれていても、同じ場所ならそろえる */
function facing(r: Raw): Raw {
  const n = r.pos.length / 3,
    P = r.pos,
    /** 頂点ごとの、同じ場所をまとめた番号 */ id = new Uint32Array(n),
    seen = new Map<number, number>(),
    q = (v: number) => Math.round(v * 4e3) + 16384;
  for (let i = 0; i < n; i++) {
    const key = (q(P[i * 3]) * 32768 + q(P[i * 3 + 1])) * 32768 + q(P[i * 3 + 2]);
    let k = seen.get(key);
    if (k === undefined) seen.set(key, (k = seen.size));
    id[i] = k;
  }
  const sum = new Float64Array(seen.size * 3);
  for (let t = 0; t < r.index.length; t += 3) {
    const [a, b, c] = [r.index[t] * 3, r.index[t + 1] * 3, r.index[t + 2] * 3],
      [bx, by, bz] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]],
      [cx, cy, cz] = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]],
      [x, y, z] = [by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx];
    for (let k = 0; k < 3; k++) {
      const o = id[r.index[t + k]] * 3;
      sum[o] += x;
      sum[o + 1] += y;
      sum[o + 2] += z;
    }
  }
  const nor = r.nor.slice();
  for (let i = 0; i < n; i++) {
    const o = id[i] * 3,
      l = Math.hypot(sum[o], sum[o + 1], sum[o + 2]);
    if (l > 1e-8) for (let k = 0; k < 3; k++) nor[i * 3 + k] = sum[o + k] / l;
  }
  return { ...r, nor, out: nor.slice() };
}
/** 半袖の長さ（肩 0・ひじ 1） */
const CUFF = 0.62;
/** そでの太さ（m）。[肩の下, ひじ, 袖口] */
const SLEEVES = {
  short: [0.058, 0.056, 0.05],
  trim: [0.047, 0.041, 0.034],
  easy: [0.052, 0.045, 0.037],
  wide: [0.057, 0.05, 0.04],
};
/**
 * そでを腕に沿わせる。型紙ごとにゆとりが違うので、腕に沿った場所ごとの平均の太さを測り、決めた太さまで細める。
 * しわや縫い代の凹凸は残る
 */
function slimmer(r: Raw, b: Record<string, V3>, [top, mid, end]: number[]) {
  const line = (['L', 'R'] as const).map((s) =>
      [b[`arm${s}1`], b[`arm${s}2`], b[`hand${s}`]].map((q) => new THREE.Vector3(...q)),
    ),
    N = 20,
    P = new THREE.Vector3(),
    on = new THREE.Vector3(),
    /** 腕の軸の上の点（on）と、肩 0・ひじ 1・手首 2 で測った位置 */
    find = (x: number, y: number, z: number) => {
      const L = line[x * b.armL1[0] > 0 ? 0 : 1];
      P.set(x, y, z);
      let best = 9,
        t = 0;
      const q = new THREE.Vector3();
      for (const i of [0, 1]) {
        const d = L[i + 1].clone().sub(L[i]),
          k = THREE.MathUtils.clamp(P.clone().sub(L[i]).dot(d) / d.lengthSq(), i ? 0 : -0.2, i ? 1.25 : 1);
        q.copy(L[i]).addScaledVector(d, k);
        const far = q.distanceTo(P);
        if (far < best) {
          best = far;
          t = i + k;
          on.copy(q);
        }
      }
      return t;
    },
    sum = new Float64Array(N),
    cnt = new Float64Array(N),
    bin = (t: number) => Math.max(0, Math.min(N - 1, Math.floor((t / 2.25) * N)));
  for (let i = 0; i < r.pos.length / 3; i++) {
    const [u, v] = [r.uv[i * 2], r.uv[i * 2 + 1]];
    if (!(within(TOPS, u, v) || within(INNER2, u, v)) || armShare(r.sk, r.wt, i * 4) < 0.7) continue;
    const t = bin(find(r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]));
    sum[t] += on.distanceTo(P);
    cnt[t]++;
  }
  const has = [...cnt.keys()].filter((i) => cnt[i] > 2),
    mean = (t: number) => {
      const f = (t / 2.25) * N - 0.5,
        lo = has.filter((i) => i <= f).pop() ?? has[0],
        hi = has.find((i) => i > f) ?? has[has.length - 1],
        k = hi === lo ? 0 : THREE.MathUtils.clamp((f - lo) / (hi - lo), 0, 1);
      return (sum[lo] / cnt[lo]) * (1 - k) + (sum[hi] / cnt[hi]) * k;
    };
  /** cut より先（半袖の外）は、袖口へ集める */
  return (o: Point, cut = 9) => {
    if (!has.length || (!within(TOPS, ...o.uv) && !within(INNER, ...o.uv) && !within(INNER2, ...o.uv))) return;
    const share = armShare(o.sk, o.wt);
    if (share < 0.1) return;
    const t = find(...o.p),
      want =
        t < 1 ? THREE.MathUtils.lerp(top, mid, Math.max(0, t)) : THREE.MathUtils.lerp(mid, end, Math.min(1, t - 1)),
      k = THREE.MathUtils.lerp(
        1,
        THREE.MathUtils.clamp(want / mean(t), 0.5, 1),
        smooth(0.02, 0.32, t) * smooth(0.1, 0.8, share),
      );
    for (const i of [0, 1, 2]) o.p[i] = on.getComponent(i) + (o.p[i] - on.getComponent(i)) * k;
    if (t <= cut) return;
    const L = line[o.p[0] * b.armL1[0] > 0 ? 0 : 1],
      d = L[1].clone().sub(L[0]),
      off = new THREE.Vector3(...o.p).sub(on);
    off.addScaledVector(d, -off.dot(d) / d.lengthSq());
    off.setLength(THREE.MathUtils.clamp(off.length(), 0.05, 0.056));
    // ひじを曲げても、袖口は上腕に付いたまま
    o.sk = [BONES.indexOf(L === line[0] ? 'armL1' : 'armR1'), 0, 0, 0];
    o.wt = [1, 0, 0, 0];
    o.p = L[0].clone().addScaledVector(d, cut).add(off).toArray() as V3;
  };
}
/** 前の真ん中（x＝0）で布を切り分け、gap の幅だけ左右へ寄せて開く */
function part(r: Raw, gap: (y: number) => number, s: Surface, nz: number): Raw {
  const W = new Sewing(),
    seen = new Map<string, number>(),
    LONG = 0.125,
    get = (i: number): Point & { side: number } => ({
      p: [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]],
      n: [r.nor[i * 3], r.nor[i * 3 + 1], r.nor[i * 3 + 2]],
      uv: [r.uv[i * 2], r.uv[i * 2 + 1]],
      sk: [...r.sk.subarray(i * 4, i * 4 + 4)],
      wt: [...r.wt.subarray(i * 4, i * 4 + 4)],
      side: r.pos[i * 3] < 0 ? -1 : 1,
    }),
    put = (o: Point, m: number, key: string) => {
      let j = seen.get(key);
      if (j !== undefined) return j;
      const x = Math.max(0, o.p[0] * m),
        y = o.p[1],
        k = smooth(nz + 0.005, nz + 0.04, o.p[2]),
        e = gap(y) * k;
      if (e > 0 && x < LONG && within([0, 0, TOPS[2] / 2, SLEEVE[1]], ...o.uv)) {
        const q = e + x * (1 - e / LONG);
        o.p[2] += s.at(m * q, y) - s.at(m * x, y);
        o.p[0] = m * q;
      }
      j = W.add(o);
      seen.set(key, j);
      return j;
    },
    I: number[] = [],
    F: number[] = [];
  for (const [src, dst] of [
    [r.index, I],
    [r.far, F],
  ] as const)
    for (let q = 0; q < src.length; q += 3) {
      const T = [src[q], src[q + 1], src[q + 2]],
        P = T.map(get),
        cross = P.some((o) => o.side !== P[0].side) && P.every((o) => o.p[2] > nz);
      if (!cross) {
        dst.push(...T.map((i, k) => put(P[k], P[k].side, `${i}`)));
        continue;
      }
      for (const m of [1, -1]) {
        const poly: number[] = [];
        for (let k = 0; k < 3; k++) {
          const [i, j] = [T[k], T[(k + 1) % 3]],
            [a, b] = [P[k], P[(k + 1) % 3]];
          if (a.side === m) poly.push(put(get(i), m, `${i}`));
          if (a.side === b.side) continue;
          const t = a.p[0] / (a.p[0] - b.p[0]) || 0,
            mix = (u: number[], v: number[]) => u.map((w, n) => w + (v[n] - w) * t),
            near = t < 0.5 ? a : b;
          poly.push(
            put(
              {
                p: mix(a.p, b.p) as V3,
                n: mix(a.n, b.n) as V3,
                uv: mix(a.uv, b.uv) as [number, number],
                sk: near.sk,
                wt: near.wt,
              },
              m,
              `${Math.min(i, j)}-${Math.max(i, j)}-${m}`,
            ),
          );
        }
        for (let k = 1; k + 1 < poly.length; k++) dst.push(poly[0], poly[k], poly[k + 1]);
      }
    }
  return { ...W.done(), index: Uint16Array.from(I), far: Uint16Array.from(F) };
}

/** keep が負になる所を切り落とす。三角の途中で切るので、縁はなめらかな線になる */
function snip(r: Raw, keep: (p: V3, sleeve: boolean) => number): Raw {
  const W = new Sewing(),
    seen = new Map<string, number>(),
    N = r.pos.length / 3,
    get = (i: number): Point => ({
      p: [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]],
      n: [r.nor[i * 3], r.nor[i * 3 + 1], r.nor[i * 3 + 2]],
      uv: [r.uv[i * 2], r.uv[i * 2 + 1]],
      sk: [...r.sk.subarray(i * 4, i * 4 + 4)],
      wt: [...r.wt.subarray(i * 4, i * 4 + 4)],
    }),
    d = new Float32Array(N),
    put = (key: string, make: () => Point) => {
      let j = seen.get(key);
      if (j === undefined) seen.set(key, (j = W.add(make())));
      return j;
    },
    I: number[] = [],
    F: number[] = [];
  for (let i = 0; i < N; i++)
    d[i] = keep([r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]], armShare(r.sk, r.wt, i * 4) > 0.5);
  for (const [src, dst] of [
    [r.index, I],
    [r.far, F],
  ] as const)
    for (let q = 0; q < src.length; q += 3) {
      const poly: number[] = [];
      for (let k = 0; k < 3; k++) {
        const [i, j] = [src[q + k], src[q + ((k + 1) % 3)]];
        if (d[i] >= 0) poly.push(put(`${i}`, () => get(i)));
        if (d[i] >= 0 === d[j] >= 0) continue;
        poly.push(
          put(`${Math.min(i, j)}-${Math.max(i, j)}`, () => {
            const [a, b] = [get(i), get(j)],
              t = d[i] / (d[i] - d[j]),
              mix = (u: number[], v: number[]) => u.map((w, n) => w + (v[n] - w) * t),
              near = t < 0.5 ? a : b;
            return {
              p: mix(a.p, b.p) as V3,
              n: mix(a.n, b.n) as V3,
              uv: mix(a.uv, b.uv) as [number, number],
              sk: near.sk,
              wt: near.wt,
            };
          }),
        );
      }
      for (let k = 1; k + 1 < poly.length; k++) dst.push(poly[0], poly[k], poly[k + 1]);
    }
  return { ...W.done(), index: Uint16Array.from(I), far: Uint16Array.from(F) };
}

/**
 * 上着の型紙を、ブルゾンの形に直す。胸の開きを閉じ、裾を腰まで詰めて、しぼった上に布をためる。
 * hem は元の裾の高さ
 */
function mold(A: Cloth, B: Cloth, top: Garment, hem: number) {
  const closed = !!top.style;
  const r = A.raw,
    b = A.bones,
    ny = b.neck[1],
    zc = b.hips[2],
    front = (u: number, v: number) => u < TOPS[2] / 2 && v < SLEEVE[1],
    body = (u: number, v: number) => u < TOPS[2] && v < SLEEVE[1],
    STEP = 0.01,
    gap: number[] = [];
  // 高さごとの、前の開きの半分の幅
  if (closed) {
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
    chest = girth(r, zc, from, from + 0.05, TOPS),
    /** パンツの腰のいちばん張った所。長いシャツは、その外を落ちる */
    seat = girth(B.raw, zc, b.legL1[1] - 0.06, b.legL1[1] + 0.03),
    legs = ['legL1', 'legR1', 'legL2', 'legR2'].map((n) => BONES.indexOf(n)),
    hips = BONES.indexOf('hips');
  return {
    hem: to,
    /** 閉じたあとに残る、首もとの開き */ rest: (y: number) => open(y) * (1 - smooth(ny - 0.012, ny - 0.05, y)),
    shape: ({ p, n, uv, sk, wt }: Point) => {
      if (!within(TOPS, uv[0], uv[1])) return;
      // ゆるく落ちる布なので、くびれの骨には付けず、胸と腰に分ける
      if (top.short !== undefined) unwaist(sk, wt, smooth(from - (from - hem) * 0.6, from, p[1]));
      // 型紙の継ぎ目で裂けないよう、動かす量は場所だけで決める
      if (closed && p[2] > b.neck[2] && Math.abs(p[0]) < 0.2) {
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
      // そでは、下ろすと腰より低くなる。胴として詰めない
      if (top.short === undefined || p[1] > from || !body(uv[0], uv[1]) || armShare(sk, wt) > 0.5) return;
      const y = to + ((p[1] - hem) / (from - hem)) * (from - to),
        t = (from - y) / (from - to),
        a = Math.atan2(p[0], p[2] - zc),
        was = Math.hypot(p[0], p[2] - zc),
        w = waist(a) + 0.009,
        // 胸から腰へまっすぐ落ち、すそのすぐ上に少し布がたまって、裾でしぼる。元の腰の張りは写さない
        fall = THREE.MathUtils.lerp(chest(a) - 0.003, w + 0.004, smooth(0, 1, t) * 0.55 + t * 0.45),
        puff = THREE.MathUtils.lerp(was, fall + 0.011 * smooth(0.35, 0.75, t), smooth(0, 0.22, t)),
        // 裾の裏は、表のすぐ内側
        lining = uv[0] < 0.008 && uv[1] > 0.316 ? 0.004 : 0,
        tight = THREE.MathUtils.lerp(puff, Math.max(w, Math.min(puff, w + 0.004)), smooth(0.8, 0.97, t)),
        // ゆったりしたシャツは、しぼらずに胸の幅のまま落とす
        rad =
          (top.loose
            ? THREE.MathUtils.lerp(
                was,
                // 半袖は、胸から裾へまっすぐ。長袖の大きめシャツは、もう少しゆとりを残す
                THREE.MathUtils.lerp(chest(a), Math.max(w, chest(a) * 0.94, seat(a) + 0.009), Math.min(1, t * 1.25)) +
                  (top.style?.short ? 0.001 : 0.004 + 0.01 * t),
                smooth(0, 0.3, t),
              )
            : tight) - lining;
      p[0] = Math.sin(a) * rad;
      p[2] = zc + Math.cos(a) * rad;
      p[1] = y;
      // しぼらない裾は、カーディガンと同じく脚にも付いて動く
      if (top.loose) {
        // 左右の脚へは、真ん中から外へ少しずつ割り振る。前の合わせ目が裂けない
        const swing = top.style?.front === 'open' ? 0.35 : 0.7,
          l = THREE.MathUtils.clamp(0.5 + p[0] / 0.2, 0, 1);
        let leg = 0;
        const m = new Map<number, number>();
        sk.forEach((q, i) => {
          if (legs.includes(q)) leg += wt[i];
          else m.set(q, (m.get(q) ?? 0) + wt[i]);
        });
        if (!leg) return;
        m.set(hips, (m.get(hips) ?? 0) + leg * (1 - swing));
        m.set(legs[0], leg * swing * l);
        m.set(legs[1], leg * swing * (1 - l));
        const L = [...m].sort((u, v) => v[1] - u[1]).slice(0, 4);
        while (L.length < 4) L.push([0, 0]);
        L.forEach(([q, w], i) => ((sk[i] = q), (wt[i] = w)));
        return;
      }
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

/** くびれの深さ */
const NIP = { f: 0.16, m: 0.1 };
/** 腰の骨から測った高さ d での、くびれの深さ。k がいちばん深い所の割合 */
const waistAt = (d: number, k: number) => k * Math.exp(-(((d - 0.05) / (d > 0.05 ? 0.075 : 0.06)) ** 2));
/** 腰のくびれ。いちばん細い高さを中心に、胴の布を内側へ寄せる */
function cinch(r: Raw, b: Record<string, V3>, k: number, /** 外側の服も絞るか */ shell: boolean): Raw {
  const pos = r.pos.slice(),
    [cx, , cz] = b.spine;
  for (let i = 0; i < pos.length / 3; i++) {
    const [u, v] = [r.uv[i * 2], r.uv[i * 2 + 1]],
      w = waistAt(pos[i * 3 + 1] - b.spine[1], k);
    if (w < 0.004 || armShare(r.sk, r.wt, i * 4) > 0.3) continue;
    if (![...(shell ? [TOPS] : []), BOTTOM, TIE, INNER, INNER2].some((q) => within(q, u, v))) continue;
    // 中のシャツは、上のベストや上着を突き抜けないよう、少し余分に寄せる
    const q = within(INNER, u, v) ? w * 1.35 : w;
    pos[i * 3] = cx + (pos[i * 3] - cx) * (1 - q);
    pos[i * 3 + 2] = cz + (pos[i * 3 + 2] - cz) * (1 - q * 0.55);
  }
  return { ...r, pos };
}

/**
 * 女性の型紙の、胸の立体。布を胸の下で少し体へ寄せ、胸と腰の間に段を付ける。胸から裾へまっすぐ落とすだけだと、箱に埋もれて見える。
 * k は寄せる強さ。体に沿わせるのではなく、裁ち方（ダーツ）で形を出す
 */
function bustline(r: Raw, b: Record<string, V3>, k: number) {
  const zc = b.hips[2];
  let far = -9,
    top = b.torso[1];
  // 前へいちばん張り出した高さ
  for (let i = 0; i < r.pos.length / 3; i++) {
    const [x, y, z] = [Math.abs(r.pos[i * 3]), r.pos[i * 3 + 1], r.pos[i * 3 + 2]];
    if (x < 0.04 || x > 0.1 || y < b.torso[1] - 0.06 || y > b.neck[1] - 0.08) continue;
    if (!within(TOPS, r.uv[i * 2], r.uv[i * 2 + 1]) || z <= far) continue;
    far = z;
    top = y;
  }
  return (p: V3) => {
    const d = top - p[1],
      front = smooth(0, 0.07, p[2] - zc),
      // 胸のすぐ下でいちばん深く、腰骨へ向けて元の幅へ戻す
      side = Math.abs(p[0]),
      // 真ん中は、左右の胸の間を布が渡る。急に落とすと、そこだけ三角の影が出る
      dip = smooth(0.005, 0.085 + 0.065 * smooth(0.08, 0.03, side), d) * smooth(0.3, 0.15, d) * k;
    p[0] *= 1 - 0.13 * dip;
    p[2] -= (0.027 * front - 0.008 * (1 - front)) * dip;
    // 左右の丸み。真ん中は布が渡るので、くぼませすぎない
    const e = ((side - 0.062) / 0.05) ** 2 + (d / 0.06) ** 2;
    p[2] += 0.009 * k * front * Math.exp(-e);
  };
}

/** 仕立ての上着の、腰の絞り（体の線ではなく、服の裁ち方）。書いていない型は、まっすぐ落とす */
const DARTS: Partial<Record<string, number>> = { suit: 0.075, three: 0.07, blazer: 0.06, tweed: 0.045, trench: 0.17 };
/**
 * 上着を胸からまっすぐ落とす。型紙は胸の下や腰で体に沿っているので、胸の張りと裾の幅を結んだ線まで外へ出し、
 * 服の形を保つ。k は腰の絞り
 */
function hang(r: Raw, b: Record<string, V3>, k: number, shape: ((p: V3) => void) | null = null): Raw {
  const pos = r.pos.slice(),
    sk = r.sk.slice(),
    wt = r.wt.slice(),
    zc = b.hips[2],
    high = b.torso[1] + 0.07,
    low = b.legL1[1],
    chest = girth(r, zc, b.torso[1] + 0.02, high + 0.04, TOPS),
    hip = girth(r, zc, low - 0.04, low + 0.02, TOPS);
  for (let i = 0; i < pos.length / 3; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2] - zc];
    if (y > high || !within(TOPS, r.uv[i * 2], r.uv[i * 2 + 1]) || armShare(sk, wt, i * 4) > 0.3) continue;
    const S = [...sk.subarray(i * 4, i * 4 + 4)],
      W = [...wt.subarray(i * 4, i * 4 + 4)];
    unwaist(S, W, smooth(low, high, y));
    sk.set(S, i * 4);
    wt.set(W, i * 4);
    const t = (high - y) / (high - low);
    if (t > 1) continue;
    const a = Math.atan2(x, z),
      was = Math.hypot(x, z),
      line = THREE.MathUtils.lerp(chest(a) + 0.004, hip(a), t ** 1.3) * (1 - waistAt(y - b.spine[1], k)),
      // 上は胸の丸みへ、下は裾の形へ、なめらかにつなぐ
      rad = THREE.MathUtils.lerp(was, line, smooth(0, 0.25, t) * (1 - smooth(0.85, 1, t)));
    pos[i * 3] = Math.sin(a) * rad;
    pos[i * 3 + 2] = zc + Math.cos(a) * rad;
  }
  if (shape)
    for (let i = 0; i < pos.length / 3; i++) {
      const [u, v] = [r.uv[i * 2], r.uv[i * 2 + 1]];
      if (!(within(TOPS, u, v) || within(INNER, u, v) || within(INNER2, u, v)) || armShare(sk, wt, i * 4) > 0.5)
        continue;
      const q: V3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      shape(q);
      pos.set(q, i * 3);
    }
  const o = facing({ ...r, pos, sk, wt }),
    nor = r.nor.slice();
  for (let i = 0; i < nor.length / 3; i++)
    if (within(TOPS, r.uv[i * 2], r.uv[i * 2 + 1])) for (const k of [0, 1, 2]) nor[i * 3 + k] = o.nor[i * 3 + k];
  return { ...r, pos, sk, wt, nor };
}

const [TORSO, NECK, HEAD] = ['torso', 'neck', 'head'].map((n) => BONES.indexOf(n));
const skinAt = (u: number, v: number) =>
  (u > 0.4375 && u < 0.75 && v < 0.3125) || (u < 0.25 && v > 0.4375 && v < 0.6875);
/** 首の骨に付いた襟もとと肌を、胴へ付け直す。隣の点と骨が違うと、体に着せたときに裂ける。上へ行くほど首に従わせる */
function settle(r: Raw, ny: number) {
  for (let i = 0; i < r.pos.length / 3; i++) {
    const k = 1 - smooth(ny + 0.015, ny + 0.05, r.pos[i * 3 + 1]);
    // 元の肌はそのまま。首の側の面は、体に着せるときに省かれる
    if (
      !k ||
      (skinAt(r.uv[i * 2], r.uv[i * 2 + 1]) && Math.hypot(r.uv[i * 2] - SKIN[0], r.uv[i * 2 + 1] - SKIN[1]) > 1e-4)
    )
      continue;
    let w = 0,
      to = -1;
    for (let j = i * 4; j < i * 4 + 4; j++) {
      if (r.sk[j] === TORSO) to = j;
      if (r.sk[j] !== NECK && r.sk[j] !== HEAD) continue;
      w += r.wt[j] * k;
      r.wt[j] *= 1 - k;
      if (to < 0 && k === 1) r.sk[(to = j)] = TORSO;
    }
    if (!w) continue;
    // 胴の枠が無ければ、いちばん軽い枠を譲る
    if (to < 0) {
      to = i * 4;
      for (let j = to; j < i * 4 + 4; j++) if (r.wt[j] < r.wt[to]) to = j;
      r.sk[to] = TORSO;
    }
    r.wt[to] += w;
  }
}

/** 部位の服を合わせて、形と貼り絵を作る */
export function* sewing(name: string, cloth: (name: string) => Cloth): Generator<void, Sewn> {
  const { cut, outfit, on } = parts(name),
    top = on.top ? garment(on.top) : null,
    low = on.bottom ? garment(on.bottom) : null,
    neck = on.neck ? garment(on.neck) : null,
    base = topOf(name.slice(2)),
    // 体に沿うのは、ベストとパンツだけ。仕立ての上着は胸から落とし、くだけた上着は箱形にする（mold）
    fit = (c: Cloth, shell = false) => ({ ...c, raw: cinch(c.raw, c.bones, NIP[cut as 'f' | 'm'], shell) }),
    dart = (DARTS[top?.trench ? 'trench' : base] ?? 0) * (cut === 'f' ? 1 : 0.6),
    A0 = cloth(baseOf(name)),
    A = top?.style
      ? A0
      : base === 'vest'
        ? fit(A0, true)
        : { ...A0, raw: hang(fit(A0).raw, A0.bones, dart, cut === 'f' ? bustline(A0.raw, A0.bones, 1) : null) },
    B = fit(cloth(`${cut}-${low ? (low.from ?? 'suit') : outfit}`)),
    /** 上着とパンツが同じ一式か */ same = baseOf(name) === `${cut}-${low ? (low.from ?? 'suit') : outfit}`,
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
  yield;
  const form = top && (top.style || top.short !== undefined) ? mold(A, B, top, hem) : null,
    style = top?.style;
  if (form) ({ hem } = form);
  const mapSleeve = sleeveMap(A.raw, b),
    slim = slimmer(
      A.raw,
      b,
      SLEEVES[!style ? 'trim' : style.short ? 'short' : top!.loose || top!.quilt || top!.home ? 'wide' : 'easy'].map(
        (v) => v + (cut === 'm' ? 0.004 : 0),
      ),
    ),
    /** 素肌の腕の太さまで細める */ toArm = slimmer(A.raw, b, [0.037, 0.03, 0.022]),
    toSleeve = (o: Point) => {
      mapSleeve(o);
      slim(o, style?.short ? CUFF : 9);
    },
    size = { ny: b.neck[1], nz: b.neck[2], hem, zc: b.hips[2], tuck: b.legL1[1] + 0.07 },
    /** ネクタイや蝶ネクタイを締めるなら、襟を閉じる */ shut = tie || bow,
    /** 首の高いニット。首が見えるように、襟を低くする */ knit = !style && baseOf(name).endsWith('-tweed'),
    cami = !!top?.cami,
    shirt = !style && !knit && !cami,
    tops = (u: number, v: number) => within(TOPS, u, v),
    inner = (u: number, v: number) => within(INNER, u, v),
    skin = skinAt,
    /** 襟と、背中の上着の縁を下げて、うなじを見せる */
    lower = (o: Point) => {
      const y = o.p[1],
        low = size.ny - 0.006;
      if (y < low || Math.abs(o.p[0]) > 0.11) return;
      // 立体の襟を載せる上着は、首まわりの縁を襟の中へ隠す
      if (!style && LAPEL[base] && (tops(...o.uv) || inner(...o.uv)))
        o.p[1] = low + (y - low) * (tops(...o.uv) ? 0.08 : 0);
      else if (tops(...o.uv)) o.p[1] = low + (y - low) * (o.p[2] < size.nz + 0.03 ? 0.4 : 0.7);
      else if (knit && inner(...o.uv)) o.p[1] = low + (y - low) * 0.3;
    },
    patchwork = (take: (u: number, v: number) => boolean, low: number, high: number) => {
      const q = new Sewing();
      q.take(A.raw, take);
      return new Surface(q.done(), size.ny - low, size.ny + high);
    },
    flesh = patchwork(skin, 0.12, 0.04),
    jewel = on.necklace && garment(on.necklace),
    front = style || cami ? null : patchwork(inner, 0.32, 0.03),
    bib = shirt && front ? bibOf(front, flesh, size) : null;
  yield;
  W.take(
    A.raw,
    (u, v, y, z, x) =>
      !pants(u, v) &&
      // ネクタイは、首もとに自分で選んだときだけ締める
      (tie || !knot(u, v)) &&
      !(on.shoes && within(SHOE, u, v)) &&
      // 仕立て直す上着は、布と中のシャツを後で作る
      !((style || cami) && (tops(u, v) || inner(u, v))) &&
      !(cami && within(INNER2, u, v)) &&
      // 上着に隠れる胸と肩の肌は作らない。腕を組むと布から透け出る
      !(style && skin(u, v) && Math.abs(x) < 0.17 && y < size.ny - 0.03 && y > size.ny - 0.22) &&
      // シャツの下の首の付け根の肌は、襟と一緒に作り直す
      !(
        !knit &&
        skin(u, v) &&
        Math.abs(x) < 0.1 &&
        y > size.ny - 0.12 &&
        y < size.ny + 0.03 &&
        (shirt || z > size.nz || y > size.ny - 0.015)
      ) &&
      // 上着に隠れるシャツの肩は作らない。腕を組むと、襟もとから突き出る
      !(shirt && LAPEL[base] && inner(u, v) && Math.abs(x) > 0.072 && Math.abs(x) < 0.25) &&
      // シャツの高い襟は外し、低い襟を付け直す
      !(
        shirt &&
        inner(u, v) &&
        ((z > size.nz + 0.01
          ? Math.abs(x) < 0.07 && y > size.ny - 0.066
          : Math.abs(x) < 0.062 && y > size.ny - 0.012) ||
          (Math.abs(x) < 0.095 && y > size.ny + 0.012))
      ),
    (o) => {
      form?.shape(o);
      toSleeve(o);
      if (!style) lower(o);
      // ベストの下のシャツは、合わせのすき間から出ないように奥へ下げる
      if (base === 'vest' && inner(...o.uv) && o.p[2] > size.nz)
        o.p[2] -= 0.014 * smooth(size.ny - 0.17, size.ny - 0.22, o.p[1]);
      // ベストの肩は、シャツの肩から浮かせる。同じ高さだと、腕を組んだときにシャツが破れ出る
      if (
        base === 'vest' &&
        o.p[1] > size.ny - 0.24 &&
        (tops(...o.uv) || inner(...o.uv)) &&
        armShare(o.sk, o.wt) < 0.5
      ) {
        const k = (tops(...o.uv) ? 0.007 : -0.007) * smooth(size.ny - 0.24, size.ny - 0.17, o.p[1]);
        for (const i of [0, 1, 2]) o.p[i] += o.n[i] * k;
      }
      // 低い襟と胸当ての下になる元のシャツは、縁が破れて見えないように奥へ下げる
      if (bib && (inner(...o.uv) || within(INNER2, ...o.uv)) && o.p[2] > size.nz) {
        const k = smooth(size.ny - 0.125, size.ny - 0.095, o.p[1]) * smooth(0.11, 0.088, Math.abs(o.p[0]));
        o.p[2] -= k * Math.max(0, o.p[2] - bib.zs(o.p[0], o.p[1]) + (shut ? 0.005 : 0.018));
      }
      // 上着に隠れる肩の肌は、布から透け出ないように奥へ下げる
      if (style && skin(...o.uv) && o.p[1] < size.ny + 0.012 && o.p[1] > size.ny - 0.2) {
        const k = 0.036 * smooth(0.05, 0.075, Math.abs(o.p[0])) - 0.003;
        for (const i of [0, 1, 2]) o.p[i] -= o.n[i] * k;
      }
      // 部屋では靴を脱いで、白い靴下
      if (top?.home && o.p[1] < b.legL2[1] && !tops(...o.uv)) {
        o.uv[0] = TIGHTS[0] + 0.05;
        o.uv[1] = TIGHTS[1] + 0.045;
      }
    },
  );
  yield;
  if (top && style) {
    const cut1 = new Sewing();
    // 細かく割った身頃は、型紙ごとに1度だけ作る。同じ型紙の上着はみな、これを曲げて使う
    let fine = FINE.get(A.raw);
    if (!fine) {
      const flat = new Sewing();
      flat.take(A.raw, tops);
      yield;
      FINE.set(A.raw, (fine = dense(flat.done())));
      yield;
    }
    /** 羽織る・出して着るシャツは、裾を脇で丸く切り上げて、前と後ろを長く垂らす */
    const tail = top.loose && style.collar !== 'crew' ? tailOf(top, size) : null;
    const bust = cut === 'f' ? bustline(A.raw, b, top.loose || top.quilt ? 0.85 : 1) : null;
    cut1.take(fine, tops, (o) => {
      form!.shape(o);
      toSleeve(o);
      if (bust && armShare(o.sk, o.wt) < 0.5) bust(o.p);
      // 裾の線で切れるように、布を少し長くしておく
      if (tail && armShare(o.sk, o.wt) < 0.5) o.p[1] -= 0.022 * smooth(size.hem + 0.12, size.hem, o.p[1]);
    });
    yield;
    const whole = facing(cut1.done());
    yield;
    const gap = gapOf(top, size),
      rest = form!.rest,
      opened = part(
        whole,
        (y) => Math.max(0, gap(y) - rest(y)),
        new Surface(whole, hem - 0.03, size.ny + 0.03),
        size.nz,
      );
    yield;
    const cloth1 = tail ? snip(opened, (p, sleeve) => (sleeve ? 1 : tail.keep(p))) : opened;
    yield;
    if (tail) {
      const trunk = new Sewing();
      trunk.take(cloth1, (u, v) => u < TOPS[2] && v < SLEEVE[1]);
      hemline(W, new Surface(trunk.done(), hem - 0.01, hem + 0.16), top, size, tail);
      yield;
    }
    W.take(cloth1, () => true);
    yield;
    yield* trim(W, new Surface(cloth1, hem - 0.01, size.ny + 0.03), flesh, top, size, (y) => Math.max(rest(y), gap(y)));
  }
  yield;
  let chestSkin: Surface | null = null;
  if (cami) {
    const cloths = (u: number, v: number) => tops(u, v) || inner(u, v),
      floor = size.ny - 0.19,
      [body, all, legs] = [new Sewing(), new Sewing(), new Sewing()];
    all.take(A.raw, cloths);
    legs.take(B.raw, pants);
    yield;
    // 肩と胸の肌は、体を覆っているシャツとベストの面を、体の太さまで縮めて作る
    body.take(
      A.raw,
      (u, v, y, _, x) =>
        (cloths(u, v) || within(INNER2, u, v)) &&
        y > floor &&
        !(Math.abs(x) < 0.06 && y > size.ny - 0.01) &&
        !(Math.abs(x) < 0.1 && y > size.ny + 0.014),
      (o) => {
        const k = tops(...o.uv) ? 0.0165 : 0.0125;
        if (armShare(o.sk, o.wt) > 0.5) toArm(o);
        else for (const i of [0, 1, 2]) o.p[i] -= o.n[i] * k;
        o.uv = [...SKIN];
      },
    );
    yield;
    const bare = facing(body.done());
    // 胸元の正面は、後でなめらかな形を張る
    W.take(bare, (_u, _v, y, z, x) => !(Math.abs(x) < 0.098 && z > size.nz && y > size.ny - 0.172));
    yield;
    camisole(
      W,
      new Surface(all.done(), hem - 0.02, size.ny + 0.03),
      (chestSkin = new Surface(bare, floor, size.ny + 0.03)),
      new Surface(legs.done(), hem - 0.2, size.ny - 0.2),
      size,
      b.legL1[1] - 0.055,
      cut === 'f',
    );
    // パンツを広げ始めるのは、裾より下から
    hem = Math.min(hem, b.legL1[1] - 0.055);
  }
  yield;
  /** 襟ぐりから肌が見える服か */ const near = !!(cami || style?.bare);
  const open =
    style || cami
      ? throat(W, flesh, size, size.ny - (cami ? 0.176 : 0.118), near ? 0.002 : 0.007, chestSkin, cut === 'f')
      : null;
  if (cami || style?.short) bareArms(W, b, cut === 'm' ? 0.006 : 0, cami ? -0.158 : 0.3);
  yield;
  if (front && knit) {
    crew(W, front, flesh, size);
    if (jewel) pendant(W, front, flesh, jewel, size, 0.075, 0.006);
  } else if (front) {
    const wide = !!jewel && !shut,
      bare = shirtCollar(W, front, flesh, size, shut, base === 'vest' ? 0.2 : 0.3, wide, !!LAPEL[base]);
    yield;
    if (LAPEL[base] && !shut) shirtFront(W, front, cut, base, LAPEL[base]!, size, size.ny - buttonOf(size, shut, wide));
    if (jewel) pendant(W, front, flesh, jewel, size, shut ? 0.075 : 0.05, shut ? 0.007 : 0.0022, wide ? bare : null);
  } else if (jewel) {
    // 襟ぐりの広い服なら肌の上に、中のシャツがあればその上に載せる
    pendant(W, flesh, flesh, jewel, size, near && !cami ? 0.034 : 0.046, near ? 0.005 : 0.0185, near ? open : null);
  }
  yield;
  // 仕立ての上着の襟。身頃とは別の布で、上から重ねる
  const notch = style || cami ? null : LAPEL[base];
  if (notch && front) {
    const own = new Sewing();
    own.take(A.raw, tops, (o) => lower(o));
    const body = own.done();
    lapel(
      W,
      body,
      new Surface(body, size.ny - 0.42, size.ny + 0.03),
      cut,
      base,
      notch,
      size,
      bibOf(front, flesh, size).ring,
    );
  }
  yield;
  if (on.ring) finger(W, A.raw, b, garment(on.ring));
  if (on.shoes) shoes(W, A.raw, b, garment(on.shoes), !low?.skirt);
  if (top?.trench) {
    const own = new Sewing();
    own.take(A.raw, tops);
    trench(W, new Surface(own.done(), hem, b.neck[1] + 0.03), {
      ny: b.neck[1],
      nz: b.neck[2],
      zc: b.hips[2],
      hem,
      waist: b.spine[1] + 0.035,
      shoulder: Math.abs(b.armL1[0]),
    });
  }
  // ネクタイの無い一式には、スーツの物を借りて締める
  if (tie && bare)
    W.take(cloth(`${cut}-suit`).raw, knot, ({ p, n }) => {
      p[2] += 0.013;
      p[0] += n[0] * 0.002;
    });
  yield;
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
  /** バレル：ひざの外側へ丸くふくらませ、裾は締めすぎず、ゆるく落とす。内側は、足どうしがぶつからない分だけ */
  const barrel = (p: V3) => {
    const top = Math.min(hip - 0.03, hem - 0.005),
      t = THREE.MathUtils.clamp((top - p[1]) / (top - foot), 0, 1),
      out = p[0] > 0 === legs[0][0][0] > 0 ? legs[0] : legs[1],
      side = Math.sign(out[0][0]),
      from = p[0];
    if (!t) return;
    const swell = Math.sin(Math.PI * t ** 0.9) ** 0.85;
    thin(p, () => THREE.MathUtils.lerp(1, low?.from === 'coat' ? 1.62 : 1.3, t ** 1.2) + 0.5 * swell);
    p[0] += side * 0.034 * swell;
    // 内ももは、元の位置より内へは寄せない
    if ((p[0] - from) * side < 0) p[0] = from + (p[0] - from) * 0.35;
  };
  // 上の服を胸の下で寄せた分だけ、中に入るパンツの腰も寄せる。そのままだと、ベルトが上着を突き抜ける
  const waist = cut === 'f' && (style || LAPEL[base]) ? bustline(A.raw, b, 1) : null,
    tuckIn = (p: V3, n: V3) => {
      const k = smooth(hem + 0.01, hem + 0.06, p[1]);
      if (!waist || !k) return;
      const q: V3 = [p[0], p[1], p[2]];
      waist(q);
      p[0] += (q[0] - p[0] - n[0] * 0.006) * k;
      p[2] += (q[2] - p[2] - n[2] * 0.006) * k;
    };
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
      tuckIn(p, n);
      // どのパンツも、太ももから足首へ細くする。太い形の物は控えめに
      const wide = (low?.width ?? 1) > 1.1;
      if (low?.barrel) {
        barrel(p);
        return;
      }
      if (p[1] < hip - 0.08)
        thin(p, (y) => {
          const t = (hip - 0.08 - y) / (hip - 0.08 - foot);
          return THREE.MathUtils.lerp(1, wide ? 0.74 : 0.64, Math.min(1, t) ** 0.8);
        });
      // 太さを変えるのは、上着の裾より下から。上着の布を突き抜けない
      const from = Math.min(hip - 0.01, low?.width && low.width > 1 ? hem - 0.005 : 9);
      if (low?.width && p[1] < from)
        thin(p, () => THREE.MathUtils.lerp(1, low.width!, smooth(from, from - 0.15, p[1])));
      // 別の上着の下に入る所は、少し内側へ寄せる
      if (!same && p[1] > hem + 0.01) {
        const k = 0.005 * smooth(hem + 0.01, hem + 0.05, p[1]);
        p[0] -= n[0] * k;
        p[2] -= n[2] * k;
      }
    });
  yield;
  const raw = W.done();
  settle(raw, size.ny);
  yield;
  const canvas = yield* paint(
    cut,
    topOf(name.slice(2)),
    A,
    B,
    on,
    tie ? neck : null,
    tie && bare ? cloth(`${cut}-suit`) : null,
  );
  return {
    raw,
    canvas,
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
  } else if (kind === 'leather')
    // そでは無地のまま。淡いむらを重ねると、段々の線になって木目のように見える
    for (let i = across ? 42 : 0; i < 42; i++) {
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
}

/** 明るさ。糸の色を決める */
const bright = (hex: string) => {
  const [a, b, c] = rgb(hex);
  return (a * 0.3 + b * 0.59 + c * 0.11) / 255;
};
/** 縫い目の色。暗い布では少し明るく、明るい布では暗くする */
const seamOf = (hex: string) =>
  bright(hex) < 0.2 ? hexOf(rgb(hex).map((v) => v * 1.6 + 52)) : hexOf(rgb(hex).map((v) => v * 0.52));

/** 仕立て直す上着の布。無地に、着じわと縫い目を描く */
function canvasOf(g: G, t: Garment) {
  const S = g.canvas.width,
    f = (v: number) => v * S,
    skin = t.genre === '革',
    fill = (r: number[], c: string) => {
      g.fillStyle = c;
      g.fillRect(...(r.map(f) as [number, number, number, number]));
    },
    /** 引きつれたしわ。影の脇に、光る筋を添える */
    fold = (x0: number, y0: number, x1: number, y1: number, bend: number, w: number, k = 1, shine = true) => {
      const [mx, my] = [(x0 + x1) / 2 - (y1 - y0) * bend, (y0 + y1) / 2 + (x1 - x0) * bend],
        l = Math.hypot(x1 - x0, y1 - y0),
        [nx, ny] = [-(y1 - y0) / l, (x1 - x0) / l],
        leaf = (c: string, d: number, q: number) => {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(f(x0 + nx * d), f(y0 + ny * d));
          g.quadraticCurveTo(f(mx + nx * (d + q)), f(my + ny * (d + q)), f(x1 + nx * d), f(y1 + ny * d));
          g.quadraticCurveTo(f(mx + nx * (d - q)), f(my + ny * (d - q)), f(x0 + nx * d), f(y0 + ny * d));
          g.fill();
        };
      // iPhone の Safari は絵のぼかしを使えないので、太さを変えて重ね、縁をやわらげる
      for (const [q, c] of [
        [1.7, 0.22],
        [1.15, 0.36],
        [0.6, 0.42],
      ]) {
        leaf(`rgba(6,6,18,${(0.3 * k * c).toFixed(3)})`, 0, w * q);
        if (shine)
          leaf(`rgba(255,255,255,${((skin ? 0.16 : 0.13) * k * c).toFixed(3)})`, w * 1.15, w * (skin ? 0.75 : 0.6) * q);
      }
    };
  fill(TOPS, t.dye);
  if (t.sleeve) fill(SLEEVE, t.sleeve);
  const line = (P: [number, number][], w = 0.0011) => {
    g.strokeStyle = seamOf(t.dye);
    g.globalAlpha = 0.7;
    g.lineWidth = f(w);
    g.lineJoin = 'round';
    g.beginPath();
    P.forEach(([x, y]) => g.lineTo(f(x), f(y)));
    g.stroke();
    g.globalAlpha = 1;
  };
  // 前（中心 0.1094）と後ろ（中心 0.3281）
  for (const c of [0.1094, 0.3281])
    for (const m of [1, -1]) {
      const x = (q: number) => c + q * m;
      fold(x(0.052), 0.066, x(0.022), 0.098, 0.18 * m, 0.0021);
      fold(x(0.054), 0.092, x(0.03), 0.128, 0.2 * m, 0.0018, 0.8);
      fold(x(0.058), 0.176, x(0.02), 0.19, -0.14 * m, 0.0022);
      fold(x(0.054), 0.208, x(0.024), 0.214, 0.12 * m, 0.0019, 0.8);
      // 腰でたまった布の、縦のしわ
      for (let i = 0; i < 6; i++)
        fold(x(0.012 + i * 0.0105), 0.25 + (i % 2) * 0.012, x(0.014 + i * 0.0105), 0.292, 0.06 * m, 0.0016, 0.8);
    }
  // 背の切り替えと、わき
  line([
    [0.2656, 0.079],
    [0.3281, 0.083],
    [0.3906, 0.079],
  ]);
  if (!t.quilt)
    for (const c of [0.1094, 0.3281])
      for (const m of [1, -1])
        line(
          [
            [c + 0.0505 * m, 0.084],
            [c + 0.047 * m, 0.279],
          ],
          0.0009,
        );
  // そで。ひじの内側と、袖口の上にたまるしわ。腕を一周させたり光る筋を添えたりすると、曲げたときに継ぎ目に見えるので、短い影だけを散らす
  g.save();
  g.beginPath();
  g.rect(...(SLEEVE.map(f) as [number, number, number, number]));
  g.clip();
  for (const [a, y, l, k] of [
    [0.092, 0.335, 0.05, 0.4],
    [0.198, 0.345, 0.06, 0.55],
    [0.216, 0.37, 0.055, 0.5],
    [0.232, 0.335, 0.04, 0.4],
    [0.318, 0.35, 0.045, 0.4],
    [0.336, 0.375, 0.04, 0.4],
  ])
    fold(a, y, a + 0.01, y + l, -0.1, 0.0042, k, false);
  g.restore();
  if (!t.rib && !t.loose) {
    // 裾の帯と、袖口の帯
    line([
      [0, 0.279],
      [0.4375, 0.279],
    ]);
    g.strokeStyle = seamOf(t.sleeve ?? t.dye);
    g.globalAlpha = 0.7;
    g.beginPath();
    g.moveTo(f(0.364), f(SLEEVE[1]));
    g.lineTo(f(0.364), f(0.4375));
    g.stroke();
    g.globalAlpha = 1;
    // わきの裾は、ゴムで細かく寄せる
    if (t.style!.front === 'open')
      for (const c of [0.1094, 0.3281])
        for (const m of [1, -1])
          for (let i = 0; i < 9; i++)
            fold(c + m * (0.036 + i * 0.0042), 0.281, c + m * (0.0362 + i * 0.0042), 0.324, 0.02, 0.0013, 1.1);
  }
}
/** 部品の布見本（blouson.ts の SWATCH）を塗る */
function swatches(g: G, t: Garment) {
  const S = g.canvas.width,
    f = (v: number) => Math.round(v * S),
    own = !t.collar || t.collar === t.dye,
    C: Record<(typeof SWATCH)[number], string> = {
      tee: t.shirt ?? '#f4f4f2',
      dark: shade(t.dye, bright(t.dye) < 0.2 ? 0.45 : 0.4),
      metal: t.trench ? '#4a3626' : (t.zip ?? shade(t.dye, 0.7)),
      rib: t.rib ?? t.dye,
      collar: own ? t.dye : t.collar!,
      seam: seamOf(t.dye),
      cord: t.zip ?? '#e8eaee',
      teeth: t.zip ?? '#c8ced6',
    },
    w = 0.4688 / 8;
  SWATCH.forEach((c, i) => {
    const [x, y, h] = [f(0.4688 + w * i), f(0.875), f(0.125)];
    g.fillStyle = C[c];
    g.fillRect(x, y, f(w) + 1, h);
    if (c === 'rib')
      for (let k = 0; k < 8; k++) {
        g.fillStyle = 'rgba(0,0,10,.26)';
        g.fillRect(x + f((w * k) / 8), y, f(w / 20), h);
      }
    if (c === 'teeth')
      for (let k = 0; k < 24; k++) {
        g.fillStyle = 'rgba(0,0,10,.4)';
        g.fillRect(x, y + (h * k) / 24, f(w) + 1, h / 60);
      }
  });
  if (!t.trench) {
    // 切り替えの色やふくらみが、襟やポケットに乗らないように塗り直す
    g.fillStyle = t.dye;
    g.fillRect(f(CLOTH[0] - 0.002), f(CLOTH[1] - 0.004), f(CLOTH[2] + 0.004), f(CLOTH[3] + 0.008));
  }
}
/** つや出しの布の襟と、柄にうもれた襟の線を、下襟の形に沿って描く */
function lapels(g: G, t: Garment, cut: string) {
  const spec = LAPEL[t.from ?? ''];
  if (!spec || !(t.satin || t.print)) return;
  const S = g.canvas.width,
    // 型紙の倍率（1m が貼り絵のどれだけか）。長い外套だけ小さい
    k = t.from === 'coat' ? (cut === 'f' ? 0.3386 : 0.322) : 0.405,
    drop = dropOf(cut, spec.stance),
    v0 = 0.048 * k,
    pt = (x: number, q: number): [number, number] => [(0.109375 + x * k) * S, (v0 + drop * (1 - q) * k) * S],
    out = (q: number) => outline(spec, q),
    N = 50,
    edge = (m: number, to = 1) => {
      for (let i = 0; i <= N * to; i++) g.lineTo(...pt(m * out(i / N), i / N));
    };
  g.save();
  g.lineJoin = 'round';
  for (const m of [1, -1]) {
    if (t.satin) {
      g.beginPath();
      edge(m);
      for (let i = N; i >= 0; i--) g.lineTo(...pt(m * Math.max(0, 0.058 * (i / N) ** 0.9 - 0.02), i / N));
      g.closePath();
      // 斜めに流れる、つや出しの布の光
      const q = g.createLinearGradient(...pt(m * 0.02, 0.9), ...pt(m * 0.1, 0.35));
      q.addColorStop(0, t.satin);
      q.addColorStop(0.45, hexOf(rgb(t.satin).map((v) => v * 1.12 + 22)));
      q.addColorStop(0.7, t.satin);
      g.fillStyle = q;
      g.fill();
    }
    g.beginPath();
    edge(m);
    g.strokeStyle = bright(t.dye) < 0.2 ? 'rgba(170,176,196,.55)' : 'rgba(8,8,20,.62)';
    g.lineWidth = S * 0.0013;
    g.stroke();
    if (t.satin) continue;
    g.beginPath();
    g.moveTo(...pt(m * 0.05, 0.79));
    g.lineTo(...pt(m * out(0.752), 0.752));
    g.stroke();
  }
  g.restore();
}
/** トレンチでは、真ん中の1列のボタンを布で隠す（2列のボタンは blouson.ts） */
function hush(g: G, t: Garment) {
  const S = g.canvas.width;
  g.fillStyle = t.dye;
  g.fillRect(S * 0.1015, S * 0.1155, S * 0.0157, S * 0.085);
}

function* paint(
  cut: string,
  base: string,
  A: Cloth,
  B: Cloth,
  on: Closet['on'],
  tie: Garment | null,
  spare: Cloth | null,
): Generator<void, HTMLCanvasElement> {
  const top = on.top ? garment(on.top) : null,
    low = on.bottom ? garment(on.bottom) : null;
  const S = A.image.width,
    cv = Object.assign(document.createElement('canvas'), { width: S, height: S }),
    // 染め替えでは何度も画素を読む。描画装置の側に置くと、読むたびに止まる
    g = cv.getContext('2d', { willReadFrequently: true })!,
    copy = (from: Cloth, r: number[]) => {
      const k = from.image.width,
        q = r.map((v) => Math.round(v * S)) as [number, number, number, number],
        p = r.map((v) => Math.round(v * k)) as [number, number, number, number];
      g.clearRect(...q);
      g.drawImage(from.image, ...p, ...q);
    };
  g.drawImage(A.image, 0, 0);
  if (B.image !== A.image) copy(B, BOTTOM);
  if (spare) copy(spare, TIE);
  if (top) {
    const sleeved = !BARE.includes(top.from!),
      body = sleeved ? [0, 0, 0.4375, 0.3265] : TOPS;
    // 仕立て直す上着は、元の編み目を使わず、しわと縫い目から描く
    if (top.cami) {
      g.fillStyle = top.dye;
      g.fillRect(0, 0, S * TOPS[2], S * TOPS[3]);
    } else if (top.style) canvasOf(g, top);
    else dye(g, TOPS, top.dye);
    yield;
    if (top.from === 'three') dye(g, INNER2, shade2(top.dye));
    if (sleeved && top.sleeve && !top.style) dye(g, SLEEVE, top.sleeve);
    if (top.shirt && !top.style) {
      dye(g, INNER, top.shirt, false);
      if (!sleeved) dye(g, INNER2, top.shirt, false);
    }
    yield;
    if (top.print) {
      print(g, body, top.print, top.dye2 ?? top.dye);
      if (sleeved && !top.sleeve) print(g, SLEEVE, top.print, top.dye2 ?? top.dye, true);
    }
    yield;
    trims(g, top, sleeved);
    if (top.style || top.trench || top.cami) swatches(g, top);
    yield;
    lapels(g, top, cut);
    if (top.trench) hush(g, top);
    if (top.home) {
      g.fillStyle = '#eef1f7';
      g.fillRect(...(TIGHTS.map((v) => v * S) as [number, number, number, number]));
    }
  }
  yield;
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
  yield;
  // 小さな布見本。シャツの襟は、身ごろの色に合わせる
  if (base === 'double' && !top?.shirt) dye(g, INNER, '#f1f3f7', false);
  const px = (r: readonly number[], c: string) => {
      g.fillStyle = c;
      g.fillRect(
        ...([r[0] - 0.002, r[1] - 0.002, r[2] + 0.004, r[3] + 0.004].map((v) => v * S) as [
          number,
          number,
          number,
          number,
        ]),
      );
    },
    // 縞の間の、明るい地の色を拾う
    strip = g.getImageData(Math.round(S * 0.05), Math.round(S * 0.96), Math.round(S * 0.02), 1).data,
    linen = Array.from({ length: strip.length / 4 }, (_, i) => [...strip.subarray(i * 4, i * 4 + 3)]).sort(
      (p, q) => q[0] + q[1] + q[2] - p[0] - p[1] - p[2],
    )[2],
    ring = on.ring && garment(on.ring),
    chain = on.necklace && garment(on.necklace);
  if (!top?.style && !top?.cami && base !== 'tweed' && LAPEL[base]) shadeShirt(g, cut, LAPEL[base]!);
  px(SPOTS.shirt, hexOf(linen));
  px(SPOTS.stitch, hexOf(linen.map((v) => v * 0.66)));
  if (ring) {
    px(SPOTS.ring, ring.dye);
    px(SPOTS.gem, ring.dye2 ?? ring.dye);
  }
  if (chain) {
    px(SPOTS.chain, chain.dye);
    px(SPOTS.jewel, chain.dye2 ?? chain.dye);
  }
  if (on.shoes) {
    const t = garment(on.shoes),
      k = t.shoe!,
      C: Record<(typeof SHOES)[number], string> = {
        upper: t.dye,
        sole: k.sole,
        trim: k.cap ?? shade(t.dye, 0.86),
        lace: k.lace ?? t.dye,
        inner: shade(t.dye, 0.62),
        // スカートならタイツの色、パンツなら黒い靴下
        sock: low?.skirt ? low.skirt.tights : k.kind === 'pump' ? '#e2b79c' : '#2b2c34',
      };
    SHOES.forEach((c, i) => {
      g.fillStyle = C[c];
      g.fillRect(S * (0.2505 + 0.03 * i), S * 0.438, S * 0.03 + 1, S * 0.186);
    });
  }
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
    };
  const neck = on.neck && garment(on.neck);
  if (neck && /bow$/.test(on.neck!)) {
    const tint = neck.dye;
    const y = ny - 0.012,
      z = nz + 0.078;
    for (const s of [1, -1])
      put(
        'torso',
        new THREE.ConeGeometry(0.026, 0.05, 4, 1).rotateY(PI / 4),
        tint,
        [0.029 * s, y, z],
        [0, 0, (PI / 2) * s],
        [1, 1, 0.42],
      );
    put('torso', new THREE.SphereGeometry(0.0105, 10, 8), tint, [0, y, z + 0.005]);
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
  if (h.wrist === 'watch') {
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
      hand === 'tourbillon'
        ? '#24439a'
        : hand === 'goldwatch'
          ? '#f6ecca'
          : hand === 'blackwatch'
            ? '#15161a'
            : '#f4f6fa',
      [p[0] + 0.0332 * out, p[1], p[2]],
      r,
      [1, 1, 1],
      0,
    );
  }
  if (h.wrist === 'beads' || h.wrist === 'chain' || h.wrist === 'strap') {
    const [p, r] = wrist('L', 0.012),
      turn = new THREE.Euler(...r),
      n = h.wrist === 'beads' ? 17 : 26;
    if (h.wrist === 'strap')
      for (const i of [-1, 0, 1]) {
        const q = new THREE.Vector3(0, i * 0.0068, 0).applyEuler(turn);
        put(
          'handL',
          new THREE.TorusGeometry(0.0335, 0.0026, 8, 26).rotateX(PI / 2),
          h.dye,
          [p[0] + q.x, p[1] + q.y, p[2] + q.z],
          [r[0], r[1], r[2] + i * 0.05],
          [0.88, 1, 1.04],
          0.3,
        );
      }
    else
      for (let i = 0; i < n; i++) {
        const t = (i / n) * PI * 2,
          beads = h.wrist === 'beads',
          q = new THREE.Vector3(Math.cos(t) * 0.0315, 0, Math.sin(t) * 0.037).applyEuler(turn);
        put(
          'handL',
          beads
            ? new THREE.SphereGeometry(0.0062, 10, 8)
            : new THREE.TorusGeometry(0.0036, 0.0011, 5, 10).rotateY(-t).rotateX(i % 2 ? PI / 2 : 0),
          h.dye,
          [p[0] + q.x, p[1] + q.y, p[2] + q.z],
          r,
          [1, 1, 1],
          0.2,
        );
      }
  }
  if (h.wrist === 'bangle')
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

/** 一度に仕立てる */
export function sew(name: string, cloth: (name: string) => Cloth): Sewn {
  const g = sewing(name, cloth);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
