import * as THREE from 'three';
import type { Garment } from '../config/wear';
import type { Raw } from './hair';
import { BONES } from './motion';

/**
 * 上着の表に縫い付ける部品を作る。襟・前立て・ファスナー・ポケット・フード・ベルトなど。
 * どれも、仕上がった上着の面に沿わせ、近くの布の重みを写すので、体と一緒に曲がる
 */
export type V3 = [number, number, number];
/** 写している頂点。sk と wt は、付いて動く骨と重み */
export interface Point {
  p: V3;
  n: V3;
  uv: [number, number];
  sk: number[];
  wt: number[];
}
export interface Sewer {
  /** line は、輪郭線を出すか */ add(o: Point, line?: boolean): number;
  face(a: number, b: number, c: number): void;
}
/** 部品の色を塗っておく所 [左, 上, 幅, 高さ]。cloth だけは上着の中に置き、上着の染め替えに付いてくる */
export const CLOTH = [0.1915, 0.03, 0.022, 0.28];
const CELL = 0.4688 / 8;
export const SWATCH = ['tee', 'dark', 'metal', 'rib', 'collar', 'seam', 'cord', 'teeth'] as const;
/** 上着の種類によらず使える、小さな布見本。シャツの襟・その縫い目・金具・石 */
export const SPOTS = {
  shirt: [0.605, 0.576, 0.012, 0.04],
  stitch: [0.605, 0.624, 0.012, 0.02],
  ring: [0.727, 0.576, 0.012, 0.02],
  gem: [0.727, 0.602, 0.012, 0.02],
  chain: [0.727, 0.628, 0.012, 0.02],
  jewel: [0.727, 0.654, 0.012, 0.02],
} as const;
/** 靴の貼り絵の中の見本 */
export const SHOES = ['upper', 'sole', 'trim', 'lace', 'inner', 'sock'] as const;
/** 布見本の色か、貼り絵の場所を返す関数 */
export type Cloth = Dye | ((p: V3, u: number, v: number) => [number, number]);
export type Dye = (typeof SWATCH)[number] | (typeof SHOES)[number] | keyof typeof SPOTS | 'cloth';
const spot = (c: Dye, u: number, v: number): [number, number] => {
  if (c in SPOTS) {
    const q = SPOTS[c as keyof typeof SPOTS];
    return [q[0] + q[2] * (0.2 + 0.6 * u), q[1] + q[3] * (0.2 + 0.6 * v)];
  }
  if ((SHOES as readonly string[]).includes(c))
    return [0.2505 + 0.03 * (SHOES as readonly string[]).indexOf(c) + 0.006 + 0.018 * u, 0.45 + 0.16 * v];
  const r =
    c === 'cloth'
      ? CLOTH
      : [0.4688 + CELL * (SWATCH as readonly string[]).indexOf(c) + 0.004, 0.879, CELL - 0.008, 0.117];
  return [r[0] + r[2] * u, r[1] + r[3] * v];
};
/** a で 0、b で 1。a のほうが大きくてもよい */
export const smooth = (a: number, b: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const lerp = THREE.MathUtils.lerp;
/** 折れ線を、滑らかにたどる */
const curve = (P: V3[]) => {
  const c = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p)));
  return (t: number): V3 => c.getPoint(t).toArray() as V3;
};

/** 仕上がった布の面。正面の奥行きと、軸からの半径を測る */
export class Surface {
  private z: Float32Array;
  private readonly nx = 101;
  private readonly ny: number;
  private static readonly G = 0.004;
  private tris: number[] = [];
  constructor(
    readonly r: Raw,
    readonly low: number,
    readonly high: number,
  ) {
    const { G } = Surface,
      { nx } = this;
    this.ny = Math.ceil((high - low) / G) + 1;
    this.z = new Float32Array(nx * this.ny).fill(-9);
    const arms = new Set(['armL1', 'armL2', 'armR1', 'armR2', 'handL', 'handR'].map((n) => BONES.indexOf(n))),
      arm = (i: number) => {
        let w = 0;
        for (let k = 0; k < 4; k++) if (arms.has(r.sk[i * 4 + k])) w += r.wt[i * 4 + k];
        return w > 0.6;
      };
    const P = r.pos;
    for (let q = 0; q < r.index.length; q += 3) {
      const [a, b, c] = [r.index[q], r.index[q + 1], r.index[q + 2]];
      if (arm(a) && arm(b) && arm(c)) continue;
      this.tris.push(a, b, c);
      const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((i) => [P[i * 3], P[i * 3 + 1]]),
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + 0.2) / G)),
        i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) + 0.2) / G)),
        j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - low) / G)),
        j1 = Math.min(this.ny - 1, Math.floor((Math.max(ay, by, cy) - low) / G));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = i * G - 0.2,
            y = low + j * G,
            u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d,
            v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
          if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
          const z = u * P[a * 3 + 2] + v * P[b * 3 + 2] + (1 - u - v) * P[c * 3 + 2];
          this.z[j * nx + i] = Math.max(this.z[j * nx + i], z);
        }
    }
    this.fill();
  }
  /** 穴は左右からつないでうめ、段差をならす */
  private fill() {
    const { nx, z } = this,
      back = -0.02;
    for (let j = 0; j < this.ny; j++) {
      const ok = [...Array(nx).keys()].filter((i) => z[j * nx + i] > back);
      if (ok.length < 6) continue;
      for (let i = 0; i < nx; i++) {
        if (z[j * nx + i] > back) continue;
        const a = ok.filter((k) => k < i).pop(),
          b = ok.find((k) => k > i);
        if (a === undefined || b === undefined) z[j * nx + i] = z[j * nx + (a ?? b)!] - 0.004 * Math.abs(i - (a ?? b)!);
        else z[j * nx + i] = lerp(z[j * nx + a], z[j * nx + b], (i - a) / (b - a));
      }
    }
    const good = (j: number) => z[j * nx + 50] > back;
    for (let j = 0; j < this.ny; j++) {
      if (good(j)) continue;
      let k = 1;
      while (k < this.ny && !(j - k >= 0 && good(j - k)) && !(j + k < this.ny && good(j + k))) k++;
      const f = j - k >= 0 && good(j - k) ? j - k : Math.min(this.ny - 1, j + k);
      for (let i = 0; i < nx; i++) z[j * nx + i] = z[f * nx + i];
    }
    for (let n = 0; n < 3; n++) {
      const o = z.slice();
      for (let j = 1; j < this.ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const q = j * nx + i;
          z[q] = (o[q] * 2 + o[q - 1] + o[q + 1] + o[q - nx] + o[q + nx]) / 6;
        }
    }
  }
  /** 正面の布の奥行き */
  at(x: number, y: number) {
    const { nx, z } = this,
      f = Math.max(0, Math.min(nx - 1.001, (x + 0.2) / Surface.G)),
      g = Math.max(0, Math.min(this.ny - 1.001, (y - this.low) / Surface.G)),
      i = Math.floor(f),
      j = Math.floor(g),
      q = j * nx + i;
    return lerp(lerp(z[q], z[q + 1], f - i), lerp(z[q + nx], z[q + nx + 1], f - i), g - j);
  }
  /** 高さごとの、そこを横切る三角 */ private rows = new Map<number, number[]>();
  private level(y: number) {
    const k = Math.floor(y / 0.005);
    let L = this.rows.get(k);
    if (!L) {
      const P = this.r.pos,
        [lo, hi] = [k * 0.005, (k + 1) * 0.005];
      L = [];
      for (let q = 0; q < this.tris.length; q += 3) {
        const [a, b, c] = [0, 1, 2].map((j) => P[this.tris[q + j] * 3 + 1]);
        if (Math.min(a, b, c) <= hi && Math.max(a, b, c) >= lo) L.push(q);
      }
      this.rows.set(k, L);
    }
    return L;
  }
  /** 軸（0, y, zc）から向き a（0 が正面）へ出て、いちばん外の布までの長さ */
  reach(y: number, a: number, zc: number) {
    const P = this.r.pos,
      dx = Math.sin(a),
      dz = Math.cos(a);
    let far = 0;
    for (const q of this.level(y)) {
      // 高さ y での切り口の線分と、半直線との交わり
      const s: [number, number][] = [];
      for (let k = 0; k < 3; k++) {
        const i = this.tris[q + k] * 3,
          j = this.tris[q + ((k + 1) % 3)] * 3,
          [u, v] = [P[i + 1] - y, P[j + 1] - y];
        if (u < 0 === v < 0) continue;
        const t = u / (u - v);
        s.push([lerp(P[i], P[j], t), lerp(P[i + 2], P[j + 2], t) - zc]);
      }
      if (s.length < 2) continue;
      const side = s.map(([x, z]) => x * dz - z * dx);
      if (side[0] > 0 === side[1] > 0) continue;
      const t = side[0] / (side[0] - side[1]);
      far = Math.max(far, lerp(s[0][0], s[1][0], t) * dx + lerp(s[0][1], s[1][1], t) * dz);
    }
    return far;
  }
  /** 升目ごとの三角。近くの面だけを調べて、着替えを待たせない */
  private cells: Map<number, number[]> | null = null;
  private static readonly CELL = 0.02;
  private static cell = (x: number, y: number, z: number) => ((x + 128) * 256 + (y + 128)) * 256 + z + 128;
  private sort() {
    const m = new Map<number, number[]>(),
      P = this.r.pos,
      { CELL } = Surface;
    for (let q = 0; q < this.tris.length; q += 3) {
      const lo = [9, 9, 9],
        hi = [-9, -9, -9];
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++) {
          const v = P[this.tris[q + j] * 3 + k];
          lo[k] = Math.min(lo[k], v);
          hi[k] = Math.max(hi[k], v);
        }
      const [a, b] = [lo, hi].map((L) => L.map((v) => Math.floor(v / CELL)));
      for (let x = a[0]; x <= b[0]; x++)
        for (let y = a[1]; y <= b[1]; y++)
          for (let z = a[2]; z <= b[2]; z++) {
            const c = Surface.cell(x, y, z),
              L = m.get(c);
            if (L) L.push(q);
            else m.set(c, [q]);
          }
    }
    return m;
  }
  /** いちばん近い布の上の点。どの三角のどこか（重心座標）で返す */
  private near(p: V3): { t: number; k: V3 } {
    const cells = (this.cells ??= this.sort()),
      P = this.r.pos,
      { tris } = this,
      { CELL } = Surface,
      [cx, cy, cz] = p.map((v) => Math.floor(v / CELL)),
      seen = new Set<number>();
    let best = 1e9,
      t = 0,
      k: V3 = [1, 0, 0];
    for (let R = 0; R < 14; R++) {
      // 見つかった面より遠い升目は調べない
      if (best < ((R - 1) * CELL) ** 2 && R > 1) break;
      for (let x = -R; x <= R; x++)
        for (let y = -R; y <= R; y++)
          for (let z = -R; z <= R; z++) {
            if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== R) continue;
            for (const q of cells.get(Surface.cell(cx + x, cy + y, cz + z)) ?? []) {
              if (seen.has(q)) continue;
              seen.add(q);
              TRI.a.fromArray(P, tris[q] * 3);
              TRI.b.fromArray(P, tris[q + 1] * 3);
              TRI.c.fromArray(P, tris[q + 2] * 3);
              const d = TRI.closestPointToPoint(PT.fromArray(p), HIT).distanceToSquared(PT);
              if (d >= best || !TRI.getBarycoord(HIT, BARY)) continue;
              best = d;
              t = q;
              k = BARY.toArray() as V3;
            }
          }
    }
    return { t, k };
  }
  /** いちばん近い布の、貼り絵の位置 */
  print(p: V3): [number, number] {
    const { t, k } = this.near(p),
      o: [number, number] = [0, 0];
    for (let j = 0; j < 3; j++) for (const q of [0, 1]) o[q] += this.r.uv[this.tris[t + j] * 2 + q] * k[j];
    return o;
  }
  /** 首の付け根が、骨の高さよりどれだけ上か。肩の筋肉が高い体では、そのぶん襟を上げる */
  base(ny: number, zr: number) {
    for (let d = 0; d < 0.05; d += 0.004)
      if (this.reach(ny + d, Math.PI / 2, zr) < 0.062) return Math.max(0, d - 0.006);
    return 0.034;
  }
  /** 布の面から lift より内側にある点を、外へ出す */
  snap(p: V3, lift: number): V3 {
    const { t, k } = this.near(p),
      { pos, nor } = this.r,
      on = new THREE.Vector3(),
      n = new THREE.Vector3();
    for (let j = 0; j < 3; j++) {
      const i = this.tris[t + j] * 3;
      on.addScaledVector(HIT.fromArray(pos, i), k[j]);
      n.addScaledVector(HIT.fromArray(nor, i), k[j]);
    }
    n.normalize();
    const d = PT.fromArray(p).sub(on).dot(n);
    return d >= lift
      ? p
      : (PT.fromArray(p)
          .addScaledVector(n, lift - d)
          .toArray() as V3);
  }
  /** いちばん近い布の上へ寄せて、lift だけ浮かせる */
  onto(p: V3, lift: number): V3 {
    const { t, k } = this.near(p),
      on = new THREE.Vector3(),
      n = new THREE.Vector3();
    for (let j = 0; j < 3; j++) {
      const i = this.tris[t + j] * 3;
      on.addScaledVector(HIT.fromArray(this.r.pos, i), k[j]);
      n.addScaledVector(HIT.fromArray(this.r.nor, i), k[j]);
    }
    return on.addScaledVector(n.normalize(), lift).toArray() as V3;
  }
  /** 近くの布の重みを写す */
  bind(p: V3): { sk: number[]; wt: number[] } {
    const { t, k } = this.near(p),
      m = new Map<number, number>();
    for (let j = 0; j < 3; j++)
      for (let q = 0, i = this.tris[t + j] * 4; q < 4; q++) {
        const w = this.r.wt[i + q] * Math.max(0, k[j]);
        if (w) m.set(this.r.sk[i + q], (m.get(this.r.sk[i + q]) ?? 0) + w);
      }
    const L = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4),
      sum = L.reduce((a, q) => a + q[1], 0) || 1;
    while (L.length < 4) L.push([0, 0]);
    return { sk: L.map((q) => q[0]), wt: L.map((q) => q[1] / sum) };
  }
}
const clampTo = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const TRI = new THREE.Triangle(),
  PT = new THREE.Vector3(),
  HIT = new THREE.Vector3(),
  BARY = new THREE.Vector3();

const [TORSO, NECK] = ['torso', 'neck'].map((n) => BONES.indexOf(n));

/** 部品を縫い付ける人 */
export class Trimmer {
  constructor(
    private out: Sewer,
    readonly s: Surface,
    /** 裾が脚と一緒に揺れる服では、部品が沈まないように余分に浮かせる */ private plump = 0,
  ) {}
  /** 襟もとの部品を、胴の骨へまとめて付ける。首の骨を混ぜる割合を返す。点ごとに骨が違うと、体に着せたときに裂ける */
  pin: ((p: V3) => number) | null = null;
  /** 面の向きを決める。別々の布を、ひと続きの肌に見せる */
  turn: ((p: V3) => V3) | null = null;
  /** 点に付ける骨 */
  bind(p: V3) {
    if (!this.pin) return this.s.bind(p);
    const k = this.pin(p);
    return { sk: [TORSO, NECK, 0, 0], wt: [1 - k, k, 0, 0] };
  }
  /** 格子の布。f は横 u・縦 v（0〜1）から場所を返す。表は、u を右・v を下に見る側 */
  sheet(
    nu: number,
    nv: number,
    c: Cloth,
    f: (u: number, v: number) => V3,
    tile?: (u: number, v: number) => V3,
    line = false,
  ) {
    const P: THREE.Vector3[] = [],
      id: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(new THREE.Vector3(...f(i / nu, j / nv)));
    const at = (i: number, j: number) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const p = at(i, j).toArray() as V3,
          n = at(i, j + 1)
            .clone()
            .sub(at(i, j - 1))
            .cross(
              at(i + 1, j)
                .clone()
                .sub(at(i - 1, j)),
            )
            .normalize();
        if (!n.lengthSq()) n.set(0, 0, 1);
        if (this.turn) n.set(...this.turn(p)).normalize();
        const [tu, tv] = tile ? tile(i / nu, j / nv) : [i / nu, j / nv];
        id.push(
          this.out.add(
            {
              p,
              n: n.toArray() as V3,
              uv: typeof c === 'function' ? c(p, i / nu, j / nv) : spot(c, tu, tv),
              ...this.bind(p),
            },
            line,
          ),
        );
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = id[j * (nu + 1) + i],
          b = id[j * (nu + 1) + i + 1],
          d = id[(j + 1) * (nu + 1) + i],
          e = id[(j + 1) * (nu + 1) + i + 1];
        this.out.face(a, d, b);
        this.out.face(b, d, e);
      }
  }
  /** 正面の布に貼る四角。角は左上・右上・右下・左下（x, y）。edge は縁の線の太さ */
  patch(c: Dye, q: [number, number][], lift = 0.004, edge = 0.0016, line: Dye = 'seam') {
    const mid = [0, 1].map((k) => q.reduce((a, p) => a + p[k], 0) / 4),
      wide = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]),
      tall = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]),
      nu = Math.max(1, Math.ceil(wide / 0.014)),
      nv = Math.max(1, Math.ceil(tall / 0.014)),
      lay = (d: Dye, l: number, grow: number) =>
        this.sheet(nu, nv, d, (u, v) => {
          const g = (p: [number, number]) => [
              p[0] + Math.sign(p[0] - mid[0]) * grow,
              p[1] + Math.sign(p[1] - mid[1]) * grow,
            ],
            [a, b, e, f] = q.map(g),
            x = lerp(lerp(a[0], b[0], u), lerp(f[0], e[0], u), v),
            y = lerp(lerp(a[1], b[1], u), lerp(f[1], e[1], u), v);
          const p: V3 = [x, y, this.s.at(x, y) + l];
          // わきへ回り込む所は、布に沈まないように浮かせる
          return this.s.snap(p, l * 0.95 + this.plump);
        });
    if (edge) lay(line, lift - 0.0012, edge);
    lay(c, lift, 0);
  }
  /** 正面の線。w は太さ */
  line(c: Cloth, P: [number, number][], w: number, lift = 0.004) {
    // 折れ線を細かく分け、切れ目のない1本の帯にする
    const Q: [number, number][] = [P[0]];
    for (let i = 1; i < P.length; i++) {
      const [a, b] = [P[i - 1], P[i]],
        n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.008));
      for (let k = 1; k <= n; k++) Q.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
    }
    const n = Q.length - 1;
    this.sheet(2, n, c, (u, v) => {
      const i = Math.round(v * n),
        [a, b] = [Q[Math.max(0, i - 1)], Q[Math.min(n, i + 1)]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        k = (u - 0.5) * w,
        x = Q[i][0] - ((b[1] - a[1]) / l) * k,
        y = Q[i][1] + ((b[0] - a[0]) / l) * k;
      return this.s.snap([x, y, this.s.at(x, y) + lift], lift * 0.95 + this.plump);
    });
  }
  /** 丸い留め具 */
  stud(c: Dye, x: number, y: number, r: number, lift = 0.0065) {
    const o = this.s.snap([x, y, this.s.at(x, y)], lift + this.plump);
    for (const [d, k, l] of [
      ['dark', 1.28, -0.0008],
      [c, 1, 0.0004],
    ] as [Dye, number, number][])
      this.sheet(10, 2, d, (u, v) => {
        const a = -u * Math.PI * 2,
          q = r * k * v,
          px = o[0] + Math.cos(a) * q,
          py = o[1] + Math.sin(a) * q;
        return [px, py, o[2] + l + (1 - v) * r * 0.25 + (this.s.at(px, py) - this.s.at(o[0], o[1])) * 0.7];
      });
  }
  /** 線に沿う細い管。鎖や指輪に使う */
  tube(c: Dye, at: (t: number) => V3, size: number | ((t: number) => number), n: number, shut = false) {
    const P = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...at(i / n)));
    this.sheet(n, 6, c, (u, v) => {
      const i = Math.round(u * n),
        d = P[shut ? (i + 1) % n : Math.min(n, i + 1)]
          .clone()
          .sub(P[shut ? (i - 1 + n) % n : Math.max(0, i - 1)])
          .normalize(),
        s = new THREE.Vector3(0.13, 0.9, 0.41).cross(d).normalize(),
        t = d.clone().cross(s),
        a = -v * Math.PI * 2,
        r = typeof size === 'number' ? size : size(u);
      return P[i]
        .clone()
        .addScaledVector(s, Math.cos(a) * r)
        .addScaledVector(t, Math.sin(a) * r)
        .toArray() as V3;
    });
  }
  /** 小さな粒。石やパール */
  bead(c: Dye, o: V3, r: V3) {
    this.sheet(14, 9, c, (u, v) => {
      const a = u * Math.PI * 2,
        b = v * Math.PI;
      return [
        o[0] + Math.sin(a) * Math.sin(b) * r[0],
        o[1] + Math.cos(b) * r[1],
        o[2] + Math.cos(a) * Math.sin(b) * r[2],
      ];
    });
  }
}

/** 体の寸法 */
export interface Size {
  /** 首の付け根の高さと前後 */ ny: number;
  nz: number;
  /** 裾 */ hem: number;
  /** 胴の軸の前後 */ zc: number;
  /** 中のシャツを、パンツに入れる高さ */ tuck?: number;
}
/** 前の開きの半分の幅。前を開けて着る物は裾まで開き、閉じる物は首もとだけ開く */
export const gapOf = (g: Garment, { ny, hem }: Size) => {
  const top = 0.036 * smooth(ny - 0.075, ny - 0.02, 9);
  if (g.style?.front === 'none') return () => 0;
  return (y: number) =>
    g.style?.front === 'open'
      ? 0.04 + 0.012 * smooth(ny - 0.16, ny - 0.03, y) + (g.loose ? 0.03 : 0.008) * smooth(ny - 0.18, hem, y)
      : top * smooth(ny - (g.style?.collar === 'rib' ? 0.05 : 0.075), ny - 0.015, y);
};

/** 出して着るシャツの裾の形 */
export interface Tail {
  /** 向き a での、裾の高さ */ line: (a: number) => number;
  /** 布を残す所で正 */ keep: (p: V3) => number;
  /** 前の割れの、頂点の高さ。割れの無い服では null */ slit: number | null;
}
/** 裾の割れの、前立ての側の端と、裾での幅 */
const SLIT = { x: 0.0175, wide: 0.03, tall: 0.085 };
export function tailOf(g: Garment, { hem, zc }: Size): Tail {
  const polo = g.style?.front === 'half',
    rise = polo ? 0.018 : 0.062,
    line = (a: number) => hem + rise * Math.abs(Math.sin(a)) ** 2.4,
    slit = g.style?.front === 'snap' ? hem + SLIT.tall : null;
  return {
    line,
    slit,
    keep: ([x, y, d]) => {
      const low = y - line(Math.atan2(x, d - zc));
      if (slit === null || d < zc || y > slit || x < SLIT.x) return low;
      // いちばん下のボタンから、前が山の形に割れる
      return Math.min(low, Math.max(SLIT.x - x, x - SLIT.x - (SLIT.wide * (slit - y)) / SLIT.tall));
    },
  };
}
/** 裾の縁。三つ折りの厚みと、ぐるりと走る縫い目。s は胴だけの面 */
export function hemline(out: Sewer, s: Surface, g: Garment, z: Size, tail: Tail) {
  const t = new Trimmer(out, s),
    { zc, hem } = z,
    open = g.style?.front === 'open' ? gapOf(g, z)(hem) + 0.006 : 0,
    front = s.reach(hem + 0.012, 0, zc) || 0.13,
    from = Math.atan2(open || (tail.slit ? SLIT.x + SLIT.wide + 0.001 : 0), front),
    to = Math.PI * 2 + Math.atan2(open ? -open : tail.slit ? SLIT.x : 0, front),
    N = 120,
    R = Array.from({ length: N + 1 }, (_, i) => {
      const a = lerp(from, to, i / N);
      return s.reach(tail.line(a) + 0.006, a, zc) || s.reach(tail.line(a) + 0.014, a, zc);
    }),
    // 測った半径のむらをならす
    even = R.map((_, i) => {
      const L = [-2, -1, 0, 1, 2].map((k) => R[Math.max(0, Math.min(N, i + k))]).filter((v) => v > 0);
      return L.reduce((a, v) => a + v, 0) / Math.max(1, L.length);
    }),
    at = (u: number, up: number, lift: number): V3 => {
      const a = lerp(from, to, u),
        f = Math.min(N - 0.001, Math.max(0, u * N)),
        i = Math.floor(f),
        r = lerp(even[i], even[i + 1], f - i) + lift;
      return [Math.sin(a) * r, tail.line(a) + up, zc + Math.cos(a) * r];
    },
    c: Cloth = (p) => s.print(p);
  // 表 → 縁 → 裏
  t.sheet(
    N,
    4,
    c,
    (u, v) => {
      const k = Math.round(v * 4);
      return at(u, [0.012, 0.005, -0.0015, -0.0015, 0.012][k], [0.0006, 0.0024, 0.0018, -0.0018, -0.003][k]);
    },
    undefined,
    true,
  );
  // 縫い目は、糸の目が見える点線にする
  const n = 92;
  for (let i = 0; i < n; i++)
    t.sheet(1, 1, 'seam', (u, v) => at((i + 0.2 + u * 0.58) / n, 0.0098 - v * 0.0016, 0.0032 - v * 0.0004));
}

/** くだけた上着の部品をすべて付ける。body は肌（首まわり）の面 */
export function* trim(
  out: Sewer,
  s: Surface,
  body: Surface,
  g: Garment,
  z: Size,
  /** 首もとの布の縁の、真ん中からの幅 */ edge: (y: number) => number,
): Generator<void, void> {
  const st = g.style!,
    t = new Trimmer(out, s, g.loose ? 0.004 : 0),
    { ny, nz, hem } = z,
    e = gapOf(g, z),
    /** 柄物は、前立てと襟にも身頃と同じ柄を通す */
    fabric: Cloth = /^(stripe|check|tartan|gingham|denim)$/.test(g.print ?? '')
      ? ([x, y]) => s.print([x + 0.045, y, s.at(x + 0.045, y)])
      : 'cloth',
    own: Cloth = g.collar && g.collar !== g.dye ? 'collar' : fabric === 'cloth' ? fabric : (p) => s.print(p),
    /** かぶって着る丸首。首の輪から胸の上までを、身頃と同じ布で作る */ round =
      st.front === 'none' && st.collar === 'crew',
    both = (f: (m: 1 | -1) => void) => {
      f(1);
      f(-1);
    },
    /** 左右で同じ物を貼る。左右を返したら、角の順も返す */
    pair = (
      f: (put: (c: Dye, q: [number, number][], lift?: number, edge?: number, line?: Dye) => void, m: 1 | -1) => void,
    ) =>
      both((m) =>
        f(
          (c, q, ...o) =>
            t.patch(c, m > 0 ? q : ([q[1], q[0], q[3], q[2]].map(([x, y]) => [-x, y]) as [number, number][]), ...o),
          m,
        ),
      );

  /** 前の割れの頂点 */ const slit = g.loose ? tailOf(g, z).slit : null;
  // --- 中のシャツ。丸首 ---
  const zr = nz + 0.012,
    up = body.base(ny, zr),
    neck = (a: number): V3 => {
      const f = 0.5 + 0.5 * Math.cos(a),
        y = ny + lerp(0.016 + up, -0.024 + up * 0.3, f ** 1.6),
        r =
          Math.max(0.03, Math.min(body.reach(y, a, zr), 1 / Math.hypot(Math.sin(a) / 0.062, Math.cos(a) / 0.09))) +
          0.009;
      return [Math.sin(a) * r, y, zr + Math.cos(a) * r];
    },
    ring = Array.from({ length: 41 }, (_, i) => neck((i / 40 - 0.5) * Math.PI * 2)),
    // 測った半径のむらをならす
    even = ring.map((_, i) => {
      const L = [-2, -1, 0, 1, 2].map((k) => ring[(i + k + 40) % 40]);
      return [0, 1, 2].map((k) => L.reduce((a, p) => a + p[k], 0) / 5) as V3;
    }),
    loop = (a: number): V3 => {
      const f = ((a / (Math.PI * 2) + 1.5) % 1) * 40,
        i = Math.floor(f);
      return [0, 1, 2].map((k) => lerp(even[i][k], even[(i + 1) % 41][k], f - i)) as V3;
    };
  if (!st.bare || round) {
    const dye: Dye = round ? 'cloth' : 'tee';
    // 首のまわりの縁
    if (round)
      // 首の輪から肩と胸へ、身頃の上に布を重ねて、型紙の V の形を隠す
      t.sheet(48, 8, dye, (u, v) => {
        const a = (u - 0.5) * Math.PI * 2,
          [x, y, d] = loop(a),
          k = 1 + 0.06 + 0.95 * v;
        return s.snap([x * k, y - 0.004 - 0.05 * v * v, zr + (d - zr) * k], lerp(0.005, 0.0016, v));
      });
    t.sheet(40, 3, dye, (u, v) => {
      const a = (u - 0.5) * Math.PI * 2,
        [x, y, d] = loop(a),
        k = 1 + 0.05 * Math.sin(v * Math.PI) + 0.1 * v;
      return [x * k, y + 0.008 - 0.02 * v, zr + (d - zr) * k];
    });
    t.sheet(12, 22, dye, (u, v) => {
      const q = u * 2 - 1,
        [x0, y0] = loop(q * 1.15),
        x = lerp(x0, q * 0.085, smooth(0, 0.35, v)),
        // 前を開けて着る物は、中のシャツの裾をパンツに入れる。上と同じ丈で切れて見えるのを防ぐ
        y = lerp(y0 - 0.004, round ? ny - 0.12 : Math.max(hem + 0.006, st.front === 'open' ? (z.tuck ?? 0) : 0), v),
        skin = y > ny - 0.09 ? body.at(x, y) + 0.0135 : -9,
        under = s.at(x, y) - (round ? lerp(-0.003, 0.003, smooth(0.75, 1, v)) : lerp(0.013, 0.006, smooth(0.6, 1, v))),
        d = lerp(Math.max(skin, loop(q * 1.15)[2]), Math.max(under, y > ny - 0.08 ? skin : -9), smooth(0, 0.16, v));
      return [x, y, d];
    });
  }

  yield;
  // --- 前 ---
  const top = ny - (st.front === 'open' ? 0.03 : st.collar === 'rib' ? 0.052 : st.collar === 'crew' ? 0.044 : 0.07);
  // 型紙の前の合わせ目を、裏から1枚の布でふさぐ
  if (st.front !== 'open')
    t.line(
      fabric,
      [
        [0, top + (st.front === 'none' ? 0.004 : st.front === 'half' ? -0.08 : -0.004)],
        [0, slit ?? hem + 0.009],
      ],
      0.056,
      // 前に何も重ねない服では、合わせ目の輪郭線より外へ出して隠す
      st.front === 'none' || st.front === 'half' ? 0.0072 : 0.0016,
    );
  if (st.front === 'none') {
    // かぶって着る服は、前に何も付けない
  } else if (st.front === 'half') {
    t.line(
      'seam',
      [
        [0, top],
        [0, top - 0.0868],
      ],
      0.0275,
      0.0036,
    );
    t.line(
      fabric,
      [
        [0, top],
        [0, top - 0.085],
      ],
      0.024,
      0.0048,
    );
    for (const d of [0.02, 0.06]) t.stud('metal', 0, top - d, 0.0048, 0.007);
  } else if (g.home) for (let i = 0; i < 4; i++) t.stud('metal', 0, lerp(top - 0.02, hem + 0.05, i / 3), 0.009, 0.012);
  else if (st.front === 'open')
    both((m) => {
      // 前立て。内側へ折り返して、布の厚みを見せる
      t.sheet(4, 26, fabric, (u, v) => {
        const k = m > 0 ? u : 1 - u,
          y = lerp(top, hem, v),
          x = e(y) + [-0.002, -0.005, 0.004, 0.014, 0.023][Math.round(k * 4)];
        return [m * x, y, s.at(m * x, y) + [-0.013, 0.002, 0.0055, 0.0055, 0.004][Math.round(k * 4)]];
      });
      t.line(
        'seam',
        Array.from({ length: 14 }, (_, i) => {
          const y = lerp(top, hem + 0.004, i / 13);
          return [m * (e(y) + 0.0235), y] as [number, number];
        }),
        0.0016,
        0.0042,
      );
      for (let i = 0; i < 6; i++) {
        const y = lerp(top - 0.035, hem + 0.016, i / 5);
        t.stud('metal', m * (e(y) + 0.01), y, 0.0052, 0.0075);
      }
    });
  else {
    const P = Array.from({ length: 16 }, (_, i): [number, number] => [0, lerp(top, hem + 0.002, i / 15)]);
    if (st.front === 'zip') {
      t.line('dark', P, 0.019, 0.004);
      t.line('teeth', P, 0.0068, 0.0056);
      t.line('metal', [P[0], [0, top - 0.024]], 0.009, 0.0085);
      both((m) =>
        t.line(
          'seam',
          P.map(([, y]) => [m * 0.0145, y]),
          0.0014,
          0.0036,
        ),
      );
    } else {
      t.line(fabric, P, 0.032, 0.005);
      both((m) =>
        t.line(
          'seam',
          P.map(([, y]) => [m * 0.0165, y]),
          0.0018,
          0.0044,
        ),
      );
      for (let i = 0; i < 6; i++)
        t.stud('metal', 0, lerp(top - 0.014, hem + (slit ? 0.1 : 0.02), i / 5), 0.0062, g.loose ? 0.0115 : 0.0075);
    }
  }

  yield;
  // --- ポケット ---
  const wear = ny - hem,
    py = hem + wear * 0.36,
    flap = (x0: number, x1: number, y: number, deep: number, bag: number) =>
      pair((put, m) => {
        put(
          'cloth',
          [
            [x0, y],
            [x1, y - 0.004],
            [x1 - 0.003, y - bag],
            [x0 + 0.002, y - bag],
          ],
          0.0045,
        );
        put(
          'cloth',
          [
            [x0 - 0.003, y + 0.006],
            [x1 + 0.003, y + 0.002],
            [x1 + 0.002, y - deep],
            [x0 - 0.002, y - deep],
          ],
          0.0075,
        );
        t.stud('metal', m * (x0 + x1) * 0.5, y - deep + 0.009, 0.0046, 0.0095);
      });
  if (st.pocket === 'flap') flap(0.074, 0.134, py, 0.028, Math.min(0.085, wear * 0.24));
  if (st.pocket === 'chest' || st.pocket === 'four') flap(0.046, 0.1, ny - wear * 0.31, 0.024, 0.062);
  if (st.pocket === 'four') flap(0.066, 0.134, hem + wear * 0.33, 0.028, Math.min(0.1, wear * 0.28));
  if (st.pocket === 'slant' || st.pocket === 'zips')
    both((m) => {
      const P: [number, number][] = [
        [m * 0.088, py + 0.012],
        [m * 0.104, py - 0.02],
        [m * 0.118, py - 0.052],
      ];
      t.line('dark', P, 0.013, 0.004);
      t.line(st.pocket === 'zips' ? 'teeth' : 'cloth', P, st.pocket === 'zips' ? 0.0056 : 0.0075, 0.0056);
    });
  if (st.pocket === 'pouch')
    pair((put) =>
      put(
        'cloth',
        [
          [0.026, py + 0.004],
          [0.082, py + 0.004],
          [0.126, hem + 0.034],
          [0.026, hem + 0.034],
        ],
        0.0045,
      ),
    );

  yield;
  // --- 襟。首の付け根の線を、前から後ろへたどる ---
  /**
   * シャツの襟。首に沿って台がまっすぐ立ち、折り山から羽根が外へ開く。
   * 先は胸に貼り付けず、肩と鎖骨の上に浮かせる。その下は、前立てが V の形に開く
   */
  const crisp = () => {
    const wide = st.wide ?? 1,
      yc = ny - 0.026,
      TH = 0.0024,
      N = 64,
      raw = Array.from({ length: N + 1 }, (_, i): V3 => {
        // a は前の端（0.62）から、うなじ（π）を回って反対の端まで
        const a = lerp(0.62, Math.PI * 2 - 0.62, i / N),
          f = 0.5 + 0.5 * Math.cos(a),
          y = lerp(ny + 0.016, yc, f ** 0.9),
          r = clampTo(
            Math.max(s.reach(Math.min(y, ny + 0.004), a, zr) * 0.9, body.reach(y, a, zr) + 0.008),
            0.06,
            0.098,
          );
        return [Math.sin(a) * r, y, zr + Math.cos(a) * r];
      }),
      foot = raw.map((_, i) => {
        const L = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => raw[Math.max(0, Math.min(N, i + k))]);
        return [0, 1, 2].map((k) => L.reduce((a, p) => a + p[k], 0) / 9) as V3;
      }),
      at = (u: number): V3 => {
        const f = Math.min(N - 0.001, Math.max(0, u * N)),
          i = Math.floor(f);
        return [0, 1, 2].map((k) => lerp(foot[i][k], foot[i + 1][k], f - i)) as V3;
      },
      leaf = (u: number, v: number, back = 0): V3 => {
        const b = at(u),
          f = fore(u),
          m = u < 0.5 ? 1 : -1,
          tip = smooth(0.5, 1, f),
          // 台の高さ。前も低くしすぎない
          rise = lerp(0.036, 0.03, tip) * lerp(1, wide, 0.5),
          [ix, iz] = away(b, lerp(0.001, 0.006, tip)),
          fold: V3 = [b[0] + ix, b[1] + rise, b[2] + iz],
          [ox, oz] = away(b, 0.017),
          end: V3 = [
            lerp(b[0] + ox, b[0] + m * 0.04 * wide, tip),
            lerp(b[1] - 0.008, b[1] - 0.038 * wide, tip),
            b[2] + oz * (1 - tip),
          ];
        // 先は、布から指1本ぶん浮く
        if (tip > 0) end[2] = lerp(end[2], s.at(end[0], end[1]) + 0.013, tip);
        const p = [0, 1, 2].map((k) => lerp(fold[k], end[k], v)) as V3,
          // 折り山のすぐ下でふくらみ、先へ向けてまっすぐ落ちる
          [bx, bz] = away(b, 0.0065 * Math.sin(Math.PI * v ** 0.6) - back * TH);
        p[0] += bx;
        p[1] += 0.003 * Math.sin(Math.PI * v ** 0.6) - back * TH * 0.4;
        p[2] += bz;
        return v > 0.25 ? s.snap(p, 0.0045 + 0.0035 * v - back * TH) : p;
      };
    // 台の内側。首の側から見える
    t.sheet(
      N,
      3,
      own,
      (u, v) => {
        const b = at(1 - u),
          q = leaf(1 - u, 0),
          // 下は首の肌の中まで差し込み、奥が透けないようにする
          k = smooth(0.34, 1, v),
          [ix, iz] = away(b, -0.022 * k);
        return [
          lerp(q[0], b[0], Math.min(1, v * 3)) + ix,
          lerp(q[1], b[1], Math.min(1, v * 3)) - 0.03 * k,
          lerp(q[2], b[2], Math.min(1, v * 3)) + iz,
        ];
      },
      undefined,
      true,
    );
    // 羽根。表 → 縁 → 裏と、ひと続きにする
    t.sheet(
      N,
      12,
      own,
      (u, v) => {
        const i = Math.round(v * 12);
        return i < 8 ? leaf(1 - u, i / 7) : leaf(1 - u, 1 - (i - 8) / 4, 1);
      },
      undefined,
      true,
    );
    // 前の端の切り口と、縁に沿う縫い目
    for (const u of [0, 1])
      t.sheet(1, 8, 'seam', (k, v) => {
        const a = leaf(u, v, (u ? 1 - k : k) * 1.3);
        return [a[0] - (u ? -1 : 1) * 0.0006, a[1], a[2] + 0.0004];
      });
    t.sheet(N, 1, 'seam', (u, v) => {
      const p = leaf(1 - u, 0.86 + v * 0.035),
        [x, d] = away(p, 0.0009);
      return [p[0] + x, p[1] + 0.0003, p[2] + d + 0.0003];
    });
    // 台の下から第二ボタンまで、前立てが V に開く。布を内へ折り返した厚みを見せる
    if (st.front !== 'none')
      both((m) => {
        const end = at(m > 0 ? 0 : 1),
          low = st.front === 'open' ? top + 0.004 : top,
          x0 = st.front === 'open' ? e(top) : 0.002,
          // 襟の付け根から、ボタンへ向かう線
          line = (v: number): [number, number] => [lerp(Math.abs(end[0]), x0, v ** 0.92), lerp(end[1] + 0.004, low, v)];
        t.sheet(
          5,
          14,
          fabric,
          (u, v) => {
            const k = Math.round((m > 0 ? u : 1 - u) * 5),
              [x, y] = line(v),
              q = x + [0.001, -0.0015, 0.001, 0.011, 0.021, 0.03][k];
            return [
              m * q,
              y,
              Math.max(s.at(m * q, y), s.at(m * (x + 0.03), y) - 0.01) + [-0.011, 0.001, 0.006, 0.006, 0.005, 0.001][k],
            ];
          },
          undefined,
          true,
        );
        t.sheet(1, 14, 'seam', (u, v) => {
          const [x, y] = line(v),
            q = x + 0.0175 + (m > 0 ? u : 1 - u) * 0.0015;
          return [m * q, y, Math.max(s.at(m * q, y), s.at(m * (x + 0.03), y) - 0.01) + 0.0066];
        });
      });
  };
  const yf = top + 0.004,
    side = (y: number, a: number): V3 => {
      const r = Math.max(s.reach(y, a, zr), 0.052);
      return [Math.sin(a) * r, y, zr + Math.cos(a) * r];
    },
    /** 首の穴の縁の少し外 */
    rim = (y: number, up: number): V3 => {
      const x = Math.max(edge(y), e(y)) + 0.005;
      return [x, y, s.at(x, y) + up];
    },
    half: V3[] = [
      [e(yf) + 0.004, yf, s.at(e(yf) + 0.004, yf) + 0.004],
      rim(lerp(yf, ny - 0.012, 0.5), 0.003),
      rim(ny - 0.012, 0.002),
      side(ny + 0.008, 1.55),
      side(ny + 0.013, 2.35),
      side(ny + 0.015, Math.PI),
    ];
  half[5][0] = 0;
  const root = curve([
      ...half,
      ...half
        .slice(0, 5)
        .reverse()
        .map(([x, y, d]): V3 => [-x, y, d]),
    ]),
    /** 前で 1、真後ろで 0 */ fore = (u: number) => Math.abs(u * 2 - 1),
    /** 首の軸から外への向き */
    away = ([x, , d]: V3, by: number): [number, number] => {
      const l = Math.hypot(x, d - zr) || 1;
      return [(x / l) * by, ((d - zr) / l) * by];
    };
  if (st.collar === 'point' && !g.home) crisp();
  else if (st.collar === 'point') {
    // 折り返した襟。台から立ち上がり、外へ折れて、前はとがった先になる
    const wide = st.wide ?? 1,
      leaf = (u: number, v: number, up = 0): V3 => {
        const b = root(u),
          f = fore(u),
          m = u < 0.5 ? 1 : -1,
          rise = lerp(0.026, 0.008, smooth(0.45, 1, f)),
          [ix, iz] = away(b, -0.003 * (1 - smooth(0.7, 1, f))),
          fold: V3 = [b[0] + ix, b[1] + rise, b[2] + iz + 0.006 * smooth(0.7, 1, f)],
          [ox, oz] = away(b, lerp(0.022, 0.036, smooth(0.1, 0.5, f)) * wide),
          tip = smooth(0.62, 1, f),
          drop = lerp(0.022, 0.016, smooth(0, 0.5, f)) * wide,
          end: V3 = [
            lerp(b[0] + ox, m * (e(yf) + 0.05 * wide), tip),
            lerp(b[1] - drop, yf - 0.05 * wide, tip),
            b[2] + oz * (1 - tip),
          ];
        if (tip > 0) end[2] = lerp(end[2], s.at(end[0], end[1]), tip);
        const p = [0, 1, 2].map((k) => lerp(fold[k], end[k], v)) as V3,
          [bx, bz] = away(b, 0.007 * Math.sin(v * Math.PI));
        p[0] += bx;
        p[2] += bz;
        p[1] += 0.004 * Math.sin(v * Math.PI);
        const q = s.snap(p, 0.0075);
        if (up) {
          const [ux, uz] = away(b, up * (1 - tip * 0.6));
          return [q[0] + ux, q[1] + up * 0.8, q[2] + uz + up * tip];
        }
        return q;
      };
    // 台（首に沿う内側）
    t.sheet(40, 2, own, (u, v) => {
      const b = root(1 - u),
        q = leaf(1 - u, 0);
      return [0, 1, 2].map((k) => lerp(q[k], b[k], v)) as V3;
    });
    t.sheet(48, 6, own, (u, v) => leaf(1 - u, v), undefined, true);
    // 縁に沿う縫い目
    t.sheet(48, 1, 'seam', (u, v) => leaf(1 - u, 0.87 + v * 0.045, 0.0011));
  } else if (!round) {
    // 立てた襟。ゴム編みは低く、ほかは首を包む高さ
    const knit = st.collar === 'rib',
      tall = st.collar === 'crew' ? 0.013 : knit ? 0.026 : 0.04,
      c: Cloth = knit ? 'rib' : own;
    t.sheet(
      64,
      4,
      c,
      (u, v) => {
        const b = root(1 - u),
          f = fore(1 - u),
          k = [0, 0.75, 1, 0.85, 0][Math.round(v * 4)],
          [ox, oz] = away(b, [0.002, -0.001, -0.004, -0.007, -0.007][Math.round((1 - v) * 4)]),
          h = tall * (1 - 0.25 * smooth(0.8, 1, f));
        return [b[0] + ox, b[1] - 0.004 + h * k, b[2] + oz + 0.004 * smooth(0.8, 1, f)];
      },
      knit ? (u, v) => [Math.abs(((u * 9) % 2) - 1), v, 0] : undefined,
      true,
    );
  }
  if (g.hood) {
    // 下ろしたフード。首の後ろで厚く、前へ細く下りる
    const c: Cloth = own;
    t.sheet(
      44,
      10,
      c,
      (u, v) => {
        const q = 1 - (0.06 + 0.88 * u),
          b = root(q),
          k = 1 - smooth(0.15, 0.95, fore(q)),
          r = lerp(0.009, 0.027, k),
          a = v * Math.PI * 2,
          [ox, oz] = away(b, r * 0.9 + 0.004 + r * Math.cos(a) * 0.95),
          p: V3 = [b[0] + ox, b[1] + lerp(0.004, 0.012, k) + r * 1.05 * Math.sin(a), b[2] + oz];
        return p;
      },
      undefined,
      true,
    );
    t.sheet(
      14,
      10,
      c,
      (u, v) => {
        const x = (0.5 - u) * 2 * 0.092 * Math.sqrt(Math.max(0, 1 - (v * 0.96) ** 2.4)),
          y = ny + 0.022 - 0.115 * v,
          d = side(Math.min(y, ny + 0.012), Math.PI - Math.asin(Math.max(-0.95, Math.min(0.95, x / 0.12)))),
          puff = 0.034 * Math.sqrt(Math.max(0, 1 - Math.abs(u * 2 - 1) ** 2.6)) * Math.sqrt(Math.max(0, 1 - v ** 3));
        return s.snap([x, y, d[2] - puff], 0.002);
      },
      undefined,
      true,
    );
    both((m) =>
      t.line(
        'cord',
        [0, 1, 2, 3, 4].map((i): [number, number] => [m * (0.03 + 0.001 * i), yf - 0.014 - i * 0.022]),
        0.0048,
        0.009,
      ),
    );
  }
}

/** トレンチコートの部品。ベルト・2列のボタン・肩章・胸の当て布 */
export function trench(out: Sewer, s: Surface, z: Size & { waist: number; shoulder: number }) {
  const t = new Trimmer(out, s),
    { ny, waist, zc } = z,
    A = 48,
    // ベルトは布のくぼみをまたいで張る
    r = Array.from({ length: A }, (_, i) => {
      const a = (i / A) * Math.PI * 2;
      return Math.max(...[-0.018, 0, 0.018].map((d) => s.reach(waist + d, a, zc)));
    }),
    even = r.map((_, i) => [-2, -1, 0, 1, 2].reduce((q, k) => q + r[(i + k + A) % A], 0) / 5),
    belt = (c: Dye, h: number, lift: number) =>
      t.sheet(A, 2, c, (u, v) => {
        const i = Math.round(u * A) % A,
          a = (i / A) * Math.PI * 2,
          q = Math.max(even[i], r[i]) + lift;
        return [Math.sin(a) * q, waist + h * (0.5 - v), zc + Math.cos(a) * q];
      });
  belt('seam', 0.045, 0.004);
  belt('cloth', 0.041, 0.0055);
  const buckle = (c: Dye, w: number, h: number, l: number) =>
    t.sheet(6, 2, c, (u, v) => {
      const x = (u - 0.5) * w;
      return [x, waist + h * (0.5 - v), zc + even[0] + l - Math.abs(x) * 0.1];
    });
  buckle('metal', 0.052, 0.054, 0.009);
  buckle('cloth', 0.036, 0.038, 0.0105);
  for (const m of [1, -1]) {
    for (const y of [waist + 0.115, waist + 0.055, waist - 0.075, waist - 0.15])
      t.stud('dark', m * 0.05, y, 0.0085, 0.006);
    // 肩章
    t.sheet(6, 5, 'cloth', (u, v) => {
      const k = m > 0 ? v : 1 - v,
        x = lerp(0.076, z.shoulder + 0.012, u);
      return s.snap([m * x, ny + 0.01 - (x - 0.076) * 0.35, zc - 0.012 + (0.5 - k) * -0.036], 0.0065);
    });
  }
  // 右胸の当て布
  t.patch(
    'cloth',
    [
      [-0.135, ny - 0.075],
      [-0.082, ny - 0.06],
      [-0.074, ny - 0.165],
      [-0.128, ny - 0.15],
    ],
    0.005,
    0.0018,
  );
}

/** 首のまわりを、前（0）から左回りに一周する輪。肌に沿う */
const around = (body: Surface, z: Size, at: (f: number) => number, off: number) => {
  const zr = z.nz + 0.012,
    N = 48,
    raw = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      // 肩まで拾わないよう、首の太さで抑える
      return Math.max(
        0.034,
        Math.min(
          body.reach(at(0.5 + 0.5 * Math.cos(a)), a, zr),
          1 / Math.hypot(Math.sin(a) / 0.056, Math.cos(a) / 0.078),
        ),
      );
    }),
    r = raw.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].reduce((q, k) => q + raw[(i + k + N) % N], 0) / 7 + off);
  return (a: number, more = 0): V3 => {
    const f = (((a / (Math.PI * 2)) % 1) + 1) % 1,
      i = Math.floor(f * N) % N,
      q = lerp(r[i], r[(i + 1) % N], f * N - Math.floor(f * N)) + more;
    return [Math.sin(a) * q, at(0.5 + 0.5 * Math.cos(a)), zr + Math.cos(a) * q];
  };
};
/** シャツの前を開ける深さ。ネクタイを締めるなら閉じる */
export const buttonOf = (z: Size, shut: boolean, wide = false) => z.ny - (shut ? 0.022 : wide ? 0.084 : 0.056);
/** 襟と胸当てを載せる面。首の輪から、胸へなだらかに下りる */
export function bibOf(s: Surface, body: Surface, z: Size) {
  const { ny } = z,
    up = body.base(ny, z.nz + 0.012),
    ring = around(body, z, (f) => ny + lerp(0.004 + up, -0.02 + up * 0.35, f ** 1.5), 0.008),
    top = ring(0)[2];
  return { up, ring, zs: (x: number, y: number) => Math.min(s.at(x, y), top + (ny - 0.02 - y) * 0.75 + 0.006) };
}
/** 女性の型紙の、胸のふくらみ。正面から見た場所での、前へ出す量。valley は真ん中のくぼみの深さ */
const bosom = (x: number, y: number, ny: number, valley: number) => {
  const s = Math.abs(x),
    d = ny - y,
    up = d < 0.155 ? 0.062 : 0.05;
  return (
    0.011 * Math.exp(-(((s - 0.055) / 0.042) ** 2) - ((d - 0.155) / up) ** 2) -
    valley * Math.exp(-((x / 0.019) ** 2)) * smooth(0.085, 0.14, d)
  );
};
/** 開いた襟の中の肌。neck は首の付け根の輪、at は胸元の面 */
export interface Bare {
  neck: (a: number, v: number, lift?: number) => V3;
  at: (x: number, y: number) => number;
}
/** 首の付け根の輪。上は首の太さ、下は襟の内側へ届く */
const neckOf =
  (ring: (a: number, more?: number) => V3) =>
  (a: number, v: number, lift = 0): V3 => {
    const p = ring(a, lerp(lerp(-0.034, -0.017, Math.max(0, Math.cos(a))), -0.003, v ** 0.7) + lift);
    return [p[0], p[1] + lerp(0.05, -0.002, v ** 0.8), p[2]];
  };
/** 首から胸元までの肌の向き。前から横へ、なめらかに回る */
const fleshTurn =
  (z: Size) =>
  ([x, , zz]: V3): V3 => {
    const a = Math.atan2(x, zz - z.nz + 0.008);
    return [Math.sin(a), 0.12, Math.cos(a)];
  };
/** 首から胸元の肌を、なめらかな形で張る。元の肌は面が粗く、襟ぐりの広い服では角や裂け目が見える */
export function throat(
  out: Sewer,
  body: Surface,
  z: Size,
  low: number,
  /** 肌の面から下げる量。上に着るシャツを突き抜けないようにする */ sink: number,
  chest: Surface | null = null,
  /** 女性の型紙か */ full = false,
): Bare {
  const t = new Trimmer(out, chest ?? body),
    { ny } = z,
    { ring } = bibOf(body, body, z),
    neck = neckOf(ring),
    at = (x: number, y: number) => {
      // 布に隠れるわきの方は、腕を組んでも突き抜けないように奥へ下げる
      const d = body.at(x, y) - sink - (chest ? 0 : 0.034 * smooth(0.055, 0.092, Math.abs(x)));
      if (!chest) return d;
      const flat = Math.max(d, lerp(d, chest.at(x, y) + 0.001, smooth(ny - 0.02, ny - 0.07, y)));
      return flat + (full ? bosom(x, y, ny, 0.011) : 0);
    };
  t.turn = fleshTurn(z);
  t.pin = (p) => 0.45 * smooth(ny + 0.005, ny + 0.04, p[1]);
  t.sheet(
    48,
    6,
    () => SKIN,
    (u, v) => neck((u - 0.5) * Math.PI * 2, v),
  );
  // 肩ひもの服では、ひもと同じ骨に付けて、ひもを隠さない
  t.pin = chest ? null : () => 0;
  if (chest && full) {
    // 胸では、面の傾きをそのまま光に当てて、丸みを見せる
    const round = fleshTurn(z);
    t.turn = (p) => {
      const k = smooth(ny - 0.06, ny - 0.1, p[1]),
        a = round(p),
        h = 0.006,
        dx = (at(p[0] + h, p[1]) - at(p[0] - h, p[1])) / (2 * h),
        dy = (at(p[0], p[1] + h) - at(p[0], p[1] - h)) / (2 * h),
        l = Math.hypot(dx, dy, 1);
      return [lerp(a[0], -dx / l, k), lerp(a[1], -dy / l, k), lerp(a[2], 1 / l, k)];
    };
  }
  t.sheet(
    chest ? 48 : 24,
    chest ? 28 : 16,
    () => SKIN,
    (u, v) => {
      // 服に隠れる所まで広げない。襟ぐりに合わせて、下ほど細くする
      const x = (u - 0.5) * (chest ? 0.21 : lerp(0.14, 0.02, v)),
        // 肩の傾きより上へは出さない
        y = lerp(ny + 0.002 - 0.052 * smooth(0.045, 0.105, Math.abs(x)), low, v);
      return [x, y, at(x, y)];
    },
  );
  return { neck, at };
}
/**
 * シャツの低い襟。首の後ろ（うなじ）が見える高さに折り、第一ボタンだけを外す。
 * s はシャツの身ごろ、body は首の肌
 */
export function shirtCollar(
  out: Sewer,
  s: Surface,
  body: Surface,
  z: Size,
  shut: boolean,
  /** 首の付け根から、上着やベストの合わせまでの深さ */ deep: number,
  /** 首飾りが見えるように、第二ボタンまで開けるか */ wide = false,
  /** 上に仕立ての上着を着るか。襟の先を、上着の襟の内側に収める */ under = false,
): Bare {
  const t = new Trimmer(out, s),
    { ny } = z,
    yo = buttonOf(z, shut, wide),
    gap = (y: number) => (shut ? -0.001 : 0.0015) + (shut ? 0 : wide ? 0.5 : 0.42) * Math.max(0, y - yo),
    { ring, zs } = bibOf(s, body, z),
    skin = (x: number, y: number) => zs(x, y) - lerp(0.012, 0.007, Math.max(0, Math.min(1, (ny - y) / (ny - yo)))),
    neck = neckOf(ring);
  // ネクタイを外すと見える、身ごろの重なりのすき間をふさぐ
  t.sheet(
    8,
    18,
    (p) => s.print(p),
    (u, v) => {
      const y = lerp(ny - 0.085, ny - deep, v),
        x = (u - 0.5) * 2 * lerp(0.055, 0.004, v);
      return [x, y, s.at(x, y) - 0.0025];
    },
  );
  // 体の肌の、模様の無い所。顔の色合わせも一緒にかかる
  const tone = SKIN;
  t.turn = fleshTurn(z);
  t.pin = (p) => 0.45 * smooth(ny + 0.005, ny + 0.04, p[1]);
  // 首の付け根。元の粗い形の代わりに、なめらかな輪で作る
  t.sheet(
    48,
    6,
    () => tone,
    (u, v) => neck((u - 0.5) * Math.PI * 2, v),
  );
  // 開いた所の奥に見える肌
  if (!shut)
    t.sheet(
      12,
      10,
      () => tone,
      (u, v) => {
        const x = (u - 0.5) * (wide ? 0.104 : 0.075),
          y = lerp(ny + 0.004, yo - 0.012, v);
        return [x, y, skin(x, y)];
      },
    );
  t.pin = () => 0;
  t.turn = null;
  // 胸の上の身ごろ。襟を外した所をうめる
  for (const m of [1, -1]) {
    // 縦の縞がつながるように、柄はすぐ下の布から借りる
    t.sheet(
      8,
      10,
      ([x, y]) => s.print([x, ny - 0.1 + (y - ny + 0.1) * -0.15, s.at(x, ny - 0.105)]),
      (u, v) => {
        const k = m > 0 ? u : 1 - u,
          y = lerp(ny - 0.004, ny - 0.1, v),
          // 上着の下では、腕を前へ出したときに布から突き出ない幅に収める
          far = under ? 0.064 : 0.082,
          x = lerp(gap(y), far, k);
        return [m * x, y, zs(x, y) + 0.0012 - 0.004 * smooth(far - 0.027, far, x)];
      },
    );
    t.sheet(1, 8, 'stitch', (u, v) => {
      const y = lerp(ny - 0.02, yo + 0.001, v),
        x = gap(y) + (m > 0 ? u : 1 - u) * 0.0016;
      return [m * x, y, zs(x, y) + 0.002];
    });
  }
  // 折り襟。首に沿う台から立ち上がり、外へ折れて、先は胸の上に浮く。布には厚みがある
  const a0 = shut ? 0.05 : wide ? 0.5 : 0.3,
    way = (u: number) => lerp(a0, Math.PI * 2 - a0, u),
    front = (u: number) => smooth(0.72, 1, Math.abs(u * 2 - 1)),
    TH = 0.0022,
    leaf = (u: number, v: number, back = 0): V3 => {
      const a = way(u),
        m = u < 0.5 ? 1 : -1,
        f = front(u),
        b = ring(a, 0.0025),
        top: V3 = [b[0], b[1] + lerp(0.034, 0.029, f), b[2] + 0.005 * f],
        o = ring(a, under ? 0.0085 : 0.0125),
        tip: V3 = under ? [m * (wide ? 0.05 : 0.037), ny - 0.085, 0] : [m * (wide ? 0.072 : 0.062), ny - 0.062, 0];
      tip[2] = zs(tip[0], tip[1]) + (under ? 0.0085 : 0.014);
      const end: V3 = [lerp(o[0], tip[0], f), lerp(o[1] - 0.012, tip[1], f), lerp(o[2], tip[2], f)],
        p = [0, 1, 2].map((k) => lerp(top[k], end[k], v)) as V3,
        // 折り山のすぐ下で、いちばん丸くふくらむ
        puff = (under ? lerp(0.0025, 0.005, f) : 0.0055) * Math.sin(v ** 0.7 * Math.PI) - back * TH;
      p[0] += Math.sin(a) * puff;
      p[1] += puff * 0.6;
      p[2] += Math.cos(a) * puff;
      if (f > 0.02) p[2] = Math.max(p[2], zs(p[0], p[1]) + 0.0065 - back * TH);
      return p;
    };
  // 裏から見える台は、首に沿わせる
  t.sheet(48, 3, 'shirt', (u, v) => {
    const q = leaf(1 - u, 0),
      b = ring(way(1 - u), 0.0005);
    return [0, 1, 2].map((k) => lerp(q[k], b[k], v)) as V3;
  });
  // 表 → 縁 → 裏と、ひと続きにする
  t.sheet(
    56,
    12,
    'shirt',
    (u, v) => {
      const i = Math.round(v * 12);
      return i < 8 ? leaf(1 - u, i / 7) : leaf(1 - u, 1 - (i - 8) / 4, 1);
    },
    undefined,
    true,
  );
  // 前の端の、布の切り口。白い襟が白い身頃に溶けないよう、影の色にする
  for (const u of [0, 1])
    t.sheet(2, 10, 'stitch', (k, v) => {
      const d = u ? 1 - k : k,
        a = leaf(u, v, 1.6),
        b = leaf(u, v, 0.1),
        // 首の側は細く、先へ向けて幅を出す
        w = (u ? 1 : -1) * 0.0022 * d * smooth(0, 0.4, v);
      return [lerp(b[0], a[0], d) + w, lerp(b[1], a[1], d), lerp(b[2], a[2], d)];
    });
  // 縁の内側を走る縫い目
  t.sheet(56, 1, 'stitch', (u, v) => {
    const p = leaf(1 - u, 0.87 + v * 0.045),
      a = way(1 - u);
    return [p[0] + Math.sin(a) * 0.0008, p[1], p[2] + Math.max(0.0008, Math.cos(a) * 0.0008)];
  });
  return { neck, at: skin };
}

/** 丸首のニットの、首まわりの縁 */
export function crew(out: Sewer, s: Surface, body: Surface, z: Size) {
  const up = body.base(z.ny, z.nz + 0.012),
    ring = around(body, z, (f) => z.ny + lerp(0.006 + up, -0.022 + up * 0.35, f ** 1.5), 0.012);
  new Trimmer(out, s).sheet(
    48,
    4,
    'shirt',
    (u, v) => {
      const p = ring((u - 0.5) * Math.PI * 2, 0.004 * Math.sin(v * Math.PI) + 0.012 * v);
      return [p[0], p[1] + 0.008 - 0.024 * v, p[2]];
    },
    undefined,
    true,
  );
}

/** 首飾り。鎖だけを、首から胸元へ丸く下げる。先には何も付けない */
export function pendant(
  out: Sewer,
  s: Surface,
  body: Surface,
  g: Garment,
  z: Size,
  /** 首の付け根から、鎖のいちばん低い所までの長さ */ deep: number,
  /** 面から浮かせる量 */ lift: number,
  /** 開いた襟の中の肌。あれば、鎖は布の下を通って肌の上に出る */ bare: Bare | null = null,
) {
  const t = new Trimmer(out, s),
    { ny } = z,
    low = ny - deep,
    up = body.base(ny, z.nz + 0.012),
    // 丸首のシャツの上に出すときは、襟の縁より外を通す
    ring = around(body, z, (f) => ny + lerp(0.012 + up, -0.012 + up * 0.35, f), lift > 0.01 ? 0.018 : 0.0105),
    from = 1.05,
    hang = (x: number, y: number): V3 => [x, y, (bare ?? s).at(x, y) + lift],
    side = ring(from),
    drop = (m: number) =>
      curve(
        bare
          ? [
              bare.neck(m * 2.4, 0.45, 0.002),
              bare.neck(m * 1.6, 0.45, 0.002),
              bare.neck(m * 1.15, 0.5, 0.003),
              // 首の輪から胸元の面へ、段を付けずに渡す
              ...[0.3, 0.55, 0.8].map((k): V3 => {
                const a = bare.neck(m * 1.15, 0.5, 0.003),
                  x = Math.abs(a[0]) * Math.cos((k * Math.PI) / 2) ** 0.8,
                  y = lerp(a[1], low, k ** 1.05),
                  q = hang(m * x, y);
                return [q[0], q[1], Math.max(q[2], lerp(a[2], hang(0, low)[2], Math.sin((k * Math.PI) / 2)))];
              }),
              hang(m * 0.0004, low),
            ]
          : [
              ring(m * 2.2),
              ring(m * 1.6),
              [side[0] * m, side[1], side[2]],
              hang(m * 0.026, lerp(ny - 0.012, low, 0.55)),
              hang(m * 0.009, low + 0.003),
              hang(m * 0.0004, low),
            ],
      ),
    whole = (u: number) => {
      const m = u < 0.5 ? 1 : -1,
        k = u < 0.5 ? u * 2 : 2 - u * 2;
      return drop(m)(1 - k);
    };
  if (bare) t.pin = () => 0;
  // 二連・三連は、長い物を外側に足す
  const more = g.gem === 'triple' ? 2 : g.gem === 'layer' ? 1 : 0;
  for (let i = 1; i <= more; i++) pendant(out, s, body, { ...g, gem: 'plain' }, z, deep + 0.014 * i, lift, bare);
  if (g.gem === 'pearls') {
    for (let i = 0; i <= 34; i++) t.bead('chain', whole((i + 0.5) / 35), [0.0046, 0.0046, 0.0046]);
    return;
  }
  if (g.gem === 'twist') {
    // 2本の線を、互いに巻き付ける
    for (const o of [0, Math.PI])
      t.tube(
        'chain',
        (u) => {
          const p = whole(u),
            a = u * Math.PI * 2 * 30 + o;
          return [p[0] + Math.cos(a) * 0.0006, p[1] + Math.sin(a) * 0.0011, p[2] + Math.cos(a) * 0.0009];
        },
        0.0011,
        180,
      );
    return;
  }
  const beat = (n: number, a: number, b: number) => (u: number) =>
    lerp(a, b, Math.abs(Math.sin(u * Math.PI * n)) ** 0.7);
  if (g.gem === 'ball') t.tube('chain', whole, beat(42, 0.0008, 0.0023), 168);
  else if (g.gem === 'curb') t.tube('chain', whole, beat(48, 0.0012, 0.0018), 144);
  else if (g.gem === 'bold') t.tube('chain', whole, beat(34, 0.0019, 0.0029), 136);
  else t.tube('chain', whole, 0.0012, 64);
}

/** 指輪。左手の薬指に通す。hand は手の肌の形 */
export function finger(out: Sewer, r: Raw, bones: Record<string, V3>, g: Garment) {
  const id = BONES.indexOf('fingL1'),
    [a, b] = [bones.fingL1, bones.fingL2].map((p) => new THREE.Vector3(...p)),
    dir = b.clone().sub(a),
    long = dir.length(),
    P: THREE.Vector3[] = [];
  dir.normalize();
  for (let i = 0; i < r.pos.length / 3; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (r.sk[i * 4 + k] === id) w += r.wt[i * 4 + k];
    const p = new THREE.Vector3(r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]),
      t = p.clone().sub(a).dot(dir) / long;
    if (w > 0.4 && t > 0.1 && t < 0.95) P.push(p);
  }
  if (P.length < 8) return;
  // 4本の指は前後に並ぶ。後ろから2本目が薬指
  const L = P.map((p) => p.z).sort((p, q) => p - q),
    lo = L[Math.floor(L.length * 0.02)],
    hi = L[Math.floor(L.length * 0.98)],
    wide = (hi - lo) / 4,
    zc = lo + wide * 1.5,
    own = P.filter((p) => Math.abs(p.z - zc) < wide * 0.55),
    X = own.map((p) => p.x),
    xc = (Math.min(...X) + Math.max(...X)) / 2,
    rx = (Math.max(...X) - Math.min(...X)) / 2 + 0.0012,
    rz = wide * 0.52 + 0.0008,
    mid = a.clone().addScaledVector(dir, long * 0.38),
    // 指の付け根の骨だけに付ける
    t = new Trimmer(out, { bind: () => ({ sk: [id, 0, 0, 0], wt: [1, 0, 0, 0] }) } as unknown as Surface),
    ring =
      (y: number) =>
      (u: number): V3 => [xc + Math.cos(u * Math.PI * 2) * rx, mid.y + y, zc + Math.sin(u * Math.PI * 2) * rz],
    thick = g.gem === 'wide' ? 0.0022 : 0.0015;
  t.tube('ring', ring(0), thick, 20, true);
  if (g.gem === 'double') t.tube('ring', ring(0.0046), thick, 20, true);
  if (g.gem === 'eternity')
    for (let i = 0; i < 16; i++) {
      const [x, y, z] = ring(0)((i + 0.5) / 16);
      t.bead('gem', [xc + (x - xc) * 1.12, y, zc + (z - zc) * 1.12], [0.0017, 0.0021, 0.0017]);
    }
  if (g.gem === 'wide') t.tube('ring', ring(0.0024), thick, 20, true);
  // 石は手の甲の側
  if (g.gem === 'stone' || g.gem === 'drop')
    t.bead('gem', [xc + rx + 0.0022, mid.y, zc], g.gem === 'stone' ? [0.0034, 0.0044, 0.0044] : [0.0024, 0.003, 0.003]);
  if (g.gem === 'plate') t.bead('gem', [xc + rx + 0.001, mid.y, zc], [0.0022, 0.0052, 0.0046]);
}

/** 靴。足の骨に合わせて、底・甲・履き口・ひもを作る。slacks は、パンツの裾がかぶさるか */
export function shoes(out: Sewer, r: Raw, bones: Record<string, V3>, g: Garment, slacks: boolean) {
  const k = g.shoe!,
    foot = r;
  for (const m of ['L', 'R'] as const) {
    const [ax, ay, az] = bones[`foot${m}`],
      sg = ax > 0 ? 1 : -1,
      toe = bones[`toe${m}`],
      ids = [`foot${m}`, `toe${m}`].map((n) => BONES.indexOf(n)),
      box = [9, -9, 9, -9];
    for (let i = 0; i < foot.pos.length / 3; i++) {
      let w = 0;
      for (let q = 0; q < 4; q++) if (ids.includes(foot.sk[i * 4 + q])) w += foot.wt[i * 4 + q];
      if (w < 0.6 || foot.pos[i * 3 + 1] > ay) continue;
      box[0] = Math.min(box[0], foot.pos[i * 3] * sg);
      box[1] = Math.max(box[1], foot.pos[i * 3] * sg);
      box[2] = Math.min(box[2], foot.pos[i * 3 + 2]);
      box[3] = Math.max(box[3], foot.pos[i * 3 + 2]);
    }
    const sneaker = k.kind === 'sneaker' || k.kind === 'high',
      boot = k.kind === 'boot',
      pump = k.kind === 'pump',
      dress = k.kind === 'loafer' || k.kind === 'lace',
      z0 = box[2] - (sneaker ? 0.004 : 0),
      z1 = box[3] + (dress ? 0.006 : 0.002),
      cx = (box[0] + box[1]) / 2,
      half = ((box[1] - box[0]) / 2) * (pump ? 0.9 : dress ? 0.94 : 1.02),
      sole = sneaker ? 0.024 : boot ? 0.026 : pump ? 0.012 : 0.013,
      /** 前後の位置（0 がかかと、1 がつま先）での、足の横幅の半分 */
      wide = (s: number) => {
        const w = lerp(0.68, 0.7, smooth(0, 0.3, s)) + 0.3 * smooth(0.25, 0.66, s) - 0.06 * smooth(0.78, 1, s),
          end = Math.max(0, 1 - Math.max(0, (s - 0.78) / 0.22) ** (pump ? 1.9 : 2.5)) ** 0.5,
          heel = Math.max(0, 1 - Math.max(0, (0.14 - s) / 0.14) ** 2.4) ** 0.5;
        return half * w * end * heel;
      },
      // 土踏まずは内側がくびれ、つま先は親指の側へ寄る
      heel = ax * sg - 0.004,
      line = (s: number) => lerp(heel, cx + 0.002, smooth(0.1, 0.6, s)) - 0.006 * smooth(0.7, 1, s),
      depth = (s: number) => lerp(z0, z1, s),
      high = ay * (boot || k.kind === 'high' ? 0.6 : pump ? 0.58 : 0.76) * (slacks ? 0.8 : 1),
      /** 甲の高さ */
      rise = (s: number) => {
        const body = lerp(high, 0.036, smooth(0.34, 0.82, s)) - 0.004 * smooth(0.12, 0, s),
          end = Math.max(0, 1 - Math.max(0, (s - 0.8) / 0.2) ** 2.4) ** 0.5;
        return sole + (body - sole + (boot ? 0.012 : sneaker ? 0.007 : 0)) * end;
      },
      // 足首の動きは足の骨だけ、指の付け根から先はつま先の骨に付ける
      bind = (z: number, y: number) => {
        const w = smooth(toe[2] - 0.02, toe[2] + 0.02, z),
          up = smooth(ay + 0.01, ay + 0.08, y);
        return { sk: [ids[0], ids[1], BONES.indexOf(`leg${m}2`), 0], wt: [(1 - w) * (1 - up), w * (1 - up), up, 0] };
      },
      sheet = (nu: number, nv: number, c: Dye, f: (u: number, v: number) => V3, edge = false) => {
        // 左右の足で、面の表裏をそろえる
        const F = (u: number, v: number): V3 => {
            const p = f(sg > 0 ? u : 1 - u, v);
            return [p[0] * sg, p[1], p[2]];
          },
          P = Array.from(
            { length: (nu + 1) * (nv + 1) },
            (_, i) => new THREE.Vector3(...F((i % (nu + 1)) / nu, Math.floor(i / (nu + 1)) / nv)),
          ),
          at = (i: number, j: number) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))],
          id = P.map((p, q) => {
            const i = q % (nu + 1),
              j = Math.floor(q / (nu + 1)),
              n = at(i, j + 1)
                .clone()
                .sub(at(i, j - 1))
                .cross(
                  at(i + 1, j)
                    .clone()
                    .sub(at(i - 1, j)),
                )
                .normalize();
            if (!n.lengthSq()) n.set(0, 1, 0);
            return out.add(
              { p: p.toArray() as V3, n: n.toArray() as V3, uv: spot(c, i / nu, j / nv), ...bind(p.z, p.y) },
              edge,
            );
          });
        for (let j = 0; j < nv; j++)
          for (let i = 0; i < nu; i++) {
            const [a, b, d, e] = [
              j * (nu + 1) + i,
              j * (nu + 1) + i + 1,
              (j + 1) * (nu + 1) + i,
              (j + 1) * (nu + 1) + i + 1,
            ].map((q) => id[q]);
            out.face(a, d, b);
            out.face(b, d, e);
          }
      },
      /** 甲の面。a は外側の縁（0）から甲（0.5）を越えて内側の縁（1）まで */
      skin = (s: number, a: number, off = 0): V3 => {
        const t = a * Math.PI,
          w = wide(s) + off,
          h = rise(s) - sole + off,
          // 側面は立ち、甲は丸い
          px = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.72,
          py = Math.sin(t) ** 0.8;
        return [line(s) + px * w, sole - 0.002 + py * h, depth(s)];
      },
      /** 履き口。くるぶしの前後だけ甲を開ける */
      mouth = pump ? [0.1, 0.7] : dress ? [0.1, 0.48] : [0.1, 0.42],
      low = pump ? 0.2 : dress ? 0.34 : 0.4,
      hole = (s: number) => {
        const c = (mouth[0] + mouth[1]) / 2,
          q = (s - c) / ((mouth[1] - mouth[0]) / 2);
        return Math.abs(q) >= 1 ? 0.5 : lerp(low, 0.5, 1 - Math.sqrt(1 - q * q));
      },
      open = !boot && k.kind !== 'high';
    // 底。側面を立て、上の縁を少し内へ回す
    sheet(
      44,
      4,
      'sole',
      (u, v) => {
        const a = u * 2,
          s = a < 1 ? a : 2 - a,
          side = a < 1 ? 1 : -1,
          // 端で点が詰まるように、前後の割り振りを曲げる
          q = 0.5 - 0.5 * Math.cos(s * Math.PI),
          o = (sneaker ? 0.0045 : 0.0025) - (v < 0.2 ? 0.01 : 0),
          lift = !sneaker && !boot ? 0 : 0.006 * smooth(0.8, 1, q),
          arch = pump || dress || boot ? 0.004 * smooth(0.36, 0.42, q) * (1 - smooth(0.55, 0.62, q)) : 0,
          y = [sole + 0.0015, sole + 0.001, sole * 0.5, 0.001, 0.001][Math.round(v * 4)];
        return [
          line(q) + side * (wide(q) + o * Math.min(1, Math.sin(s * Math.PI) * 3)),
          Math.max(y, arch) + lift * (v > 0.6 ? 1 : 0.4),
          lerp(z0 - o, z1 + o, q),
        ];
      },
      true,
    );
    // 中の足（靴下か素足）
    if (open) sheet(12, 12, 'sock', (u, v) => skin(lerp(0.06, 0.8, v), u, -0.003));
    for (const side of [0, 1])
      sheet(
        8,
        26,
        side ? 'upper' : 'upper',
        (u, v) => {
          const s = 0.5 - 0.5 * Math.cos(v * Math.PI),
            e = open ? hole(s) : 0.5;
          // 表が外を向くように、外側は縁から、内側は甲から進む
          return side ? skin(s, lerp(1 - e, 1, u)) : skin(s, lerp(0, e, u));
        },
        true,
      );
    // つま先と、かかとの当て布
    if (k.cap) {
      sheet(12, 7, 'trim', (u, v) => skin(lerp(0.8, 0.995, v), u, 0.0012));
    }
    // 履き口の縁
    if (open)
      for (const side of [0, 1])
        sheet(2, 24, 'inner', (u, v) => {
          const s = lerp(mouth[0], mouth[1], 0.5 - 0.5 * Math.cos(v * Math.PI)),
            e = hole(s) - 0.045 * u;
          return skin(s, side ? 1 - hole(s) + 0.045 * u : e, 0.0014);
        });
    // ひも
    if (sneaker || k.kind === 'lace' || (boot && k.lace)) {
      const from = open ? mouth[1] + 0.02 : 0.34,
        n = k.kind === 'lace' ? 4 : 5;
      sheet(4, 6, 'inner', (u, v) => skin(lerp(from, 0.74, v), lerp(0.43, 0.57, u), 0.001));
      for (let i = 0; i < n; i++) {
        const s = lerp(from + 0.02, 0.71, i / (n - 1));
        sheet(6, 1, 'lace', (u, v) => skin(s + v * 0.02 + Math.abs(u - 0.5) * 0.01, lerp(0.38, 0.62, u), 0.0028));
      }
    }
    // 甲の帯（革靴）
    if (k.kind === 'loafer') {
      sheet(12, 2, 'trim', (u, v) => skin(lerp(0.52, 0.6, v), lerp(0.1, 0.9, u), 0.002));
      sheet(12, 1, 'inner', (u, v) => skin(lerp(0.555, 0.565, v), lerp(0.4, 0.6, u), 0.0028));
    }
    // 筒。くるぶしを包んで立ち上がる。パンツの日は、裾の中に隠れるので作らない
    if (!open && !slacks) {
      const top = ay + (boot ? 0.075 : 0.03),
        rx = half * 0.68,
        rz = half * 0.9,
        tube = (c: Dye, y0: number, y1: number, off: number) =>
          sheet(
            24,
            5,
            c,
            (u, v) => {
              const a = u * Math.PI * 2,
                y = lerp(y1, y0, v),
                f = smooth(ay + 0.02, ay * 0.55, y);
              return [
                heel + 0.003 + Math.sin(a) * (rx + off + 0.004 * f),
                y,
                az + 0.006 + Math.cos(a) * (rz + off + (Math.cos(a) > 0 ? 0.022 : 0.012) * f),
              ];
            },
            true,
          );
      tube('upper', sole + 0.003, top, 0);
      tube(boot && !k.lace ? 'trim' : 'inner', top - 0.01, top + 0.001, 0.0016);
      if (boot && !k.lace) tube('trim', ay + 0.002, ay + 0.014, 0.003);
      if (k.lace || k.kind === 'high')
        for (let i = 0; i < 3; i++) {
          const y = lerp(ay * 0.86, top - 0.018, i / 2);
          sheet(6, 1, 'lace', (u, v) => {
            const a = lerp(0.5, -0.5, u);
            return [
              heel + 0.003 - Math.sin(a) * (rx + 0.003),
              y - v * 0.0045,
              az + 0.006 + Math.cos(a) * (rz + 0.003 + 0.022 * smooth(ay + 0.02, ay * 0.55, y)),
            ];
          });
        }
    }
  }
}

/** 腕の太さ（m）。[肩 0・ひじ 1・手首 2 で測った位置, 半径] */
const LIMB: [number, number][] = [
  [0, 0.043],
  [0.22, 0.0428],
  [0.6, 0.0375],
  [0.95, 0.0322],
  [1.24, 0.036],
  [1.72, 0.0275],
  [2, 0.0245],
  [2.13, 0.0252],
];
/** 体の肌の、模様の無い所 */
export const SKIN: [number, number] = [0.1247, 0.5179];
/** 半袖やそで無しの服で見える、腕の肌。plus は太さの足し分、from は作り始める位置（肩 0・ひじ 1） */
export function bareArms(out: Sewer, bones: Record<string, V3>, plus: number, from: number) {
  const N = 30,
    A = 16,
    /** 肩の丸み。肩より上へ延ばした端を、丸く閉じる */
    dome = (t: number) => (t < 0.08 ? Math.sqrt(Math.max(0, 1 - ((0.08 - t) / 0.24) ** 2)) : 1);
  for (const m of ['L', 'R'] as const) {
    const names = [`arm${m}1`, `arm${m}2`, `hand${m}`],
      J = names.map((n) => new THREE.Vector3(...bones[n])),
      id = names.map((n) => BONES.indexOf(n)),
      way = [0, 1].map((k) => J[k + 1].clone().sub(J[k])),
      P: number[] = [];
    for (let j = 0; j <= N; j++) {
      const t = lerp(from, 2.12, j / N),
        k = t < 1 ? 0 : 1,
        o = J[k].clone().addScaledVector(way[k], t - k),
        i = Math.max(
          1,
          LIMB.findIndex((q) => q[0] >= t),
        ),
        [p, q] = [LIMB[i - 1], LIMB[i]],
        r = lerp(p[1], q[1], smooth(p[0], q[0], t)) * dome(t) + plus * dome(t),
        // ひじの前後で輪の向きが急に変わらないよう、上腕と前腕の向きを混ぜる
        dir = way[0]
          .clone()
          .normalize()
          .lerp(way[1].clone().normalize(), smooth(0.8, 1.2, t))
          .normalize(),
        side = new THREE.Vector3(1, 0, 0).addScaledVector(dir, -dir.x).normalize(),
        fore = side.clone().cross(dir),
        low = smooth(0.82, 1.18, t),
        hand = smooth(1.93, 2.08, t);
      for (let a = 0; a <= A; a++) {
        const w = (a / A) * Math.PI * 2,
          n = side.clone().multiplyScalar(Math.cos(w)).addScaledVector(fore, Math.sin(w));
        P.push(
          out.add({
            p: o.clone().addScaledVector(n, r).toArray() as V3,
            n: n.toArray() as V3,
            uv: [...SKIN],
            sk: [...id, 0],
            wt: [1 - low, low * (1 - hand), low * hand, 0],
          }),
        );
      }
    }
    // 表が外を向く順に張る
    for (let j = 0; j < N; j++)
      for (let a = 0; a < A; a++) {
        const [p, q, u, v] = [
          j * (A + 1) + a,
          j * (A + 1) + a + 1,
          (j + 1) * (A + 1) + a,
          (j + 1) * (A + 1) + a + 1,
        ].map((i) => P[i]);
        out.face(p, u, q);
        out.face(q, u, v);
      }
  }
}

/**
 * キャミソール。胸から腰までを一周する布を、体の外側に沿わせて落とし、細い肩ひもで吊る。
 * shell は体を覆うシャツとベストの面、skin は肩と胸の肌の面、low はパンツの面、end は裾の高さ
 */
export function camisole(out: Sewer, shell: Surface, skin: Surface, low: Surface, z: Size, end: number, full: boolean) {
  const { ny, zc } = z,
    t = new Trimmer(out, shell),
    A = 72,
    R = 26,
    /** 上の縁。胸が高く、わきと背中が低い */
    top = (a: number) => {
      const q = Math.atan2(Math.sin(a), Math.cos(a));
      return (
        ny -
        lerp(0.152, 0.112, (0.5 + 0.5 * Math.cos(a)) ** 1.4) -
        // 真ん中をゆるく下げ、胸の丸みに沿った縁にする
        (full ? 0.024 * Math.exp(-((q / 0.27) ** 2)) : 0)
      );
    },
    rows = Array.from({ length: R + 1 }, (_, j) => {
      const raw = Array.from({ length: A }, (_, i) => {
        const a = (i / A) * Math.PI * 2,
          y = lerp(top(a), end, j / R);
        const r = Math.max(shell.reach(y, a, zc) - 0.007, low.reach(y, a, zc) + 0.013, 0.05);
        // 布は胸の間へ落ちきらず、左右の胸の間を渡る
        return full && Math.cos(a) > 0 ? r + bosom(Math.sin(a) * r, y, ny, 0.004) + 0.0015 : r;
      });
      return raw.map((_, i) => [-2, -1, 0, 1, 2].reduce((q, k) => q + raw[(i + k + A) % A], 0) / 5);
    });
  // 胸の下で体に張り付かず、すとんと落ちる
  for (let j = 1; j <= R; j++) for (let i = 0; i < A; i++) rows[j][i] = Math.max(rows[j][i], rows[j - 1][i] - 0.0005);
  // 胸と裾をまっすぐ結んだ線より内へは入れない
  for (let j = 1; j < R; j++)
    for (let i = 0; i < A; i++) rows[j][i] = Math.max(rows[j][i], lerp(rows[0][i], rows[R][i], j / R) * 0.965);
  const at = (a: number, v: number, lift = 0): V3 => {
    const i = Math.round(((((a / (Math.PI * 2)) % 1) + 1) % 1) * A) % A,
      r = rows[Math.min(R, Math.round(v * R))][i] + lift + 0.004 * v * Math.sin(a * 9 + 1);
    return [Math.sin(a) * r, lerp(top(a), end, v), zc + Math.cos(a) * r];
  };
  t.sheet(A, R, 'cloth', (u, v) => at((u - 0.5) * Math.PI * 2, v), undefined, true);
  // 上の縁の縫い目
  t.sheet(A, 1, 'seam', (u, v) => {
    const p = at((u - 0.5) * Math.PI * 2, 0, 0.0012);
    return [p[0], p[1] - 0.007 - v * 0.0014, p[2]];
  });
  // 肩ひも。肌に沿って、胸から背中へ渡す
  const n = 26;
  for (const m of [1, -1]) {
    const path = curve([
        at(m * 0.52, 0),
        [m * 0.068, ny - 0.055, skin.at(m * 0.068, ny - 0.055)],
        [m * 0.078, ny + 0.012, zc - 0.012],
        [m * 0.07, ny - 0.06, zc - 0.085],
        at(m * 2.62, 0),
      ]),
      P = Array.from({ length: n + 1 }, (_, i) => {
        const p = path(i / n);
        if (i < 2 || i > n - 2) return p;
        const q = skin.onto(p, 0.0035);
        // 胸のふくらみの分だけ、ひもも前へ
        return full && q[2] > zc ? [q[0], q[1], q[2] + Math.max(0, bosom(q[0], q[1], ny, 0)) + 0.001] : q;
      });
    t.sheet(2, n, 'cloth', (u, v) => {
      const p = P[Math.round(v * n)];
      return [p[0] + (u - 0.5) * 0.0095, p[1], p[2]];
    });
  }
}
