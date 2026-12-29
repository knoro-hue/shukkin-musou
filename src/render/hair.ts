import type { HairCut } from '../config/hairs';
import { bundles, hairline, isHair, reach, type Skull, type V3 } from './strands';

/** 人物の形の、加工前の並び */
export interface Raw {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  sk: Uint16Array;
  wt: Float32Array;
  out: Float32Array;
  blink: Float32Array;
  talk: Float32Array;
  index: Uint16Array;
  far: Uint16Array;
}
const SIZE: Record<Exclude<keyof Raw, 'index' | 'far'>, number> = {
  pos: 3,
  nor: 3,
  uv: 2,
  sk: 4,
  wt: 4,
  out: 3,
  blink: 3,
  talk: 3,
};
const KEYS = Object.keys(SIZE) as (keyof typeof SIZE)[];
const rnd = (n: number) => {
  const v = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k,
  soft = (a: number, b: number, v: number) => {
    const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };

/** 必要な頂点だけを抜き出してつなげる */
function gather(parts: { raw: Raw; keep: (i: number) => boolean }[]): Raw {
  const maps = parts.map(({ raw, keep }) => {
      const m = new Int32Array(raw.pos.length / 3).fill(-1);
      return { raw, m, keep };
    }),
    out: Record<string, number[]> = Object.fromEntries(KEYS.map((k) => [k, []]));
  let n = 0;
  for (const { raw, m, keep } of maps)
    for (let i = 0; i < m.length; i++)
      if (keep(i)) {
        m[i] = n++;
        for (const k of KEYS) for (let j = 0; j < SIZE[k]; j++) out[k].push(raw[k][i * SIZE[k] + j]);
      }
  const faces = (which: 'index' | 'far') =>
    Uint16Array.from(
      maps.flatMap(({ raw, m }) => {
        const r: number[] = [],
          I = raw[which];
        for (let i = 0; i < I.length; i += 3) {
          const t = [m[I[i]], m[I[i + 1]], m[I[i + 2]]];
          if (t.every((q) => q >= 0)) r.push(...t);
        }
        return r;
      }),
    );
  return {
    ...(Object.fromEntries(
      KEYS.map((k) => [k, k === 'sk' ? Uint16Array.from(out[k]) : Float32Array.from(out[k])]),
    ) as unknown as Raw),
    index: faces('index'),
    far: faces('far'),
  };
}
const hairAt = (r: Raw) => (i: number) => isHair(r.uv[i * 2], r.uv[i * 2 + 1]);

/** 頭の表面の点。a は正面 0・右 +・左 −（rad）、e は高さの角度、lift は頭皮からの浮き(m) */
const onSkull = (k: Skull, a: number, e: number, lift: number): V3 => {
  const n: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  return n.map((v, i) => k.c[i] + v * (k.r[i] + lift)) as V3;
};

/** ひとつ結びの、結び目の場所 */
export const tieOf = (k: Skull): V3 => [k.c[0], k.c[1] + k.r[1] * 0.42, k.c[2] - k.r[2] - 0.022];

/** 束の中心線を保ったまま、別の道筋へ移し替える */
function reroute(
  r: Raw,
  s: number[],
  along: (i: number) => number,
  path: (t: number, m: V3) => V3,
  slim: number | ((t: number) => number) = 1,
) {
  const N = 14,
    mid = Array.from({ length: N + 1 }, () => [0, 0, 0, 0]);
  for (const i of s) {
    const f = along(i) * N,
      a = Math.min(N, Math.floor(f));
    for (const [b, w] of [
      [a, 1 - (f - a)],
      [Math.min(N, a + 1), f - a],
    ]) {
      for (let j = 0; j < 3; j++) mid[b][j] += r.pos[i * 3 + j] * w;
      mid[b][3] += w;
    }
  }
  const has = mid.map((m, i) => (m[3] > 0.01 ? i : -1)).filter((i) => i >= 0),
    at = (t: number): V3 => {
      const f = t * N,
        hi = has.find((i) => i >= f) ?? has.at(-1)!,
        lo = has.filter((i) => i <= f).at(-1) ?? has[0],
        k = hi === lo ? 0 : (f - lo) / (hi - lo);
      return [0, 1, 2].map((j) => mix(mid[lo][j] / mid[lo][3], mid[hi][j] / mid[hi][3], k)) as V3;
    };
  for (const i of s) {
    const t = along(i),
      o = at(t),
      p = path(t, o),
      fat = typeof slim === 'number' ? slim : slim(t);
    // 幅だけを残す。太さは毛先へ向けて細くする
    for (let j = 0; j < 3; j++) r.pos[i * 3 + j] = p[j] + (r.pos[i * 3 + j] - o[j]) * fat;
  }
}

/** 髪型の加工 */
function shear(r: Raw, cut: HairCut, k: Skull) {
  const sets = bundles(r.pos, r.uv, r.index);
  sets.forEach((s, n) => {
    const P = (i: number): V3 => [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]],
      crown: V3 = [k.c[0], k.c[1] + k.r[1], k.c[2] - k.r[2] * 0.2],
      gap = (i: number) => Math.hypot(...P(i).map((v, j) => v - crown[j])),
      d = s.map(gap),
      lo = Math.min(...d),
      hi = Math.max(...d),
      t = new Map(s.map((i, j) => [i, (d[j] - lo) / Math.max(1e-4, hi - lo)])),
      tip = s[d.indexOf(hi)],
      [tx, , tz] = P(tip),
      a = Math.atan2(tx - k.c[0], tz - k.c[2]),
      u = rnd(n + 1),
      w = rnd(n + 51),
      back = -Math.cos(a);
    if (cut === 'wild' || cut === 'wolf') {
      // 根元はそのまま、先へ行くほど上と外へ跳ねさせる。束は先細りにして、鋭く見せる
      const front = soft(0.35, 0.9, Math.cos(a)),
        low = soft(k.c[1] + 0.02, k.c[1] - 0.05, P(tip)[1]),
        power = (cut === 'wild' ? 0.022 + 0.04 * u : 0.012 + 0.024 * u) * mix(1, 0.75, front),
        lift = cut === 'wild' ? 1.25 + 0.7 * w - front * 0.7 : 0.7 + 0.5 * w - front * 0.7,
        twist = a + (w - 0.5) * 0.8,
        nape = cut === 'wolf' ? soft(0.1, 0.7, back) * low : 0;
      reroute(
        r,
        s,
        (i) => t.get(i)!,
        (_, m) => m,
        (q) => mix(1, 0.62, soft(0.35, 1, q)),
      );
      for (const i of s) {
        const q = soft(0.3, 1, t.get(i)!) ** 1.2,
          z = soft(0.4, 1, t.get(i)!),
          go = power * q * (1 - nape * 0.9);
        r.pos[i * 3] += Math.sin(twist) * go;
        r.pos[i * 3 + 1] += go * lift;
        r.pos[i * 3 + 2] += Math.cos(twist) * go;
        if (!nape) continue;
        // ウルフの襟足：首に沿って下へ伸ばし、先だけ外へ跳ねさせる
        r.pos[i * 3 + 1] -= z * nape * (0.05 + 0.06 * u);
        r.pos[i * 3] *= mix(1, 0.72, z * nape);
        r.pos[i * 3 + 2] += nape * (0.02 * z - 0.034 * z ** 4 * (0.5 + w));
      }
      return;
    }
    if (cut === 'back') {
      // 生え際から頭に沿って後ろへ流す。横の束は耳の上を通す
      const side = a / Math.PI,
        x = Math.sign(side || 1) * Math.min(1, Math.abs(side) * 1.25),
        from = x * 1.15 + (w - 0.5) * 0.25,
        start = mix(0.86, 0.3, Math.abs(x)) + (u - 0.5) * 0.12,
        end = mix(-0.1, -0.55, u);
      reroute(
        r,
        s,
        (i) => t.get(i)!,
        (q) => {
          // 正面の低い角度から頭頂を越え、後ろへ回る
          const e = mix(start, Math.PI - end, q),
            over = Math.sin(q * Math.PI),
            n: V3 = [Math.sin(from) * (0.75 + 0.35 * over), Math.sin(e), Math.cos(e)],
            l = Math.hypot(...n),
            up = 0.006 + 0.02 * over * (0.6 + 0.8 * u) + 0.02 * q * w;
          return n.map((v, j) => k.c[j] + (v / l) * (k.r[j] + up)) as V3;
        },
        (q) => mix(0.72, 0.5, q),
      );
      return;
    }
  });
}

/** 平たい毛束を1本作る。at は中心の道筋、out はその場所での外向き、wide は幅の半分 */
function ribbon(
  add: Record<string, number[]>,
  face: number[],
  first: number,
  bone: number,
  seg: number,
  at: (t: number) => V3,
  out: (t: number) => V3,
  wide: (t: number) => number,
  uv: (t: number, x: number) => [number, number],
  line: boolean,
): number {
  const unit = (v: V3): V3 => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l) as V3;
  };
  let v = first;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg,
      p = at(t),
      q = at(Math.min(1, t + 0.02)),
      o = at(Math.max(0, t - 0.02)),
      go = unit(q.map((x, j) => x - o[j]) as V3),
      n = unit(out(t)),
      side = unit([go[1] * n[2] - go[2] * n[1], go[2] * n[0] - go[0] * n[2], go[0] * n[1] - go[1] * n[0]]),
      w = wide(t);
    // 断面は、中央がふくらんだ薄い山形
    for (const x of [-1, 0, 1]) {
      const up = x ? 0 : w * 0.42,
        m = unit([0, 1, 2].map((j) => n[j] + side[j] * x * 0.65) as V3);
      add.pos.push(...p.map((c, j) => c + side[j] * x * w + n[j] * up));
      add.nor.push(...m);
      add.uv.push(...uv(t, x));
      add.sk.push(bone, 0, 0, 0);
      add.wt.push(1, 0, 0, 0);
      add.out.push(...(line ? m : [0, 0, 0]));
      add.blink.push(0, 0, 0);
      add.talk.push(0, 0, 0);
    }
    if (i < seg) for (const c of [0, 1]) face.push(v + c, v + c + 3, v + c + 1, v + c + 1, v + c + 3, v + c + 4);
    v += 3;
  }
  return v;
}
const blank = () => Object.fromEntries(KEYS.map((q) => [q, []])) as unknown as Record<string, number[]>;
const join = <T extends Float32Array | Uint16Array>(a: T, b: number[]): T => {
  const o = new (a.constructor as new (n: number) => T)(a.length + b.length);
  o.set(a);
  o.set(b, a.length);
  return o;
};
const append = (r: Raw, add: Record<string, number[]>, face: number[], far = false): Raw => ({
  ...(Object.fromEntries(KEYS.map((q) => [q, join(r[q], add[q])])) as unknown as Raw),
  index: join(r.index, face),
  far: far ? join(r.far, face) : r.far,
});

/** ひとつ結び：前髪と顔の横の束だけを残し、生え際から結び目へ引いた毛と、下がる束を作る */
function tieUp(r: Raw, k: Skull, bone: number): Raw {
  const hair = hairAt(r),
    drop = new Set<number>();
  /** 手本にする長い束の、根元と毛先の貼り絵の場所、幅の向き */
  const model: { len: number; a: [number, number]; b: [number, number]; w: [number, number] }[] = [];
  for (const s of bundles(r.pos, r.uv, r.index)) {
    const tip = s.reduce((p, q) => (r.pos[q * 3 + 1] < r.pos[p * 3 + 1] ? q : p));
    if (Math.cos(Math.atan2(r.pos[tip * 3] - k.c[0], r.pos[tip * 3 + 2] - k.c[2])) > 0.5) continue;
    for (const i of s) drop.add(i);
    const ys = s.map((i) => r.pos[i * 3 + 1]),
      hi = Math.max(...ys),
      lo = Math.min(...ys),
      mean = (keep: (y: number) => boolean): [number, number] => {
        const q = s.filter((_, j) => keep(ys[j]));
        return [0, 1].map((c) => q.reduce((n, i) => n + r.uv[i * 2 + c], 0) / q.length) as [number, number];
      },
      top = mean((y) => y >= hi - (hi - lo) * 0.12),
      end = mean((y) => y <= lo + (hi - lo) * 0.12),
      way = Math.hypot(end[0] - top[0], end[1] - top[1]);
    if (way < 0.02 || s.length > 320) continue;
    // 流れに直角な向きの広がり
    const nx: [number, number] = [-(end[1] - top[1]) / way, (end[0] - top[0]) / way],
      wide =
        s.reduce((n, i) => n + Math.abs((r.uv[i * 2] - top[0]) * nx[0] + (r.uv[i * 2 + 1] - top[1]) * nx[1]), 0) /
        s.length;
    model.push({ len: hi - lo, a: top, b: end, w: [nx[0] * wide * 0.6, nx[1] * wide * 0.6] });
  }
  model.sort((p, q) => q.len - p.len);
  model.length = Math.min(model.length, 12);
  const rest = gather([{ raw: r, keep: (i) => !hair(i) || !drop.has(i) }]),
    add = blank(),
    face: number[] = [],
    tie = tieOf(k),
    pick = (id: number) => {
      const m = model[Math.floor(rnd(id + 31) * model.length)];
      return (t: number, x: number): [number, number] =>
        [0, 1].map((c) => mix(m.a[c], m.b[c], 0.04 + 0.92 * t) + x * m.w[c]) as [number, number];
    },
    normal = (p: V3): V3 => p.map((c, j) => (c - k.c[j]) / k.r[j] ** 2) as V3;
  let v = rest.pos.length / 3;
  // 頭に沿って引いた毛。下の段は生え際から、上の段は頭頂から
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 46; i++) {
      const id = row * 46 + i,
        u = rnd(id + 11),
        a = ((i + 0.5 + (u - 0.5) * 0.7 + row * 0.33) / 46) * Math.PI * 2 - Math.PI,
        line = (hairline(k, k.c[0] + Math.sin(a), k.c[2] + Math.cos(a)) - k.c[1]) / k.r[1],
        e0 = Math.asin(Math.max(-0.8, Math.min(0.97, mix(line + 0.02, 0.96, [0, 0.4, 0.78][row] + (u - 0.5) * 0.12)))),
        from = onSkull(k, a, e0, 0),
        lift = 0.003 + row * 0.0022 + 0.003 * rnd(id + 77),
        path = (t: number): V3 => {
          const m = from.map((c, j) => mix(c, tie[j], t)) as V3,
            n = m.map((c, j) => (c - k.c[j]) / k.r[j]),
            l = Math.hypot(...n) || 1,
            hug = 1 - soft(0.82, 1, t),
            s = n.map((c, j) => k.c[j] + (c / l) * (k.r[j] + lift + 0.004 * Math.sin(t * Math.PI))) as V3;
          return s.map((c, j) => mix(tie[j], c, hug)) as V3;
        };
      v = ribbon(
        add,
        face,
        v,
        bone,
        9,
        path,
        (t) => normal(path(Math.min(t, 0.85))),
        (t) => mix(0.0125, 0.0045, soft(0.35, 1, t)) * (0.8 + 0.4 * u) * mix(0.12, 1, soft(0, 0.3, t)),
        pick(id),
        false,
      );
    }
  // 結び目から下がる束
  for (let i = 0; i < 44; i++) {
    const u = rnd(i + 301),
      ring = i * 2.39996,
      rr = Math.sqrt((i + 0.5) / 44),
      long = 0.27 + 0.13 * u,
      path = (t: number): V3 => {
        const fat = rr * (0.008 + 0.02 * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) ** 0.8 + 0.004 * t);
        return [
          tie[0] + Math.cos(ring) * fat * 1.15,
          tie[1] + 0.022 * Math.sin(Math.min(1, t * 3.2) * Math.PI) - long * t ** 1.25,
          tie[2] - 0.004 - 0.062 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5) + 0.03 * t * t + Math.sin(ring) * fat,
        ];
      };
    v = ribbon(
      add,
      face,
      v,
      bone,
      12,
      path,
      () => [Math.cos(ring), 0.75, Math.sin(ring) - 0.35],
      (t) => 0.0095 * (0.75 + 0.5 * u) * soft(-0.05, 0.12, t) * (1 - t ** 2.6) + 0.0004,
      pick(i + 500),
      rr > 0.6,
    );
  }
  return append(rest, add, face, true);
}

/** 生え際に植える短い毛。頭皮の中から出て、髪の流れに沿って寝る */
function sprout(r: Raw, k: Skull, bone: number, sweep: boolean): Raw {
  // 額とこめかみだけ。耳から後ろは、染めた頭皮に任せる
  const hair = [...Array(r.pos.length / 3).keys()].filter(hairAt(r));
  if (!hair.length) return r;
  const add: Record<string, number[]> = Object.fromEntries(KEYS.map((q) => [q, []])),
    face: number[] = [],
    base = r.pos.length / 3,
    ROWS = 3,
    PER = 44,
    SEG = 4;
  let v = base;
  for (let row = 0; row < ROWS; row++)
    for (let i = 0; i < PER; i++) {
      const id = row * PER + i,
        u = rnd(id + 200),
        w = rnd(id + 400),
        a = ((i + u * 0.9 + row * 0.33) / PER) * Math.PI * 0.72 - Math.PI * 0.36,
        x = Math.sin(a),
        z = Math.cos(a),
        y = hairline(k, k.c[0] + x, k.c[2] + z) + row * 0.011 + (w - 0.5) * 0.008,
        // その高さでの頭の半径
        h = Math.max(-0.95, Math.min(0.95, (y - k.c[1]) / k.r[1])),
        ring = Math.sqrt(1 - Math.min(0.9, h * h)) * (h < 0 ? 0.97 : 1),
        len = 0.024 * (0.6 + 0.8 * w) * (sweep ? 1.6 : 1) * (1 - 0.45 * (Math.abs(a) / 1.13) ** 2),
        wide = 0.0022 + 0.0016 * u,
        q = hair[Math.floor(rnd(id + 600) * hair.length)],
        way = sweep ? 1 : -1,
        bend = (rnd(id + 800) - 0.5) * 0.5;
      for (let s = 0; s <= SEG; s++) {
        const f = s / SEG,
          // 前と横は、いったん立ち上がってから寝る
          up = -0.003 + 0.007 * Math.sin(Math.min(1, f * 1.4) * Math.PI * 0.6),
          yy = y + way * len * f,
          hh = Math.max(-0.97, Math.min(0.97, (yy - k.c[1]) / k.r[1])),
          rr = hh > h ? Math.sqrt(1 - Math.min(0.94, hh * hh)) : ring,
          b = a + bend * f * 0.35,
          n: V3 = [Math.sin(b), 0.25, Math.cos(b)],
          t: V3 = [Math.cos(b), 0, -Math.sin(b)],
          half = wide * (1 - f) ** 0.7 + 0.0002;
        for (const e of [-1, 1]) {
          add.pos.push(
            k.c[0] + n[0] * (k.r[0] * rr + up) + t[0] * e * half,
            yy,
            k.c[2] + n[2] * (k.r[2] * rr + up) + t[2] * e * half,
          );
          add.nor.push(n[0] * 0.97, 0.24, n[2] * 0.97);
          add.uv.push(r.uv[q * 2], r.uv[q * 2 + 1]);
          add.sk.push(bone, 0, 0, 0);
          add.wt.push(1, 0, 0, 0);
          for (const o of ['out', 'blink', 'talk']) add[o].push(0, 0, 0);
        }
        if (s < SEG) face.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 2;
      }
    }
  return append(r, add, face);
}

/** 面の向きを、髪だけ計算し直す */
function shade(r: Raw) {
  const hair = hairAt(r),
    sum = new Map<string, V3>(),
    key = (i: number) => [0, 1, 2].map((j) => Math.round(r.pos[i * 3 + j] * 2e4)).join();
  for (let f = 0; f < r.index.length; f += 3) {
    const [a, b, c] = [r.index[f], r.index[f + 1], r.index[f + 2]];
    if (!hair(a)) continue;
    const e = [0, 1, 2].map((j) => r.pos[b * 3 + j] - r.pos[a * 3 + j]),
      g = [0, 1, 2].map((j) => r.pos[c * 3 + j] - r.pos[a * 3 + j]),
      n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    for (const i of [a, b, c]) {
      const s = sum.get(key(i));
      if (s) for (let j = 0; j < 3; j++) s[j] += n[j];
      else sum.set(key(i), [...n] as V3);
    }
  }
  for (let i = 0; i < r.pos.length / 3; i++) {
    if (!hair(i)) continue;
    const s = sum.get(key(i)),
      l = s ? Math.hypot(...s) : 0;
    if (l < 1e-12) continue;
    const line = Math.hypot(r.out[i * 3], r.out[i * 3 + 1], r.out[i * 3 + 2]) > 0.1;
    for (let j = 0; j < 3; j++) {
      r.nor[i * 3 + j] = s![j] / l;
      if (line) r.out[i * 3 + j] = s![j] / l;
    }
  }
}

/** 別の人物の髪を、頭の形に合わせて付け替える */
export function graft(body: Raw, k: Skull, donor: Raw, from: Skull, bone: number, cut?: HairCut): Raw {
  const d: Raw = { ...donor, pos: donor.pos.slice(), nor: donor.nor.slice(), out: donor.out.slice() },
    hair = hairAt(d);
  for (let i = 0; i < d.pos.length / 3; i++)
    if (hair(i))
      for (let j = 0; j < 3; j++) d.pos[i * 3 + j] = k.c[j] + ((d.pos[i * 3 + j] - from.c[j]) / from.r[j]) * k.r[j];
  if (cut && cut !== 'pony') {
    shear(d, cut, k);
    shade(d);
  }
  const own = hairAt(body);
  const made = gather([
    { raw: body, keep: (i) => !own(i) },
    { raw: d, keep: hair },
  ]);
  return cut === 'pony' ? tieUp(made, k, bone) : made;
}
/** 素材の頭は、髪で隠れる所の面が省かれて穴がある。すぐ内側に頭皮を張ってふさぐ */
function lining(r: Raw, k: Skull, bone: number): Raw {
  // 頭のてっぺんの肌と同じ貼り絵の場所を使い、髪の色に染める
  const hair = hairAt(r);
  let top = -1;
  for (let i = 0; i < r.pos.length / 3; i++)
    if (!hair(i) && Math.abs(r.pos[i * 3]) < 0.12 && (top < 0 || r.pos[i * 3 + 1] > r.pos[top * 3 + 1])) top = i;
  if (top < 0) return r;
  const add = blank(),
    face: number[] = [],
    base = r.pos.length / 3,
    A = 22,
    E = 8;
  for (let e = 0; e <= E; e++)
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2,
        low = (hairline(k, k.c[0] + Math.sin(a), k.c[2] + Math.cos(a)) - k.c[1]) / k.r[1],
        up = mix(Math.asin(Math.max(-0.35, Math.min(0.9, low + 0.1))), Math.PI / 2, e / E),
        p = onSkull(k, a, up, -0.0035),
        n = onSkull(k, a, up, 1).map((v, j) => v - p[j]);
      add.pos.push(...p);
      add.nor.push(...n.map((v) => v / Math.hypot(...n)));
      add.uv.push(r.uv[top * 2], r.uv[top * 2 + 1]);
      add.sk.push(bone, 0, 0, 0);
      add.wt.push(1, 0, 0, 0);
      for (const o of ['out', 'blink', 'talk']) add[o].push(0, 0, 0);
      if (e < E && i < A) {
        const q = base + e * (A + 1) + i;
        face.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1);
      }
    }
  return append(r, add, face);
}
/** 頭皮から浮いた根元を沈め、生え際に短い毛を植える */
export function root(r: Raw, k: Skull, bone: number, cut?: HairCut): Raw {
  const hair = hairAt(r);
  for (let i = 0; i < r.pos.length / 3; i++) {
    if (!hair(i)) continue;
    const p: V3 = [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]],
      e = reach(k, ...p),
      over = p[1] - hairline(k, p[0], p[2]);
    // 生え際の近くほど頭皮へ寄せる。厚い帽子のように浮いた縁をなくす
    const pull = soft(-0.004, 0.02, over) * (1 - soft(0.02, 0.075, over)) * 0.45 + soft(0.02, 0.07, over) * 0.16;
    if (e > 1.03 && e < 1.6 && pull > 0)
      for (let j = 0; j < 3; j++) r.pos[i * 3 + j] = k.c[j] + (p[j] - k.c[j]) * mix(1, 1.03 / e, pull);
  }
  return sprout(lining(r, k, bone), k, bone, cut === 'back' || cut === 'pony');
}
