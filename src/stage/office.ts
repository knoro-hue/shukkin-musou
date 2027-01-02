import * as THREE from 'three';
import { caster } from '../render/shade';
import {
  BENCHES,
  crowdSeats,
  DEPTS,
  HEAD,
  headAt,
  LOUNGE,
  MEET,
  PRESIDENT,
  roomAt,
  ROOMS,
  STROLL,
  TABLE,
  FRONT,
} from '../config/office';
import { CLEAR_R, LOFT } from '../config/arenas';
import { WORLD } from '../config/world';
import type { StageDef } from '../config/stages';
import { crowdGeometry, walkerGeometry } from '../render/figure';
import { chairModel, stationModel } from './models';
import { GeoBag } from '../render/geo';
import { walkerCaster, walkerMaterial } from '../render/materials';
import { monoCanvas, monoGeometry } from '../render/mono';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import type { Box } from './collision';
import { disposeGroup, Panels } from './panels';
import type { Scenery, View } from './scenery';

const P = Math.PI,
  WALL = 3.2,
  NAMED = 15;
const BLACK = 0x2a2d34,
  WOOD = 0xe4e6ea,
  PALE = 0xf4f5f7,
  BLUE = 0x2f569c;
/** 遠くの席。少ない面で、同じ配色に見せる */
function plainStation(desk: boolean) {
  const b = new GeoBag(false, false)
    .box(0.48, 0.09, 0.46, 0x3c465c, { p: [0, 0.46, 0.02] })
    .box(0.44, 0.5, 0.05, 0x3c465c, { p: [0, 0.83, -0.265], r: [-0.12, 0, 0] })
    .box(0.05, 0.4, 0.05, 0x8b94a4, { p: [0, 0.25, 0] })
    .box(0.5, 0.04, 0.05, 0xc4cad4, { p: [0, 0.07, 0] });
  if (!desk) return b.build();
  return b
    .box(1.7, 0.05, 0.82, 0xdcb88c, { p: [0, 0.73, 0.86] })
    .box(1.7, 1.02, 0.03, 0x7488a8, { p: [0, 0.75, 1.24] })
    .box(0.04, 0.7, 0.7, 0xc4cad4, { p: [-0.82, 0.36, 0.86] })
    .box(0.4, 0.64, 0.62, 0x8b94a4, { p: [0.58, 0.34, 0.86] })
    .box(0.7, 0.43, 0.04, 0x20242e, { p: [0, 1.15, 1.04] })
    .box(0.655, 0.375, 0.01, 0x2f5f9a, { p: [0, 1.155, 1.015] })
    .box(0.36, 0.28, 0.24, 0x5a7ab0, { p: [0.62, 0.9, 1.08] })
    .build();
}
/** 葉の束。幹のまわりに薄い葉を放射状に出す */
export function bush(b: GeoBag, x: number, y: number, z: number, h: number, r: number, n: number, seed: number) {
  b.box(0.05, h, 0.05, 0x7a5a3c, { p: [x, y + h / 2, z] });
  // 細い葉を重ね、上ほど短く、先を垂らす
  for (let i = 0; i < n * 2; i++) {
    const a = i * 2.4 + seed,
      t = 0.3 + 0.7 * ((i * 0.618) % 1),
      l = r * (1.2 - t * 0.6);
    b.add(
      new THREE.ConeGeometry(l * 0.13, l, 3, 1),
      [0x3f8a48, 0x58a552, 0x2f7440, 0x7cbc5c][((i * 5 + seed) % 4) | 0],
      {
        p: [x + Math.cos(a) * l * 0.46, y + h * t + l * 0.12, z - Math.sin(a) * l * 0.46],
        r: [0, a, -1.25 + (i % 3) * 0.22],
        s: [0.4, 1, 1.5],
      },
    );
  }
}

/** 18階。窓に囲まれた広い一室に、約140人が働いている */
export function office(def: StageDef, night: boolean): Scenery {
  const group = new THREE.Group(),
    boxes: Box[] = [],
    b = new GeoBag(false, false),
    atlas = new Atlas(2048, 1024),
    panels = new Panels(),
    H = def.half,
    zA = def.zMin,
    zB = def.zMax + 1.6,
    len = zB - zA,
    mid = (zA + zB) / 2;
  const solid = (x: number, z: number, w: number, d: number, tall = false) =>
    boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, tall });
  // --- 床：織り目のある灰色のカーペット、天井：格子と2本組の照明 ---
  const carpet = repeatTexture(
    (g, s) => {
      g.fillStyle = '#a6abb4';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = ['rgba(236,238,248,.16)', 'rgba(76,80,98,.14)', 'rgba(130,134,150,.25)'][i % 3];
        const w = ((i * 7) % 11) + 4,
          x = (i * 53 + ((i * i) % 97)) % s,
          y = (i * 31 + ((i * 7 * i) % 61)) % s;
        if (i % 2) g.fillRect(x, y, w, 2);
        else g.fillRect(x, y, 2, w);
      }
      g.strokeStyle = 'rgba(70,74,90,.18)';
      g.lineWidth = 1;
      g.strokeRect(0, 0, s, s);
    },
    H * 1.6,
    len * 0.8,
  );
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len + 6).rotateX(-P / 2),
    painted(new THREE.MeshLambertMaterial({ map: carpet }), 0.4, { pure: true }),
  );
  floor.position.set(0, 0, mid + 3);
  group.add(floor);
  const tile = repeatTexture(
    (g, s) => {
      g.fillStyle = night ? '#c0c2c6' : '#e2e4e7';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = '#8c9098';
      g.lineWidth = 3;
      g.strokeRect(0, 0, s, s);
    },
    (H * 2) / 1.6,
    len / 1.6,
  );
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len).rotateX(P / 2),
    new THREE.MeshBasicMaterial({ map: tile }),
  );
  ceil.position.set(0, WALL, mid);
  ceil.userData.roof = true;
  group.add(ceil);
  const spots: [number, number][] = [];
  for (let z = zB - 2.4; z > zA + 1; z -= 3.2) for (let x = -H + 2.4; x < H - 1; x += 3.2) spots.push([x, z]);
  const lamp = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.34, 1.15).rotateX(P / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      spots.length * 2,
    ),
    m4 = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    for (const s of [0, 1]) lamp.setMatrixAt(i * 2 + s, m4.makeTranslation(x + (s - 0.5) * 0.72, WALL - 0.02, z));
  });
  lamp.frustumCulled = false;
  lamp.userData.roof = true;
  group.add(lamp);
  // 戦いの間だけ天井を上げ、その分の壁を足す
  const band = new GeoBag(false, false),
    tall = LOFT - WALL;
  for (const s of [1, -1]) band.box(0.2, tall, len, PALE, { p: [s * (H + 0.1), WALL + tall / 2, mid] });
  band
    .box(H * 2, tall, 0.2, PALE, { p: [0, WALL + tall / 2, zA - 0.1] })
    .box(H * 2, 0.16, 0.3, BLUE, { p: [0, WALL + 0.08, zA] });
  for (const s of [1, -1]) band.box(0.3, 0.16, len, BLUE, { p: [s * H, WALL + 0.08, mid] });
  const loft = new THREE.Mesh(band.build(), painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.5));
  loft.visible = false;
  group.add(loft);

  // --- 外周の窓と街の眺め。下に木の植栽箱、間に青い柱 ---
  const view = (seed: number) =>
    atlas.add(1000, 230, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      (night ? ['#1c2450', '#7c8cc0'] : ['#8cc4f2', '#eef6fc']).forEach((c, i) => gr.addColorStop(i, c));
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      for (let layer = 0; layer < 2; layer++)
        for (let i = 0, x = -20; x < w; i++) {
          const k = (i * 7919 + seed * 311 + layer * 97) % 100,
            bw = 46 + (k % 40),
            bh = h * (layer ? 0.2 : 0.42) + ((k * 13) % 70);
          g.fillStyle = night
            ? layer
              ? '#202848'
              : '#3a4270'
            : (layer ? ['#93a9bc', '#b4bcc4', '#a0a8b0', '#7d98b0'] : ['#b4d2e2', '#c0d8e4', '#a8c8dc', '#b8d0dc'])[
                k % 4
              ];
          g.fillRect(x, h - bh, bw, bh);
          for (let yy = h - bh + 7; yy < h - 4; yy += 11) {
            if (night) {
              for (let xx = x + 5; xx < x + bw - 6; xx += 9)
                if ((xx * 7 + yy * 3 + k) % 5 < 2) {
                  g.fillStyle = '#e8f0ff';
                  g.fillRect(xx, yy, 5, 5);
                }
            } else {
              g.fillStyle = layer ? 'rgba(240,250,255,.5)' : 'rgba(255,255,255,.35)';
              g.fillRect(x + 4, yy, bw - 8, 4);
            }
          }
          x += bw + (k % 9);
        }
    });
  const uv = [view(1), view(2)],
    WY = 1.8,
    WH = 2.2;
  for (const s of [1, -1])
    for (let k = 0; k < 4; k++) {
      const l = len / 4;
      panels.add(s * (H - 0.01), WY, zB - l * (k + 0.5), l, WH, uv[k % 2], (-s * P) / 2);
    }
  for (let k = 0; k < 3; k++) {
    const l = (H * 2) / 3;
    panels.add(-H + l * (k + 0.5), WY, zA + 0.01, l, WH, uv[k % 2]);
  }
  const sill = (x: number, z: number, l: number, side: boolean) => {
    const w = side ? 0.5 : l,
      d = side ? l : 0.5;
    b.box(w, 0.7, d, WOOD, { p: [x, 0.35, z] }).box(w + 0.02, 0.05, d + 0.02, 0x54483c, { p: [x, 0.7, z] });
    for (let i = 0; i < l / 1.15; i++) {
      const q = -l / 2 + 0.5 + i * 1.15;
      bush(b, side ? x : x + q, 0.7, side ? z + q : z, 0.28 + ((i * 3) % 4) * 0.09, 0.36, 5, i);
    }
  };
  for (const s of [1, -1]) {
    b.box(0.1, 0.3, len, PALE, { p: [s * (H - 0.03), WALL - 0.15, mid] }).box(0.1, 0.7, len, PALE, {
      p: [s * (H - 0.03), 0.35, mid],
    });
    for (let z = zB - 1.5; z > zA; z -= 3) b.box(0.12, WH, 0.09, 0x2c3440, { p: [s * (H - 0.05), WY, z] });
    for (let z = 7.5; z > zA + 3; z -= 11) {
      b.box(0.8, WALL, 1.1, BLUE, { p: [s * (H - 0.4), WALL / 2, z] });
      solid(s * (H - 0.4), z, 0.8, 1.1);
    }
    for (const [z, l] of [
      [1.9, 9],
      [-9, 8.6],
      [-19.6, 8],
    ]) {
      sill(s * (H - 0.35), z, l, true);
      solid(s * (H - 0.35), z, 0.5, l);
    }
  }
  b.box(H * 2, 0.3, 0.1, PALE, { p: [0, WALL - 0.15, zA + 0.03] }).box(H * 2, 0.7, 0.1, PALE, {
    p: [0, 0.35, zA + 0.03],
  });
  for (let x = -H + 1.5; x < H; x += 3) b.box(0.09, WH, 0.12, 0x2c3440, { p: [x, WY, zA + 0.05] });

  // --- エレベーター前。カメラが後ろへ回ったときは消す ---
  const zE = def.zMax + 1.5,
    sign = atlas.add(400, 90, (g, w, h) => {
      g.fillStyle = '#26345c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffe08a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, '▼ エレベーター', w / 2, h / 2, w - 20, 52);
    });
  const face = new GeoBag(false, false)
    .box(H * 2, WALL, 0.1, PALE, { p: [0, WALL / 2, zE + 0.1] })
    .box(3.6, 2.7, 0.12, 0x8a9098, { p: [0, 1.35, zE + 0.02] })
    .box(1.45, 2.5, 0.1, 0xd4d8dc, { p: [0.75, 1.25, zE - 0.08] })
    .box(1.45, 2.5, 0.1, 0xe0e4e8, { p: [-0.75, 1.25, zE - 0.08] })
    .box(0.2, 0.34, 0.1, 0xffb020, { p: [-2.2, 1.3, zE] })
    .box(5, 2, 0.06, BLUE, { p: [6.4, 1.6, zE + 0.02] })
    .box(5, 2, 0.06, BLUE, { p: [-6.4, 1.6, zE + 0.02] });
  const near = new THREE.Mesh(monoGeometry(face.build()), new THREE.MeshLambertMaterial({ vertexColors: true })),
    signs = new Panels();
  group.add(near);
  signs.add(0, 2.95, zE - 0.02, 2.4, 0.5, sign, P);
  // 両脇の青い壁：社名と、この階の案内
  const wallArt = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) =>
    atlas.add(500, 200, (g, w, h) => {
      g.fillStyle = '#2f569c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      draw(g, w, h);
    });
  signs.add(
    6.4,
    1.6,
    zE - 0.03,
    4.9,
    1.96,
    wallArt((g, w, h) => {
      fitText(g, WORLD.company, w / 2, h * 0.42, w - 60, 72);
      g.fillRect(w * 0.2, h * 0.66, w * 0.6, 4);
      fitText(g, '18階 エレベーターホール', w / 2, h * 0.81, w - 60, 32);
    }),
    P,
  );
  signs.add(
    -6.4,
    1.6,
    zE - 0.03,
    4.9,
    1.96,
    wallArt((g, w) => {
      [
        ['営業部', '経理部'],
        ['総務部', '企画部'],
        ['プレジデント室', '会議室1〜3'],
      ].forEach((r, i) => r.forEach((t, k) => fitText(g, t, w * (0.27 + k * 0.46), 42 + i * 58, w * 0.42, 38)));
    }),
    P,
  );

  const glass = new GeoBag(false, false);
  // --- フロント：社名の壁と受付、両脇のガラスの入口、待合の長椅子 ---
  const shine = new GeoBag(false, false);
  {
    const { wall: z, half, gate, desk, back } = FRONT,
      d = back + 1.5 - z,
      cz = z + d / 2;
    // 石の床。オフィスの灰色の床と、はっきり分ける
    b.box(H * 2 - 0.1, 0.016, d, 0xd6dae1, { p: [0, 0.008, cz] }).box(H * 2 - 0.1, 0.018, 0.1, BLUE, {
      p: [0, 0.01, z],
    });
    for (let x = -18; x <= 18; x += 3) b.box(0.02, 0.018, d, 0xb4bac4, { p: [x, 0.009, cz] });
    b.box(2.6, 0.02, back - desk - 1.6, 0x2f4f8c, { p: [0, 0.011, (back + desk) / 2 + 0.6] });
    // 社名の壁
    b.box(half * 2, WALL, 0.24, 0x1f2f55, { p: [0, WALL / 2, z] }).box(half * 2 + 0.1, 0.12, 0.3, 0xb89a6a, {
      p: [0, 0.06, z],
    });
    for (let i = 0; i < 9; i++) b.box(0.05, WALL, 0.05, 0x2b3f6e, { p: [-half + 0.34 + i * 0.59, WALL / 2, z + 0.13] });
    solid(0, z, half * 2, 0.3, true);
    // 大きな看板なので、共用の画像とは別に持つ
    const pic = document.createElement('canvas'),
      w = (pic.width = 900),
      h = (pic.height = 300),
      g = pic.getContext('2d')!;
    {
      g.fillStyle = '#1f2f55';
      g.fillRect(0, 0, w, h);
      // 4つの波を重ねた、社の印
      g.lineCap = 'round';
      g.lineWidth = 11;
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = ['#ffffff', '#a8d4ff', '#5fa8ee', '#2f72c8'][i];
        g.beginPath();
        for (let x = 0; x <= 120; x += 4) {
          const y = 92 + i * 27 + Math.sin(x / 19 + i * 0.5) * 14;
          if (x) g.lineTo(44 + x, y);
          else g.moveTo(44, y);
        }
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, WORLD.company, 540, 122, 640, 96);
      g.fillStyle = '#a8c8f0';
      fitText(g, 'FORCE WAVE TRADING CO., LTD.', 540, 208, 620, 36);
    }
    const print = new THREE.CanvasTexture(pic);
    print.colorSpace = THREE.SRGBColorSpace;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.5), new THREE.MeshBasicMaterial({ map: print }));
    logo.position.set(0, 1.98, z + 0.17);
    group.add(logo);
    shine.box(half * 2 - 0.2, 0.03, 0.05, 0xffffff, { p: [0, WALL - 0.12, z + 0.18] });
    // 受付台
    b.box(3.4, 1.0, 0.62, 0xf1f3f6, { p: [0, 0.5, desk] })
      .box(3.56, 0.06, 0.78, 0x8a6a4a, { p: [0, 1.03, desk] })
      .box(3.42, 0.1, 0.64, 0x2f569c, { p: [0, 0.05, desk] })
      .box(0.34, 0.24, 0.03, BLACK, { p: [0.95, 1.2, desk - 0.1], r: [-0.25, 0, 0] })
      .box(0.24, 0.05, 0.18, 0x3c4450, { p: [-0.95, 1.09, desk] })
      .box(0.3, 0.14, 0.04, 0xb89a6a, { p: [0, 1.13, desk + 0.24] });
    shine.box(3.2, 0.03, 0.02, 0xbfe0ff, { p: [0, 0.86, desk + 0.32] });
    solid(0, desk, 3.5, 0.75);
    // ガラスの仕切り。社名の壁のすぐ脇が入口
    for (const s of [1, -1]) {
      const g0 = half + gate,
        w = H - g0,
        x = s * (g0 + w / 2);
      glass.box(w, WALL - 0.3, 0.04, 0xbfe0ee, { p: [x, WALL / 2, z] });
      b.box(w, 0.14, 0.1, 0x3c4450, { p: [x, 0.07, z] });
      for (let i = 0; i <= 5; i++) b.box(0.07, WALL, 0.09, 0x3c4450, { p: [s * (g0 + (w * i) / 5), WALL / 2, z] });
      b.box(H - half, 0.24, 0.14, 0x3c4450, { p: [s * (half + (H - half) / 2), WALL - 0.12, z] });
      solid(x, z, w, 0.24);
      // 社員証をかざす台
      for (const q of [half + 0.28, g0 - 0.28]) {
        b.box(0.2, 0.95, 0.9, 0xdfe3e9, { p: [s * q, 0.48, z + 0.75] }).box(0.22, 0.05, 0.92, 0x3c4450, {
          p: [s * q, 0.96, z + 0.75],
        });
        shine.box(0.12, 0.012, 0.16, 0x6fe0a0, { p: [s * q, 0.992, z + 1.05] });
        solid(s * q, z + 0.75, 0.22, 0.92);
      }
      // 待合
      const bx = s * 9.5;
      b.box(4.4, 0.02, 3.6, 0x8d9dbb, { p: [bx, 0.018, 18.4] });
      for (const t of [1, -1]) {
        b.box(3.0, 0.4, 0.8, 0x34456e, { p: [bx, 0.24, 18.4 + t * 1.35] }).box(3.0, 0.5, 0.2, 0x2a395e, {
          p: [bx, 0.62, 18.4 + t * 1.7],
        });
        solid(bx, 18.4 + t * 1.45, 3.1, 0.95);
      }
      b.box(1.5, 0.05, 0.7, 0xe8ecf0, { p: [bx, 0.42, 18.4] }).box(1.2, 0.38, 0.1, 0x3c4450, { p: [bx, 0.2, 18.4] });
      solid(bx, 18.4, 1.5, 0.7);
    }
  }

  // --- 植え込みのある木の大机 ---
  {
    const { x, z, w, d } = TABLE;
    b.box(w, 0.09, d, WOOD, { p: [x, 0.72, z] })
      .box(w + 0.02, 0.03, d + 0.02, 0xb89a74, { p: [x, 0.67, z] })
      .box(1.0, 0.66, d * 0.6, 0x8e8a84, { p: [x, 0.34, z] })
      .box(1.05, 0.06, d * 0.66, 0x3c4048, { p: [x, 0.79, z] })
      .box(0.85, 0.04, d * 0.62, 0xe8e6e0, { p: [x, 0.82, z] });
    for (const sx of [1, -1])
      for (const sz of [1, -1])
        b.box(0.08, 0.7, 0.08, 0x8a9098, { p: [x + sx * (w / 2 - 0.12), 0.35, z + sz * (d / 2 - 0.12)] });
    b.add(new THREE.DodecahedronGeometry(0.24, 0), 0x7c7a78, { p: [x + 0.1, 0.92, z - 0.6], s: [1.2, 0.9, 1] });
    for (const [q, h, r, n] of [
      [1.5, 1.0, 0.75, 22],
      [0.4, 1.35, 0.85, 26],
      [-1.4, 1.1, 0.8, 22],
      [2.0, 0.3, 0.5, 10],
      [0.9, 0.3, 0.5, 10],
      [-0.3, 0.35, 0.5, 10],
      [-2.0, 0.3, 0.5, 10],
    ])
      bush(b, x + ((q * 7) % 1) * 0.12, 0.82, z + q, h, r, n, (q * 10) | 0);
    solid(x, z, w, d);
    for (const s of [1, -1]) solid(x + s * (w / 2 + 0.3), z, 0.7, 5.8);
  }

  // --- 机の島 ---
  for (const q of BENCHES) {
    const l = q.n * 1.7,
      z = q.z0 - ((q.n - 1) * 1.7) / 2,
      s = Math.sign(q.c);
    if (q.outer) solid(q.c + s * 0.42, z, 1.55, l);
    else solid(q.c, z, 3.1, l);
  }

  // --- 会議室：低い腰壁とガラス ---
  const pane = (x: number, z: number, w: number, d: number) => {
      glass.box(Math.max(w, 0.04), 1.5, Math.max(d, 0.04), 0xbfe0ee, { p: [x, 1.75, z] });
      b.box(Math.max(w, 0.12), 1, Math.max(d, 0.12), PALE, { p: [x, 0.5, z] })
        .box(Math.max(w, 0.1), 0.08, Math.max(d, 0.1), 0x3c4450, { p: [x, 2.5, z] })
        .box(Math.max(w, 0.14), 0.06, Math.max(d, 0.14), 0x3c4450, { p: [x, 1.02, z] });
      solid(x, z, Math.max(w, 0.24), Math.max(d, 0.24));
    },
    post = (x: number, z: number) => b.box(0.12, 2.54, 0.12, 0x3c4450, { p: [x, 1.27, z] });
  const name = (t: string, x: number, z: number, w: number, side = false, back = false) => {
    const u = atlas.add(300, 80, (g, a, h) => {
      g.fillStyle = '#2f569c';
      g.fillRect(0, 0, a, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, t, a / 2, h / 2 + 2, a - 24, 50);
    });
    panels.add(side ? x + 0.09 : x, 2.28, side ? z : z + 0.09, w, w * 0.267, u, side ? P / 2 : 0);
    if (back) panels.add(x, 2.28, z - 0.01, w, w * 0.267, u, P);
  };
  {
    const u = atlas.add(420, 240, (g, w, h) => {
      g.fillStyle = '#fdfdfb';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#3a6ab0';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(40, 190);
      g.lineTo(140, 150);
      g.lineTo(230, 165);
      g.lineTo(370, 50);
      g.stroke();
      g.fillStyle = '#c0301c';
      g.font = '900 34px sans-serif';
      g.fillText('結論：次回へ', 40, 60);
    });
    const { z0, z1, n, door } = ROOMS;
    for (let i = 0; i < n; i++) {
      const r = roomAt(i),
        { x, z } = r.table,
        near = r.gate - door / 2 - r.x0,
        far = r.x1 - r.gate - door / 2;
      // 手前はガラスの壁。左寄りが入口
      pane(r.x0 + near / 2, z1, near, 0);
      pane(r.x1 - far / 2, z1, far, 0);
      pane(r.x0, (z0 + z1) / 2, 0, z1 - z0);
      for (const q of [r.x0, r.gate - door / 2, r.gate + door / 2]) post(q, z1);
      b.box(door, 0.1, 0.12, 0x3c4450, { p: [r.gate, 2.5, z1] });
      name(`第${i + 1}会議室`, r.x1 - far / 2, z1, 1.8);
      b.box(r.x1 - r.x0 - 0.2, 0.02, z1 - z0 - 0.2, 0x4a6496, { p: [(r.x0 + r.x1) / 2, 0.012, (z0 + z1) / 2] });
      b.box(2.4, 0.07, 1.2, WOOD, { p: [x, 0.72, z] })
        .box(1.7, 0.66, 0.12, 0x4a4e56, { p: [x, 0.35, z] })
        .box(0.34, 0.05, 0.24, 0x2a2d34, { p: [x + 0.2, 0.78, z] })
        .box(2.5, 1.42, 0.05, 0x9aa0a8, { p: [x, 1.65, z0 + 0.21] });
      for (const q of [-0.8, -0.2, 0.7])
        b.box(0.21, 0.012, 0.29, 0xffffff, { p: [x + q, 0.762, z + (q > 0 ? 0.3 : -0.3)] });
      solid(x, z, 2.4, 1.2);
      panels.add(x, 1.65, z0 + 0.25, 2.38, 1.3, u);
    }
    const seat = new THREE.Object3D();
    for (const [x, z, dir] of [[MEET.me.x, MEET.me.z, MEET.me.dir] as const, ...MEET.mates]) {
      seat.position.set(x, 0, z);
      seat.rotation.y = dir;
      seat.updateMatrix();
      chairModel(b, seat.matrix);
    }
  }

  // --- 役員の机と椅子。画面は横に寄せて、向かいに立った人から顔が見えるようにする ---
  const exec = (dx: number, dz: number) => {
    b.box(2.9, 0.1, 1.15, 0x6a3c22, { p: [dx, 0.76, dz] })
      .box(2.7, 0.7, 0.9, 0x55301c, { p: [dx, 0.36, dz + 0.05] })
      .box(2.96, 0.04, 1.2, 0xc89a40, { p: [dx, 0.7, dz] })
      .box(0.55, 0.16, 0.12, 0xe8c050, { p: [dx, 0.89, dz + 0.36] })
      .box(0.34, 0.04, 0.24, 0xffffff, { p: [dx + 0.75, 0.83, dz] })
      .box(0.6, 0.38, 0.04, BLACK, { p: [dx - 0.85, 1.04, dz - 0.1], r: [0, 0.4, 0] });
    solid(dx, dz, 2.9, 1.15);
    b.box(0.72, 0.1, 0.62, 0x3a2420, { p: [dx, 0.45, dz - 1.15] })
      .box(0.78, 1.05, 0.12, 0x452a24, { p: [dx, 0.92, dz - 1.5], r: [-0.1, 0, 0] })
      .box(0.1, 0.4, 0.1, 0xc89a40, { p: [dx, 0.22, dz - 1.15] })
      .box(0.7, 0.06, 0.7, 0xc89a40, { p: [dx, 0.05, dz - 1.15] });
  };
  // --- 部署：床の色と看板で区切り、奥に長の机を置く ---
  DEPTS.forEach((d, i) => {
    const { x, z } = headAt(d.head),
      [z1, z0] = d.zone,
      mx = 12 * d.s;
    exec(x, z + HEAD.back);
    b.box(15.2, 0.014, z1 - z0, [0x8fa6cc, 0x6f8cbc, 0x7c86a0, 0xaebcd4][i], { p: [mx, 0.008, (z0 + z1) / 2] })
      .box(15.2, 0.016, 0.12, BLUE, { p: [mx, 0.01, z1] })
      .box(0.12, 0.016, z1 - z0, BLUE, { p: [4.4 * d.s, 0.01, (z0 + z1) / 2] })
      .box(4.6, 0.018, 3.4, 0x2c4474, { p: [x, 0.012, z + 1] });
    // 長の机の両脇に、低い書類棚
    for (const s of [1, -1]) {
      b.box(1.5, 1.05, 0.45, WOOD, { p: [x + s * 2.9, 0.53, z - 0.2] }).box(1.54, 0.05, 0.49, 0x3c4450, {
        p: [x + s * 2.9, 1.07, z - 0.2],
      });
      for (let k = 0; k < 7; k++)
        b.box(0.12, 0.3, 0.26, [0x3f6fb8, 0xf4f5f7, 0x8b94a4][(k + i) % 3], {
          p: [x + s * 2.9 - 0.5 + k * 0.16, 1.24, z - 0.2],
        });
      solid(x + s * 2.9, z - 0.2, 1.5, 0.45);
    }
    // 手前から読める吊り看板
    const sx = 6.6 * d.s,
      sz = z1 - 0.5;
    for (const q of [-1.05, 1.05]) b.box(0.03, 0.6, 0.03, 0x3c4450, { p: [sx + q, WALL - 0.3, sz] });
    name(d.name, sx, sz, 2.6, false, true);
    b.box(2.64, 0.72, 0.06, BLUE, { p: [sx, 2.28, sz + 0.04] });
  });

  // --- 社長室 ---
  {
    const R = PRESIDENT,
      [dx, dz] = R.desk,
      w1 = R.door - 0.95 - R.x0,
      w2 = R.x1 - R.door - 0.95;
    pane(R.x0, (R.z0 + R.z1) / 2, 0, R.z1 - R.z0);
    pane(R.x0 + w1 / 2, R.z1, w1, 0);
    pane(R.x1 - w2 / 2, R.z1, w2, 0);
    for (const x of [R.x0, R.door - 0.95, R.door + 0.95]) post(x, R.z1);
    name('プレジデント室', R.door - 1.95, R.z1, 1.4);
    b.box(R.x1 - R.x0 - 0.2, 0.02, R.z1 - R.z0 - 0.3, 0x7a3440, {
      p: [(R.x0 + R.x1) / 2, 0.012, (R.z0 + R.z1) / 2],
    }).box(6.4, 0.022, 7.2, 0x954652, { p: [dx, 0.014, dz + 3.6] });
    exec(dx, dz);
    for (const s of [1, -1]) {
      const x = dx + s * 1.7,
        z = dz + 4.9;
      b.box(0.85, 0.42, 2.0, 0x4a3430, { p: [x, 0.23, z] }).box(0.25, 0.85, 2.0, 0x3e2a28, {
        p: [x + s * 0.42, 0.43, z],
      });
      solid(x + s * 0.1, z, 1.05, 2.0);
    }
    b.box(1.0, 0.06, 1.5, 0x8a5a34, { p: [dx, 0.42, dz + 4.9] })
      .box(0.8, 0.38, 1.2, 0x55301c, { p: [dx, 0.2, dz + 4.9] })
      .box(0.2, 0.2, 0.2, 0xf4f0e8, { p: [dx, 0.55, dz + 5.1] });
    solid(dx, dz + 4.9, 1.0, 1.5);
    b.box(0.45, 2.1, 3.6, 0x55301c, { p: [R.x0 + 0.4, 1.05, -35] });
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 12; i++)
        if ((i * 5 + r * 3) % 7)
          b.box(0.06, 0.3, 0.2, [0x8a2c34, 0x2c4a80, 0xc8a850, 0x3c6a4c][(i + r) % 4], {
            p: [R.x0 + 0.63, 0.34 + r * 0.5, -36.55 + i * 0.28],
          });
    solid(R.x0 + 0.4, -35, 0.45, 3.6);
    for (const [x, z] of [
      [R.x1 - 1.3, -37.6],
      [R.x0 + 1, -27.6],
      [R.x1 - 1.3, -27.8],
    ]) {
      b.box(0.5, 0.45, 0.5, 0xf0ece4, { p: [x, 0.23, z] });
      bush(b, x, 0.4, z, 1.35, 0.65, 18, x | 0);
      solid(x, z, 0.5, 0.5);
    }
    const u = atlas.add(420, 260, (g, w, h) => {
      g.fillStyle = '#f6eed8';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a8802c';
      g.lineWidth = 16;
      g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#201818';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, '早く帰れ', w / 2, h / 2 + 4, w - 70, 96);
    });
    panels.add(dx, 2.35, zA + 0.16, 2.1, 1.3, u);
  }

  // --- 談話スペース：丸い照明、木の棚、白板 ---
  for (const [x, z] of LOUNGE) {
    b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 18), WOOD, { p: [x, 0.72, z] })
      .box(0.08, 0.7, 0.08, BLACK, { p: [x, 0.36, z] })
      .box(0.6, 0.04, 0.6, BLACK, { p: [x, 0.03, z] })
      .add(new THREE.SphereGeometry(0.34, 14, 6, 0, P * 2, 0, P / 2), 0x20242c, { p: [x, 2.1, z] })
      .box(0.02, WALL - 2.4, 0.02, 0x20242c, { p: [x, (WALL + 2.4) / 2, z] })
      .add(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 12), 0xfff0c0, { p: [x, 2.09, z] });
    solid(x, z, 2.5, 0.9);
  }
  b.box(0.5, 1.1, 5, WOOD, { p: [-12.4, 0.55, -29.6] }).box(0.56, 0.05, 5.06, 0x8a6a48, { p: [-12.4, 1.1, -29.6] });
  solid(-12.4, -29.6, 0.5, 5);
  for (let i = 0; i < 4; i++) bush(b, -12.4, 1.1, -27.8 - i * 1.2, 0.5, 0.42, 9, i);
  b.box(6, 0.92, 0.6, PALE, { p: [-16, 0.46, -38.4] })
    .box(6.1, 0.06, 0.66, 0x3c4048, { p: [-16, 0.94, -38.4] })
    .box(0.45, 0.5, 0.4, 0xc83a30, { p: [-17.8, 1.22, -38.4] })
    .box(0.4, 0.34, 0.4, 0x3c4048, { p: [-16.6, 1.14, -38.4] });
  for (let i = 0; i < 5; i++) b.box(0.1, 0.13, 0.1, 0xffffff, { p: [-15.4 + i * 0.22, 1.04, -38.3] });
  solid(-16, -38.4, 6, 0.7);
  b.box(1.9, 1.2, 0.05, 0xffffff, { p: [-18.2, 1.4, -26.2], r: [0, 0.5, 0] })
    .box(1.96, 0.06, 0.08, 0x9aa0a8, { p: [-18.2, 0.8, -26.2], r: [0, 0.5, 0] })
    .box(0.06, 0.8, 0.5, 0x9aa0a8, { p: [-18.2, 0.4, -26.2] });
  solid(-18.2, -26.2, 1.6, 0.8);
  // 社訓
  for (const p of def.posters) {
    const u = atlas.add(200, 260, (g, w, h) => {
      g.fillStyle = '#f6eed8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#c01020';
      g.fillRect(0, 0, w, 40);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, '社 訓', w / 2, 21, w, 28);
      g.fillStyle = '#181010';
      p.text.split('\n').forEach((l, i, a) => fitText(g, l, w / 2, 145 + (i - (a.length - 1) / 2) * 58, w - 18, 44));
    });
    panels.add(p.x * (H - 0.82), 1.75, p.z, 0.95, 1.24, u, (-p.x * P) / 2);
  }
  const tex = atlas.finish(monoCanvas).texture(),
    room = monoGeometry(b.build());
  group.add(
    new THREE.Mesh(room, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.4, { pure: true })),
    caster(new THREE.Mesh(room)),
    panels.mesh(tex),
  );
  group.add(new THREE.Mesh(shine.build(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  const nearSign = signs.mesh(tex);
  group.add(nearSign);
  const pane3 = new THREE.Mesh(
    glass.build(),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false }),
  );
  pane3.renderOrder = 3;
  group.add(pane3);

  // --- 席と人。席は区画ごとにまとめ、画面の外は描かない ---
  const seats = crowdSeats(NAMED, STROLL.length),
    o = new THREE.Object3D(),
    wood = painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.4, { pure: true }),
    // 影に写す席。大きな板だけの軽い形
    rough = new GeoBag(false, false)
      .box(1.7, 0.05, 0.82, 0, { p: [0, 0.73, 0.86] })
      .box(1.7, 0.5, 0.03, 0, { p: [0, 0.46, 1.24] })
      .box(0.66, 0.4, 0.04, 0, { p: [0, 1.1, 1.0] })
      .box(0.48, 0.07, 0.46, 0, { p: [0, 0.45, 0.02] })
      .box(0.44, 0.6, 0.05, 0, { p: [0, 0.82, -0.27] })
      .build(),
    blocks = new Map<string, typeof seats>();
  for (const q of seats) {
    if (q.bare) continue;
    const k = `${Math.sign(q.x)},${q.z > -3 ? 0 : q.z > -22 ? 1 : 2}`;
    let l = blocks.get(k);
    if (!l) blocks.set(k, (l = []));
    l.push(q);
  }
  for (const l of blocks.values()) {
    const c = caster(new THREE.InstancedMesh(rough, undefined, l.length));
    l.forEach((q, i) => {
      o.position.set(q.x, 0, q.z);
      o.rotation.set(0, q.dir, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      c.setMatrixAt(i, o.matrix);
    });
    c.computeBoundingSphere();
    group.add(c);
  }
  // 近くの席だけ、引き出しや画面の中身まで作った形にする [席だけか][遠いか]
  const desks = [true, false].map((k) =>
    [stationModel(k), plainStation(k)].map(monoGeometry).map((g) => {
      const m = new THREE.InstancedMesh(g, wood, seats.length);
      m.frustumCulled = false;
      group.add(m);
      return m;
    }),
  );
  const LOOK = ['ichinose', 'reception', 'tamura', 'sakura', 'oda', 'morishita', 'kuroki', 'noguchi'],
    N = seats.length,
    tint = [0xffffff, 0xeae4f4, 0xf6e8dc, 0xdce6f0, 0xf0ecdc, 0xe4f0ea],
    c3 = new THREE.Color();
  const lods = (src: ReturnType<typeof crowdGeometry>, n: number) => {
    const mat = walkerMaterial(src.map, src.bones);
    return [src.near, src.far, src.low].map((q) => {
      const g = q.clone(),
        step = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
      step.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aWalk', step);
      g.userData = {};
      const a = new THREE.InstancedMesh(g, mat, n);
      a.setColorAt(0, c3.set(0xffffff)); // 後から色を足すと、塗りの作り直しで止まる
      a.userData = { step };
      a.frustumCulled = false;
      group.add(a);
      if (q === src.near) group.add(walkerCaster(a, src.bones, src.low));
      return a;
    });
  };
  const crowd = LOOK.map((k) => lods(crowdGeometry(k), Math.ceil(N / LOOK.length) + 1)),
    WALKS = ['walk1', 'walk2', 'walk3'],
    walkSrc = WALKS.map((k) => walkerGeometry(k)),
    strollers = walkSrc.map((s) => lods(s, STROLL.length)),
    all = [...desks, ...crowd, ...strollers].flat();
  const people = seats.map((q, i) => ({
      ...q,
      look: i % LOOK.length,
      ph: (i * 0.377) % 1,
      v: 0.1 + ((i * 7) % 5) * 0.02,
      size: 1.04 + (i % 4) * 0.03,
      // 席を外している人を多めにして、描く人数を抑える
      off: !!q.empty || i % 5 < 2,
    })),
    walk = STROLL.map(([x0, z0, x1, z1], i) => ({
      x0,
      z0,
      x1,
      z1,
      len: Math.hypot(x1 - x0, z1 - z0),
      s: (i * 5.3) % 12,
      d: 1,
      look: i % 3,
      x: x0,
      z: z0,
      dir: 0,
      still: 0,
      off: false,
    }));
  const n = new Map<THREE.InstancedMesh, number>();
  const put = (
    m: THREE.InstancedMesh,
    x: number,
    z: number,
    dir: number,
    size: number,
    ph: number,
    still: number,
    i: number,
  ) => {
    const k = n.get(m) ?? 0;
    o.position.set(x, 0, z);
    o.rotation.set(0, dir, 0);
    o.scale.setScalar(size);
    o.updateMatrix();
    m.setMatrixAt(k, o.matrix);
    (m.userData.step as THREE.InstancedBufferAttribute).setXY(k, ph, still);
    m.setColorAt(k, c3.set(tint[i % tint.length]));
    n.set(m, k + 1);
  };
  return {
    group,
    boxes,
    open(on) {
      ceil.visible = lamp.visible = !on;
    },
    loft(on) {
      loft.visible = on;
      ceil.position.y = on ? LOFT : WALL;
      lamp.position.y = on ? LOFT - WALL : 0;
    },
    /** いちばん近い社員を席から立たせる */
    takeWalker(x, z, r, peek) {
      let best: { off: boolean; x: number; z: number } | null = null,
        look = '',
        bd = r + 0.2;
      for (const [l, names] of [
        [people, LOOK],
        [walk, WALKS],
      ] as const)
        for (const q of l) {
          if (q.off) continue;
          const d = Math.hypot(q.x - x, q.z - z);
          if (d < bd) {
            bd = d;
            best = q;
            look = names[q.look];
          }
        }
      if (!best) return null;
      if (!peek) best.off = true;
      return { look, x: best.x, z: best.z };
    },
    update(t, dt, v) {
      const p: View = v ?? { x: 0, z: 0, px: 0, pz: 0, wide: 2, fx: 0, fz: -1 },
        { fx, fz } = p;
      near.visible = nearSign.visible = !v || v.z < def.zMax + 1;
      n.clear();
      // カメラと主人公の間に入った人は、視界をふさぐので描かない
      const reach = (p.px - p.x) * fx + (p.pz - p.z) * fz - 0.35;
      /** 0 近い 1 中ほど 2 遠い。画面の外なら -1 */
      const level = (x: number, z: number) => {
        if (p.ring && Math.hypot(x - p.ring.x, z - p.ring.z) < CLEAR_R) return -1;
        const ahead = (x - p.x) * fx + (z - p.z) * fz,
          side = Math.abs((x - p.x) * fz - (z - p.z) * fx);
        if (v && (ahead < 0.2 || side > ahead * p.wide + 0.9 || (side < 0.55 && ahead < reach))) return -1;
        return ahead < 1.5 ? 0 : ahead < 4 ? 1 : 2;
      };
      for (const q of seats) {
        if (p.ring && Math.hypot(q.x - p.ring.x, q.z - p.ring.z) < CLEAR_R) continue;
        const ahead = (q.x - p.x) * fx + (q.z - p.z) * fz,
          side = Math.abs((q.x - p.x) * fz - (q.z - p.z) * fx);
        if (v && (ahead < -1.8 || side > Math.max(0, ahead) * p.wide + 2.2)) continue;
        const m = desks[q.bare ? 1 : 0][Math.hypot(ahead, side) < 3 ? 0 : 1],
          k = n.get(m) ?? 0;
        o.position.set(q.x, 0, q.z);
        o.rotation.set(0, q.dir, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        m.setMatrixAt(k, o.matrix);
        n.set(m, k + 1);
      }
      people.forEach((q, i) => {
        if (q.off) return;
        const k = level(q.x, q.z);
        if (k < 0) return;
        const f = (t * q.v + q.ph) % 1;
        put(crowd[q.look][k], q.x, q.z, q.dir, q.size, (f < 0.5 ? f * 2 : 2 - f * 2) * 0.96, 0, i);
      });
      walk.forEach((w, i) => {
        if (w.off) return;
        const dx = (w.x1 - w.x0) / w.len,
          dz = (w.z1 - w.z0) / w.len,
          ux = dx * w.d,
          uz = dz * w.d,
          stop = Math.hypot(w.x + ux * 0.8 - p.px, w.z + uz * 0.8 - p.pz) < 1;
        if (!stop) {
          w.s += w.d * 1.15 * dt;
          if (w.s > w.len) {
            w.s = w.len;
            w.d = -1;
          }
          if (w.s < 0) {
            w.s = 0;
            w.d = 1;
          }
        }
        w.still += ((stop ? 1 : 0) - w.still) * (1 - Math.exp(-7 * dt));
        w.x = w.x0 + dx * w.s;
        w.z = w.z0 + dz * w.s;
        const want = Math.atan2(dx * w.d, dz * w.d),
          a = Math.atan2(Math.sin(want - w.dir), Math.cos(want - w.dir));
        w.dir += a * (1 - Math.exp(-6 * dt));
        const k = level(w.x, w.z);
        if (k < 0) return;
        const along = w.d > 0 ? w.s : w.len - w.s;
        put(strollers[w.look][k], w.x, w.z, w.dir, 1.04, (along / (walkSrc[w.look].go * 1.04)) % 1, w.still, i);
      });
      for (const m of all) {
        const k = n.get(m) ?? 0;
        m.count = k;
        m.visible = k > 0;
        if (!k) continue;
        m.instanceMatrix.needsUpdate = true;
        if (m.userData.step) m.userData.step.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      disposeGroup(group);
    },
  };
}
