import type { Box } from '../stage/collision';

/** 自動移動の道探し。いる所と行き先のまわりを升目に分け、壁と物をよけて歩く */
const WIDE = 0.35,
  /** 狭いすき間を探し直すときの升目 */ FINE = 0.15,
  /** 体の幅の分と、できれば空けたい幅 */ BODY = 0.44,
  ROOM = 0.8,
  /** 行き先の外側まで、回り道を探す幅 */ MARGIN = 12;
type XZ = [number, number];
export interface Field {
  boxes: readonly Box[];
  /** 歩ける範囲 */ area: Box;
  /** 街の壁までの距離 */ ground?: { dist(x: number, z: number): number } | null;
}
/** a から b の reach 以内まで。たどり着けなければ null。粗い升目では抜けられない狭いすき間は、細かい升目で探し直す */
export const findPath = (f: Field, a: XZ, b: XZ, reach = 0.4): XZ[] | null =>
  search(f, a, b, reach, WIDE) ?? search(f, a, b, reach, FINE);
function search(f: Field, a: XZ, b: XZ, reach: number, STEP: number): XZ[] | null {
  const x0 = Math.max(f.area.minX, Math.min(a[0], b[0]) - MARGIN),
    z0 = Math.max(f.area.minZ, Math.min(a[1], b[1]) - MARGIN),
    x1 = Math.min(f.area.maxX, Math.max(a[0], b[0]) + MARGIN),
    z1 = Math.min(f.area.maxZ, Math.max(a[1], b[1]) + MARGIN),
    w = Math.ceil((x1 - x0) / STEP) + 1,
    h = Math.ceil((z1 - z0) / STEP) + 1,
    /** 0 広い所、1 物のそば、2 通れない */ cell = new Uint8Array(w * h),
    known = new Uint8Array(w * h);
  for (const [grow, v] of [
    [ROOM, 1],
    [BODY, 2],
  ])
    for (const q of f.boxes) {
      if (q.off || q.moving) continue;
      const i0 = Math.max(0, Math.ceil((q.minX - grow - x0) / STEP)),
        i1 = Math.min(w - 1, Math.floor((q.maxX + grow - x0) / STEP)),
        k0 = Math.max(0, Math.ceil((q.minZ - grow - z0) / STEP)),
        k1 = Math.min(h - 1, Math.floor((q.maxZ + grow - z0) / STEP));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) cell[k * w + i] = Math.max(cell[k * w + i], v);
    }
  const px = (n: number) => x0 + (n % w) * STEP,
    pz = (n: number) => z0 + Math.floor(n / w) * STEP;
  const at = (n: number) => {
    if (!known[n]) {
      known[n] = 1;
      if (cell[n] < 2) {
        const x = px(n),
          z = pz(n),
          d = f.ground
            ? f.ground.dist(x, z)
            : Math.min(x - f.area.minX, f.area.maxX - x, z - f.area.minZ, f.area.maxZ - z);
        cell[n] = d < BODY ? 2 : d < ROOM ? 1 : cell[n];
      }
    }
    return cell[n];
  };
  const index = ([x, z]: XZ) =>
      Math.max(0, Math.min(h - 1, Math.round((z - z0) / STEP))) * w +
      Math.max(0, Math.min(w - 1, Math.round((x - x0) / STEP))),
    start = index(a),
    cost = new Float32Array(w * h).fill(Infinity),
    from = new Int32Array(w * h).fill(-1),
    // 近い順に取り出す山
    heap: [number, number][] = [];
  const push = (v: number, n: number) => {
    let i = heap.push([v, n]) - 1;
    while (i && heap[(i - 1) >> 1][0] > v) {
      heap[i] = heap[(i - 1) >> 1];
      i = (i - 1) >> 1;
    }
    heap[i] = [v, n];
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const left = (n: number) => Math.hypot(px(n) - b[0], pz(n) - b[1]);
  cost[start] = 0;
  push(left(start), start);
  let goal = -1;
  while (heap.length) {
    const [v, n] = pop();
    if (v > cost[n] + left(n) + 1e-3) continue;
    if (left(n) <= Math.max(reach, STEP * 0.75)) {
      goal = n;
      break;
    }
    const i = n % w,
      k = (n - i) / w,
      // 物に寄りかかって立っているときは、離れる向きにだけ抜け出せる
      loose = at(n) === 2;
    for (let dk = -1; dk <= 1; dk++)
      for (let di = -1; di <= 1; di++) {
        const j = i + di,
          l = k + dk;
        if ((!di && !dk) || j < 0 || l < 0 || j >= w || l >= h) continue;
        const m = l * w + j,
          c = at(m);
        if (c === 2 && !(loose && Math.hypot(px(m) - a[0], pz(m) - a[1]) < 1.2)) continue;
        if (di && dk && !loose && (at(k * w + j) === 2 || at(l * w + i) === 2)) continue;
        const g = cost[n] + Math.hypot(di, dk) * STEP * (c === 2 ? 6 : c ? 1.9 : 1);
        if (g < cost[m] - 1e-4) {
          cost[m] = g;
          from[m] = n;
          push(g + left(m), m);
        }
      }
  }
  if (goal < 0) return null;
  const out: XZ[] = [];
  for (let n = goal; n >= 0; n = from[n]) out.unshift([px(n), pz(n)]);
  // 見通せる所まで真っすぐ進めるよう、間の点を省く
  const open = (p: XZ, q: XZ) => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]),
      n = Math.ceil(d / (STEP / 2));
    for (let i = 0; i <= n; i++)
      if (at(index([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]))) return false;
    return true;
  };
  const lean: XZ[] = [out[0]];
  for (let i = 0; i < out.length - 1;) {
    let j = i + 1;
    while (j + 1 < out.length && open(out[i], out[j + 1])) j++;
    lean.push(out[j]);
    i = j;
  }
  return lean;
}

/** 自動移動。行き先が決まっている間、進む向きを出し続ける */
export class AutoWalk {
  /** 目印。場所や行き先が変わったら止まる */ private key: string | null = null;
  private path: XZ[] = [];
  private end: XZ = [0, 0];
  private age = 0;
  private still = 0;
  private last: XZ = [0, 0];
  private fails = 0;
  get on() {
    return this.key !== null;
  }
  start(key: string) {
    this.key = key;
    this.path = [];
    this.age = 99;
    this.still = this.fails = 0;
  }
  stop() {
    this.key = null;
  }
  /** 会話や戦いで離れた後に、道を引き直す */
  again() {
    this.age = 99;
    this.still = 0;
  }
  /** 進む向き。着いたら 'there'、道が無ければ 'lost' */
  update(dt: number, key: string, f: Field, me: XZ, to: XZ, reach: number): XZ | 'there' | 'lost' | null {
    if (this.key !== key) {
      this.stop();
      return null;
    }
    const gone = (q: XZ) => Math.hypot(q[0] - me[0], q[1] - me[1]);
    if (gone(to) <= reach) return 'there';
    this.age += dt;
    this.still = gone(this.last) > 0.25 ? 0 : this.still + dt;
    if (!this.still) this.last = [...me];
    if (this.still > 1.2) {
      this.still = 0;
      this.age = 99;
      if (++this.fails > 4) return 'lost';
    }
    if (this.age > 1.5 || Math.hypot(this.end[0] - to[0], this.end[1] - to[1]) > 0.5) {
      // 人だけがふさいでいるなら、その人の前まで行く
      const p =
        findPath(f, me, to, reach * 0.8) ??
        findPath({ ...f, boxes: f.boxes.filter((b) => !b.person) }, me, to, reach * 0.8);
      this.age = 0;
      this.end = [...to];
      if (!p) return 'lost';
      this.path = p.slice(1);
    }
    while (this.path.length > 1 && gone(this.path[0]) < 0.4) this.path.shift();
    const [x, z] = this.path[0] ?? to,
      d = gone([x, z]) || 1;
    return [(x - me[0]) / d, (z - me[1]) / d];
  }
}
