import * as THREE from 'three';
import { STORES } from '../config/items';
import { MALL, MALL_POSTS, SHOP_IDS, SHOP_KINDS, type ShopId } from '../config/mall';
import { GeoBag, type V3 } from '../render/geo';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import type { Box } from './collision';
import { Panels } from './panels';

/** 店ごとの色 [看板, 奥の壁, 床, 印の文字] */
const LOOK: Record<ShopId, [number, number, number, string]> = {
  drug: [0x2c8a5a, 0xf2faf5, 0xe3ece6, '薬'],
  gadget: [0x1f4f8a, 0xdfe6ee, 0xb9c2cc, '具'],
  dark: [0x2a1e40, 0x3a2c56, 0x2c2636, '闇'],
};
const WOOD = 0xc9a77c,
  WHITE = 0xf6f4ef,
  DARK = 0x3a4048;

/** 駅ビルの売り場。間口いっぱいの入口から、奥の壁に並ぶ3軒の店が見える。街の中に置く */
export function arcade(group: THREE.Group, boxes: Box[]) {
  const bag = new GeoBag(false, false),
    /** 光って見える面 */ shine = new GeoBag(false, false),
    atlas = new Atlas(1024, 1024),
    panels = new Panels(),
    { deep: D, high: T, wide: W, front: FX, back: BX, z0, z1 } = MALL,
    midX = (FX + BX) / 2,
    midZ = (z0 + z1) / 2,
    long = z1 - z0,
    way = FX - BX,
    GREEN = 0x0f7a54;
  // 磨いた石の床。広場の石畳より、わずかに高い
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(way, long).rotateX(-Math.PI / 2),
    painted(
      new THREE.MeshLambertMaterial({
        // 奥まで日が届かないぶん、灯りで明るい
        emissive: 0x6a6052,
        map: repeatTexture(
          (g, s) => {
            g.fillStyle = '#efeae0';
            g.fillRect(0, 0, s, s);
            g.fillStyle = '#e2dbcd';
            g.fillRect(0, 0, s / 2, s / 2);
            g.fillRect(s / 2, s / 2, s / 2, s / 2);
            g.strokeStyle = 'rgba(120,108,92,.25)';
            g.strokeRect(0, 0, s, s);
          },
          way / 2,
          long / 2,
        ),
      }),
      0.7,
    ),
  );
  floor.position.set(midX, 0.045, midZ);
  floor.receiveShadow = true;
  group.add(floor);
  // 天井と、奥・左右の壁。外から見える側も、同じ壁で閉じる。奥の壁は、店の壁と同じ面に重ねない（重なるとちらつく）
  const lid = new THREE.Mesh(
    new THREE.PlaneGeometry(way + 1, long + 1).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xf0ede6 }),
  );
  lid.position.set(midX, T, midZ);
  group.add(lid);
  bag
    .box(0.5, 5.7, long + 2, WHITE, { p: [BX - 0.55, 2.85, midZ] })
    .box(way + 0.2, 5.7, 0.4, WHITE, { p: [midX, 2.85, z0 - 0.2] })
    .box(way - 1.6, 5.7, 2.5, WHITE, { p: [midX - 0.2, 2.85, z1 + 1.25] });
  for (let i = 0; i < 5; i++)
    shine.box(way - 5, 0.05, 0.32, 0xffffff, { p: [midX + 1.6, T - 0.04, midZ + (i - 2) * 3.9] });
  for (let x = FX - 1; x > MALL.shop; x -= 2.4) bag.box(0.12, 0.16, long, WOOD, { p: [x, T - 0.12, midZ] });
  // 入口から店へ続く、緑の敷物
  bag.box(FX - MALL.shop + 3.4, 0.02, 3, GREEN, { p: [(FX + MALL.shop) / 2 + 1.7, 0.062, midZ] });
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
  for (const id of SHOP_IDS) {
    const [x, z, ry] = STORES[id].at,
      { name } = STORES[id];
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
    b(0, 0.035, (back + front) / 2, W - 0.3, 0.07, D, ground);
    // 奥の壁は、左右どちらの店も同じ明るさに見えるよう、陰を付けない
    lit(0, T / 2, back - 0.1, W, T, 0.2, new THREE.Color(pale).multiplyScalar(0.86).getHex());
    for (const u of [-W / 2, W / 2]) {
      b(u, T / 2, (back + front) / 2, 0.3, T, D, WHITE);
      b(u, T / 2, front + 0.06, 0.5, T, 0.2, WOOD);
    }
    b(0, 3.95, front, W - 0.3, 1.1, 0.2, main);
    b(0, 5, front, W - 0.3, 1, 0.2, WHITE);
    b(0, 3.36, front + 0.02, W - 0.3, 0.08, 0.3, WOOD);
    const [a, , d] = p(0, 0, front + 0.13);
    panels.add(a, 3.95, d, 5.4, 1, sign(name, mark, main), ry);
    // 店の中の明かり
    for (const u of [-2.2, 0, 2.2]) lit(u, 3.3, -0.4, 1.3, 0.05, 0.5, id === 'dark' ? 0x9a6cff : 0xfff6e2);
    // 売り台
    const wide = 3.6,
      at = 0;
    b(at, 0.5, 0.1, wide, 1, 0.7, id === 'drug' ? WHITE : main);
    b(at, 1.03, 0.1, wide + 0.16, 0.07, 0.86, id === 'dark' ? 0x171222 : WOOD);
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
    } else if (id === 'gadget') {
      // 道具を掛けた穴あき板、色分けした弾薬箱、台の上の缶と弾
      b(0, 2.05, back + 0.06, W - 1, 2.2, 0.06, 0x8b97a6);
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < 11; i++) b((i - 5) * 0.48, 1.25 + r * 0.52, back + 0.095, 0.05, 0.05, 0.02, 0x5d6877);
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) * 1.02;
        cy(u - 0.2, 2.55, back + 0.2, 0.1, 0.1, 0.34, [0x3f7fc0, 0xe8b84a, 0xc8452c][i % 3]);
        cy(u - 0.2, 2.75, back + 0.2, 0.05, 0.08, 0.07, DARK);
        b(u + 0.16, 2.52, back + 0.17, 0.24, 0.42, 0.1, [DARK, 0x6a7686][i % 2]);
        b(u, 1.72, back + 0.2, 0.62, 0.34, 0.22, [0x4a5a3c, 0xc8452c, 0x3f7fc0, 0x4a5a3c, 0xe8b84a][i]);
        b(u, 1.72, back + 0.32, 0.36, 0.1, 0.02, 0xf3efe2);
        b(u, 1.5, back + 0.2, 0.8, 0.04, 0.34, DARK);
      }
      for (let i = 0; i < 6; i++) {
        const u = (i - 2.5) * 0.52;
        if (i % 2) {
          b(u, 1.16, 0.15, 0.34, 0.18, 0.24, 0x4a5a3c);
          b(u, 1.26, 0.15, 0.36, 0.03, 0.26, DARK);
        } else {
          cy(u, 1.2, 0.15, 0.09, 0.09, 0.26, [0x3f7fc0, 0xe8b84a, 0xc8452c][i / 2]);
          cy(u, 1.35, 0.15, 0.04, 0.07, 0.05, DARK);
        }
      }
    } else {
      // 紫の幕を垂らした暗がりに、結晶のカケラが光る
      for (let i = 0; i < 14; i++)
        b((i - 6.5) * 0.44, 2.1, back + 0.1 + (i % 2) * 0.05, 0.42, 2.9, 0.06, i % 2 ? 0x3a2a5c : 0x2a1e44);
      const gem = (u: number, y: number, o: number, k: number, col: number, on = true) =>
        (on ? shine : bag).add(new THREE.OctahedronGeometry(k).scale(0.62, 1.3, 0.62), col, {
          p: p(u, y, o),
          r: [0, u * 2, 0.12],
        });
      const HUES = [0x7ad0ff, 0xff6a8a, 0xb07aff, 0x6affb0, 0xffd76a];
      for (let r = 0; r < 2; r++) {
        b(0, 1.5 + r * 0.72, back + 0.34, W - 1.6, 0.05, 0.34, 0x171222);
        for (let i = 0; i < 8; i++)
          gem((i - 3.5) * 0.6, 1.72 + r * 0.72, back + 0.34, 0.13 + ((i + r) % 3) * 0.03, HUES[(i * 3 + r) % 5]);
      }
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) * 0.66;
        cy(u, 1.1, 0.15, 0.14, 0.18, 0.08, 0x6a5326);
        gem(u, 1.34, 0.15, 0.17, HUES[i]);
      }
      for (const u of [-2.6, 2.6]) {
        cy(u, 0.5, 0.7, 0.05, 0.16, 1, 0x171222);
        ball(u, 1.06, 0.7, 0.16, 0x171222);
        shine.add(new THREE.SphereGeometry(0.13, 12, 8), 0xb07aff, { p: p(u, 1.24, 0.7) });
      }
    }
  }
  // --- 正面：柱、緑と白の日よけ、電球の列、遠くから読める大きな看板
  for (const z of [z0 + 0.1, ...MALL_POSTS, z1 - 0.1]) {
    bag.box(0.8, 5.6, 0.8, WHITE, { p: [FX + 0.1, 2.8, z] }).box(0.9, 0.5, 0.9, GREEN, { p: [FX + 0.1, 0.25, z] });
    shine.box(0.1, 3.4, 0.14, 0xfff0c0, { p: [FX + 0.54, 2.9, z] });
    boxes.push({ minX: FX - 0.35, maxX: FX + 0.6, minZ: z - 0.45, maxZ: z + 0.45 });
  }
  const n = Math.round(long / 0.62);
  for (let i = 0; i < n; i++) {
    const z = z0 + ((i + 0.5) * long) / n;
    bag.box(1.7, 0.07, long / n, i % 2 ? 0xffffff : GREEN, { p: [FX + 1, 5.15, z], r: [0, 0, -0.3] });
    shine.add(new THREE.SphereGeometry(0.1, 8, 6), 0xffe9a0, { p: [FX + 1.82, 4.78, z] });
  }
  bag.box(0.5, 2.3, long + 0.6, GREEN, { p: [FX + 0.2, 6.8, midZ] });
  for (const y of [5.66, 7.94]) shine.box(0.56, 0.12, long + 0.7, 0xffe9a0, { p: [FX + 0.22, y, midZ] });
  const big = atlas.add(1000, 150, (g, w, h) => {
      g.fillStyle = '#0f7a54';
      g.fillRect(0, 0, w, h);
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillStyle = '#fff';
      fitText(g, MALL.name, w * 0.34, h / 2 + 4, w * 0.6, 112);
      g.fillStyle = '#ffe45a';
      fitText(g, SHOP_IDS.map((id) => SHOP_KINDS[id]).join('・'), w * 0.82, h * 0.34, w * 0.32, 46);
      fitText(g, 'お買い物は こちら', w * 0.82, h * 0.7, w * 0.32, 40);
    }),
    tall = atlas.add(130, 400, (g, w, h) => {
      g.fillStyle = '#0f7a54';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      [...'駅ビル'].forEach((c, i) => fitText(g, c, w / 2, 70 + i * 96, 100, 92));
      g.fillStyle = '#ffe45a';
      fitText(g, '入口', w / 2, h - 38, 110, 50);
    }),
    arrow = atlas.add(300, 110, (g, w, h) => {
      g.fillStyle = '#0f7a54';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, 'お店 駅ビル', w / 2, h / 2 + 3, w * 0.94, 66);
    });
  panels.add(FX + 0.47, 6.8, midZ, 14.4, 2.1, big, Math.PI / 2);
  // 入口の両脇に立つ、縦の看板。駅の側と北の側の、どちらからも読める
  for (const z of [z0 - 0.5, z1 + 0.5]) {
    const x = FX + 2.5;
    bag.box(1.3, 4, 0.24, GREEN, { p: [x, 2.2, z] }).box(1.6, 0.2, 0.7, DARK, { p: [x, 0.1, z] });
    shine.box(1.42, 0.1, 0.3, 0xffe9a0, { p: [x, 4.25, z] });
    for (const q of [0, Math.PI]) panels.add(x, 2.2, z + (q ? -0.14 : 0.14), 1.2, 3.7, tall, q);
    boxes.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.3, maxZ: z + 0.3 });
  }
  // 広場の石畳に描いた、左への矢印
  for (const [x, z] of [
    [-2.6, 2.4],
    [-10, 0.6],
  ]) {
    const [x0, x1] = [x - 0.9, x + 2.1];
    panels.quad([x0, 0.055, z + 0.55], [x1, 0.055, z + 0.55], [x1, 0.055, z - 0.55], [x0, 0.055, z - 0.55], arrow);
    bag.add(new THREE.CircleGeometry(1.15, 3).rotateX(-Math.PI / 2).rotateY(Math.PI), GREEN, {
      p: [x0 - 0.57, 0.055, z],
    });
  }

  // 駅を出て正面に見える、行き先の案内板
  const way0 = atlas.add(420, 150, (g, w, h) => {
    g.fillStyle = '#0f7a54';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe45a';
    g.beginPath();
    g.moveTo(18, h / 2);
    g.lineTo(84, 26);
    g.lineTo(84, h - 26);
    g.fill();
    g.fillRect(80, h / 2 - 15, 34, 30);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, '駅ビル', 265, 56, 270, 78);
    fitText(g, SHOP_IDS.map((id) => SHOP_KINDS[id]).join('・'), 265, 116, 270, 36);
  });
  bag
    .box(0.14, 2.9, 0.14, DARK, { p: [-2.3, 1.45, -4] })
    .box(0.8, 0.1, 0.8, DARK, { p: [-2.3, 0.05, -4] })
    .box(2.5, 0.95, 0.12, GREEN, { p: [-2.3, 3, -4] });
  shine.box(2.56, 0.07, 0.16, 0xffe9a0, { p: [-2.3, 3.5, -4] });
  panels.add(-2.3, 3, -3.93, 2.4, 0.86, way0);
  boxes.push({ minX: -2.5, maxX: -2.1, minZ: -4.2, maxZ: -3.8 });
  // 鉢植え
  for (const z of [z0 + 1, z1 - 1]) {
    bag.add(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 14), 0xf2efe8, { p: [FX - 1, 0.3, z] });
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4,
        r = 0.26 * Math.sqrt((k % 7) / 6);
      bag.add(new THREE.SphereGeometry(0.18, 8, 6), [0x4f8a46, 0x6aa65a, 0x5c9a50][k % 3], {
        p: [FX - 1 + Math.cos(a) * r, 0.78 + (k % 5) * 0.12, z + Math.sin(a) * r],
      });
    }
    boxes.push({ minX: FX - 1.35, maxX: FX - 0.65, minZ: z - 0.35, maxZ: z + 0.35 });
  }
  const signs = panels.mesh(atlas.texture());
  group.add(
    new THREE.Mesh(
      bag.build(),
      painted(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2c2822 }), 0.7),
    ),
    new THREE.Mesh(shine.build(), new THREE.MeshBasicMaterial({ vertexColors: true })),
    signs,
  );
}
