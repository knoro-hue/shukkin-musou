import * as THREE from 'three';
import { caster } from '../render/shade';
import { GYM_AT, type StageDef } from '../config/stages';
import { GeoBag } from '../render/geo';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import { disposeGroup, Panels } from './panels';
import type { Scenery } from './scenery';
import { BED, BED_X, quilt, SHAPES } from './furniture';
import { catThings, BATH, book, kitchen, MONO, Shadow, shower, Steam, study } from './suite';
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
  planks(['#c9c0b3', '#c2b8aa', '#cfc7bb', '#c5bcae'], 'rgba(90,82,72,.28)'),
  planks(['#3a3a3c', '#343436', '#404042', '#37373a'], 'rgba(0,0,0,.45)'),
  (g: CanvasRenderingContext2D, s: number) => {
    g.fillStyle = '#efedea';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#d4d1cc';
    g.fillRect(0, 0, s, 2);
    g.fillRect(0, 0, 2, s);
  },
  (g: CanvasRenderingContext2D, s: number) => {
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 4; k++) {
        g.fillStyle = (i + k) % 2 ? '#2c2d30' : '#f2f0ec';
        g.fillRect((i * s) / 4, (k * s) / 4, s / 4, s / 4);
      }
  },
];
/** 居間の左の間仕切り、寝室とのガラス戸の位置 */
const LIVING = -2.95,
  DOOR = 2.35;

const DECOR: Draw[] = [
  (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d1e20';
    g.fillRect(0, 0, w, 46);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, '休', w / 2, 25, 60, 34);
    for (let i = 0; i < 28; i++) {
      g.fillStyle = i % 7 > 4 ? '#1d1e20' : '#8b8c8e';
      g.fillRect(10 + (i % 7) * 19, 62 + Math.floor(i / 7) * 32, 13, 18);
    }
  },
  (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    ['#f4f3f0', '#b9bbbd', '#4a4c50'].forEach((c, i) => q.addColorStop(i / 2, c));
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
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
    g.fillStyle = '#2c2d30';
    g.fillRect(0, 0, w, h);
    const c = w / 2,
      dot = (x: number, y: number, rx: number, ry: number, f: string) => {
        g.fillStyle = f;
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, 7);
        g.fill();
      };
    dot(c, h, 62, 74, '#f4f3f0');
    g.fillStyle = '#8b8c8e';
    for (const s of [1, -1]) {
      g.beginPath();
      g.moveTo(c + s * 52, 92);
      g.lineTo(c + s * 46, 34);
      g.lineTo(c + s * 12, 66);
      g.fill();
    }
    dot(c, 104, 56, 47, '#8b8c8e');
    dot(c + 12, 122, 36, 30, '#f4f3f0');
    for (const s of [1, -1]) {
      dot(c + s * 23, 101, 9, 11, '#e9e5dc');
      dot(c + s * 23, 101, 3, 9, '#14141c');
    }
    dot(c, 118, 6, 4, '#4a4c50');
    g.fillStyle = '#e9e5dc';
    g.fillRect(c - 34, 150, 68, 7);
  },
  (g, w, h) => {
    g.fillStyle = '#14141c';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ffffff';
    g.shadowBlur = 22;
    g.fillStyle = '#ffffff';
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
  part(P, 1.7, 0.03, 1.5, 0x6f7073, 0, 0.015, 0.1);
  for (const s of [1, -1]) {
    part(P, 0.07, RACK.y, 0.07, 0x2b2c2f, s * 0.5, RACK.y / 2, RACK.z + 0.06);
    part(P, 0.09, 0.05, 0.7, 0x23262c, s * 0.5, 0.05, RACK.z);
    part(P, 0.07, 0.05, 0.14, 0x23262c, s * 0.5, RACK.y - 0.05, RACK.z);
  }
  part(P, 1, 0.05, 0.05, 0x2b2c2f, 0, 0.35, RACK.z + 0.1);
  // ランニングマシン。前（向いている方）に操作盤が立つ
  part(T, 0.78, 0.1, 1.7, 0xe9e5dc, 0, 0.05, 0);
  part(T, 0.56, 0.02, 1.5, 0x16181c, 0, 0.11, 0);
  for (const s of [1, -1]) {
    part(T, 0.06, 1.1, 0.06, 0x8a9098, s * 0.36, 0.6, 0.76);
    part(T, 0.05, 0.05, 0.55, 0x23262c, s * 0.36, 0.95, 0.52);
  }
  part(T, 0.8, 0.3, 0.07, 0x23262c, 0, 1.2, 0.78, -0.4);
  part(T, 0.4, 0.16, 0.02, 0xdfe4e6, 0, 1.22, 0.74, -0.4);
}
/** 棒と重り。使う間は、手の動きに合わせて動かす */
function barbell() {
  const b = new GeoBag(true),
    disc = (x: number, r: number, w: number, c: number) =>
      b.add(new THREE.CylinderGeometry(r, r, w, 24), c, { p: [x, 0, 0], r: [0, 0, Math.PI / 2] });
  disc(0, 0.016, 1.7, 0xc8ccd4);
  for (const s of [1, -1]) {
    disc(s * 0.66, 0.2, 0.05, 0x2b2c2f);
    disc(s * 0.72, 0.16, 0.05, 0x8b8c8e);
    disc(s * 0.77, 0.04, 0.05, 0x8a9098);
  }
  const g = b.build(),
    group = new THREE.Group();
  group.add(
    new THREE.Mesh(g, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.2, { pure: true })),
    caster(new THREE.Mesh(g)),
  );
  const { x, z, dir } = GYM_AT.power;
  group.position.set(x + Math.sin(dir) * RACK.z, RACK.y, z + Math.cos(dir) * RACK.z);
  group.rotation.y = dir;
  return group;
}

/** 自宅の1LDK。左から、キッチン・居間・寝室・シャワー室。手前(+z)の壁を抜いて、カメラが中を見られるようにする */
export function home(def: StageDef, night: boolean, room: Room = freshRoom()): Scenery {
  const group = new THREE.Group(),
    b = new GeoBag(true),
    // 壁と天井は、ざらつきを付けない
    w = new GeoBag(false, false),
    atlas = new Atlas(1024, 512),
    panels = new Panels(),
    H = def.half,
    back = def.zMin,
    len = def.zMax - back + 4,
    mid = back + len / 2,
    wh = 2.7;
  const wood = repeatTexture(
    (g, s) => FLOORS[room.floor](g, s),
    ...(room.floor < 2 ? ([H * 0.5, len * 1.25] as const) : ([H * 1.6, len * 0.8] as const)),
    256,
  );
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len).rotateX(-Math.PI / 2),
    painted(new THREE.MeshLambertMaterial({ map: wood }), 0.3, { pure: true }),
  );
  floor.position.set(0, 0, mid);
  group.add(floor);
  const wall = [0xfbfaf8, 0xf1ede4, 0xf8f7f4, 0xd3cbbf][room.wall],
    trim = 0xffffff;
  /** 奥へ延びる壁。x は面の真ん中 */
  const side = (x: number, z0: number, z1: number, t = 0.12, h = wh) =>
    w.box(t, h, z1 - z0, wall, { p: [x, h / 2, (z0 + z1) / 2] }).box(t + 0.024, 0.07, z1 - z0, trim, {
      p: [x, 0.035, (z0 + z1) / 2],
    });
  w.box(H * 2 + 0.4, wh, 0.2, wall, { p: [0, wh / 2, back - 0.1] }).box(H * 2, 0.07, 0.03, trim, {
    p: [0, 0.035, back + 0.015],
  });
  for (const s of [1, -1]) side(s * (H + 0.1), back, back + len, 0.2);
  // 天井は、下から照らされた白
  const roof = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: night ? 0xdcdbd8 : 0xeaeae8 }),
  );
  roof.position.set(0, wh, mid);
  group.add(roof);
  // テレビを掛ける間仕切り。キッチンとは手前でつながる
  side(LIVING - 0.06, back + 0.9, -0.1);
  // 縦板の壁
  if (room.wall === 2)
    for (let x = -H + 0.12; x < H; x += 0.12) w.box(0.012, wh, 0.014, 0xdddad4, { p: [x, wh / 2, back + 0.007] });
  // 天井の細い照明。黒いレールと、丸い明かり
  for (const [x, z, l] of [
    [-0.6, -1.2, 2.4],
    [4, -1.6, 1.4],
  ]) {
    w.box(l, 0.03, 0.05, MONO.black, { p: [x, wh - 0.015, z] });
    for (const s of [-1, 0, 1]) {
      b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.15, 16), MONO.black, { p: [x + s * l * 0.36, wh - 0.11, z] });
      b.add(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 16), 0xfff6e6, { p: [x + s * l * 0.36, wh - 0.19, z] });
    }
  }
  // 選んだ家具
  const place = { half: -LIVING, back };
  for (const s of ['rug', 'sofa', 'bed', 'media', 'corner'] as const) SHAPES[s][room[s]](b, place);
  gym(b);
  const bar = barbell();
  group.add(bar);
  // 居間の低い机：黒い脚と、白い天板
  b.box(0.62, 0.035, 1.1, MONO.white, { p: [-0.95, 0.35, -1.2] });
  for (const x of [-1.2, -0.7])
    for (const z of [-1.68, -0.72]) b.box(0.025, 0.34, 0.025, MONO.black, { p: [x, 0.17, z] });
  b.box(0.52, 0.02, 0.98, MONO.black, { p: [-0.95, 0.09, -1.2] })
    .box(0.09, 0.1, 0.09, MONO.dark, { p: [-0.9, 0.42, -0.9] })
    .box(0.3, 0.03, 0.22, MONO.black, { p: [-1, 0.385, -1.45], r: [0, 0.4, 0] })
    .box(0.26, 0.025, 0.19, MONO.beige, { p: [-1, 0.412, -1.45], r: [0, 0.25, 0] });
  // ソファの奥の、床に置く明かり
  b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 24), MONO.black, { p: [1.55, 0.01, -2.6] })
    .add(new THREE.CylinderGeometry(0.01, 0.01, 1.45, 8), MONO.black, { p: [1.55, 0.74, -2.6] })
    .add(new THREE.CylinderGeometry(0.13, 0.19, 0.26, 26), 0xfbf6ea, { p: [1.55, 1.52, -2.6] });
  // 寝室とのガラス戸：黒い枠
  const z0 = back,
    z1 = -1.35,
    glassed: THREE.Mesh[] = [];
  for (let i = 0; i <= 4; i++) b.box(0.05, 2.3, 0.05, MONO.black, { p: [DOOR, 1.15, z0 + ((z1 - z0) * i) / 4] });
  for (const y of [0.03, 1.15, 2.3]) b.box(0.05, 0.04, z1 - z0, MONO.black, { p: [DOOR, y, (z0 + z1) / 2] });
  w.box(0.12, wh - 2.32, z1 - z0, wall, { p: [DOOR, (wh + 2.32) / 2, (z0 + z1) / 2] });
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(z1 - z0, 2.26).rotateY(Math.PI / 2),
    new THREE.MeshLambertMaterial({
      color: 0xe8eef0,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  pane.position.set(DOOR, 1.16, (z0 + z1) / 2);
  pane.renderOrder = 2;
  glassed.push(pane);
  // 寝室：小さな机と明かり、背の高い本棚
  b.box(0.42, 0.42, 0.38, MONO.white, { p: [BED_X - 0.92, 0.24, back + 0.3] }).box(0.36, 0.008, 0.01, MONO.greige, {
    p: [BED_X - 0.92, 0.25, back + 0.492],
  });
  b.add(new THREE.SphereGeometry(0.1, 20, 14), 0xfff4e0, { p: [BED_X - 0.92, 0.56, back + 0.3] }).box(
    0.12,
    0.02,
    0.12,
    MONO.black,
    { p: [BED_X - 0.92, 0.46, back + 0.3] },
  );
  {
    const x = 5.15,
      z = back + 0.18;
    for (let i = 0; i < 6; i++) b.box(0.86, 0.025, 0.3, MONO.white, { p: [x, 0.05 + i * 0.4, z] });
    for (const s of [1, -1]) b.box(0.025, 2.05, 0.3, MONO.white, { p: [x + s * 0.43, 1.03, z] });
    for (let r = 0; r < 5; r++)
      for (let i = 0; i < 8; i++)
        if ((i * 3 + r * 5) % 7 > 1)
          w.box(
            0.07,
            0.22 + ((i + r) % 3) * 0.035,
            0.2,
            [MONO.black, MONO.gray, MONO.off, MONO.beige, MONO.dark][(i * 2 + r) % 5],
            { p: [x - 0.35 + i * 0.09, 0.19 + r * 0.4, z + 0.02] },
          );
  }
  // 寝室とシャワー室の境、キッチン
  const wet = shower(b, H, back, wh);
  glassed.push(wet);
  const shadow = new Shadow(wet.position.x, wet.position.z - 0.12);
  glassed.push(shadow.mesh);
  side(H - BATH.w - 0.02, back, back + BATH.d + 0.02, 0.06);
  kitchen(b, -H, back);
  study(b);
  for (const g of glassed) group.add(g);
  // 掛け布団は、ふだんの形と、人が入った形を入れ替える
  const cover = [false, true].map((over) => {
    const q = new GeoBag(true);
    quilt(q, place, room.bed, over);
    const g = q.build(),
      m = new THREE.Group();
    m.add(
      new THREE.Mesh(g, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.2, { pure: true })),
      caster(new THREE.Mesh(g)),
    );
    m.visible = !over;
    group.add(m);
    return m;
  });
  const novel = new THREE.Mesh(
    book(),
    painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.2, { pure: true }),
  );
  novel.visible = false;
  group.add(novel);
  const cares = catThings();
  group.add(cares.bowl, cares.rod, cares.tip, cares.brush);
  const steam = new Steam();
  group.add(steam.mesh);
  // 床までの窓。黒い細枠に、白い薄手のカーテン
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
  const wx = 0.2,
    wy = 1.18,
    ww = 2.7,
    hh = 2.16;
  panels.add(wx, wy, back + 0.02, ww, hh, sky);
  for (const y of [wy + hh / 2, wy - hh / 2]) b.box(ww + 0.08, 0.05, 0.08, MONO.black, { p: [wx, y, back + 0.04] });
  for (const k of [-1, 0, 1]) b.box(0.045, hh, 0.07, MONO.black, { p: [wx + (k * ww) / 2, wy, back + 0.04] });
  b.box(ww + 0.9, 0.03, 0.05, MONO.black, { p: [wx, 2.42, back + 0.14] });
  for (const s of [1, -1])
    for (let i = 0; i < 6; i++)
      b.add(new THREE.CylinderGeometry(0.05, 0.055, 2.34, 10), i % 2 ? 0xfbfaf7 : 0xeeebe4, {
        p: [wx + s * (ww / 2 - 0.18 + i * 0.075), 1.23, back + 0.14 + (i % 2) * 0.02],
      });
  // ゲーム画面と暦
  const tv = atlas.add(300, 180, (g, w, h) => {
    g.fillStyle = '#3c3e42';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#6f7073';
    g.fillRect(0, h - 44, w, 44);
    g.fillStyle = '#b5aea3';
    for (const [x, y] of [
      [90, 84],
      [116, 84],
      [142, 84],
      [210, 56],
    ])
      g.fillRect(x, y, 24, 20);
    g.fillStyle = '#f7f6f3';
    for (const x of [96, 122, 148]) {
      g.beginPath();
      g.arc(x + 6, 66, 8, 0, 7);
      g.fill();
    }
    g.fillStyle = '#e9e5dc';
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
  if (pw) panels.add(LIVING + px, py, pz, pw, ph, tv, Math.PI / 2);
  if (room.corner === 3) panels.add(-1.42, 1.32, back + 0.56, 0.56, 0.42, tv);
  const [aw, ah, dw, dh] = [
    [150, 200, 0.42, 0.56],
    [240, 170, 0.78, 0.55],
    [180, 220, 0.56, 0.68],
    [260, 120, 0.86, 0.4],
  ][room.decor];
  const ax = 3.85,
    ay = 1.72;
  panels.add(ax, ay, back + 0.045, dw, dh, atlas.add(aw, ah, DECOR[room.decor]));
  if (room.decor) b.box(dw + 0.08, dh + 0.08, 0.04, MONO.black, { p: [ax, ay, back + 0.02] });
  const things = b.build(),
    shell = w.build();
  group.add(
    new THREE.Mesh(things, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.2, { pure: true })),
    caster(new THREE.Mesh(things)),
    new THREE.Mesh(
      shell,
      painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 1, { flat: true, pure: true }),
    ),
    panels.mesh(atlas.texture()),
  );
  return {
    group,
    bar,
    steam,
    shadow,
    book: novel,
    cares,
    tuck(on, thick = 1) {
      cover[1].scale.y = thick;
      cover[1].position.y = BED.top * (1 - thick);
      cover[0].visible = !on;
      cover[1].visible = on;
    },
    boxes: [],
    update(_t, dt) {
      steam.update(dt);
      shadow.update(dt);
    },
    dispose() {
      shadow.dispose();
      disposeGroup(group);
    },
  };
}
