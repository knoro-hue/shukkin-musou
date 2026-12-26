import * as THREE from 'three';
import { FLOOR2, FLOOR3, HALL, TOP, type Rect } from '../config/hall';
import { WORLD } from '../config/world';
import { GeoBag } from '../render/geo';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import type { Box } from './collision';
import { mirrorGlass } from './landmarks';
import { Panels } from './panels';

type G = CanvasRenderingContext2D;
const LID = 9.6,
  LID3 = 14.6,
  PI = Math.PI;
/** 外壁の下の部分の輪郭。実測の建物と同じ角 [x, z] */
const EDGE: [number, number][] = [
  [-143.9, -142.6],
  [-143.7, -130.3],
  [-145.8, -130.3],
  [-145.5, -110.8],
  [-150.1, -107.7],
  [-190.9, -107],
];

/** 床・天井。1枚の模様を実寸で繰り返す */
class Slab {
  private p: number[] = [];
  private n: number[] = [];
  private uv: number[] = [];
  private i: number[] = [];
  /** 下向きにすると天井。片面なので、上から見下ろすカメラを遮らない */
  rect([x0, x1, z0, z1]: Rect, y: number, down = false) {
    const k = this.p.length / 3;
    this.p.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    for (let q = 0; q < 4; q++) this.n.push(0, down ? -1 : 1, 0);
    this.uv.push(x0 / 3, z0 / 3, x1 / 3, z0 / 3, x1 / 3, z1 / 3, x0 / 3, z1 / 3);
    this.i.push(...(down ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((v) => v + k));
    return this;
  }
  mesh(m: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    return new THREE.Mesh(g, m);
  }
}

/** ビルの1〜3階。out は街の側の部品（影を落とす外壁）で、館内の物は別に描く */
export function buildHall(group: THREE.Group, boxes: Box[], out: GeoBag) {
  const bag = new GeoBag(false, false),
    sign = new Atlas(2048, 1536),
    pn = new Panels(),
    glass = new Panels();
  const text = (g: G, t: string, x: number, y: number, m: number, s: number, c = '#fff') => {
    g.fillStyle = c;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, t, x, y, m, s);
  };
  const board = (a: string, b = '', bg = '#1c2546') =>
    sign.add(660, 120, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8c878';
      g.fillRect(0, h - 7, w, 7);
      text(g, a, w / 2, b ? h * 0.36 : h * 0.48, w * 0.92, b ? 52 : 66);
      if (b) text(g, b, w / 2, h * 0.76, w * 0.92, 28, '#e8c878');
    });
  const S = {
    up: board('↗ 2F・3F オフィスエレベーター', 'Escalator to 3F Elevator Hall'),
    up3: board('↗ 3F エレベーターホール', 'オフィスの方はもう1階上へ'),
    down: board('↘ 2F・1F 出口', 'Way Out'),
    exit: board('← 出口　中央通り・秋葉原駅', '', '#1c7a46'),
    lift: board('▲ エレベーター　8F ― 最上階', `18F　${WORLD.company}`),
    screen: sign.add(1000, 460, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, w, h);
      q.addColorStop(0, '#f05a3c');
      q.addColorStop(0.5, '#f0b03c');
      q.addColorStop(1, '#3c8cd8');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(255,255,255,${0.06 + (i % 3) * 0.05})`;
        g.save();
        g.translate(w / 2, h * 1.1);
        g.rotate((i - 6.5) * 0.2);
        g.fillRect(-16, -h * 1.7, 32, h * 1.7);
        g.restore();
      }
      text(g, '第18回', w / 2, h * 0.17, w, 58);
      g.lineWidth = 14;
      g.strokeStyle = '#5a1c14';
      g.lineJoin = 'round';
      g.font = '900 118px sans-serif';
      g.strokeText('肩こり大博覧会', w / 2, h * 0.47);
      text(g, '肩こり大博覧会', w / 2, h * 0.47, w * 0.95, 118, '#fff6d0');
      text(g, '本日開催　入場無料　もみ放題', w / 2, h * 0.8, w * 0.8, 50);
    }),
    booth: ['湿布の森', '腰痛ギア'].map((t, i) =>
      sign.add(300, 90, (g, w, h) => {
        g.fillStyle = ['#1c9a6a', '#d8482c'][i];
        g.fillRect(0, 0, w, h);
        text(g, t, w / 2, h / 2, w * 0.9, 58);
      }),
    ),
    flag: ['肩', '腰', '首'].map((t, i) =>
      sign.add(110, 330, (g, w, h) => {
        g.fillStyle = ['#e8583c', '#3c8cd8', '#e8a82c'][i];
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.92)';
        g.beginPath();
        g.arc(w / 2, h * 0.3, 42, 0, 7);
        g.fill();
        text(g, t, w / 2, h * 0.31, 80, 62, '#3a2a2a');
        text(g, '楽', w / 2, h * 0.66, 90, 60);
      }),
    ),
    cafe: sign.add(420, 120, (g, w, h) => {
      g.fillStyle = '#5a3a26';
      g.fillRect(0, 0, w, h);
      text(g, '喫茶 待ち合わせ', w / 2, h / 2, w * 0.9, 50, '#ffe8c0');
    }),
    menu: sign.add(420, 200, (g, w, h) => {
      g.fillStyle = '#26221e';
      g.fillRect(0, 0, w, h);
      ['ブレンド　　420円', '濃いブレンド　420円', '眠れないブレンド　420円'].forEach((t, i) =>
        text(g, t, w / 2, 44 + i * 56, w * 0.88, 34, '#f4ead0'),
      );
    }),
    list: sign.add(330, 330, (g, w, h) => {
      g.fillStyle = '#26345c';
      g.fillRect(0, 0, w, h);
      text(g, 'フロア案内', w / 2, 34, w, 34, '#e8c878');
      [
        '最上階　（空欄）',
        `18F ${WORLD.company}`,
        '8–17F　貸事務所',
        '3F　エレベーターホール',
        '2F　会議室・喫茶',
        '1F　イベントフロア',
      ].forEach((t, i) => text(g, t, w / 2, 86 + i * 42, w * 0.9, 27));
    }),
    lifts: sign.add(230, 300, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, w, 0);
      q.addColorStop(0, '#aab4c0');
      q.addColorStop(0.3, '#e4eaf0');
      q.addColorStop(0.5, '#98a4b2');
      q.addColorStop(0.52, '#dfe6ee');
      q.addColorStop(1, '#a4aebc');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#3c4450';
      g.fillRect(w / 2 - 2, 0, 4, h);
      g.strokeStyle = '#59616c';
      g.lineWidth = 12;
      g.strokeRect(0, 0, w, h);
    }),
    mirror: sign.add(500, 330, (g, w, h) => mirrorGlass(g, w, h, 8, 3)),
  };

  // --- 床と天井 ---
  const tile = repeatTexture(
    (g, s) => {
      g.fillStyle = '#d6cfc4';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ['#cfc7ba', '#dcd6cc', '#d9d1c4', '#d2cabe'][i];
        g.fillRect((i % 2) * 128 + 1, (i >> 1) * 128 + 1, 126, 126);
      }
      for (let i = 0; i < 420; i++) {
        g.fillStyle = i % 2 ? 'rgba(120,104,90,.16)' : 'rgba(255,255,255,.28)';
        g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
    },
    1,
    1,
    256,
  );
  const lid = repeatTexture(
    (g, s) => {
      g.fillStyle = '#f2ece0';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = '#d2c8b6';
      g.lineWidth = 3;
      g.strokeRect(0, 0, s, s);
      g.fillStyle = '#fffdf2';
      g.fillRect(s * 0.3, s * 0.1, s * 0.4, s * 0.8);
    },
    1,
    1,
  );
  const floors = new Slab()
    .rect([-165, -143.8, -141, -130.3], 0.045)
    .rect([-165, -145.4, -130.3, -110.9], 0.045)
    .rect([-165, -150, -111, -107.8], 0.045)
    .rect([-190, -176, -141, -129.5], FLOOR2)
    .rect([-176, -175, -138, -131.5], FLOOR2)
    .rect([-166, -165, -138, -131.5], 0.045)
    .rect([-184.5, -178, -129.6, -128.6], FLOOR2)
    .rect([-192, -165, -119, -107.4], FLOOR3)
    .rect([-184.5, -178, -120, -119], FLOOR3)
    .mesh(painted(new THREE.MeshLambertMaterial({ map: tile, color: 0xd8d0c8 }), 0.5));
  floors.renderOrder = 3.2;
  group.add(floors);
  const ceil = new Slab()
    .rect([-165, -143.8, -142.5, -107.8], LID, true)
    .rect([-176, -165, -138, -131.5], LID, true)
    .rect([-190, -176, -141, -129.5], LID, true)
    .rect([-192, -165, -119, -107], LID3, true)
    .rect([-184.5, -178, -129.5, -119], LID3, true)
    .mesh(new THREE.MeshBasicMaterial({ map: lid, color: 0xe8e0d4 }));
  ceil.userData.roof = true;
  group.add(ceil);

  // --- 内壁。部屋の外側へ厚みを取る ---
  const CREAM = 0xe6dccb,
    BASE = 0x8a6a50;
  const wallX = (x: number, s: 1 | -1, z0: number, z1: number, y0: number, y1: number, c = CREAM) => {
    bag
      .box(0.3, y1 - y0, z1 - z0, c, { p: [x + s * 0.15, (y0 + y1) / 2, (z0 + z1) / 2] })
      .box(0.36, 0.22, z1 - z0, BASE, { p: [x + s * 0.15, y0 + 0.11, (z0 + z1) / 2] });
  };
  const wallZ = (z: number, s: 1 | -1, x0: number, x1: number, y0: number, y1: number, c = CREAM) => {
    bag
      .box(x1 - x0, y1 - y0, 0.3, c, { p: [(x0 + x1) / 2, (y0 + y1) / 2, z + s * 0.15] })
      .box(x1 - x0, 0.22, 0.36, BASE, { p: [(x0 + x1) / 2, y0 + 0.11, z + s * 0.15] });
  };
  wallX(-165, -1, -142.4, -138, 0, LID);
  wallX(-165, -1, -131.5, -119, 0, LID);
  wallX(-165, -1, -119, -107.3, 0, FLOOR3 - 0.05);
  wallZ(-141, -1, -190, -144, 0, LID, 0xd9cdb8);
  wallZ(-138, -1, -176, -165, 0, LID);
  wallZ(-131.5, 1, -176, -165, 0, LID);
  wallX(-190, -1, -141, -129.5, FLOOR2, LID);
  wallZ(-129.5, 1, -190, -184.5, FLOOR2, LID);
  wallZ(-129.5, 1, -178, -176, FLOOR2, LID);
  wallX(-176, 1, -141, -138, FLOOR2, LID);
  wallX(-176, 1, -131.5, -129.5, FLOOR2, LID);
  wallX(-184.5, -1, -129.5, -119, FLOOR2, LID3);
  wallX(-178, 1, -129.5, -119, FLOOR2, LID3);
  wallZ(-129.5, 1, -184.5, -178, LID, LID3);
  wallZ(-119, -1, -192, -184.5, FLOOR3, LID3);
  wallZ(-119, -1, -178, -165, FLOOR3, LID3, 0xb9a48c);
  wallX(-192, -1, -119, -107, FLOOR3, LID3);
  wallX(-165, 1, -119, -107, FLOOR3, LID3);

  // --- エスカレーター ---
  const run = 8.7,
    tilt = Math.atan(FLOOR2 / run),
    len = Math.hypot(run, FLOOR2),
    SX = -170.45,
    SZ = -124.25;
  /** 斜めの部品。A は1→2階（x方向）、B は2→3階（z方向）。c は列の中心 */
  const slant = (b: boolean, c: number, w: number, h: number, up: number, col: number, l = len) =>
    b
      ? bag.box(w, h, l, col, { p: [c, FLOOR2 * 1.5 + up, SZ], r: [-tilt, 0, 0] })
      : bag.box(l, h, w, col, { p: [SX, FLOOR2 * 0.5 + up, c], r: [0, 0, -tilt] });
  slant(false, -134.75, 6.5, 0.5, -0.55, 0x6c747e);
  slant(true, -181.25, 6.5, 0.5, -0.55, 0x6c747e);
  for (const [b, cs] of [
    [false, [-131.62, -133.9, -135.6, -137.88]],
    [true, [-178.12, -180.4, -182.1, -184.38]],
  ] as [boolean, number[]][])
    for (const c of cs) {
      slant(b, c, 0.1, 0.95, 0.45, 0x9fb6c4);
      slant(b, c, 0.2, 0.13, 1.0, 0x23272e, len + 0.7);
      slant(b, c, 0.24, 0.24, -0.08, 0xc4ccd4);
    }
  slant(false, -134.75, 1.5, 0.12, 0.62, 0xe8e0d0);
  slant(true, -181.25, 1.5, 0.12, 0.62, 0xe8e0d0);
  for (const l of HALL.lanes) {
    const cx = (l.x[0] + l.x[1]) / 2,
      cz = (l.z[0] + l.z[1]) / 2,
      a = l.dz !== 0;
    for (const e of [0, 1]) {
      const x = a ? cx : e ? -165.7 : -175.2,
        z = a ? (e ? -129 : -119.6) : cz,
        y = a ? (e ? FLOOR2 : FLOOR3) : e ? 0.05 : FLOOR2;
      bag
        .box(a ? 2.2 : 0.9, 0.03, a ? 0.9 : 2.2, 0x9aa4ae, { p: [x, y + 0.015, z] })
        .box(a ? 2.2 : 0.12, 0.04, a ? 0.12 : 2.2, 0xf0c020, {
          p: [x + (a ? 0 : e ? -0.35 : 0.35), y + 0.02, z + (a ? (e ? 0.35 : -0.35) : 0)],
        });
    }
  }
  for (const [x0, x1, z0, z1] of [...HALL.rails, ...HALL.stands])
    boxes.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
  // 動く段
  const STEP = 0.435,
    N = Math.round(run / STEP),
    sg = new GeoBag(false, false)
      .box(1, 1, 1, 0x5a626c)
      .box(1.002, 0.12, 0.1, 0xf0c020, { p: [0, 0.46, 0.46] })
      .box(1.002, 0.12, 0.1, 0xf0c020, { p: [0, 0.46, -0.46] })
      .build(),
    steps = new THREE.InstancedMesh(
      sg,
      painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.4),
      N * HALL.lanes.length,
    ),
    o = new THREE.Object3D();
  steps.frustumCulled = false;
  group.add(steps);

  // --- 1階：催し ---
  bag
    .box(10, 0.6, 3.4, 0x7a4a34, { p: [-156, 0.3, -139.3] })
    .box(10.2, 0.08, 3.6, 0xc8443c, { p: [-156, 0.63, -139.3] })
    .box(10.6, 5.1, 0.2, 0x2a2430, { p: [-156, 3.3, -140.8] });
  pn.add(-156, 3.4, -140.66, 9.8, 4.5, S.screen);
  for (const s of [-1, 1]) {
    bag.box(0.9, 1.7, 0.8, 0x1c1c22, { p: [-156 + s * 4.3, 1.5, -139] });
    for (const y of [1.2, 1.85])
      bag.add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14).rotateX(PI / 2), 0x4a4a54, {
        p: [-156 + s * 4.3, y, -138.57],
      });
  }
  for (let i = 0; i < 2; i++) {
    const x = [-163, -158][i];
    bag
      .box(2.8, 0.9, 1.0, 0xf0e8dc, { p: [x, 0.45, -113.7] })
      .box(3, 0.08, 1.2, 0xb88a5c, { p: [x, 0.93, -113.7] })
      .box(3.2, 0.12, 2.4, [0x1c9a6a, 0xd8482c][i], { p: [x, 2.75, -114.3] });
    for (const a of [-1.5, 1.5])
      for (const z of [-115.4, -113.2]) bag.box(0.08, 2.7, 0.08, 0xc8ccd0, { p: [x + a, 1.35, z] });
    pn.add(x, 2.45, -115.52, 3, 0.62, S.booth[i], PI);
    for (let q = 0; q < 6; q++)
      bag.box(0.3, 0.26 + (q % 3) * 0.1, 0.24, [0xf0a83c, 0x3c8cd8, 0xf4f0e8][q % 3], {
        p: [x - 1.1 + q * 0.44, 1.1, -113.8],
      });
  }
  for (let i = 0; i < 6; i++) {
    const x = -149 - (i % 3) * 6,
      z = i < 3 ? -131.5 : -118;
    for (const q of [0, PI]) pn.add(x + 0.02 * (q ? -1 : 1), 7.4, z, 1.3, 3.8, S.flag[i % 3], PI / 2 + q);
  }
  for (const [x, z] of [
    [-153, -131],
    [-159, -131],
    [-153, -119],
    [-159, -119],
  ])
    (bag.box(0.8, LID, 0.8, 0xf2ecdf, { p: [x, LID / 2, z] }).box(0.86, 1.1, 0.86, 0xb08a64, { p: [x, 0.55, z] }),
      boxes.push({ minX: x - 0.42, maxX: x + 0.42, minZ: z - 0.42, maxZ: z + 0.42 }));
  pn.add(-164.7, 6.2, -134.75, 7.2, 1.3, S.up, PI / 2);
  pn.add(-164.96, 2.4, -122.5, 2.6, 2.6, S.list, PI / 2);
  pn.add(-146.2, 5.2, -122, 6.6, 1.2, S.exit, -PI / 2);
  // --- 2階：喫茶と案内 ---
  pn.add(-181.25, 8.85, -129.62, 6, 1.1, S.up3, PI);
  pn.add(-176.14, 8.85, -134.75, 6, 1.1, S.down, -PI / 2);
  bag
    .box(6, 1.05, 0.9, 0x6a4630, { p: [-184, FLOOR2 + 0.52, -139.4] })
    .box(6.2, 0.08, 1.1, 0xe8dcc4, { p: [-184, FLOOR2 + 1.08, -139.4] })
    .box(6.4, 0.9, 0.1, 0x5a3a26, { p: [-184, FLOOR2 + 3.35, -140.8] });
  boxes.push({ minX: -187.1, maxX: -180.9, minZ: -140, maxZ: -138.8 });
  pn.add(-184, FLOOR2 + 3.35, -140.72, 3.2, 0.86, S.cafe);
  pn.add(-184, FLOOR2 + 2.05, -140.96, 3.4, 1.5, S.menu);
  bag
    .box(0.6, 0.5, 0.5, 0xb0b4b8, { p: [-182.2, FLOOR2 + 1.35, -139.4] })
    .box(0.5, 0.3, 0.4, 0xc8443c, { p: [-185.6, FLOOR2 + 1.25, -139.4] });
  const bench = (x: number, y: number, z: number, along: 'x' | 'z') => {
    const w = along === 'x' ? 2.2 : 0.7,
      d = along === 'x' ? 0.7 : 2.2;
    bag
      .box(w, 0.16, d, 0x4a6a8a, { p: [x, y + 0.44, z] })
      .box(w * 0.86, 0.36, d * 0.86, 0x2c3038, { p: [x, y + 0.18, z] });
    boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };
  bench(-188.9, FLOOR2, -135.5, 'z');
  bench(-189, FLOOR3, -109.3, 'x');
  bench(-176, FLOOR3, -109.3, 'x');
  bench(-172.6, FLOOR3, -109.3, 'x');
  // --- 3階：エレベーター ---
  for (const x of [-175.7, HALL.lift.x, -167.3]) {
    pn.add(x, FLOOR3 + 1.35, -118.93, 2.1, 2.7, S.lifts);
    bag
      .box(2.5, 0.18, 0.2, 0x59616c, { p: [x, FLOOR3 + 2.8, -118.95] })
      .box(0.5, 0.2, 0.06, 0xffb020, { p: [x, FLOOR3 + 3.05, -118.92] });
    for (const s of [-1, 1]) bag.box(0.18, 2.8, 0.2, 0x59616c, { p: [x + s * 1.15, FLOOR3 + 1.4, -118.95] });
    bag.box(0.18, 0.4, 0.05, 0xf4f4f0, { p: [x + 1.6, FLOOR3 + 1.2, -118.97] });
  }
  pn.add(HALL.lift.x, FLOOR3 + 3.75, -118.96, 6, 1.1, S.lift);
  pn.add(-181.25, FLOOR3 + 3.6, -118.96, 5.4, 0.98, S.down);
  bag.box(6.5, 0.9, 0.12, 0x1c2546, { p: [-181.25, FLOOR3 + 3.6, -119.05] });
  pn.add(-191.96, FLOOR3 + 2, -115.8, 2.2, 2.2, S.list, PI / 2);

  // --- 外側の壁：入口まわりはガラス張り、上は鏡のようなガラス ---
  const gu = sign.add(60, 60, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, w, h);
    q.addColorStop(0, 'rgba(190,226,240,.34)');
    q.addColorStop(0.5, 'rgba(150,200,224,.16)');
    q.addColorStop(1, 'rgba(200,232,240,.28)');
    g.clearRect(0, 0, w, h);
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
  });
  for (let i = 0; i < EDGE.length - 1; i++) {
    const [ax, az] = EDGE[i],
      [bx, bz] = EDGE[i + 1],
      L = Math.hypot(bx - ax, bz - az),
      ry = Math.atan2(-(bz - az), bx - ax),
      nx = Math.sin(ry),
      nz = Math.cos(ry),
      at = (u: number): [number, number] => [ax + ((bx - ax) * u) / L, az + ((bz - az) * u) / L];
    // 角は反時計回りに並ぶので、外向きは法線の逆
    const face = ry + PI,
      ox = -nx * 0.06,
      oz = -nz * 0.06;
    const pane = (p: Panels, u0: number, u1: number, y0: number, y1: number, uv: typeof gu) => {
      const [x, z] = at((u0 + u1) / 2);
      p.add(x + ox, (y0 + y1) / 2, z + oz, u1 - u0, y1 - y0, uv, face);
    };
    const bar = (u: number, y0: number, y1: number, w = 0.12) => {
        const [x, z] = at(u);
        out.box(w, y1 - y0, 0.22, 0x39424e, { p: [x, (y0 + y1) / 2, z], r: [0, ry, 0] });
      },
      beam = (u0: number, u1: number, y: number, h = 0.3) => {
        const [x, z] = at((u0 + u1) / 2);
        out.box(u1 - u0, h, 0.26, 0x2c3440, { p: [x, y, z], r: [0, ry, 0] });
      };
    // 正面は扉の分（z -126〜-118）を空ける。南面は3階だけが窓
    const door = i === 2,
      south = i === 4,
      d0 = 4.3,
      d1 = 12.3,
      cut = south ? 15.2 : L;
    if (door) {
      pane(glass, 0, d0, 0, LID, gu);
      pane(glass, d1, L, 0, LID, gu);
      pane(glass, d0, d1, 3.4, LID, gu);
      beam(d0, d1, 3.4, 0.24);
      for (const u of [d0, d1]) bar(u, 0, 3.4, 0.22);
      for (const u of [d0 + 0.6, d1 - 0.6]) {
        const [x, z] = at(u);
        glass.add(x - 0.5, 1.7, z, 1.2, 3.3, gu, ry);
        bag.box(0.06, 3.3, 1.2, 0x6a7a88, { p: [x - 0.35, 1.7, z + (u < 8 ? -0.6 : 0.6)] });
      }
    } else pane(glass, 0, cut, 0, LID, gu);
    for (let u = 0; u <= cut + 0.01; u += cut / Math.max(1, Math.round(cut / 2)))
      if (!door || u < d0 || u > d1) bar(u, 0, LID);
      else bar(u, 3.4, LID);
    beam(0, L, 5);
    beam(0, L, LID + 0.2, 0.7);
    for (let u = 0; u < L - 0.1; u += L / Math.max(1, Math.round(L / 10))) {
      const v = u + L / Math.max(1, Math.round(L / 10)),
        mid = (u + v) / 2,
        [x] = at(mid);
      if (south && x < -165) {
        pane(glass, Math.max(u, cut), v, FLOOR3, TOP, gu);
      } else pane(pn, u, south ? Math.min(v, cut) : v, LID + 0.4, TOP, S.mirror);
      if (south && x < -165) pane(pn, Math.max(u, cut), v, 0, FLOOR3, S.mirror);
    }
    if (south) for (let u = cut; u <= L; u += 2.13) bar(u, FLOOR3, TOP);
    beam(0, L, TOP, 0.4);
  }
  out.box(51, 0.4, 34, 0x3a4250, { p: [-169.4, TOP + 0.1, -125] }); // 影を落とす床板

  const lit = new THREE.Mesh(
    bag.build(),
    painted(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xe0dad4 }), 0.5),
  );
  lit.renderOrder = 2;
  group.add(lit);
  const tex = sign.texture(),
    pics = pn.mesh(tex);
  pics.renderOrder = 1.5;
  const gm = glass.mesh(tex, true);
  (gm.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
  gm.renderOrder = 4.5;
  group.add(pics, gm);

  return {
    update(t: number, x: number) {
      steps.visible = x < -100;
      if (!steps.visible) return;
      let n = 0;
      for (const l of HALL.lanes) {
        const b = l.dz !== 0,
          up = l.dx < 0 || l.dz > 0,
          c = b ? (l.x[0] + l.x[1]) / 2 : (l.z[0] + l.z[1]) / 2,
          s = ((t * HALL.speed) % STEP) * (up ? 1 : -1);
        for (let i = 0; i < N; i++) {
          const u = (((i * STEP + s) % run) + run) % run,
            y = Math.min((u / run) * FLOOR2, FLOOR2) - 0.32;
          o.position.set(b ? c : -166.1 - u, (b ? FLOOR2 : 0) + y, b ? -128.6 + u : c);
          o.rotation.y = b ? 0 : PI / 2;
          o.scale.set(2.1, 0.6, STEP);
          o.updateMatrix();
          steps.setMatrixAt(n++, o.matrix);
        }
      }
      steps.instanceMatrix.needsUpdate = true;
    },
  };
}
