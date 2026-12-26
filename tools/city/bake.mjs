/**
 * PLATEAU（千代田区 2025年度）から秋葉原駅〜中央通りの一画を切り出し、ゲーム用に小さくまとめる。
 * node tools/city/bake.mjs <assets/plateau/data のフォルダ> src/city/akiba.bin [確認用の平面図.json]
 * 座標は駅の電気街口を基準に、中央通りが z 軸と平行になるよう 5.5 度回す。x は東、z は南、単位はメートル
 */
import { writeFileSync } from 'node:fs';
import { enu, layer } from './read.mjs';
const [SRC, OUT, DEBUG] = process.argv.slice(2),
  P0 = [-31, 17.5],
  A = (5.5 * Math.PI) / 180,
  C = Math.cos(A),
  N = Math.sin(A),
  Z0 = 15;
const at = (e, n) => {
  const a = e - P0[0],
    b = n - P0[1];
  return [a * C - b * N, Z0 - (a * N + b * C)];
};
const VIEW = { x0: -260, x1: 110, z0: -330, z1: 110 },
  G = { x0: -170, z0: -200, w: 420, h: 440, s: 0.5 }; // 歩ける範囲の升目
const frame = enu(35.69844, 139.7729),
  blds = await layer(`${SRC}/building`, frame),
  roads = await layer(`${SRC}/road`, frame);
const hash = (s) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};
/** 模様の番号と、横12mに入る柱間の数 */
const L = { fin: 8, udx: 9, mirror: 10, louver: 11, rail: 12, roof: 13 },
  BAYS = [4, 5, 3, 9, 4, 5, 4, 3, 8, 8, 8, 8, 3];
const SPECIAL = { '90b6767c': L.mirror, 49919967: L.udx, fd8bcf9b: L.fin, '740ee143': L.udx, e3bb61c1: 0 },
  DECK = 'f4f240a5'; /* 2階の歩行者デッキ。広場の空を覆って暗くなるので外す */
const V = [],
  I = [],
  key = new Map(),
  fronts = [],
  foot = [],
  info = [];
for (const p of blds) {
  const by = new Map();
  for (let i = 0; i < p.idx.length; i += 3) {
    const b = p.batch[p.idx[i]];
    let l = by.get(b);
    if (!l) by.set(b, (l = []));
    l.push(i);
  }
  for (const [b, tris] of by) {
    const id = p.table.gml_id[b].slice(5, 13);
    if (id === DECK) continue;
    const use = p.table['bldg:usage']?.[b] ?? '',
      T = tris.map((i) =>
        [0, 1, 2].map((k) => {
          const v = p.idx[i + k],
            [x, z] = at(p.pos[v * 3], p.pos[v * 3 + 1]);
          return [x, p.pos[v * 3 + 2], z];
        }),
      ),
      all = T.flat();
    let x0 = 1e9,
      x1 = -1e9,
      y0 = 1e9,
      y1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (const [x, y, z] of all) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    if (cx < VIEW.x0 || cx > VIEW.x1 || cz < VIEW.z0 || cz > VIEW.z1) continue;
    const H = y1 - y0;
    if (H < 2.2) continue;
    // 遠くの低い建物は見えないので省く
    if (H < 25 && (cx < -205 || cx > 75 || cz > 60 || cz < -260)) continue;
    const h = hash(id),
      rail = use === '運輸倉庫施設',
      style = SPECIAL[id] ?? (rail ? L.rail : H > 55 ? [3, 5, 7, 1][h % 4] : h % 8),
      tint = h % 7,
      n = Math.max(1, Math.round(H / (style >= 8 && style < 12 ? 4 : 3.6))),
      planes = new Map(),
      walls = [];
    for (const t of T) {
      // 駅の正面は手作りの駅舎に置き換えるので、重なる壁を抜く
      {
        const x = (t[0][0] + t[1][0] + t[2][0]) / 3,
          z = (t[0][2] + t[1][2] + t[2][2]) / 3;
        if (Math.abs(x) < 27 && z > 13.6 && z < 31) continue;
      }
      for (const q of t) q[1] = Math.max(0, q[1] - y0);
      const u = t[1].map((v, k) => v - t[0][k]),
        w = t[2].map((v, k) => v - t[0][k]),
        nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
        l = Math.hypot(...nn);
      if (l < 1e-3) continue;
      const m = nn.map((v) => v / l);
      if (m[1] < -0.7) continue; // 底面
      if (t.some((q) => q[1] < 0.4) && Math.abs(m[1]) < 0.3) foot.push(t);
      if (Math.abs(m[1]) > 0.35) walls.push({ t, m, roof: true });
      else {
        const a = Math.round(Math.atan2(m[0], m[2]) * 60),
          d = Math.round((t[0][0] * m[0] + t[0][2] * m[2]) / l / 0 || (t[0][0] * m[0] + t[0][2] * m[2]) * 4),
          k = `${a},${d}`,
          s = Math.hypot(m[0], m[2]),
          dir = [m[2] / s, -m[0] / s];
        let g = planes.get(k);
        if (!g) planes.set(k, (g = { a: 1e9, b: -1e9, lo: 1e9, hi: 0, dir, m, d: 0 }));
        for (const q of t) {
          const c = q[0] * g.dir[0] + q[2] * g.dir[1];
          g.a = Math.min(g.a, c);
          g.b = Math.max(g.b, c);
          g.lo = Math.min(g.lo, q[1]);
          g.hi = Math.max(g.hi, q[1]);
          g.d = q[0] * g.m[0] + q[2] * g.m[2];
        }
        walls.push({ t, m, g });
      }
    }
    for (const { t, m, roof, g } of walls)
      for (const q of t) {
        let uu, vv;
        if (roof) {
          uu = q[0] / 12;
          vv = q[2] / 12;
        } else {
          const B = BAYS[style],
            W = Math.max(0.1, g.b - g.a),
            k = Math.max(1, Math.round((W / 12) * B)) / B;
          uu = ((q[0] * g.dir[0] + q[2] * g.dir[1] - g.a) / W) * k;
          vv = ((q[1] / H) * n) / 4;
        }
        const r = [
            Math.round(q[0] * 50),
            Math.round(q[1] * 50),
            Math.round(q[2] * 50),
            Math.round(uu * 256),
            Math.round(vv * 256),
            ...m.map((v) => Math.round(v * 127)),
            roof ? L.roof : style,
            tint,
          ],
          s = r.join();
        let i = key.get(s);
        if (i === undefined) {
          i = V.length;
          key.set(s, i);
          V.push(r);
        }
        I.push(i);
      }
    for (const g of planes.values())
      if (g.lo < 1 && g.hi > 3.4 && g.b - g.a > 2.6) {
        const c = (g.a + g.b) / 2,
          s = Math.hypot(g.m[0], g.m[2]),
          nx = g.m[0] / s,
          nz = g.m[2] / s,
          d = g.d / s;
        fronts.push({
          x: g.dir[0] * c + nx * d,
          z: g.dir[1] * c + nz * d,
          ry: Math.atan2(nx, nz),
          w: g.b - g.a,
          h: g.hi,
          style,
          id,
        });
      }
    info.push({
      id,
      name: p.table['gml:name']?.[b],
      use,
      style,
      H: +H.toFixed(1),
      box: [x0, x1, z0, z1].map((v) => +v.toFixed(1)),
    });
  }
}
// --- 道路 ---
const RV = [],
  RI = [],
  rk = new Map();
for (const p of roads)
  for (let i = 0; i < p.idx.length; i += 3) {
    const f = p.table['tran:function']?.[p.batch[p.idx[i]]] ?? '',
      k = /歩道/.test(f) ? 1 : /交差/.test(f) ? 2 : /島|分離/.test(f) ? 3 : 0,
      t = [0, 1, 2].map((j) => {
        const v = p.idx[i + j];
        return at(p.pos[v * 3], p.pos[v * 3 + 1]);
      });
    if (t.every(([x, z]) => x < VIEW.x0 || x > VIEW.x1 || z < VIEW.z0 || z > VIEW.z1)) continue;
    const cr = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]);
    if (Math.abs(cr) < 0.01) continue;
    if (cr > 0) t.reverse();
    for (const [x, z] of t) {
      const r = [Math.round(x * 50), Math.round(z * 50), k],
        s = r.join();
      let j = rk.get(s);
      if (j === undefined) {
        j = RV.length;
        rk.set(s, j);
        RV.push(r);
      }
      RI.push(j);
    }
  }
// --- 歩ける範囲：壁の足元を 0.5m の升目に描き、駅前から塗り広げる ---
const wall = new Uint8Array(G.w * G.h),
  cell = (x, z) => {
    const i = Math.floor((x - G.x0) / G.s),
      j = Math.floor((z - G.z0) / G.s);
    return i < 0 || j < 0 || i >= G.w || j >= G.h ? -1 : j * G.w + i;
  };
for (const t of foot) {
  const q = t.filter((v) => v[1] < 0.4);
  for (let a = 0; a < q.length; a++)
    for (let b = a + 1; b < q.length; b++) {
      const l = Math.hypot(q[b][0] - q[a][0], q[b][2] - q[a][2]),
        n = Math.ceil(l / 0.12);
      for (let k = 0; k <= n; k++) {
        const c = cell(q[a][0] + ((q[b][0] - q[a][0]) * k) / n, q[a][2] + ((q[b][2] - q[a][2]) * k) / n);
        if (c >= 0) wall[c] = 1;
      }
    }
}
const open = new Uint8Array(G.w * G.h),
  st = [cell(0, 10)];
if (wall[st[0]]) throw new Error('出発地点が壁の中');
open[st[0]] = 1;
const inside = (x, z) => x > -165 && x < 32 && z > -196 && z < 14.4 && !(x < -146 && z < -186);
while (st.length) {
  const c = st.pop(),
    i = c % G.w,
    j = (c - i) / G.w;
  for (const [a, b] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const x = i + a,
      y = j + b,
      k = y * G.w + x;
    if (
      x < 0 ||
      y < 0 ||
      x >= G.w ||
      y >= G.h ||
      open[k] ||
      wall[k] ||
      !inside(G.x0 + (x + 0.5) * G.s, G.z0 + (y + 0.5) * G.s)
    )
      continue;
    open[k] = 1;
    st.push(k);
  }
}
const F = fronts.filter((f) => {
  const n = [Math.sin(f.ry), Math.cos(f.ry)];
  let k = 0;
  for (const u of [-0.3, 0, 0.3]) {
    const c = cell(f.x + n[0] * 1.6 + Math.cos(f.ry) * f.w * u, f.z + n[1] * 1.6 - Math.sin(f.ry) * f.w * u);
    if (c >= 0 && open[c]) k++;
  }
  return k >= 2;
});
// --- 書き出し：見出し(JSON) + 配列 ---
const bits = new Uint8Array(Math.ceil(open.length / 8));
open.forEach((v, i) => {
  if (v) bits[i >> 3] |= 1 << (i & 7);
});
const parts = [
  Int16Array.from(V.flatMap((v) => v.slice(0, 5))),
  Int8Array.from(V.flatMap((v) => v.slice(5, 8))),
  Uint8Array.from(V.flatMap((v) => v.slice(8))),
  Uint32Array.from(I),
  Int16Array.from(RV.flatMap((v) => v.slice(0, 2))),
  Uint8Array.from(RV.map((v) => v[2])),
  Uint32Array.from(RI),
  bits,
];
const head = Buffer.from(
    JSON.stringify({
      v: V.length,
      i: I.length,
      rv: RV.length,
      ri: RI.length,
      grid: G,
      fronts: F.map((f) => [f.x, f.z, f.ry, f.w, f.h].map((v) => +v.toFixed(2)).concat(f.style, f.id)),
      bytes: parts.map((q) => q.byteLength),
    }),
  ),
  pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]),
  n = Buffer.alloc(4),
  hp = pad(head);
n.writeUInt32LE(head.length);
const out = Buffer.concat([n, hp, ...parts.map((q) => pad(Buffer.from(q.buffer, q.byteOffset, q.byteLength)))]);
writeFileSync(OUT, out);
console.log(
  `建物 ${info.length} 棟 / 面 ${I.length / 3} / 頂点 ${V.length} / 道路 ${RI.length / 3} / 店先 ${F.length} / ${(out.length / 1024).toFixed(0)} KB`,
);
if (DEBUG) writeFileSync(DEBUG, JSON.stringify({ G, open: [...open], fronts: F, info, road: RI.map((i) => RV[i]) }));
