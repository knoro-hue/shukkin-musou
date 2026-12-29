import * as THREE from 'three';
import { caster } from '../render/shade';
import { GYM_AT, type StageDef } from '../config/stages';
import { GeoBag } from '../render/geo';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import type { Box } from './collision';
import { disposeGroup, Panels } from './panels';
import type { Scenery } from './scenery';
import { SHAPES } from './furniture';
import { freshRoom, type Room } from '../life/room';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const planks = (tones: string[], seam: string) => (g: CanvasRenderingContext2D, s: number) => {
  for (let i = 0; i < 4; i++) {
    g.fillStyle = tones[i];
    g.fillRect(0, (i * s) / 4, s, s / 4);
    g.fillStyle = seam;
    g.fillRect(0, (i * s) / 4, s, 2);
    g.fillRect((((i * 37) % 100) * s) / 100, (i * s) / 4, 2, s / 4);
  }
};
/** 床の模様。順番は config/room.ts の floor と同じ */
const FLOORS = [
  planks(['#d8bc98', '#d0b28c', '#dec4a2', '#d4b894'], 'rgba(110,80,50,.3)'),
  planks(['#7a5236', '#6e4a30', '#84593c', '#754e34'], 'rgba(30,16,8,.45)'),
  (g: CanvasRenderingContext2D, s: number) => {
    g.fillStyle = '#c4c684';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(110,116,60,.22)';
    for (let i = 0; i < s; i += 5) g.fillRect(0, i, s, 2);
    g.fillStyle = '#3c5a3c';
    g.fillRect(0, 0, s, s * 0.045);
    g.fillRect(0, s * 0.955, s, s * 0.045);
  },
  (g: CanvasRenderingContext2D, s: number) => {
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 4; k++) {
        g.fillStyle = (i + k) % 2 ? '#30343c' : '#f0eee8';
        g.fillRect((i * s) / 4, (k * s) / 4, s / 4, s / 4);
      }
  },
];
/** 壁紙の柄 */
function paper(b: GeoBag, kind: number, H: number, back: number, len: number, wh: number) {
  if (kind === 1)
    // 白い縦じま
    for (let x = -H + 0.3; x < H; x += 0.6) b.box(0.2, wh, 0.012, 0xd8eef8, { p: [x, wh / 2, back + 0.006] });
  if (kind === 2) {
    for (let x = -H + 0.45; x < H; x += 0.45) b.box(0.02, wh, 0.012, 0x8a6038, { p: [x, wh / 2, back + 0.006] });
    for (const s of [1, -1])
      for (let z = back + 0.45; z < back + len; z += 0.45)
        b.box(0.012, wh, 0.02, 0x8a6038, { p: [s * (H - 0.006), wh / 2, z] });
  }
  if (kind === 3) {
    const star = (x: number, y: number, z: number, side: boolean, r: number) =>
      b.add(new THREE.OctahedronGeometry(r), 0xffe8a0, { p: [x, y, z], s: side ? [0.2, 1, 1] : [1, 1, 0.2] });
    for (let i = 0; i < 46; i++) {
      const u = ((i * 61) % 97) / 97,
        y = 0.7 + (((i * 37) % 89) / 89) * 1.9,
        r = 0.014 + (i % 4) * 0.007;
      if (i % 3) star(-H + u * H * 2, y, back + 0.01, false, r);
      else star((i % 2 ? 1 : -1) * (H - 0.01), y, back + u * 4, true, r);
    }
  }
}
const DECOR: Draw[] = [
  (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e05a3c';
    g.fillRect(0, 0, w, 46);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, '休', w / 2, 25, 60, 34);
    for (let i = 0; i < 28; i++) {
      g.fillStyle = i % 7 > 4 ? '#e05a3c' : '#8a7a68';
      g.fillRect(10 + (i % 7) * 19, 62 + Math.floor(i / 7) * 32, 13, 18);
    }
  },
  (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    ['#ffd8a0', '#8ad0f0', '#2a80c0'].forEach((c, i) => q.addColorStop(i / 2, c));
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6d8';
    g.beginPath();
    g.arc(w * 0.7, h * 0.32, 18, 0, 7);
    g.fill();
    g.strokeStyle = '#ffffffb0';
    g.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      for (let x = 0; x <= w; x += 6) g.lineTo(x, h * (0.58 + k * 0.11) + Math.sin(x * 0.07 + k * 2) * 4);
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(w * 0.3, h * 0.62);
    g.lineTo(w * 0.3, h * 0.24);
    g.lineTo(w * 0.45, h * 0.62);
    g.fill();
  },
  (g, w, h) => {
    g.fillStyle = '#5a2a3c';
    g.fillRect(0, 0, w, h);
    const c = w / 2,
      dot = (x: number, y: number, rx: number, ry: number, f: string) => {
        g.fillStyle = f;
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, 7);
        g.fill();
      };
    dot(c, h, 62, 74, '#fffaf0');
    g.fillStyle = '#b08a58';
    for (const s of [1, -1]) {
      g.beginPath();
      g.moveTo(c + s * 52, 92);
      g.lineTo(c + s * 46, 34);
      g.lineTo(c + s * 12, 66);
      g.fill();
    }
    dot(c, 104, 56, 47, '#b08a58');
    dot(c + 12, 122, 36, 30, '#fffaf0');
    for (const s of [1, -1]) {
      dot(c + s * 23, 101, 9, 11, '#a8b84c');
      dot(c + s * 23, 101, 3, 9, '#14141c');
    }
    dot(c, 118, 6, 4, '#f08aa0');
    g.fillStyle = '#f0c840';
    g.fillRect(c - 34, 150, 68, 7);
  },
  (g, w, h) => {
    g.fillStyle = '#14141c';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff4080';
    g.shadowBlur = 22;
    g.fillStyle = '#ffd0e4';
    for (let i = 0; i < 3; i++) fitText(g, '定 時', w / 2, h / 2 + 3, w - 40, 78);
    g.shadowBlur = 0;
  },
];

/** バーベルを置く台の高さと、立ち位置から棒までの距離 */
export const RACK = { y: 1.28, z: 0.42 };
/** 筋トレの一角：床の敷物、棒を置く台、ランニングマシン */
function gym(b: GeoBag) {
  const P = GYM_AT.power,
    T = GYM_AT.tough,
    // 器具の向きに合わせて置く
    put = (o: typeof P, x: number, y: number, z: number): [number, number, number] => [
      o.x + x * Math.cos(o.dir) + z * Math.sin(o.dir),
      y,
      o.z - x * Math.sin(o.dir) + z * Math.cos(o.dir),
    ],
    part = (o: typeof P, w: number, h: number, d: number, c: number, x: number, y: number, z: number, tilt = 0) =>
      b.box(w, h, d, c, { p: put(o, x, y, z), r: [tilt, o.dir, 0] });
  part(P, 1.7, 0.03, 1.5, 0x3a3f48, 0, 0.015, 0.1);
  for (const s of [1, -1]) {
    part(P, 0.07, RACK.y, 0.07, 0xc83c34, s * 0.5, RACK.y / 2, RACK.z + 0.06);
    part(P, 0.09, 0.05, 0.7, 0x23262c, s * 0.5, 0.05, RACK.z);
    part(P, 0.07, 0.05, 0.14, 0x23262c, s * 0.5, RACK.y - 0.05, RACK.z);
  }
  part(P, 1, 0.05, 0.05, 0xc83c34, 0, 0.35, RACK.z + 0.1);
  // ランニングマシン。前（向いている方）に操作盤が立つ
  part(T, 0.78, 0.1, 1.7, 0x3a3f48, 0, 0.05, 0);
  part(T, 0.56, 0.02, 1.5, 0x16181c, 0, 0.11, 0);
  for (const s of [1, -1]) {
    part(T, 0.06, 1.1, 0.06, 0x8a9098, s * 0.36, 0.6, 0.76);
    part(T, 0.05, 0.05, 0.55, 0x23262c, s * 0.36, 0.95, 0.52);
  }
  part(T, 0.8, 0.3, 0.07, 0x23262c, 0, 1.2, 0.78, -0.4);
  part(T, 0.4, 0.16, 0.02, 0x50d0a0, 0, 1.22, 0.74, -0.4);
}
/** 棒と重り。使う間は、手の動きに合わせて動かす */
function barbell() {
  const b = new GeoBag(true),
    disc = (x: number, r: number, w: number, c: number) =>
      b.add(new THREE.CylinderGeometry(r, r, w, 24), c, { p: [x, 0, 0], r: [0, 0, Math.PI / 2] });
  disc(0, 0.016, 1.7, 0xc8ccd4);
  for (const s of [1, -1]) {
    disc(s * 0.66, 0.2, 0.05, 0xc83c34);
    disc(s * 0.72, 0.16, 0.05, 0x2a5a9a);
    disc(s * 0.77, 0.04, 0.05, 0x8a9098);
  }
  const g = b.build(),
    group = new THREE.Group();
  group.add(
    new THREE.Mesh(g, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)),
    caster(new THREE.Mesh(g)),
  );
  const { x, z, dir } = GYM_AT.power;
  group.position.set(x + Math.sin(dir) * RACK.z, RACK.y, z + Math.cos(dir) * RACK.z);
  group.rotation.y = dir;
  return group;
}

/** 自宅の一間。手前(+z)の壁を抜いて、カメラが中を見られるようにする */
export function home(def: StageDef, night: boolean, room: Room = freshRoom()): Scenery {
  const group = new THREE.Group(),
    b = new GeoBag(true),
    atlas = new Atlas(1024, 512),
    panels = new Panels(),
    H = def.half,
    back = def.zMin,
    len = def.zMax - back + 4,
    mid = back + len / 2,
    wh = 2.7;
  const wood = repeatTexture((g, s) => FLOORS[room.floor](g, s), H, len / 2);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len).rotateX(-Math.PI / 2),
    painted(new THREE.MeshLambertMaterial({ map: wood }), 0.7),
  );
  floor.position.set(0, 0, mid);
  group.add(floor);
  const wall = [0xf4ecdc, 0xb8dcf0, 0xc89a68, 0x28305c][room.wall],
    trim = 0x9a6a40;
  b.box(H * 2 + 0.4, wh, 0.2, wall, { p: [0, wh / 2, back - 0.1] }).box(H * 2, 0.12, 0.06, trim, {
    p: [0, 0.06, back + 0.03],
  });
  for (const s of [1, -1])
    b.box(0.2, wh, len, wall, { p: [s * (H + 0.1), wh / 2, mid] }).box(0.06, 0.12, len, trim, {
      p: [s * (H - 0.03), 0.06, mid],
    });
  b.box(H * 2, 0.06, len, 0xfaf2e0, { p: [0, wh + 0.03, mid] }).box(0.9, 0.08, 0.9, 0xffffff, {
    p: [0, wh - 0.05, -1],
  });
  paper(b, room.wall, H, back, len, wh);
  // 選んだ家具
  const place = { half: H, back };
  for (const s of ['rug', 'sofa', 'bed', 'media', 'corner'] as const) SHAPES[s][room[s]](b, place);
  gym(b);
  const bar = barbell();
  group.add(bar);
  // 低い机
  b.box(0.6, 0.05, 1.1, 0x9a6a40, { p: [-0.95, 0.36, -1.2] });
  for (const x of [-1.2, -0.7]) for (const z of [-1.7, -0.7]) b.box(0.06, 0.35, 0.06, 0x7a5030, { p: [x, 0.17, z] });
  b.box(0.1, 0.12, 0.1, 0xffffff, { p: [-0.9, 0.44, -0.9] })
    .box(0.3, 0.03, 0.22, 0xe85a50, { p: [-1, 0.4, -1.45], r: [0, 0.4, 0] })
    .box(0.2, 0.03, 0.12, 0x30343c, { p: [-0.85, 0.4, -1.2], r: [0, 0.2, 0] });
  // 本棚
  {
    const x = -H + 0.62,
      z = back + 0.2;
    b.box(1.1, 1.7, 0.34, 0x8a5a34, { p: [x, 0.85, z] });
    for (let r = 0; r < 4; r++) {
      b.box(0.98, 0.32, 0.05, 0x4a3020, { p: [x, 0.26 + r * 0.41, z + 0.16] });
      for (let i = 0; i < 7; i++)
        if ((i * 3 + r * 5) % 8)
          b.box(
            0.1,
            0.2 + ((i + r) % 3) * 0.035,
            0.08,
            [0xd04040, 0x3a6ad0, 0xe8d8a8, 0x40a060, 0xe89a40][(i + r) % 5],
            { p: [x - 0.4 + i * 0.13, 0.22 + r * 0.41, z + 0.17] },
          );
    }
  }
  // 窓とカーテン
  const sky = atlas.add(420, 300, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    (night ? ['#1c2450', '#48407c'] : ['#7cc4f0', '#e2f4fc']).forEach((c, i) => gr.addColorStop(i, c));
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    if (night) for (let i = 0; i < 26; i++) g.fillRect((i * 97) % w, (i * 53) % (h * 0.5), 2, 2);
    else
      for (const [x, y, r] of [
        [80, 70, 26],
        [112, 62, 32],
        [150, 74, 24],
        [300, 110, 22],
        [330, 102, 28],
      ]) {
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
    for (let i = 0; i < 9; i++) {
      const bh = 70 + ((i * 47) % 90),
        x = i * 48;
      g.fillStyle = night ? '#141a38' : ['#a8b8c8', '#c0ccd4', '#98aabc'][i % 3];
      g.fillRect(x, h - bh, 44, bh);
      g.fillStyle = night ? '#ffd880' : '#e8f2f8';
      for (let k = 0; k < 8; k++)
        if ((i * 5 + k * 3) % 4 || !night) g.fillRect(x + 6 + (k % 3) * 12, h - bh + 8 + Math.floor(k / 3) * 18, 7, 9);
    }
  });
  const wx = 0.15,
    wy = 1.5;
  panels.add(wx, wy, back + 0.02, 1.7, 1.15, sky);
  b.box(1.86, 0.07, 0.1, 0xffffff, { p: [wx, wy + 0.6, back + 0.04] })
    .box(1.86, 0.07, 0.14, 0xffffff, { p: [wx, wy - 0.6, back + 0.05] })
    .box(0.06, 1.2, 0.08, 0xffffff, { p: [wx, wy, back + 0.04] });
  for (const s of [1, -1])
    for (let i = 0; i < 4; i++)
      b.box(0.09, 1.5, 0.07, i % 2 ? 0xe8b850 : 0xf4cc6c, { p: [wx + s * (0.84 + i * 0.08), wy - 0.05, back + 0.09] });
  // ゲーム画面と暦
  const tv = atlas.add(300, 180, (g, w, h) => {
    g.fillStyle = '#3a78c8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#58b050';
    g.fillRect(0, h - 44, w, 44);
    g.fillStyle = '#c87838';
    for (const [x, y] of [
      [90, 84],
      [116, 84],
      [142, 84],
      [210, 56],
    ])
      g.fillRect(x, y, 24, 20);
    g.fillStyle = '#ffe060';
    for (const x of [96, 122, 148]) {
      g.beginPath();
      g.arc(x + 6, 66, 8, 0, 7);
      g.fill();
    }
    g.fillStyle = '#e84848';
    g.fillRect(48, h - 74, 20, 30);
    g.fillStyle = '#fff';
    g.font = '900 24px sans-serif';
    g.fillText('STAGE 3', 12, 28);
  });
  const [px, py, pz, pw, ph] = [
    [0.29, 0.88, -1.5, 1.25, 0.7],
    [0.29, 1.12, -1.5, 0.84, 0.46],
    [0.165, 1.22, -1.4, 2.06, 1.16],
    [0, 0, 0, 0, 0],
  ][room.media];
  if (pw) panels.add(-H + px, py, pz, pw, ph, tv, Math.PI / 2);
  if (room.corner === 3) panels.add(-1.42, 1.32, back + 0.56, 0.56, 0.42, tv);
  const [aw, ah, dw, dh] = [
    [150, 200, 0.42, 0.56],
    [240, 170, 0.78, 0.55],
    [180, 220, 0.56, 0.68],
    [260, 120, 0.86, 0.4],
  ][room.decor];
  panels.add(1.68, 1.78, back + 0.045, dw, dh, atlas.add(aw, ah, DECOR[room.decor]));
  if (room.decor)
    b.box(dw + 0.08, dh + 0.08, 0.04, [0, 0x8a5a34, 0xd8a83a, 0x20242c][room.decor], { p: [1.68, 1.78, back + 0.02] });
  const things = b.build();
  group.add(
    new THREE.Mesh(things, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)),
    caster(new THREE.Mesh(things)),
    panels.mesh(atlas.texture()),
  );
  const box = (x0: number, x1: number, z0: number, z1: number): Box => ({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }),
    P = GYM_AT.power,
    T = GYM_AT.tough;
  return {
    group,
    bar,
    boxes: [
      box(0.15, 0.97, -2.3, -0.1), // ソファ
      box(-1.25, -0.65, -1.75, -0.65), // 低い机
      box(-H, room.media === 1 ? -2.35 : -H + 0.55, -2.8, -0.35), // テレビ
      box(H - 1.25, H, back, back + 2.2), // ベッド
      box(-H, -H + 1.2, back, back + 0.4), // 本棚
      box(-1.85, -1, back, back + 0.75), // 窓ぎわ
      box(P.x - 0.6, P.x + 0.6, P.z - 0.35, P.z + 0.75),
      box(T.x - 0.48, T.x + 0.48, T.z - 0.85, T.z + 0.9),
    ],
    update() {},
    dispose() {
      disposeGroup(group);
    },
  };
}
