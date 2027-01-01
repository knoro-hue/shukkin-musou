import * as THREE from 'three';
import { STORES } from '../config/items';
import { MALL, SHOP_IDS, type ShopId } from '../config/mall';
import type { StageDef } from '../config/stages';
import { GeoBag, type V3 } from '../render/geo';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import type { Box } from './collision';
import { disposeGroup, Panels } from './panels';
import type { Scenery } from './scenery';

/** 店ごとの色 [看板, 奥の壁, 床, 印の文字] */
const LOOK: Record<ShopId | 'flower', [number, number, number, string]> = {
  salon: [0xa8446a, 0xfbeef3, 0xe6d6da, '髪'],
  wear: [0x23395c, 0xece7db, 0xb99a76, '服'],
  drug: [0x2c8a5a, 0xf2faf5, 0xe3ece6, '薬'],
  burger: [0xc83a2c, 0xfff0cf, 0xd9b98a, '食'],
  cafe: [0x5a3c2c, 0xe9dac2, 0x8a6446, '茶'],
  flower: [0x4f7f4a, 0xf3f7ec, 0xd8ccb2, '花'],
};
const WOOD = 0xc9a77c,
  WHITE = 0xf6f4ef,
  STEEL = 0xb8c0c8,
  DARK = 0x3a4048;

/** 駅ビルの館内。白い壁と木の枠の通路の両側に、店が3軒ずつ並ぶ */
export function mall(def: StageDef, evening: boolean): Scenery {
  const group = new THREE.Group(),
    boxes: Box[] = [],
    bag = new GeoBag(false, false),
    /** 光って見える面 */ shine = new GeoBag(false, false),
    atlas = new Atlas(1024, 1024),
    panels = new Panels(),
    { half: H, deep: D, high: T, wide: W } = MALL,
    mid = (def.zMax + def.zMin) / 2,
    len = def.zMax - def.zMin;
  // 磨いた石の床
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len + 8).rotateX(-Math.PI / 2),
    painted(
      new THREE.MeshLambertMaterial({
        map: repeatTexture(
          (g, s) => {
            g.fillStyle = '#e9e4da';
            g.fillRect(0, 0, s, s);
            g.fillStyle = '#dfd8cb';
            g.fillRect(0, 0, s / 2, s / 2);
            g.fillRect(s / 2, s / 2, s / 2, s / 2);
            g.strokeStyle = 'rgba(120,108,92,.25)';
            g.strokeRect(0, 0, s, s);
          },
          H,
          (len + 8) / 2,
        ),
      }),
      0.7,
    ),
  );
  floor.position.set(0, 0, mid + 4);
  floor.receiveShadow = true;
  group.add(floor);
  // 真ん中に木目の帯、天井に長い明かり
  bag.box(2.4, 0.012, len + 8, 0xd6bd98, { p: [0, 0.006, mid + 4] });
  const lid = new THREE.Mesh(
    new THREE.PlaneGeometry((H + D) * 2, len + 8).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xe9e6df }),
  );
  lid.position.set(0, T, mid + 4);
  lid.userData.roof = true;
  group.add(lid);
  for (const x of [-3.1, 0, 3.1]) shine.box(0.34, 0.05, len + 4, 0xffffff, { p: [x, T - 0.04, mid + 2] });
  for (let z = def.zMax; z > def.zMin; z -= 2.6) bag.box(H * 2, 0.16, 0.12, WOOD, { p: [0, T - 0.12, z] });

  /** 看板。丸い印と店名 */
  const sign = (name: string, mark: string, color: number) =>
    atlas.add(500, 92, (g, w, h) => {
      const c = `#${color.toString(16).padStart(6, '0')}`;
      g.fillStyle = c;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(52, h / 2, 33, 0, 7);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = c;
      fitText(g, mark, 52, h / 2 + 3, 46, 44);
      g.fillStyle = '#fff';
      fitText(g, name, w / 2 + 44, h / 2 + 3, w - 130, 52);
    });
  const bays: [ShopId | 'flower', string, number, number, number][] = [
    ...SHOP_IDS.map((id): [ShopId, string, number, number, number] => [id, STORES[id].name, ...STORES[id].at]),
    ['flower', '花屋 はなこもり', -(H + 1.4), -18.6, Math.PI / 2],
  ];
  for (const [id, name, x, z, ry] of bays) {
    const c = Math.cos(ry),
      s = Math.sin(ry),
      [main, pale, ground, mark] = LOOK[id],
      // u は店の横、o は通路へ向かう向き
      p = (u: number, y: number, o: number): V3 => [x + c * u + s * o, y, z - s * u + c * o],
      b = (u: number, y: number, o: number, w: number, h: number, d: number, col: number, tilt = 0) =>
        bag.box(w, h, d, col, { p: p(u, y, o), r: [tilt, ry, 0] }),
      lit = (u: number, y: number, o: number, w: number, h: number, d: number, col: number) =>
        shine.box(w, h, d, col, { p: p(u, y, o), r: [0, ry, 0] }),
      cy = (u: number, y: number, o: number, r0: number, r1: number, h: number, col: number) =>
        bag.add(new THREE.CylinderGeometry(r0, r1, h, 14), col, { p: p(u, y, o) }),
      ball = (u: number, y: number, o: number, r: number, col: number) =>
        bag.add(new THREE.SphereGeometry(r, 12, 8), col, { p: p(u, y, o) }),
      back = -(D - 1.4),
      front = 1.4;
    // 床・奥の壁・両脇の壁・看板の帯
    b(0, 0.02, (back + front) / 2, W - 0.3, 0.04, D, ground);
    // 奥の壁は、左右どちらの店も同じ明るさに見えるよう、陰を付けない
    lit(0, T / 2, back - 0.1, W, T, 0.2, new THREE.Color(pale).multiplyScalar(0.86).getHex());
    for (const u of [-W / 2, W / 2]) {
      b(u, T / 2, (back + front) / 2, 0.3, T, D, WHITE);
      b(u, T / 2, front + 0.06, 0.5, T, 0.2, WOOD);
    }
    b(0, 3.95, front, W - 0.3, 1.1, 0.2, main);
    b(0, 4.95, front, W - 0.3, 0.9, 0.2, WHITE);
    b(0, 3.36, front + 0.02, W - 0.3, 0.08, 0.3, WOOD);
    const [a, , d] = p(0, 0, front + 0.13);
    panels.add(a, 3.95, d, 5.4, 1, sign(name, mark, main), ry);
    // 店の中の明かり
    for (const u of [-2.2, 0, 2.2]) lit(u, 3.3, -0.4, 1.3, 0.05, 0.5, 0xfff6e2);
    // 売り台。洋装店と美容院は、鏡や服を広く見せる
    const open = id === 'wear' || id === 'salon' || id === 'flower',
      wide = open ? 1.5 : 3.6,
      at = open ? 2.55 : 0;
    b(at, 0.5, 0.1, wide, 1, 0.7, id === 'burger' ? main : WHITE);
    b(at, 1.03, 0.1, wide + 0.16, 0.07, 0.86, id === 'cafe' ? 0x6a4630 : WOOD);
    b(at, 0.16, 0.48, wide, 0.32, 0.06, main);
    const [rx, , rz] = p(at, 0, 0.1);
    boxes.push({ minX: rx - 0.5, maxX: rx + 0.5, minZ: rz - wide / 2, maxZ: rz + wide / 2 });
    if (id === 'drug') {
      // 薬の棚と、緑の十字
      for (let r = 0; r < 4; r++) {
        b(0, 1 + r * 0.55, back + 0.2, W - 1.2, 0.05, 0.34, 0xd5dbd7);
        for (let i = 0; i < 24; i++)
          b(
            (i - 11.5) * 0.26,
            1.18 + r * 0.55,
            back + 0.2,
            0.16,
            0.24 + ((i * 7 + r) % 3) * 0.05,
            0.14,
            [0xffffff, main, 0xe8b84a, 0x7ab0d0, 0xe58a9a][(i * 5 + r * 3) % 5],
          );
      }
      lit(2.9, 2.75, 1.2, 0.72, 0.22, 0.08, 0x3ad07a);
      lit(2.9, 2.75, 1.2, 0.22, 0.72, 0.08, 0x3ad07a);
      for (let i = 0; i < 7; i++) b((i - 3) * 0.44, 1.17, 0.15, 0.2, 0.2, 0.2, [main, 0xe8b84a, 0xffffff][i % 3]);
    } else if (id === 'burger') {
      // 光る品書きと、盆にのせたバーガー
      for (const u of [-2, 0, 2]) {
        b(u, 2.45, back + 0.08, 1.86, 1.06, 0.06, DARK);
        lit(u, 2.45, back + 0.12, 1.74, 0.94, 0.03, 0xffe9b8);
        cy(u - 0.35, 2.34, back + 0.16, 0.24, 0.24, 0.05, 0x7a4424);
        ball(u - 0.35, 2.46, back + 0.14, 0.2, 0xd9923c);
        for (const k of [0, 1, 2]) b(u + 0.4, 2.72 - k * 0.22, back + 0.15, 0.6, 0.06, 0.02, 0xc83a2c);
      }
      for (const u of [-1.2, 0, 1.2]) {
        b(u, 1.08, 0.15, 0.62, 0.03, 0.42, 0x8a3a2a);
        cy(u - 0.1, 1.12, 0.15, 0.13, 0.13, 0.05, 0x7a4424);
        cy(u - 0.1, 1.16, 0.15, 0.14, 0.14, 0.03, 0x6fae3c);
        ball(u - 0.1, 1.18, 0.15, 0.13, 0xd9923c);
        cy(u + 0.18, 1.2, 0.1, 0.07, 0.055, 0.22, 0xffffff);
      }
    } else if (id === 'cafe') {
      // 黒板、吊り下げの明かり、丸椅子、焼き菓子
      b(-1.5, 2.3, back + 0.06, 2.6, 1.3, 0.06, WOOD);
      b(-1.5, 2.3, back + 0.1, 2.44, 1.14, 0.04, 0x2c3a34);
      for (let k = 0; k < 4; k++) b(-1.6 + (k % 2) * 0.2, 2.68 - k * 0.24, back + 0.13, 1.5, 0.05, 0.01, 0xf3efe2);
      for (let r = 0; r < 3; r++) {
        b(1.9, 1.3 + r * 0.5, back + 0.2, 2.6, 0.05, 0.3, 0x6a4630);
        for (let i = 0; i < 9; i++)
          cy(
            0.85 + i * 0.26,
            1.42 + r * 0.5,
            back + 0.2,
            0.07,
            0.055,
            0.16,
            [0xffffff, 0xd9b98a, 0x8a5a3c][(i + r) % 3],
          );
      }
      for (const u of [-1.3, 0, 1.3]) {
        cy(u, 2.9, 0.15, 0.012, 0.012, 0.9, DARK);
        cy(u, 2.42, 0.15, 0.06, 0.2, 0.2, 0x3a2c24);
        shine.add(new THREE.SphereGeometry(0.09, 10, 8), 0xffd890, { p: p(u, 2.34, 0.15) });
        cy(u, 0.66, 0.85, 0.2, 0.2, 0.07, 0x8a4a34);
        cy(u, 0.32, 0.85, 0.03, 0.16, 0.62, DARK);
      }
      for (let i = 0; i < 5; i++) ball((i - 2) * 0.5, 1.13, 0.2, 0.08, [0xd9923c, 0xf3d9b0, 0x8a4a2c][i % 3]);
    } else if (id === 'wear') {
      // つるした服と、着せ替え人形
      for (const [u, w] of [[-1.3, 3.8]] as const) {
        b(u, 2.05, back + 0.5, w, 0.05, 0.05, STEEL);
        for (const q of [u - w / 2, u + w / 2]) b(q, 1.02, back + 0.5, 0.05, 2.05, 0.05, STEEL);
        [0x7c2434, 0x26304e, 0xd59a2c, 0x59633f, 0xe6adb8, 0x24242a, 0x8fb9dc, 0xc4a87c, 0xf1f0ec, 0x33564a].forEach(
          (col, i) => {
            b(u + (i - 4.5) * 0.35, 1.58, back + 0.5, 0.09, 0.78, 0.44, col);
            b(u + (i - 4.5) * 0.35, 2, back + 0.5, 0.02, 0.09, 0.02, STEEL);
          },
        );
      }
      b(2.5, 1.9, back + 0.08, 1.3, 2.5, 0.08, 0xe8c06a);
      b(2.5, 1.9, back + 0.13, 1.14, 2.34, 0.04, 0xcfe6f2);
      for (const [u, top, low, skirt] of [
        [-2.9, 0xd59a2c, 0x282932, false],
        [-1.5, 0xe6adb8, 0x2b3a60, true],
      ] as const) {
        cy(u, 0.05, 0.3, 0.3, 0.34, 0.1, WOOD);
        if (skirt) {
          cy(u, 0.76, 0.3, 0.13, 0.3, 0.46, low);
          for (const o of [-0.08, 0.08]) cy(u + o, 0.32, 0.3, 0.05, 0.04, 0.5, 0xe8dcc8);
        } else for (const o of [-0.09, 0.09]) cy(u + o, 0.54, 0.3, 0.1, 0.09, 0.9, low);
        cy(u, 1.22, 0.3, 0.19, 0.16, 0.5, top);
        for (const o of [-0.25, 0.25]) cy(u + o, 1.18, 0.3, 0.062, 0.05, 0.56, top);
        cy(u, 1.53, 0.3, 0.045, 0.06, 0.14, 0xe8dcc8);
        ball(u, 1.7, 0.3, 0.115, 0xe8dcc8);
      }
    } else if (id === 'salon') {
      // 丸い鏡と椅子、回る看板
      for (const u of [-2.5, -0.7, 1.1]) {
        const turn = { r: [Math.PI / 2, 0, -ry] as V3 };
        bag.add(new THREE.CylinderGeometry(0.66, 0.66, 0.05, 28), 0xe8c06a, { p: p(u, 1.95, back + 0.06), ...turn });
        bag.add(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 28), 0xcfe6f2, { p: p(u, 1.95, back + 0.08), ...turn });
        b(u, 1.02, back + 0.24, 1.3, 0.07, 0.42, WOOD);
        for (const [k, col] of [main, 0xffffff, 0x7ab0d0].entries())
          cy(u - 0.3 + k * 0.16, 1.15, back + 0.22, 0.045, 0.05, 0.2, col);
        cy(u, 0.05, -0.7, 0.3, 0.32, 0.06, STEEL);
        cy(u, 0.28, -0.7, 0.06, 0.06, 0.42, STEEL);
        b(u, 0.54, -0.7, 0.62, 0.16, 0.6, 0x3c2a34);
        b(u, 0.94, -0.42, 0.58, 0.72, 0.13, 0x3c2a34, 0.1);
        for (const o of [-0.34, 0.34]) b(u + o, 0.74, -0.7, 0.08, 0.08, 0.5, STEEL);
      }
      for (let i = 0; i < 8; i++)
        cy(-3.35, 0.78 + i * 0.16, 1.1, 0.13, 0.13, 0.16, [0xf6f6f6, 0xc8384a, 0xf6f6f6, 0x2c5aa8][i % 4]);
      cy(-3.35, 0.35, 1.1, 0.17, 0.2, 0.7, STEEL);
      cy(-3.35, 2.03, 1.1, 0.17, 0.17, 0.1, STEEL);
    } else {
      // 花のバケツを、段にして並べる
      const tone = [0xe86a8a, 0xf6c84a, 0xffffff, 0xb07ad0, 0xf08a5a];
      for (let r = 0; r < 3; r++) {
        b(-0.9, 0.2 + r * 0.24, 0.5 - r * 0.6, 4.6, 0.4 + r * 0.48, 0.56, 0xa88a64);
        for (let i = 0; i < 9; i++) {
          const u = -2.95 + i * 0.52,
            y = 0.4 + r * 0.48,
            o = 0.5 - r * 0.6;
          cy(u, y + 0.15, o, 0.15, 0.11, 0.3, STEEL);
          ball(u, y + 0.4, o, 0.19, 0x4f8a46);
          for (let k = 0; k < 5; k++)
            ball(
              u + Math.cos(k * 1.26) * 0.11,
              y + 0.52 + (k % 2) * 0.05,
              o + Math.sin(k * 1.26) * 0.11,
              0.07,
              tone[(i + r * 2) % 5],
            );
        }
      }
    }
  }
  // 奥の壁：大きな窓と、駅ビルの名前
  const end = def.zMin;
  bag.box((H + D) * 2, T, 0.3, WHITE, { p: [0, T / 2, end - 0.15] });
  shine.box(8.4, 3, 0.06, evening ? 0xf2a878 : 0xc8e6f8, { p: [0, 1.7, end + 0.04] });
  for (let i = 0; i < 9; i++) {
    const h = 0.7 + ((i * 7) % 5) * 0.32;
    shine.box(0.86, h, 0.03, evening ? 0x8a5a78 : 0x8fb4cc, { p: [(i - 4) * 0.92, 0.2 + h / 2, end + 0.09] });
  }
  for (let i = 0; i <= 4; i++) bag.box(0.1, 3.1, 0.14, WOOD, { p: [(i - 2) * 2.1, 1.7, end + 0.12] });
  bag.box(8.6, 0.1, 0.16, WOOD, { p: [0, 3.25, end + 0.12] });
  const title = atlas.add(620, 120, (g, w, h) => {
    g.fillStyle = '#f6f4ef';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2f5d50';
    fitText(g, MALL.name, w / 2, h / 2 + 4, w - 30, 78);
  });
  panels.add(0, 4.25, end + 0.06, 6.2, 1.2, title);
  // 通路の長椅子と鉢植え
  for (const z of [-5.2, -14.8]) {
    bag.box(1.9, 0.1, 0.6, WOOD, { p: [0, 0.46, z] });
    for (const x of [-0.75, 0.75]) bag.box(0.1, 0.42, 0.5, DARK, { p: [x, 0.21, z] });
    boxes.push({ minX: -1, maxX: 1, minZ: z - 0.35, maxZ: z + 0.35 });
    for (const x of [-1.5, 1.5]) {
      bag.add(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 14), 0xf2efe8, { p: [x, 0.25, z] });
      // 丸く茂った葉
      for (let k = 0; k < 14; k++) {
        const a = k * 2.4,
          r = 0.24 * Math.sqrt((k % 7) / 6);
        bag.add(new THREE.SphereGeometry(0.17, 8, 6), [0x4f8a46, 0x6aa65a, 0x5c9a50][k % 3], {
          p: [x + Math.cos(a) * r, 0.72 + (k % 5) * 0.11, z + Math.sin(a) * r],
        });
      }
    }
  }
  const things = bag.build(),
    glow = shine.build();
  group.add(
    new THREE.Mesh(things, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)),
    new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true })),
    panels.mesh(atlas.texture()),
  );
  return {
    group,
    boxes,
    update() {},
    dispose() {
      disposeGroup(group);
    },
  };
}
