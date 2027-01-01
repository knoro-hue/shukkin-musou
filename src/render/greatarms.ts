import * as THREE from 'three';
import type { GreatArmId } from '../config/foearms';
import { GeoBag } from './geo';

/**
 * 役職者の大型武器。握りの真ん中が原点で、+y が先、+z が刃の側。
 * g は金属の部分、c は属性の色で光る部分（foearm.ts で、その人の色を掛ける）
 */
type Pt = [number, number];
const PI = Math.PI,
  BLACK = 0x23222c,
  COAL = 0x34343f,
  STEEL = 0xa9b3c0,
  EDGE = 0xf4f8fc,
  GOLD = 0xd9a93e,
  PALE = 0xe9e4d6,
  LIT = 0xffffff;
const cyl = (r0: number, r1: number, h: number, n = 16) => new THREE.CylinderGeometry(r0, r1, h, n),
  cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n),
  ring = (r: number, t: number, arc = PI * 2) => new THREE.TorusGeometry(r, t, 8, 28, arc);
/** 前後（z）と上下（y）で描いた形に、左右の厚みを付ける。縁は薄く落とす */
const plate = (at: Pt[], thick: number, bevel = 0.012) =>
  new THREE.ExtrudeGeometry(new THREE.Shape(at.map(([z, y]) => new THREE.Vector2(z, y))), {
    depth: thick * 0.4,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: thick * 0.3,
    bevelSegments: 1,
  })
    .translate(0, 0, -thick * 0.2)
    .rotateY(-PI / 2);
/** 制御点3つの曲線を、点の並びにする */
const bend = (a: Pt, b: Pt, c: Pt, n = 14): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      u = 1 - t;
    return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
  });
const flip = (L: Pt[]): Pt[] => L.map(([z, y]): Pt => [-z, y]).reverse();
/** 左右対称の刃。片側の輪郭を、下から先まで書く */
const both = (L: Pt[]): Pt[] => [...L, ...flip(L)];
/** 柄。巻き革と、金具の輪を付ける */
function pole(g: GeoBag, from: number, to: number, r: number, color: number, metal: number) {
  g.add(cyl(r * 0.94, r, to - from), color, { p: [0, (from + to) / 2, 0] });
  for (const y of [from + 0.02, -0.3, 0.3, to - 0.06]) g.add(cyl(r * 1.45, r * 1.45, 0.035), metal, { p: [0, y, 0] });
  for (let i = 0; i < 7; i++)
    g.add(ring(r * 1.04, 0.004), metal, { p: [0, -0.2 + i * 0.066, 0], r: [PI / 2 + 0.3, 0, 0], line: 0 });
  g.add(cone(r * 1.5, 0.14), metal, { p: [0, from - 0.07, 0], r: [PI, 0, 0] });
}
/** 両手で握る長い柄と、柄頭 */
function hilt(g: GeoBag, low: number, top: number, wrap: number, metal: number) {
  g.add(cyl(0.019, 0.021, top - low), wrap, { p: [0, (low + top) / 2, 0] }).add(
    new THREE.IcosahedronGeometry(0.042, 1),
    metal,
    {
      p: [0, low - 0.02, 0],
    },
  );
  for (let y = low + 0.05; y < top - 0.03; y += 0.055)
    g.add(ring(0.0205, 0.0045), COAL, { p: [0, y, 0], r: [PI / 2 + 0.35, 0, 0], line: 0 });
}
/** 大鎌の刃。首から前へ弧を描いて下り、内側が切れる */
function sickle(g: GeoBag, c: GeoBag, y: number, out: number, drop: number, dark: number) {
  const back = bend([-0.05, y + 0.13], [out * 0.62, y + 0.34], [out, y - drop]),
    inner = bend([out, y - drop], [out * 0.56, y + 0.08], [0, y - 0.1]);
  g.add(plate([...back, ...inner.slice(1)], 0.034), dark);
  const mid = bend([out, y - drop], [out * 0.58, y + 0.13], [0.03, y - 0.03]);
  g.add(plate([...mid, ...inner.slice(0, -1).reverse()], 0.04, 0.006), EDGE, { line: 0 });
  // 峰に沿って、属性の光が走る
  const a = bend([0.05, y + 0.11], [out * 0.6, y + 0.265], [out * 0.9, y - drop * 0.62]),
    b = bend([out * 0.9, y - drop * 0.62], [out * 0.6, y + 0.235], [0.05, y + 0.085]);
  c.add(plate([...a, ...b.slice(1)], 0.05, 0.002), LIT, { line: 0 });
  // 峰の逆とげ
  for (const [k, n] of [
    [0.24, 0.1],
    [0.42, 0.13],
    [0.6, 0.1],
  ]) {
    const [z, h] = back[Math.round(k * 14)];
    g.add(cone(0.026, n, 4), dark, { p: [0, h + n * 0.36, z], r: [-0.5, 0, 0], s: [0.5, 1, 1] });
  }
}

const SHAPES: Record<GreatArmId, (g: GeoBag, c: GeoBag) => void> = {
  // 尾崎：命の経費を刈り取る大鎌
  scythe(g, c) {
    pole(g, -0.78, 1.2, 0.019, BLACK, STEEL);
    sickle(g, c, 1.16, 1.02, 0.36, 0x4a2438);
    g.add(cyl(0.05, 0.036, 0.2), COAL, { p: [0, 1.14, 0] })
      .add(
        plate(
          [
            [0, 1.24],
            [-0.34, 1.4],
            [-0.2, 1.16],
            [0, 1.05],
          ],
          0.03,
        ),
        0x4a2438,
      )
      .add(cone(0.032, 0.24, 6), STEEL, { p: [0, 1.36, 0] });
    c.add(new THREE.OctahedronGeometry(0.045), LIT, { p: [0, 1.14, 0], s: [1.35, 1.4, 1] });
  },
  // ジョーカー：どくろの付いた、死神の大鎌
  reaper(g, c) {
    pole(g, -0.82, 1.24, 0.021, 0x17151d, PALE);
    sickle(g, c, 1.2, 1.22, 0.5, BLACK);
    // 裏の小さな刃
    g.add(
      plate(
        [...bend([0.02, 1.27], [-0.3, 1.38], [-0.5, 1.08]), ...bend([-0.5, 1.08], [-0.28, 1.2], [0.02, 1.12]).slice(1)],
        0.028,
      ),
      BLACK,
    );
    // どくろ。目の奥が光る
    g.add(new THREE.SphereGeometry(0.082, 20, 16), PALE, { p: [0, 1.25, 0.005], s: [0.9, 1, 1.08] })
      .box(0.08, 0.07, 0.07, PALE, { p: [0, 1.17, 0.045] })
      .add(ring(0.085, 0.012), GOLD, { p: [0, 1.3, 0], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) g.box(0.012, 0.022, 0.012, 0xffffff, { p: [-0.024 + i * 0.016, 1.14, 0.082], line: 0 });
    for (const s of [1, -1]) {
      c.add(new THREE.SphereGeometry(0.021, 10, 8), LIT, { p: [0.032 * s, 1.245, 0.078] });
      for (let i = 0; i < 3; i++)
        g.add(new THREE.CapsuleGeometry(0.009, 0.12, 3, 8), PALE, {
          p: [0.05 * s, 1.03 - i * 0.055, 0.015],
          r: [0.3, 0, 0.9 * s],
        });
    }
    g.add(cone(0.03, 0.2, 6), PALE, { p: [0, 1.42, 0] });
  },
  // 飯打：海神の三つまたの槍
  trident(g, c) {
    pole(g, -0.9, 1.16, 0.019, 0x1d3a52, GOLD);
    const blade = (w: number, lo: number, hi: number): Pt[] =>
      both([
        [0.018, lo],
        [w, lo + (hi - lo) * 0.38],
        [w * 0.55, lo + (hi - lo) * 0.74],
        [0, hi],
      ]);
    g.add(plate(blade(0.062, 1.2, 1.94), 0.036), STEEL).add(plate(blade(0.03, 1.26, 1.86), 0.046, 0.003), EDGE, {
      line: 0,
    });
    for (const s of [1, -1]) {
      const at = (L: Pt[]) => (s > 0 ? L : flip(L));
      g.add(
        plate(
          at([
            ...bend([0.01, 1.2], [0.3, 1.18], [0.27, 1.5]),
            [0.34, 1.46],
            [0.255, 1.8],
            ...bend([0.205, 1.5], [0.21, 1.3], [0.01, 1.3]),
          ]),
          0.034,
        ),
        STEEL,
      ).add(
        plate(
          at([
            ...bend([0.03, 1.215], [0.265, 1.2], [0.25, 1.5]),
            [0.254, 1.72],
            ...bend([0.23, 1.5], [0.24, 1.24], [0.03, 1.245]),
          ]),
          0.044,
          0.002,
        ),
        GOLD,
        { line: 0 },
      );
      // 波をかたどった、ひれ
      g.add(plate(at([[0.02, 1.16], ...bend([0.05, 1.14], [0.2, 1.12], [0.18, 0.98]), [0.02, 1.02]]), 0.02), GOLD);
    }
    g.add(cyl(0.05, 0.03, 0.16), GOLD, { p: [0, 1.14, 0] }).add(ring(0.075, 0.012), GOLD, {
      p: [0, 1.25, 0],
      r: [0, PI / 2, 0],
    });
    c.add(new THREE.SphereGeometry(0.05, 18, 14), LIT, { p: [0, 1.25, 0] }).add(
      plate(blade(0.012, 1.34, 1.74), 0.054, 0.001),
      LIT,
      { line: 0 },
    );
  },
  // 佐久間：人の背丈ほどもある、噴き口の付いた炎の大剣
  buster(g, c) {
    hilt(g, -0.34, 0.13, 0x8a2a1c, GOLD);
    g.box(0.085, 0.11, 0.34, COAL, { p: [0, 0.17, 0.02] })
      .box(0.1, 0.05, 0.4, GOLD, { p: [0, 0.14, 0.02] })
      .add(
        plate(
          [
            [-0.13, 0.22],
            [0.19, 0.22],
            [0.21, 1.42],
            [0.13, 1.62],
            [-0.13, 1.78],
          ],
          0.062,
          0.016,
        ),
        COAL,
      )
      .add(
        plate(
          [
            [0.1, 0.24],
            [0.2, 0.24],
            [0.218, 1.42],
            [0.135, 1.625],
            [0.07, 1.6],
            [0.12, 1.4],
          ],
          0.07,
          0.006,
        ),
        EDGE,
        { line: 0 },
      )
      .add(
        plate(
          [
            [-0.1, 0.3],
            [-0.02, 0.3],
            [-0.02, 1.5],
            [-0.1, 1.56],
          ],
          0.076,
          0.003,
        ),
        0x5a2018,
        { line: 0 },
      );
    for (let i = 0; i < 5; i++) {
      const y = 0.42 + i * 0.23;
      g.add(
        plate(
          [
            [-0.12, y],
            [-0.22, y + 0.12],
            [-0.12, y + 0.14],
          ],
          0.05,
        ),
        0x5a2018,
      );
      c.box(0.088, 0.13, 0.03, LIT, { p: [0, y + 0.05, -0.06], r: [0.5, 0, 0], line: 0 });
    }
    for (const s of [1, -1]) g.add(cyl(0.024, 0.024, 0.02), GOLD, { p: [0.05 * s, 0.17, 0.02], r: [0, 0, PI / 2] });
  },
  // 御堂：首を落とすための、黒い断罪の大剣
  doom(g, c) {
    hilt(g, -0.38, 0.13, 0x3a0d16, GOLD);
    for (const s of [1, -1]) {
      const at = (L: Pt[]) => (s > 0 ? L : flip(L));
      g.add(
        plate(
          at([[0, 0.1], ...bend([0.1, 0.1], [0.2, 0.06], [0.25, -0.06]), ...bend([0.2, 0.14], [0.14, 0.2], [0, 0.22])]),
          0.06,
        ),
        GOLD,
      );
    }
    g.add(
      plate(
        both([
          [0.07, 0.2],
          [0.1, 0.42],
          [0.075, 0.5],
          [0.115, 0.92],
          [0.085, 1.0],
          [0.16, 1.46],
          [0.19, 1.5],
          [0.12, 1.66],
          [0.0, 1.9],
        ]),
        0.056,
        0.016,
      ),
      BLACK,
    ).add(
      plate(
        both([
          [0.045, 0.26],
          [0.06, 1.0],
          [0.1, 1.5],
          [0.05, 1.66],
          [0, 1.74],
        ]),
        0.066,
        0.004,
      ),
      COAL,
      { line: 0 },
    );
    for (const s of [1, -1])
      g.add(
        plate(
          (s > 0 ? (L: Pt[]) => L : flip)([
            [0.1, 1.02],
            [0.165, 1.46],
            [0.2, 1.5],
            [0.125, 1.665],
            [0.1, 1.5],
          ]),
          0.07,
          0.004,
        ),
        EDGE,
        { line: 0 },
      );
    c.add(
      plate(
        both([
          [0.008, 0.34],
          [0.02, 0.9],
          [0.012, 1.3],
          [0, 1.6],
        ]),
        0.076,
        0.002,
      ),
      LIT,
      { line: 0 },
    );
    for (const y of [0.55, 0.85, 1.15])
      c.add(
        plate(
          [
            [-0.05, y + 0.06],
            [0, y],
            [0.05, y + 0.06],
            [0, y + 0.03],
          ],
          0.076,
          0.001,
        ),
        LIT,
        { line: 0 },
      );
    c.add(new THREE.OctahedronGeometry(0.045), LIT, { p: [0, 0.17, 0], s: [1.2, 1.5, 1] });
  },
  // 永井：王冠をいただく、玉座の斧槍
  halberd(g, c) {
    pole(g, -0.88, 1.2, 0.021, PALE, GOLD);
    g.add(
      plate(
        [
          [0.02, 0.98],
          ...bend([0.14, 1.02], [0.24, 0.96], [0.3, 0.74]),
          ...bend([0.34, 0.78], [0.56, 1.16], [0.34, 1.56]),
          ...bend([0.3, 1.58], [0.24, 1.36], [0.02, 1.32]),
        ],
        0.04,
      ),
      STEEL,
    )
      .add(
        plate(
          [...bend([0.3, 0.74], [0.56, 1.16], [0.3, 1.58]), ...bend([0.3, 1.5], [0.47, 1.16], [0.3, 0.84])],
          0.05,
          0.004,
        ),
        EDGE,
        { line: 0 },
      )
      .add(
        plate(
          [
            [-0.02, 1.3],
            ...bend([-0.16, 1.28], [-0.34, 1.24], [-0.4, 1.0]),
            ...bend([-0.3, 1.1], [-0.2, 1.1], [-0.02, 1.06]),
          ],
          0.034,
        ),
        STEEL,
      )
      .add(
        plate(
          both([
            [0.02, 1.36],
            [0.065, 1.56],
            [0.03, 1.8],
            [0, 2.02],
          ]),
          0.036,
        ),
        STEEL,
      )
      .add(cyl(0.062, 0.04, 0.3), GOLD, { p: [0, 1.17, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      g.add(cone(0.02, 0.1, 4), GOLD, { p: [Math.sin(a) * 0.06, 1.37, Math.cos(a) * 0.06] }).add(
        new THREE.SphereGeometry(0.012, 8, 6),
        0xffffff,
        {
          p: [Math.sin(a) * 0.06, 1.43, Math.cos(a) * 0.06],
        },
      );
    }
    for (const s of [1, -1])
      c.add(new THREE.OctahedronGeometry(0.036), LIT, { p: [0.055 * s, 1.17, 0], s: [0.7, 1.5, 1] });
    c.add(ring(0.06, 0.009), LIT, { p: [0, 1.16, 0.2], r: [0, PI / 2, 0], s: [1, 1, 3.2] }).add(
      plate(
        both([
          [0.012, 1.46],
          [0.01, 1.7],
          [0, 1.84],
        ]),
        0.05,
        0.001,
      ),
      LIT,
      { line: 0 },
    );
  },
  // 松浦：止まった時計の、針の大剣
  clock(g, c) {
    hilt(g, -0.36, 0.1, 0x2a3566, GOLD);
    // 文字盤のつば
    g.add(ring(0.2, 0.02), GOLD, { p: [0, 0.3, 0], r: [0, PI / 2, 0] })
      .add(ring(0.145, 0.009), GOLD, { p: [0, 0.3, 0], r: [0, PI / 2, 0] })
      .add(cyl(0.05, 0.05, 0.075), GOLD, { p: [0, 0.3, 0], r: [0, 0, PI / 2] });
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      g.box(0.03, 0.05, i % 3 ? 0.01 : 0.022, i % 3 ? GOLD : EDGE, {
        p: [0, 0.3 + Math.cos(a) * 0.172, Math.sin(a) * 0.172],
        r: [a, 0, 0],
      });
      g.box(0.034, 0.04, 0.04, GOLD, {
        p: [0, 0.3 + Math.cos(a + 0.26) * 0.225, Math.sin(a + 0.26) * 0.225],
        r: [a + 0.26, 0, 0],
      });
    }
    // 長い針の刃。途中に輪、先に大きな剣先
    g.add(
      plate(
        both([
          [0.045, 0.3],
          [0.05, 0.96],
          [0.03, 1.04],
        ]),
        0.05,
      ),
      STEEL,
    )
      .add(ring(0.095, 0.024), GOLD, { p: [0, 1.14, 0], r: [0, PI / 2, 0] })
      .add(
        plate(
          [
            ...bend([0.03, 1.22], [0.07, 1.3], [0.2, 1.3], 6),
            ...bend([0.16, 1.42], [0.06, 1.6], [0, 1.96], 10),
            ...flip([
              ...bend([0.03, 1.22], [0.07, 1.3], [0.2, 1.3], 6),
              ...bend([0.16, 1.42], [0.06, 1.6], [0, 1.96], 10),
            ]),
          ],
          0.046,
        ),
        STEEL,
      )
      .add(
        plate(
          both([
            [0.03, 1.33],
            [0.06, 1.42],
            [0, 1.84],
          ]),
          0.056,
          0.003,
        ),
        EDGE,
        { line: 0 },
      )
      // 短い針
      .add(
        plate(
          [
            [-0.02, 0.3],
            [0.1, 0.42],
            [0.13, 0.52],
            [0.03, 0.43],
          ],
          0.06,
        ),
        BLACK,
      );
    c.add(new THREE.SphereGeometry(0.05, 16, 12), LIT, { p: [0, 1.14, 0] }).add(
      plate(
        both([
          [0.01, 0.52],
          [0.012, 0.96],
        ]),
        0.062,
        0.001,
      ),
      LIT,
      { line: 0 },
    );
    c.add(cyl(0.024, 0.024, 0.09), LIT, { p: [0, 0.3, 0], r: [0, 0, PI / 2] });
  },
  // 喜田村：巨大な判子の大つち
  hammer(g, c) {
    pole(g, -0.8, 1.12, 0.022, 0x4a2c20, GOLD);
    const side: [number, number, number] = [PI / 2, 0, 0];
    g.add(cyl(0.16, 0.16, 0.44, 28), 0x6a3a26, { p: [0, 1.2, 0.02], r: side })
      .add(cyl(0.21, 0.185, 0.14, 30), GOLD, { p: [0, 1.2, 0.3], r: side })
      .add(cyl(0.18, 0.13, 0.1, 28), GOLD, { p: [0, 1.2, -0.25], r: [-PI / 2, 0, 0] })
      .add(cone(0.1, 0.24, 8), STEEL, { p: [0, 1.2, -0.41], r: [-PI / 2, 0, 0] })
      .box(0.1, 0.42, 0.12, COAL, { p: [0, 1.2, 0.02] })
      .add(cone(0.045, 0.16, 6), GOLD, { p: [0, 1.48, 0.02] });
    for (const z of [-0.14, 0.16]) g.add(ring(0.162, 0.014), GOLD, { p: [0, 1.2, z] });
    // 印面。輪と、彫られた字の線が光る
    g.add(cyl(0.195, 0.195, 0.03, 30), 0xa81c1c, { p: [0, 1.2, 0.375], r: side });
    c.add(ring(0.165, 0.013), LIT, { p: [0, 1.2, 0.392], line: 0 });
    for (const [x, y, w, h] of [
      [0, 1.28, 0.16, 0.02],
      [0, 1.2, 0.2, 0.02],
      [0, 1.12, 0.14, 0.02],
      [0, 1.2, 0.02, 0.22],
      [-0.07, 1.24, 0.02, 0.08],
      [0.07, 1.16, 0.02, 0.08],
    ])
      c.box(w, h, 0.012, LIT, { p: [x, y, 0.392], line: 0 });
  },
  // 長島：言霊の玉を抱いた、三日月の長柄
  moon(g, c) {
    pole(g, -0.84, 1.1, 0.019, 0x3a2250, PALE);
    const o: Pt[] = [],
      i_: Pt[] = [];
    for (let i = 0; i <= 26; i++) {
      const a = PI * (1.5 + ((i / 26) * 2 - 1) * 0.8),
        t = Math.abs(i / 13 - 1);
      o.push([Math.cos(a) * 0.43, 1.56 + Math.sin(a) * 0.43]);
      i_.unshift([Math.cos(a) * (0.43 - 0.15 * (1 - t ** 1.8)), 1.56 + Math.sin(a) * (0.43 - 0.15 * (1 - t ** 1.8))]);
    }
    g.add(plate([...o, ...i_.slice(1, -1)], 0.036), STEEL);
    g.add(plate([...o, ...o.map(([z, y]): Pt => [z * 0.94, 1.56 + (y - 1.56) * 0.94]).reverse()], 0.046, 0.003), EDGE, {
      line: 0,
    });
    g.add(cyl(0.055, 0.032, 0.16), PALE, { p: [0, 1.08, 0] });
    // 柄の尻の刃
    g.add(
      plate(
        both([
          [0.02, -0.84],
          [0.1, -0.98],
          [0.075, -1.06],
          [0, -1.16],
        ]).map(([z, y]): Pt => [z, y]),
        0.03,
      ),
      STEEL,
    );
    c.add(new THREE.SphereGeometry(0.09, 22, 18), LIT, { p: [0, 1.5, 0] });
    for (const [r, x] of [
      [0.15, 0.5],
      [0.18, -0.7],
    ])
      c.add(ring(r, 0.006), LIT, { p: [0, 1.5, 0], r: [x, PI / 2 + x * 0.6, 0], line: 0 });
  },
  // 前島：締切を刻む、回転のこぎりの大剣
  saw(g, c) {
    hilt(g, -0.32, 0.1, 0x2b2b35, 0xff6fae);
    g.box(0.13, 0.22, 0.27, COAL, { p: [0, 0.2, 0.0] })
      .box(0.15, 0.05, 0.3, 0xff6fae, { p: [0, 0.12, 0] })
      .box(0.145, 0.09, 0.1, BLACK, { p: [0, 0.24, -0.15] })
      .add(ring(0.085, 0.014, PI), STEEL, { p: [0, 0.3, -0.16], r: [0, PI / 2, 0] });
    for (const y of [0.16, 0.2, 0.24]) g.add(cyl(0.013, 0.013, 0.17), STEEL, { p: [0, y, 0.15], r: [0, 0, PI / 2] });
    g.add(
      plate(
        both([
          [0.1, 0.3],
          [0.115, 1.46],
          [0.07, 1.62],
          [0, 1.67],
        ]),
        0.045,
        0.006,
      ),
      COAL,
    );
    // 刃を一周する、とがった歯
    const tooth = (z: number, y: number, a: number) =>
      g.add(
        plate(
          [
            [-0.035, 0],
            [0.045, 0],
            [0.01, 0.085],
          ],
          0.036,
          0.004,
        ),
        EDGE,
        { p: [0, y, z], r: [a, 0, 0] },
      );
    for (let i = 0; i < 12; i++) {
      tooth(0.118, 0.38 + i * 0.096, PI / 2);
      tooth(-0.118, 0.38 + i * 0.096, -PI / 2);
    }
    for (const a of [-1, -0.5, 0, 0.5, 1]) tooth(Math.sin(a) * 0.115, 1.52 + Math.cos(a) * 0.14, a);
    c.add(
      plate(
        both([
          [0.016, 0.42],
          [0.016, 1.44],
          [0, 1.52],
        ]),
        0.06,
        0.002,
      ),
      LIT,
      { line: 0 },
    );
    for (let i = 0; i < 4; i++) c.box(0.056, 0.014, 0.13, LIT, { p: [0, 0.56 + i * 0.25, 0], line: 0 });
  },
  // 飯星：手柄を喰らう、凶つ星の長柄
  star(g, c) {
    pole(g, -0.8, 1.06, 0.02, 0x431a5c, GOLD);
    const S = (R: number, r: number): Pt[] =>
      Array.from({ length: 10 }, (_, i): Pt => {
        const a = (i * PI) / 5,
          q = i % 2 ? r : R * (i === 0 ? 1.28 : 1);
        return [Math.sin(a) * q, 1.42 + Math.cos(a) * q];
      });
    g.add(plate(S(0.46, 0.17), 0.05, 0.016), GOLD).add(plate(S(0.34, 0.13), 0.066, 0.004), BLACK, { line: 0 });
    for (let i = 0; i < 5; i++) {
      const a = (i * PI * 2) / 5,
        q = i ? 0.3 : 0.38;
      g.add(
        plate(
          [
            [-0.03, 0],
            [0.03, 0],
            [0, 0.19],
          ],
          0.076,
          0.003,
        ),
        EDGE,
        { p: [0, 1.42 + Math.cos(a) * q, Math.sin(a) * q], r: [a, 0, 0], line: 0 },
      );
    }
    g.add(cyl(0.05, 0.03, 0.14), GOLD, { p: [0, 1.08, 0] });
    c.add(new THREE.SphereGeometry(0.075, 18, 14), LIT, { p: [0, 1.42, 0] }).add(ring(0.145, 0.01), LIT, {
      p: [0, 1.42, 0],
      r: [0, PI / 2, 0],
      s: [1, 1, 4],
    });
  },
  // 蛭間：取り立てを断ち切る、反りの深い大なた
  cleaver(g, c) {
    hilt(g, -0.34, 0.12, 0x1b4a34, GOLD);
    g.box(0.07, 0.06, 0.24, GOLD, { p: [0, 0.15, 0.02] }).add(
      plate(
        [
          [-0.06, 0.18],
          [0.09, 0.18],
          ...bend([0.1, 0.5], [0.3, 1.0], [0.34, 1.36]),
          ...bend([0.3, 1.6], [0.16, 1.66], [-0.1, 1.8]),
          ...bend([-0.06, 1.5], [0.02, 1.0], [-0.06, 0.5]),
        ],
        0.05,
        0.014,
      ),
      0x3c4a48,
    );
    g.add(
      plate(
        [
          [0.09, 0.2],
          ...bend([0.1, 0.5], [0.3, 1.0], [0.34, 1.36]),
          ...bend([0.3, 1.6], [0.16, 1.66], [-0.1, 1.8]),
          ...bend([0.14, 1.58], [0.24, 1.5], [0.25, 1.34]),
          ...bend([0.22, 1.0], [0.06, 0.6], [0.05, 0.2]),
        ],
        0.06,
        0.004,
      ),
      EDGE,
      { line: 0 },
    );
    for (const y of [0.9, 1.1, 1.3, 1.5])
      g.add(ring(0.042, 0.009), GOLD, { p: [0, y, -0.025 - (y < 1.2 ? 0 : 0.02)], r: [0, 0, 0] });
    c.add(
      plate(
        [...bend([0.02, 0.36], [0.06, 0.8], [0.13, 1.3]), ...bend([0.1, 1.3], [0.035, 0.8], [0, 0.36])],
        0.066,
        0.002,
      ),
      LIT,
      { line: 0 },
    );
  },
};
export interface GreatShape {
  metal: THREE.BufferGeometry;
  core: THREE.BufferGeometry;
}
const made = new Map<GreatArmId, GreatShape>();
/** 形。重いので、初めて使うときに1度だけ作る */
export function greatShape(id: GreatArmId): GreatShape {
  let s = made.get(id);
  if (!s) {
    const g = new GeoBag(),
      c = new GeoBag();
    SHAPES[id](g, c);
    s = { metal: g.build(), core: c.build() };
    s.metal.userData.shared = s.core.userData.shared = true;
    made.set(id, s);
  }
  return s;
}
