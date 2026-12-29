import { hairline, isHair, reach, type Skull, type V3 } from './strands';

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

/** 別の人物の髪を、頭の形に合わせて付け替える */
export function graft(body: Raw, k: Skull, donor: Raw, from: Skull): Raw {
  const d: Raw = { ...donor, pos: donor.pos.slice(), nor: donor.nor.slice(), out: donor.out.slice() },
    hair = hairAt(d);
  for (let i = 0; i < d.pos.length / 3; i++)
    if (hair(i))
      for (let j = 0; j < 3; j++) d.pos[i * 3 + j] = k.c[j] + ((d.pos[i * 3 + j] - from.c[j]) / from.r[j]) * k.r[j];
  const own = hairAt(body);
  return gather([
    { raw: body, keep: (i) => !own(i) },
    { raw: d, keep: hair },
  ]);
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
/** 頭皮から浮いた根元を沈める */
export function root(r: Raw, k: Skull, bone: number): Raw {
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
  return lining(r, k, bone);
}
