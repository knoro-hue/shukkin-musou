import * as THREE from 'three';
import { GeoBag } from '../render/geo';

/** 車体の断面。z の位置ごとに [z, 半幅, 下端, 肩の高さ] を並べ、間をなめらかにつなぐ */
type Ring = [number, number, number, number];
/** 角を丸めた断面どうしをつないだ、閉じた形 */
function loft(rings: Ring[], n = 4): THREE.BufferGeometry {
  const pos: number[] = [],
    idx: number[] = [];
  let m = 0;
  for (const [z, w, y0, y1] of rings) {
    const r = Math.min(w, (y1 - y0) / 2) * 0.42,
      row: number[] = [];
    for (const [cx, cy, a] of [
      [w - r, y1 - r, 0],
      [-w + r, y1 - r, 1],
      [-w + r, y0 + r, 2],
      [w - r, y0 + r, 3],
    ])
      for (let i = 0; i < n; i++) {
        const t = ((a + i / (n - 1)) * Math.PI) / 2;
        row.push(cx + Math.cos(t) * r, cy + Math.sin(t) * r, z);
      }
    m = row.length / 3;
    pos.push(...row);
  }
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < m; i++) {
      const a = k * m + i,
        b = k * m + ((i + 1) % m);
      idx.push(a, b, a + m, b, b + m, a + m);
    }
  // 前後のふた
  for (const [k, flip] of [
    [0, true],
    [rings.length - 1, false],
  ] as const)
    for (let i = 1; i + 1 < m; i++) {
      const o = k * m;
      if (flip) idx.push(o, o + i + 1, o + i);
      else idx.push(o, o + i, o + i + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 車。車体の色は1台ずつ掛けるので白で作る。前を -z として組み、最後に +z へ向ける。far は遠くに置く粗い形 */
export function carGeometry(van: boolean, far = false, taxi = false): THREE.BufferGeometry {
  const g = new GeoBag(false, false),
    PI = Math.PI,
    BODY = 0xffffff,
    GLASS = 0x26344a,
    BLACK = 0x20222a,
    W = van ? 0.88 : 0.86,
    L = van ? 2.35 : 2.2,
    top = van ? 1.98 : 1.44;
  g.add(
    loft(
      van
        ? [
            [-L, 0.74, 0.34, 0.86],
            [-L + 0.14, W, 0.26, 1.0],
            [-L + 0.7, W, 0.24, 1.12],
            [L - 0.1, W, 0.24, 1.12],
            [L, 0.8, 0.32, 1.06],
          ]
        : [
            [-L, 0.68, 0.34, 0.64],
            [-L + 0.16, 0.83, 0.26, 0.74],
            [-1.1, W, 0.22, 0.88],
            [0.9, W, 0.22, 0.92],
            [L - 0.2, 0.83, 0.26, 0.9],
            [L, 0.7, 0.34, 0.78],
          ],
    ),
    BODY,
  );
  // 屋根から窓まで。少し内側の濃い形が窓になり、柱と屋根を上から重ねる
  const c: Ring[] = van
    ? [
        [-1.95, 0.76, 0.9, 1.14],
        [-1.4, 0.77, 0.9, top],
        [L - 0.2, 0.77, 0.9, top],
        [L - 0.06, 0.74, 0.9, top - 0.1],
      ]
    : [
        [-1.15, 0.72, 0.7, 0.92],
        [-0.42, 0.68, 0.7, top],
        [0.75, 0.68, 0.7, top],
        [1.6, 0.7, 0.7, 0.95],
      ];
  g.add(loft(c), GLASS);
  const [a, b] = van ? [-1.42, L - 0.16] : [-0.45, 0.8],
    rw = van ? 0.78 : 0.68;
  g.add(
    loft([
      [a - 0.04, rw - 0.05, top - 0.08, top + 0.02],
      [a + 0.2, rw, top - 0.1, top + 0.05],
      [b - 0.2, rw, top - 0.1, top + 0.05],
      [b + 0.04, rw - 0.05, top - 0.08, top + 0.02],
    ]),
    BODY,
  );
  // 屋根の行灯
  if (taxi) g.box(0.4, 0.15, 0.18, 0xffe9a0, { p: [0, top + 0.12, 0.15] });
  if (far) {
    for (const s of [1, -1]) {
      for (const z of [-1.36, 1.36])
        g.add(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 10), BLACK, {
          p: [s * (W - 0.06), 0.34, z],
          r: [0, 0, PI / 2],
        });
      g.box(0.24, 0.12, 0.06, 0xfff8e0, { p: [s * 0.6, van ? 0.74 : 0.56, -L + 0.02] })
        .box(0.22, 0.14, 0.06, 0xe83040, { p: [s * 0.6, van ? 0.82 : 0.68, L - 0.02] })
        .box(0.05, top - 0.9, 0.09, BODY, { p: [s * rw, (top + 0.9) / 2, van ? -0.75 : 0.16] });
    }
    return g.build().rotateY(PI);
  }
  for (const s of [1, -1]) {
    const post = (z0: number, y0: number, z1: number, y1: number, w = 0.07) => {
      const dz = z1 - z0,
        dy = y1 - y0;
      g.box(0.05, Math.hypot(dz, dy), w, BODY, {
        p: [s * (rw - 0.005), (y0 + y1) / 2, (z0 + z1) / 2],
        r: [Math.atan2(dz, dy), 0, 0],
      });
    };
    if (van) {
      post(-1.95, 1.06, -1.42, top - 0.04);
      post(-0.75, 1.06, -0.75, top - 0.04, 0.1);
      post(0.75, 1.06, 0.75, top - 0.04, 0.1);
      post(L - 0.12, 1.06, L - 0.16, top - 0.04, 0.14);
    } else {
      post(-1.15, 0.88, -0.42, top - 0.04);
      post(0.16, 0.88, 0.16, top - 0.04, 0.08);
      post(1.55, 0.92, 0.76, top - 0.04, 0.1);
    }
    // 戸の継ぎ目、取っ手、裾の黒い縁、鏡
    for (const z of van ? [-1.36, -0.75, 0.75] : [-0.78, 0.18, 1.02])
      g.box(0.01, van ? 0.7 : 0.52, 0.016, 0x70747e, { p: [s * (W + 0.001), van ? 0.7 : 0.62, z] });
    for (const z of van ? [-0.92, -0.55] : [-0.0, 0.84])
      g.box(0.03, 0.03, 0.16, 0xc8ccd4, { p: [s * (W + 0.008), van ? 0.96 : 0.78, z] });
    g.box(0.03, 0.09, L * 1.2, BLACK, { p: [s * (W - 0.005), 0.29, 0] })
      .box(0.17, 0.12, 0.09, BODY, { p: [s * (W + 0.09), van ? 1.2 : 0.98, van ? -1.6 : -0.82] })
      .box(0.14, 0.09, 0.012, 0x8fb4d0, { p: [s * (W + 0.09), van ? 1.2 : 0.98, van ? -1.55 : -0.77] });
    // 前照灯・方向指示器・尾灯
    g.add(new THREE.SphereGeometry(0.13, 12, 8), 0xfff8e0, {
      p: [s * 0.6, van ? 0.74 : 0.58, -L + 0.07],
      s: [1.15, 0.62, 0.5],
    })
      .box(0.1, 0.05, 0.05, 0xffa030, { p: [s * 0.62, 0.42, -L + 0.03] })
      .box(0.22, van ? 0.26 : 0.11, 0.06, 0xe83040, { p: [s * 0.6, van ? 0.82 : 0.68, L - 0.02] });
    for (const z of [-1.36, 1.36]) {
      const w: [number, number, number] = [0, 0, PI / 2];
      g.add(new THREE.CylinderGeometry(0.385, 0.385, 0.02, 24), 0x14161c, { p: [s * (W + 0.003), 0.385, z], r: w })
        .add(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 20), BLACK, { p: [s * (W - 0.07), 0.33, z], r: w })
        .add(new THREE.CylinderGeometry(0.21, 0.21, 0.21, 16), 0xc4c8d2, { p: [s * (W - 0.065), 0.33, z], r: w })
        .add(new THREE.CylinderGeometry(0.06, 0.06, 0.23, 10), 0x5a6070, { p: [s * (W - 0.06), 0.33, z], r: w });
      for (let i = 0; i < 5; i++)
        g.box(0.012, 0.05, 0.1, 0x3a3e4a, {
          p: [s * (W + 0.042), 0.33 + Math.sin((i / 5) * PI * 2) * 0.135, z + Math.cos((i / 5) * PI * 2) * 0.135],
          r: [(-i / 5) * PI * 2, 0, 0],
        });
    }
  }
  // 前の格子、番号札、緩衝器、拭き取り棒
  g.box(0.76, van ? 0.16 : 0.1, 0.05, BLACK, { p: [0, van ? 0.6 : 0.52, -L + 0.01] });
  for (let i = 0; i < 2; i++)
    g.box(0.74, 0.014, 0.06, 0xc8ccd4, { p: [0, (van ? 0.57 : 0.5) + i * 0.045, -L + 0.004] });
  for (const s of [1, -1])
    g.box(1.46, 0.1, 0.12, 0xd4d6dc, { p: [0, 0.36, s * (L - 0.01)] }).box(0.34, 0.16, 0.02, 0xf8f8f0, {
      p: [0, 0.4, s * (L + 0.055)],
    });
  for (const x of [-0.3, 0.2])
    g.box(0.44, 0.014, 0.02, BLACK, { p: [x, van ? 1.17 : 0.955, van ? -1.95 : -1.1], r: [0, 0, 0.08] });
  return g.build().rotateY(PI);
}

/** 路線バス。前が +z。車体の色は白い所だけに掛かる */
export function busGeometry(): THREE.BufferGeometry {
  const g = new GeoBag(false, false),
    BODY = 0xffffff,
    GLASS = 0x26344a,
    BLACK = 0x20222a,
    W = 1.2,
    L = 4.6;
  g.box(W * 2, 1.05, L * 2, BODY, { p: [0, 0.85, 0] })
    .box(W * 2, 0.62, L * 2, BODY, { p: [0, 2.7, 0] })
    .box(W * 2 - 0.08, 1.1, L * 2 - 0.08, GLASS, { p: [0, 1.9, 0] })
    .box(W * 2 - 0.4, 0.2, 4, 0xd4d6dc, { p: [0, 3.1, -1] })
    .box(W * 2 + 0.02, 0.26, L * 2 + 0.02, 0xf0e8d0, { p: [0, 1.02, 0] })
    .box(W * 2 + 0.01, 0.14, L * 2 + 0.01, BLACK, { p: [0, 0.36, 0] })
    // 行き先の表示
    .box(1.7, 0.36, 0.06, BLACK, { p: [0, 2.68, L + 0.01] })
    .box(1.4, 0.2, 0.07, 0xffb84a, { p: [0, 2.68, L + 0.02] });
  for (const s of [1, -1]) {
    for (let i = 0; i <= 6; i++) g.box(0.05, 1.12, 0.12, BODY, { p: [s * (W - 0.02), 1.9, -L + 0.1 + i * 1.5] });
    g.box(0.12, 1.12, 0.1, BODY, { p: [s * (W - 0.06), 1.9, L - 0.05] })
      .box(0.34, 0.2, 0.05, 0xfff8e0, { p: [s * 0.86, 0.72, L + 0.01] })
      .box(0.2, 0.34, 0.05, 0xe83040, { p: [s * 0.98, 0.9, -L - 0.01] })
      .box(0.1, 0.34, 0.14, BLACK, { p: [s * (W + 0.14), 2.1, L + 0.1] });
    for (const z of [-2.7, 2.9])
      g.add(new THREE.CylinderGeometry(0.47, 0.47, 0.28, 20), BLACK, {
        p: [s * (W - 0.12), 0.47, z],
        r: [0, 0, Math.PI / 2],
      }).add(new THREE.CylinderGeometry(0.26, 0.26, 0.3, 14), 0xc4c8d2, {
        p: [s * (W - 0.12), 0.47, z],
        r: [0, 0, Math.PI / 2],
      });
  }
  // 乗り降りする戸は、進む向きの左側
  for (const z of [3.7, -0.4])
    for (const d of [-0.3, 0.3]) g.box(0.03, 1.9, 0.54, 0x5a7488, { p: [W + 0.01, 1.4, z + d] });
  return g.build();
}
