import * as THREE from 'three';
import { FLOOR2, FLOOR3, HALL, RUN, TOP, type Rect } from '../config/hall';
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
  /** 自分で光る帯や画面の枠 */
  const glow = new GeoBag(false, false),
    CYAN = 0x4ad8ff,
    BLUE = 0x2f7bff,
    ICE = 0xe6f6ff;
  const board = (a: string, b = '', c = '#4ad8ff') =>
    sign.add(660, 120, (g, w, h) => {
      g.fillStyle = '#0b1020';
      g.fillRect(0, 0, w, h);
      g.fillStyle = c;
      g.fillRect(0, h - 5, w, 5);
      g.fillRect(0, 0, 8, h);
      text(g, a, w / 2, b ? h * 0.36 : h * 0.48, w * 0.9, b ? 52 : 62);
      if (b) text(g, b, w / 2, h * 0.75, w * 0.9, 28, c);
    });
  /** 光の筋が流れる、抽象的な絵 */
  const waves = (g: G, w: number, h: number, seed: number, hue: string[]) => {
    const q = g.createLinearGradient(0, 0, w, h);
    q.addColorStop(0, '#060a1c');
    q.addColorStop(0.55, '#0c1c48');
    q.addColorStop(1, '#122a6c');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = hue[i % hue.length];
      g.globalAlpha = 0.16 + (i % 5) * 0.09;
      g.lineWidth = 1.5 + (i % 4) * 1.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 8)
        g.lineTo(
          x,
          h * 0.56 +
            Math.sin(x * 0.006 + seed + i * 0.13) * h * 0.24 +
            Math.sin(x * 0.013 + i * 0.32 + seed * 2) * h * 0.08 +
            (i - 13) * h * 0.016,
        );
      g.stroke();
    }
    g.globalAlpha = 0.8;
    for (let i = 0; i < 70; i++) {
      g.fillStyle = hue[i % hue.length];
      const r = 1 + (i % 3);
      g.fillRect((i * 97 + seed * 40) % w, (i * 53 + seed * 70) % h, r, r);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  };
  const COOL = ['#4ad8ff', '#2f7bff', '#8a6cff', '#e6f6ff'];
  const S = {
    up: board('↗ 2F・3F オフィスエレベーター', 'Escalator to 3F Elevator Hall'),
    up3: board('↗ 3F エレベーターホール', '折り返して、もう1階上へ'),
    down: board('↘ 2F・1F 出口', 'Way Out', '#8a9cc0'),
    exit: board('← 出口　中央通り・秋葉原駅', '', '#5af0b4'),
    lift: board('▲ エレベーター　8F ― 最上階', `18F　${WORLD.company}`),
    screen: sign.add(1000, 460, (g, w, h) => {
      waves(g, w, h, 1.3, COOL);
      text(g, '未来を、定時で。', w / 2, h * 0.4, w * 0.8, 108);
      text(g, 'THE FUTURE LEAVES ON TIME', w / 2, h * 0.62, w * 0.62, 34, '#a8e8ff');
    }),
    art: sign.add(560, 460, (g, w, h) => waves(g, w, h, 4.1, COOL)),
    wall: sign.add(300, 460, (g, w, h) => waves(g, w, h, 2.6, ['#4ad8ff', '#8a6cff', '#ff6ad0'])),
    booth: ['働き方ラボ', 'ロボット受付'].map((t) =>
      sign.add(300, 70, (g, w, h) => {
        g.fillStyle = '#0b1020';
        g.fillRect(0, 0, w, h);
        text(g, t, w / 2, h / 2, w * 0.9, 42, '#a8e8ff');
      }),
    ),
    cafe: sign.add(420, 90, (g, w, h) => {
      g.fillStyle = '#0b1020';
      g.fillRect(0, 0, w, h);
      text(g, '喫茶 待ち合わせ', w / 2, h / 2, w * 0.9, 48, '#e6f6ff');
    }),
    menu: sign.add(420, 200, (g, w, h) => {
      g.fillStyle = '#101728';
      g.fillRect(0, 0, w, h);
      ['ブレンド　　420円', '濃いブレンド　420円', '眠れないブレンド　420円'].forEach((t, i) =>
        text(g, t, w / 2, 44 + i * 56, w * 0.88, 34, '#e6f6ff'),
      );
    }),
    list: sign.add(330, 330, (g, w, h) => {
      g.fillStyle = '#0b1020';
      g.fillRect(0, 0, w, h);
      text(g, 'フロア案内', w / 2, 34, w, 34, '#4ad8ff');
      [
        '最上階　（空欄）',
        `18F ${WORLD.company}`,
        '8–17F　貸事務所',
        '3F　エレベーターホール',
        '2F　ラウンジ・喫茶',
        '1F　ショールーム',
      ].forEach((t, i) => text(g, t, w / 2, 86 + i * 42, w * 0.9, 27));
    }),
    lifts: sign.add(230, 300, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, w, 0);
      q.addColorStop(0, '#39424f');
      q.addColorStop(0.3, '#7c8a9c');
      q.addColorStop(0.5, '#2c3440');
      q.addColorStop(0.52, '#6c7a8c');
      q.addColorStop(1, '#323b48');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#0b1020';
      g.fillRect(w / 2 - 2, 0, 4, h);
    }),
    mirror: sign.add(500, 330, (g, w, h) => mirrorGlass(g, w, h, 8, 3)),
  };

  // --- 床と天井。床は大判の白い石、天井は黒に細い光 ---
  const tile = repeatTexture(
    (g, s) => {
      g.fillStyle = '#d3d8e0';
      g.fillRect(0, 0, s, s);
      const q = g.createLinearGradient(0, 0, s, s);
      q.addColorStop(0, 'rgba(255,255,255,.5)');
      q.addColorStop(0.5, 'rgba(255,255,255,0)');
      q.addColorStop(1, 'rgba(150,164,190,.22)');
      g.fillStyle = q;
      g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(120,132,156,.5)';
      g.lineWidth = 2;
      g.strokeRect(0, 0, s, s);
    },
    1,
    1,
    256,
  );
  const lid = repeatTexture(
    (g, s) => {
      g.fillStyle = '#1a2130';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#232c3e';
      for (let i = 0; i < 8; i += 2) g.fillRect((i * s) / 8, 0, s / 8 - 2, s);
    },
    1,
    1,
  );
  const floors = new Slab()
    .rect([-165, -143.8, -141, -130.3], 0.045)
    .rect([-165, -145.4, -130.3, -110.9], 0.045)
    .rect([-165, -150, -111, -107.8], 0.045)
    .rect([-171.2, -165, -138, -131.5], 0.045)
    .rect([-191, -181, -141, -121.5], FLOOR2)
    .rect([-181, -179.7, -138, -131.5], FLOOR2)
    .rect([-181, -179.8, -129, -122.5], FLOOR2)
    .rect([-171.3, -165.3, -129.5, -119], FLOOR3)
    .rect([-192, -165.3, -119, -107.4], FLOOR3)
    .mesh(painted(new THREE.MeshLambertMaterial({ map: tile, color: 0xe4e8f0 }), 0.3, { pure: true }));
  floors.renderOrder = 3.2;
  group.add(floors);
  const ceil = new Slab()
    .rect([-165, -143.8, -142.5, -107.8], LID, true)
    .rect([-181, -165, -138, -131.5], LID, true)
    .rect([-191, -181, -141, -121.5], LID, true)
    .rect([-181, -171, -129, -122.5], LID3, true)
    .rect([-171, -165.3, -129.5, -119], LID3, true)
    .rect([-192, -165.3, -119, -107], LID3, true)
    .mesh(new THREE.MeshBasicMaterial({ map: lid }));
  ceil.userData.roof = true;
  group.add(ceil);

  // --- 内壁。部屋の外側へ厚みを取り、裾と上に細い光を通す ---
  const PALE = 0xd6e0f0,
    DARK = 0x2a3344,
    BASE = 0x1a2130;
  const wallX = (x: number, s: 1 | -1, z0: number, z1: number, y0: number, y1: number, c = PALE) => {
    const at = (w: number, y: number): [number, number, number] => [x + s * w, y, (z0 + z1) / 2];
    bag.box(0.3, y1 - y0, z1 - z0, c, { p: at(0.15, (y0 + y1) / 2) }).box(0.34, 0.2, z1 - z0, BASE, {
      p: at(0.15, y0 + 0.1),
    });
    glow.box(0.03, 0.035, z1 - z0 - 0.04, BLUE, { p: at(-0.03, y0 + 0.23) });
  };
  const wallZ = (z: number, s: 1 | -1, x0: number, x1: number, y0: number, y1: number, c = PALE) => {
    const at = (w: number, y: number): [number, number, number] => [(x0 + x1) / 2, y, z + s * w];
    bag.box(x1 - x0, y1 - y0, 0.3, c, { p: at(0.15, (y0 + y1) / 2) }).box(x1 - x0, 0.2, 0.34, BASE, {
      p: at(0.15, y0 + 0.1),
    });
    glow.box(x1 - x0 - 0.04, 0.035, 0.03, BLUE, { p: at(-0.03, y0 + 0.23) });
  };
  wallX(-165, -1, -142.4, -138, 0, LID, DARK);
  wallX(-165, -1, -131.5, -107.3, 0, FLOOR3 - 0.05, DARK);
  wallZ(-141, -1, -191, -144, 0, LID, DARK);
  wallZ(-138, -1, -180.72, -165.28, 0, LID);
  wallZ(-131.5, 1, -180.72, -165.28, 0, LID);
  // 2階
  wallX(-191, -1, -141, -121.5, FLOOR2, LID, DARK);
  wallX(-181, 1, -141, -138, FLOOR2, LID);
  wallX(-181, 1, -131.5, -129, FLOOR2, LID, DARK);
  wallX(-181, 1, -122.5, -121.5, FLOOR2, LID);
  wallZ(-121.5, 1, -191, -181, FLOOR2, LID);
  // 2→3階
  wallZ(-129, -1, -180.72, -171.28, FLOOR2, LID3);
  wallZ(-122.5, 1, -180.72, -171.28, FLOOR2, LID3);
  wallX(-181, -1, -129, -122.5, LID, LID3);
  // 3階
  wallZ(-129.5, -1, -171, -165.3, FLOOR3, LID3);
  wallX(-165.3, 1, -129.5, -107, FLOOR3, LID3, DARK);
  wallX(-171, -1, -129.5, -129, FLOOR3, LID3);
  wallX(-171, -1, -122.5, -119, FLOOR3, LID3);
  wallZ(-119, -1, -192, -171, FLOOR3, LID3);
  wallX(-192, -1, -119, -107, FLOOR3, LID3, DARK);

  // --- エスカレーター。側面はガラス、手すりの下に光の線 ---
  const run = RUN.len,
    tilt = Math.atan(FLOOR2 / run),
    len = Math.hypot(run, FLOOR2);
  /** 斜めの部品。b は2→3階。c は列の中心 z */
  const slant = (g: GeoBag, b: boolean, c: number, w: number, h: number, up: number, col: number, l = len) =>
    g.box(l, h, w, col, {
      p: [b ? RUN.b + run / 2 : RUN.a - run / 2, FLOOR2 * (b ? 1.5 : 0.5) + up, c],
      r: [0, 0, b ? tilt : -tilt],
    });
  for (const [b, cs, mid] of [
    [false, [-131.62, -133.9, -135.6, -137.88], -134.75],
    [true, [-122.62, -124.9, -126.6, -128.88], -125.75],
  ] as [boolean, number[], number][]) {
    slant(bag, b, mid, 6.5, 0.5, -0.55, 0x232b3a);
    for (const c of cs) {
      slant(bag, b, c, 0.08, 0.95, 0.45, 0x9cc4dc);
      slant(bag, b, c, 0.18, 0.12, 1.0, 0x12161f, len + 0.7);
      slant(bag, b, c, 0.24, 0.24, -0.08, 0x3a4456);
      slant(glow, b, c, 0.2, 0.035, 0.91, CYAN, len + 0.4);
      slant(glow, b, c, 0.26, 0.04, 0.06, BLUE, len);
    }
    slant(bag, b, mid, 1.5, 0.12, 0.62, 0xdfe5ee);
  }
  for (const l of HALL.lanes) {
    const z = (l.z[0] + l.z[1]) / 2;
    for (const [x, y, s] of l.b
      ? [
          [-180.2, FLOOR2, 1],
          [-170.8, FLOOR3, -1],
        ]
      : [
          [-170.8, 0.05, -1],
          [-180.1, FLOOR2, 1],
        ]) {
      bag.box(0.9, 0.03, 2.2, 0x5a6474, { p: [x, y + 0.015, z] });
      glow.box(0.08, 0.04, 2.2, l.dx > 0 === l.b ? CYAN : ICE, { p: [x + s * 0.38, y + 0.02, z] });
    }
  }
  for (const [x0, x1, z0, z1] of [...HALL.rails, ...HALL.stands])
    boxes.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
  // 動く段
  const STEP = 0.435,
    N = Math.round(run / STEP),
    sg = new GeoBag(false, false)
      .box(1, 1, 1, 0x3a4456)
      .box(1.002, 0.12, 0.1, 0x7ad8ff, { p: [0, 0.46, 0.46] })
      .box(1.002, 0.12, 0.1, 0x7ad8ff, { p: [0, 0.46, -0.46] })
      .build(),
    steps = new THREE.InstancedMesh(
      sg,
      painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.4),
      N * HALL.lanes.length,
    ),
    o = new THREE.Object3D();
  steps.frustumCulled = false;
  group.add(steps);

  // --- 1階：ショールーム。入口からエスカレーターまで、床の光が道を示す ---
  bag.box(10.4, 0.5, 2.4, 0x1a2130, { p: [-156, 0.25, -139.8] }).box(10.8, 5.3, 0.2, 0x0b1020, {
    p: [-156, 3.2, -140.85],
  });
  glow.box(10.5, 0.05, 0.05, CYAN, { p: [-156, 0.5, -138.58] });
  pn.add(-156, 3.3, -140.7, 10.4, 4.8, S.screen);
  const line = (x0: number, z0: number, x1: number, z1: number, y: number, c = CYAN) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    glow.box(l, 0.012, 0.07, c, {
      p: [(x0 + x1) / 2, y + 0.012, (z0 + z1) / 2],
      r: [0, Math.atan2(-(z1 - z0), x1 - x0), 0],
    });
  };
  for (const d of [-1.3, 1.3]) {
    line(-146.5, -122 + d, -153, -122 + d, 0.045);
    line(-153, -122 + d, -163, -132.75 + d * 0.85, 0.045);
    line(-163, -132.75 + d * 0.85, -170.6, -132.75 + d * 0.85, 0.045);
  }
  // 光る輪の照明
  const halo = (x: number, y: number, z: number, r: number, c: number) =>
    glow.add(new THREE.TorusGeometry(r, 0.06, 8, 48).rotateX(PI / 2), c, { p: [x, y, z] });
  halo(-155, 8.2, -126, 4.2, ICE);
  halo(-155, 7.4, -126, 3, CYAN);
  halo(-155, 6.8, -126, 1.8, BLUE);
  for (const [x, z] of [
    [-150, -114.5],
    [-161, -136],
  ])
    halo(x, 8.4, z, 1.5, ICE);
  // 展示台：光る縁の台と、浮かぶ輪
  for (let i = 0; i < 2; i++) {
    const x = [-163, -158][i];
    bag.box(2.4, 0.95, 1.6, 0xf4f6fa, { p: [x, 0.48, -114.4] }).box(2.5, 0.06, 1.7, 0x1a2130, { p: [x, 0.98, -114.4] });
    glow.box(2.44, 0.05, 1.64, CYAN, { p: [x, 0.08, -114.4] });
    pn.add(x, 0.55, -115.22, 2.1, 0.49, S.booth[i], PI);
    if (i) {
      // 案内ロボット
      bag
        .add(new THREE.CapsuleGeometry(0.24, 0.34, 6, 18), 0xf4f6fa, { p: [x, 1.45, -114.4] })
        .add(new THREE.SphereGeometry(0.23, 20, 14), 0xf4f6fa, { p: [x, 2.02, -114.4] })
        .box(0.32, 0.17, 0.12, 0x0b1020, { p: [x, 2.03, -114.56] });
      for (const s of [1, -1]) {
        glow.box(0.05, 0.07, 0.02, CYAN, { p: [x + s * 0.07, 2.04, -114.625] });
        bag.add(new THREE.CapsuleGeometry(0.055, 0.3, 4, 10), 0xc4ccd8, { p: [x + s * 0.34, 1.45, -114.4] });
      }
    } else {
      for (const [r, y] of [
        [0.5, 1.5],
        [0.36, 1.75],
        [0.22, 1.98],
      ])
        glow.add(new THREE.TorusGeometry(r, 0.018, 6, 36).rotateX(PI / 2 - 0.3), CYAN, { p: [x, y, -114.4] });
      glow.add(new THREE.OctahedronGeometry(0.17), ICE, { p: [x, 1.75, -114.4] });
    }
  }
  // 柱は、画面を巻いた光の柱
  for (const [x, z] of [
    [-152.5, -135],
    [-158.5, -135.6],
    [-153, -119],
    [-159, -119],
  ]) {
    bag.box(0.8, LID, 0.8, DARK, { p: [x, LID / 2, z] }).box(0.9, 0.5, 0.9, BASE, { p: [x, 0.25, z] });
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2;
      pn.add(x + Math.sin(a) * 0.42, 2.7, z + Math.cos(a) * 0.42, 0.66, 3.4, S.wall, a);
    }
    for (const u of [-1, 1])
      for (const v of [-1, 1])
        glow.box(0.035, LID - 0.5, 0.035, BLUE, { p: [x + u * 0.41, LID / 2 + 0.25, z + v * 0.41] });
    boxes.push({ minX: x - 0.42, maxX: x + 0.42, minZ: z - 0.42, maxZ: z + 0.42 });
  }
  // 西の壁は、縦の光を並べる。上半分に大きな絵
  for (let z = -130.6; z < -108; z += 1.5) glow.box(0.03, 4.4, 0.035, z % 4.5 ? BLUE : CYAN, { p: [-164.97, 6.9, z] });
  pn.add(-164.95, 2.6, -118.4, 5.6, 3.6, S.art, PI / 2);
  pn.add(-164.7, 6.2, -134.75, 6.6, 1.2, S.up, PI / 2);
  pn.add(-164.94, 2.4, -126.5, 2.6, 2.6, S.list, PI / 2);
  pn.add(-146.2, 5.2, -122, 6.6, 1.2, S.exit, -PI / 2);
  // --- 2階：ラウンジと喫茶。折り返す所の壁に、大きな絵 ---
  pn.add(-190.95, FLOOR2 + 2.3, -131.2, 5, 3.6, S.art, PI / 2);
  pn.add(-181.1, 9.1, -125.75, 4.9, 0.9, S.up3, -PI / 2);
  pn.add(-181.1, 9.1, -136.2, 3.3, 0.6, S.down, -PI / 2);
  for (const d of [-1, 1]) {
    line(-181, -132.75 + d, -182.6 - d, -132.75 + d, FLOOR2);
    line(-182.6 - d, -132.75 + d, -182.6 - d, -127.75 - d, FLOOR2);
    line(-182.6 - d, -127.75 - d, -181, -127.75 - d, FLOOR2);
  }
  halo(-186, 8.9, -131, 2.2, ICE);
  halo(-186, 8.5, -131, 1.4, CYAN);
  bag
    .box(6, 1.05, 0.9, 0xf4f6fa, { p: [-186.4, FLOOR2 + 0.52, -139.4] })
    .box(6.2, 0.08, 1.1, 0x1a2130, { p: [-186.4, FLOOR2 + 1.08, -139.4] })
    .box(6.4, 0.9, 0.1, 0x0b1020, { p: [-186.4, FLOOR2 + 3.35, -140.8] })
    .box(0.6, 0.5, 0.5, 0xb0b8c4, { p: [-184.6, FLOOR2 + 1.35, -139.4] })
    .box(0.5, 0.3, 0.4, 0x2f569c, { p: [-188, FLOOR2 + 1.25, -139.4] });
  glow.box(6.02, 0.05, 0.03, CYAN, { p: [-186.4, FLOOR2 + 0.98, -138.93] });
  boxes.push({ minX: -189.5, maxX: -183.3, minZ: -140, maxZ: -138.8 });
  pn.add(-186.4, FLOOR2 + 3.35, -140.72, 3.6, 0.77, S.cafe);
  pn.add(-186.4, FLOOR2 + 2.05, -140.96, 3.4, 1.5, S.menu);
  const bench = (x: number, y: number, z: number, along: 'x' | 'z') => {
    const w = along === 'x' ? 2.2 : 0.7,
      d = along === 'x' ? 0.7 : 2.2;
    bag
      .box(w, 0.16, d, 0x2f569c, { p: [x, y + 0.44, z] })
      .box(w * 0.86, 0.36, d * 0.86, 0x1a2130, { p: [x, y + 0.18, z] });
    glow.box(w * 0.88, 0.03, d * 0.88, BLUE, { p: [x, y + 0.03, z] });
    boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };
  bench(-190.3, FLOOR2, -135.4, 'z');
  for (const x of [-185.6, -181, -176.4]) bench(x, FLOOR3, -109.2, 'x');
  // --- 3階：折り返すと、正面の奥にエレベーターが3基並ぶ ---
  for (const d of [-1.2, 1.2]) line(-171, HALL.lift.z + d, -189.6, HALL.lift.z + d, FLOOR3);
  line(-169.2, -122.5, -169.2, -112.55, FLOOR3);
  line(-166.8, -128, -166.8, -114.95, FLOOR3);
  for (let x = -174; x > -190; x -= 4.6) {
    for (const z of [-118.6, -108.4]) glow.box(0.1, 0.05, 0.7, ICE, { p: [x, LID3 - 0.05, z] });
    glow.box(0.09, 0.05, 9.6, ICE, { p: [x, LID3 - 0.03, -113.6] });
    glow.box(0.05, 4.2, 0.03, BLUE, { p: [x, FLOOR3 + 2.3, -118.97] });
  }
  halo(-168.2, LID3 - 0.7, -123.5, 1.9, CYAN);
  pn.add(-165.36, FLOOR3 + 2.2, -124.4, 5.4, 3.4, S.art, -PI / 2);
  for (const z of [HALL.lift.z - 3.3, HALL.lift.z, HALL.lift.z + 3.3]) {
    pn.add(-191.93, FLOOR3 + 1.35, z, 2.1, 2.7, S.lifts, PI / 2);
    bag.box(0.2, 0.2, 2.5, 0x12161f, { p: [-191.95, FLOOR3 + 2.82, z] });
    for (const s of [-1, 1]) {
      bag.box(0.2, 2.8, 0.2, 0x12161f, { p: [-191.95, FLOOR3 + 1.4, z + s * 1.15] });
      glow.box(0.03, 2.72, 0.04, CYAN, { p: [-191.83, FLOOR3 + 1.38, z + s * 1.05] });
    }
    glow.box(0.03, 0.04, 2.1, CYAN, { p: [-191.83, FLOOR3 + 2.72, z] }).box(0.04, 0.16, 0.5, ICE, {
      p: [-191.85, FLOOR3 + 3.02, z],
    });
  }
  pn.add(-191.9, FLOOR3 + 3.85, HALL.lift.z, 5.6, 1.02, S.lift, PI / 2);
  pn.add(-170.9, FLOOR3 + 3.5, -120.7, 2.9, 0.53, S.down, PI / 2);
  pn.add(-178, FLOOR3 + 2, -118.95, 2.2, 2.2, S.list);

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
    painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.4, { pure: true }),
  );
  lit.renderOrder = 2;
  const neon = new THREE.Mesh(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  neon.renderOrder = 3.4;
  group.add(lit, neon);
  const tex = sign.texture(),
    pics = pn.mesh(tex);
  pics.renderOrder = 1.5;
  const gm = glass.mesh(tex, true);
  // 表裏を分けて2度描くと、そのたびに材質を作り直す扱いになる。1度で描く
  Object.assign(gm.material, { side: THREE.DoubleSide, forceSinglePass: true });
  gm.renderOrder = 4.5;
  group.add(pics, gm);

  return {
    update(t: number, x: number) {
      steps.visible = x < -100;
      if (!steps.visible) return;
      let n = 0;
      for (const l of HALL.lanes) {
        // u は、上る向きに測る
        const up = l.dx > 0 === l.b,
          c = (l.z[0] + l.z[1]) / 2,
          s = ((t * HALL.speed) % STEP) * (up ? 1 : -1);
        for (let i = 0; i < N; i++) {
          const u = (((i * STEP + s) % run) + run) % run,
            y = Math.min((u / run) * FLOOR2, FLOOR2) - 0.32;
          o.position.set(l.b ? RUN.b + u : RUN.a - u, (l.b ? FLOOR2 : 0) + y, c);
          o.rotation.y = PI / 2;
          o.scale.set(2.1, 0.6, STEP);
          o.updateMatrix();
          steps.setMatrixAt(n++, o.matrix);
        }
      }
      steps.instanceMatrix.needsUpdate = true;
    },
  };
}
