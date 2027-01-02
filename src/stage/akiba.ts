import * as THREE from 'three';
import { CLEAR_R } from '../config/arenas';
import type { StageDef } from '../config/stages';
import { floorAt, HALL, inHall } from '../config/hall';
import { RAIL, railBoxes, RAILS, TERMINAL } from '../config/street';
import { nightSky } from './night';
import { WORLD } from '../config/world';
import { walkerGeometry } from '../render/figure';
import { GeoBag } from '../render/geo';
import { splitByArea, walkerCaster, walkerMaterial } from '../render/materials';
import { painted } from '../render/paint';
import { photoTexture, skyTexture } from '../render/photo';
import { Atlas, fitText, makeCanvas } from '../render/textures';
import { busGeometry, carGeometry } from './car';
import { Traffic } from './traffic';
import { cityMeshes, FRONTS, Ground, type Front } from './city';
import type { Box } from './collision';
import { billboard, seeded, shopfront, shutter, vsign } from './facade';
import { MALL, MALL_ROOM } from '../config/mall';
import { arcade } from './arcade';
import { buildHall } from './hall';
import { creamWall, granite, Leaves, Paving } from './landmarks';
import { disposeGroup, Panels } from './panels';
import type { Scenery, View } from './scenery';
import { storefronts } from './storefronts';

/**
 * 秋葉原駅の電気街口から、中央通りの向こうのビルまで。1単位 = 1m。
 * 建物と道路の形は国土交通省 PLATEAU の実測データ（city.ts）。店名・広告・駅の細部は架空のもの。
 * +z が南（駅）、-z が北、-x が西（中央通り）
 */
const ROAD = { x0: -129, x1: -107, z0: -98, z1: -85 };
const SHOPS: [string, string, string][] = [
  ['基板とネジの丸源堂', '#d42030', '#fff'],
  ['無線パーツ 波多野', '#f4f1e6', '#1a3f8a'],
  ['中古PC 三度目の正直', '#ffd21e', '#b01018'],
  ['電池専門 満タン屋', '#1c7a46', '#fff'],
  ['ケーブル百貨 つなぐ', '#17428f', '#ffe04a'],
  ['立ち食いそば 早番', '#f6efdc', '#7a1c10'],
  ['模型とプラモ 部品取り', '#e8702a', '#fff'],
  ['メイド喫茶 ひとやすみ', '#f39abf', '#fff'],
  ['カレー 二進法', '#8a4a12', '#ffe8a0'],
  ['ジャンク 掘出横丁', '#2a2a30', '#ffb020'],
];
const VS: [string, string, string][] = [
  ['無線パーツ', '#d02030', '#fff'],
  ['中古パソコン', '#ffd21e', '#b01018'],
  ['真空管', '#17428f', '#fff'],
  ['基板買取', '#f4f1e6', '#c01420'],
  ['メイド喫茶', '#f082b0', '#fff'],
  ['電子工作', '#1c7a46', '#fff'],
  ['カレー二進法', '#8a4a12', '#ffe8a0'],
  ['模型の館', '#e8702a', '#fff'],
  ['修理相談', '#f4f1e6', '#17428f'],
  ['占いサーバー', '#43208c', '#ffc8ff'],
];
const ADS: [string, string, [string, string, string, string]][] = [
  ['残業魔法少女', 'テイジ☆デ・カエル', ['#ff9cc8', '#7a5cff', '#ff5c9c', '#5a3cd0']],
  ['電脳配線騎士', '劇場版 断線', ['#5ad0ff', '#1c48c8', '#dfe8f8', '#26357c']],
  ['はんだ娘。', '新曲「予備はんだ」', ['#ffe45a', '#ff7a2a', '#7a3a1c', '#d42a36']],
  ['始発アイドル', '全国ツアー 各駅停車', ['#9affd0', '#1c9a8a', '#2c3458', '#f0f4f8']],
];

/** 外壁の立体：軒の段、柱形、屋上の手すり、室外機と配管、雨どい */
function trims(bag: GeoBag, f: Front, at: (u: number, y: number, o: number) => [number, number, number], seed: number) {
  const r: [number, number, number] = [0, f.ry, 0],
    R = seeded(seed * 7 + 3),
    top = Math.min(f.h, 40),
    stone = [0xe6dccb, 0xc9ccd6, 0xded0b8, 0xb9c0cc][seed % 4],
    dark = [0x9a8f86, 0x868c9c, 0x9c8a74, 0x7a8494][seed % 4],
    near = top > 9;
  if (!near) return;
  // 階の境の帯は1階おき。屋上は二段の軒にする
  for (let y = 8; y < top - 2; y += 8) bag.box(f.w + 0.1, 0.2, 0.36, stone, { p: at(0, y, 0.14), r });
  bag
    .box(f.w + 0.3, 0.34, 0.6, stone, { p: at(0, f.h - 0.1, 0.18), r })
    .box(f.w + 0.16, 0.22, 0.4, dark, { p: at(0, f.h - 0.42, 0.12), r });
  for (const s of [1, -1])
    bag.box(0.42, f.h - 4.6, 0.3, stone, { p: at(s * (f.w / 2 - 0.2), (f.h + 4.6) / 2, 0.1), r });
  // 雨どい
  bag.box(0.12, f.h - 4.8, 0.12, dark, { p: at(f.w / 2 - 0.62, (f.h + 4.6) / 2, 0.14), r });
  // 室外機は窓の下に。架台・本体・ファンの輪・羽根
  const n = Math.min(3, Math.floor(f.w / 5));
  for (let i = 0; i < n; i++) {
    const u = (R() - 0.5) * (f.w - 3),
      y = 5.5 + Math.floor(R() * Math.max(1, Math.min(3, (top - 7) / 4))) * 4;
    if (y > top - 2) continue;
    bag
      .box(1.05, 0.06, 0.6, dark, { p: at(u, y - 0.42, 0.34), r })
      .box(0.95, 0.72, 0.42, 0xe8e8e4, { p: at(u, y, 0.36), r })
      .add(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 12), 0x5a6474, {
        p: at(u - 0.14, y, 0.58),
        r: [PI2, 0, -f.ry],
      })
      .box(0.09, 0.5, 0.05, 0xb8bcc4, { p: at(u - 0.14, y, 0.62), r })
      .box(0.5, 0.09, 0.05, 0xb8bcc4, { p: at(u - 0.14, y, 0.62), r })
      .box(0.1, 1.5, 0.1, 0xd8d4c8, { p: at(u + 0.6, y - 0.6, 0.1), r });
  }
}
const PI2 = Math.PI / 2,
  GOODS = [0xe8584a, 0x3a8ae0, 0xf0c040, 0x48b878, 0xf4f0e4, 0x8a5ac8, 0xff9ab8];

/** 歩道の白い柵、駅前のターミナルの島・停留所 */
function terminal(
  b: GeoBag,
  boxes: Box[],
  sign: (text: string) => (x: number, y: number, z: number, w: number, h: number, ry: number) => void,
) {
  for (const [minX, maxX, minZ, maxZ] of railBoxes()) boxes.push({ minX, maxX, minZ, maxZ });
  const W = 0xf4f2ec,
    K = 0x3a4048;
  for (const L of RAILS)
    for (let i = 1; i < L.length; i++) {
      const [x0, z0] = L[i - 1],
        [x1, z1] = L[i],
        len = Math.hypot(x1 - x0, z1 - z0),
        n = Math.max(1, Math.round(len / 2)),
        ry = Math.atan2(-(z1 - z0), x1 - x0),
        r: [number, number, number] = [0, ry, 0],
        mid = (y: number): [number, number, number] => [(x0 + x1) / 2, y, (z0 + z1) / 2];
      // 縁石と、横に渡した2本の管
      b.box(len + 0.2, 0.16, 0.26, 0xcfc8ba, { p: mid(0.08), r });
      for (const y of [0.48, RAIL.h - 0.03]) b.box(len, 0.07, 0.07, W, { p: mid(y), r });
      for (let k = 0; k <= n; k++)
        b.box(0.09, RAIL.h, 0.09, W, { p: [x0 + ((x1 - x0) * k) / n, RAIL.h / 2, z0 + ((z1 - z0) * k) / n], r });
    }
  // 島：縁石の上に石畳と芝
  const [ax, bx, az, bz] = TERMINAL.island,
    cx = (ax + bx) / 2,
    cz = (az + bz) / 2;
  b.box(bx - ax, 0.18, bz - az, 0xd8d0c0, { p: [cx, 0.09, cz] })
    .box(bx - ax - 0.6, 0.03, bz - az - 0.6, 0xc8a48c, { p: [cx, 0.19, cz] })
    .box(bx - ax - 5, 0.05, bz - az - 5, 0x86a858, { p: [cx, 0.21, cz] });
  // 島の真ん中の時計塔
  b.box(1.6, 0.5, 1.6, 0xd8d0c0, { p: [cx, 0.4, cz] })
    .box(0.5, 6, 0.5, 0x4a5868, { p: [cx, 3.4, cz] })
    .box(1.5, 1.5, 1.5, 0x4a5868, { p: [cx, 6.9, cz] });
  for (const [x, z, t] of [
    [0, 0.77, 0],
    [0, -0.77, 0],
    [0.77, 0, 1],
    [-0.77, 0, 1],
  ]) {
    b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 28), 0xfffaf0, {
      p: [cx + x, 6.9, cz + z],
      r: t ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
    });
    b.box(t ? 0.06 : 0.07, 0.46, t ? 0.07 : 0.06, K, { p: [cx + x * 1.03, 7.08, cz + z * 1.03] }).box(
      t ? 0.06 : 0.3,
      0.07,
      t ? 0.3 : 0.06,
      K,
      { p: [cx + x * 1.03 + (t ? 0 : 0.12), 6.9, cz + z * 1.03 + (t ? 0.12 : 0)] },
    );
  }
  // 停留所。屋根、腰掛け、案内板。x の向きに長い
  const stop = (x: number, z: number, text: string) => {
    for (const u of [-1.9, 1.9]) {
      b.box(0.1, 2.5, 0.1, K, { p: [x + u, 1.25, z + 0.35] });
      boxes.push({ minX: x + u - 0.1, maxX: x + u + 0.1, minZ: z + 0.2, maxZ: z + 0.5 });
    }
    b.box(4.6, 0.1, 1.6, 0xe8edf0, { p: [x, 2.54, z] })
      .box(4.6, 0.36, 0.08, 0x2a5a9a, { p: [x, 2.7, z + 0.78] })
      .box(2.4, 0.07, 0.42, 0x9a7050, { p: [x, 0.46, z + 0.1] });
    for (const u of [-1, 1]) b.box(0.08, 0.44, 0.36, K, { p: [x + u, 0.22, z + 0.1] });
    boxes.push({ minX: x - 1.2, maxX: x + 1.2, minZ: z - 0.1, maxZ: z + 0.3 });
    sign(text)(x, 2.7, z + 0.83, 2.6, 0.34, 0);
  };
  stop(3, -23, 'バスのりば');
  stop(-6, -23, 'タクシーのりば');
}

/** 車道の舗装 */
function asphalt() {
  const p: number[] = [],
    t: number[] = [],
    id: number[] = [];
  for (const [x0, x1, z0, z1] of TERMINAL.road) {
    const n = p.length / 3;
    for (const [x, z] of [
      [x0, z1],
      [x1, z1],
      [x1, z0],
      [x0, z0],
    ]) {
      p.push(x, 0.043, z);
      t.push(x / 3, z / 3);
    }
    id.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.setIndex(id);
  g.computeVertexNormals();
  const m = new THREE.Mesh(
    g,
    painted(new THREE.MeshLambertMaterial({ map: photoTexture('asphalt') }), 0.9, { relief: 'asphalt' }),
  );
  m.receiveShadow = true;
  m.renderOrder = 3;
  return m;
}

export function akiba(def: StageDef, evening = false): Scenery {
  const group = new THREE.Group(),
    boxes: Box[] = [],
    bag = new GeoBag(false, false),
    R = seeded(7),
    ground = new Ground([...HALL.rooms, MALL_ROOM], [...HALL.rails, ...HALL.stands]),
    city = cityMeshes([{ x0: -196, x1: -143, z0: -143, z1: -106.5, y: 15 }, MALL.cut]),
    marks = storefronts(bag, boxes),
    hall = buildHall(group, boxes, bag);
  arcade(group, boxes);
  const signs = new Atlas(2048, 3072),
    sp = new Panels(),
    ao = new Panels(),
    hero = new Atlas(2048, 2048),
    hp = new Panels(),
    leaf = new Leaves(R),
    pv = new Paving(),
    PI = Math.PI;
  group.add(city.group);

  // --- 画像 ---
  const shops = SHOPS.map(([n, b, f], i) => signs.add(500, 230, (g, w, h) => shopfront(g, w, h, n, b, f, i + 11))),
    shut = signs.add(500, 230, (g, w, h) => shutter(g, w, h, '本日 仕入れのため休業', 5));
  const ads = ADS.map(([t, s, c], i) => signs.add(500, 300, (g, w, h) => billboard(g, w, h, t, s, c, i + 21))),
    tall = ADS.map(([t, s, c], i) => signs.add(250, 400, (g, w, h) => billboard(g, w, h, t, s, c, i + 31)));
  const vs = VS.map(([t, b, f]) => signs.add(96, 380, (g, w, h) => vsign(g, w, h, t, b, f)));
  const flat =
    (bg: string, fg: string, t: string, sub = '') =>
    (g: CanvasRenderingContext2D, w: number, h: number) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, t, w / 2, sub ? h * 0.4 : h * 0.53, w * 0.9, h * (sub ? 0.56 : 0.72));
      if (sub) fitText(g, sub, w / 2, h * 0.81, w * 0.9, h * 0.24);
    };
  const exit = signs.add(620, 110, (g, w, h) => {
    g.fillStyle = '#ffd400';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1b1b';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    fitText(g, WORLD.exit, 112, h * 0.38, w - 130, 56);
    fitText(g, 'Electric Town Exit', 112, h * 0.79, w - 130, 26);
    g.fillRect(16, 16, 78, 78);
    g.fillStyle = '#ffd400';
    g.beginPath();
    g.moveTo(55, 26);
    g.lineTo(82, 56);
    g.lineTo(64, 56);
    g.lineTo(64, 84);
    g.lineTo(46, 84);
    g.lineTo(46, 56);
    g.lineTo(28, 56);
    g.fill();
  });
  const road = signs.add(300, 130, (g, w, h) => {
    flat('#1551a8', '#fff', '中央通り', 'Chuo-dori Ave.')(g, w, h);
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
  const ban = signs.add(300, 180, (g, w, h) => {
    flat('#fff', '#c81420', '客引き禁止', '条例により指導の対象です')(g, w, h);
    g.strokeStyle = '#c81420';
    g.lineWidth = 12;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
  const gates = signs.add(820, 230, (g, w, h) => {
    // 改札の奥
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#f4f2ea');
    gr.addColorStop(1, '#8f8f8a');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#20262c';
    g.fillRect(w * 0.32, 26, w * 0.36, 50);
    g.font = '700 17px monospace';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffb030';
    g.fillText('8:32 各駅停車  4番線', w * 0.34, 42);
    g.fillStyle = '#7dff9a';
    g.fillText('8:35 各駅停車  2番線', w * 0.34, 62);
    for (const x of [0.03, 0.14, 0.76, 0.87]) {
      g.fillStyle = '#3a6f52';
      g.fillRect(w * x, h * 0.38, w * 0.09, h * 0.52);
      g.fillStyle = '#9fd4ff';
      g.fillRect(w * x + 10, h * 0.45, w * 0.09 - 20, h * 0.16);
    }
    g.fillStyle = '#55595c';
    for (let i = 0; i < 9; i++) g.fillRect(w * (0.27 + i * 0.054), h * 0.62, w * 0.017, h * 0.38);
  });
  const H = {
    cream: [0, 3, null].map((a, i) =>
      hero.add(300, 640, (g, w, h) =>
        creamWall(
          g,
          w,
          h,
          a === null ? null : (q, x, y) => billboard(q, x, y, ADS[a][0], ADS[a][1], ADS[a][2], 60 + i),
          i + 2,
        ),
      ),
    ),
    name: hero.add(820, 270, (g, w, h) =>
      granite(g, w, h, '#b98a78', w / 7, h / 3, 13, [WORLD.station, 'Akihabara Station']),
    ),
    pink: hero.add(640, 190, (g, w, h) => granite(g, w, h, '#b98a78', w / 8, h / 3, 12)),
    mall: hero.add(560, 190, (g, w, h) => {
      granite(g, w, h, '#b98a78', w / 7, h / 3, 14);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const [d, c] of [
        [4, 'rgba(40,24,20,.5)'],
        [0, '#f6f6f2'],
      ] as [number, string][]) {
        g.fillStyle = c;
        g.font = `500 ${h * 0.62}px "Times New Roman",serif`;
        g.fillText('ekima', w / 2 + d, h * 0.44 + d);
      }
    }),
    hall: hero.add(1000, 210, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, '#2c3a66');
      q.addColorStop(1, '#1c2546');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e8c878';
      g.lineWidth = 8;
      g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, WORLD.building, w / 2, h * 0.54, w * 0.86, h * 0.6);
    }),
    guide: hero.add(420, 520, (g, w, h) => {
      g.fillStyle = '#26345c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8c878';
      g.fillRect(0, 0, w, 86);
      g.fillStyle = '#1c2546';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, WORLD.building, w / 2, 45, w * 0.9, 46);
      g.fillStyle = '#fff';
      fitText(g, '18階', w / 2, 170, w * 0.8, 70);
      fitText(g, WORLD.company, w / 2, 260, w * 0.86, 58);
      fitText(g, '1階から3階へ上がり、エレベーターへ', w / 2, 400, w * 0.86, 36);
    }),
  };

  // --- 道に面した1階：店先・庇・袖看板・広告 ---
  let shopI = 0,
    vsI = 0;
  const PLAIN = new Set(['90b6767c', '49919967', '740ee143', 'b4a14de9', 'fd8bcf9b']);
  for (const f of FRONTS) {
    const nx = Math.sin(f.ry),
      nz = Math.cos(f.ry),
      tx = Math.cos(f.ry),
      tz = -Math.sin(f.ry),
      at = (u: number, o: number): [number, number] => [f.x + tx * u + nx * o, f.z + tz * u + nz * o],
      p3 = (u: number, y: number, o: number): [number, number, number] => {
        const [x, z] = at(u, o);
        return [x, y, z];
      },
      low = (u: number): [number, number, number] => p3(u, 0.05, 0);
    ao.quad(p3(-f.w / 2, 0.05, 1.6), p3(f.w / 2, 0.05, 1.6), low(f.w / 2), low(-f.w / 2), [0, 0, 1, 1]);
    if (marks.put(f) || PLAIN.has(f.id)) continue;
    trims(bag, f, p3, shopI);
    const n = Math.max(1, Math.round(f.w / 10)),
      w = f.w / n,
      chuo = f.x < -95;
    for (let k = 0; k < n; k++) {
      const u = -f.w / 2 + w * (k + 0.5);
      const closed = shopI % 7 === 5,
        uv = closed ? shut : shops[shopI % shops.length];
      sp.add(...p3(u, 2.05, 0.07), w - 0.1, 4.1, uv, f.ry);
      if (!closed) {
        // 看板は箱にして前へ出し、絵の上の部分を貼る
        const r: [number, number, number] = [0, f.ry, 0],
          cut = uv[3] - (uv[3] - uv[1]) * 0.27;
        bag.box(w - 0.3, 1.16, 0.4, 0x5a5460, { p: p3(u, 3.55, 0.24), r });
        sp.add(...p3(u, 3.55, 0.455), w - 0.42, 1.04, [uv[0], cut, uv[2], uv[3]], f.ry);
        // 店先のワゴン。値札と、積んだ品物
        for (const s of [-0.3, 0.25]) {
          const c = u + s * w;
          bag
            .box(w * 0.26, 0.5, 0.5, 0xc8ccd6, { p: p3(c, 0.5, 0.42), r })
            .box(w * 0.27, 0.05, 0.54, 0x5a6478, { p: p3(c, 0.76, 0.42), r })
            .box(w * 0.18, 0.26, 0.02, 0xffe34a, { p: p3(c, 0.52, 0.68), r })
            .box(w * 0.12, 0.07, 0.022, 0xd3202c, { p: p3(c, 0.52, 0.682), r });
          for (let i = 0; i < 6; i++)
            bag.box(w * 0.034, 0.16 + R() * 0.16, 0.36, GOODS[Math.floor(R() * GOODS.length)], {
              p: p3(c + (i - 2.5) * w * 0.041, 0.88, 0.4),
              r: [(R() - 0.5) * 0.2, f.ry, 0],
            });
        }
        // 入口の枠と、足元の敷物
        for (const s of [-1, 1])
          bag.box(0.1, 2.6, 0.16, 0x6a7080, { p: p3(u - 0.05 * w + s * w * 0.1, 1.35, 0.12), r });
        bag.box(w * 0.18, 0.03, 0.8, 0x8a3a44, { p: p3(u - 0.05 * w, 0.07, 0.6), r });
      }
      shopI++;
      const [bx, bz] = at(u, 0.5);
      bag.box(w, 0.16, 1.0, [0xc85a48, 0x4a7a9a, 0xd8a040, 0x5a8a5a, 0x8a8078][shopI % 5], {
        p: [bx, 4.3, bz],
        r: [0.12, f.ry, 0],
      });
      for (const s of [-0.5, 0.5]) {
        const [cx, cz] = at(u + s * (w - 0.2), 0.12);
        bag.box(0.24, 4.3, 0.24, 0x9a8f86, { p: [cx, 2.15, cz], r: [0, f.ry, 0] });
      }
      if (f.h > 9.5 && (chuo || k % 2 === 0)) {
        const [sx, sz] = at(u + w / 2 - 0.6, 0.85),
          y = 7.4 + (vsI % 3) * 1.2,
          v = vs[vsI++ % vs.length];
        bag.box(1.3, 5.0, 0.26, 0xd8d0c0, { p: [sx, y, sz], r: [0, f.ry + PI / 2, 0] });
        for (const q of [1, -1]) sp.add(sx + tx * 0.15 * q, y, sz + tz * 0.15 * q, 1.2, 4.75, v, f.ry + (PI / 2) * q);
      }
      if (f.h > 17 && w > 7 && (shopI + (chuo ? 0 : 1)) % 3 === 0) {
        const aw = Math.min(w - 2.6, 10),
          ah = aw * 0.6,
          y = 10.4 + ah / 2,
          [ax, az] = at(u - 0.6, 0.16);
        bag.box(aw + 0.4, ah + 0.4, 0.3, 0x6a5a5a, { p: [ax, y, az], r: [0, f.ry, 0] });
        const [qx, qz] = at(u - 0.6, 0.34);
        sp.add(qx, y, qz, aw, ah, ads[(shopI * 3) % 4], f.ry);
      }
    }
  }

  // --- 目的地：ベルサール秋葉原（1階の入口は中央通り側）---
  const DX = -145.4,
    DZ = -122;
  {
    bag
      .box(1.4, 0.5, 20, 0x3a4670, { p: [DX + 0.9, 5.0, DZ] })
      .box(5.4, 0.22, 13, 0xe8e2d2, { p: [DX + 2.9, 4.62, DZ] })
      .box(5.5, 0.3, 13.1, 0x3a4670, { p: [DX + 2.9, 4.86, DZ] });
    hp.add(DX + 5.72, 6.0, DZ, 12.4, 2.6, H.hall, PI / 2);
    bag.box(0.3, 2.8, 12.7, 0x1c2546, { p: [DX + 5.54, 6.0, DZ] });
    for (const z of [-5.8, 5.8]) {
      bag.add(new THREE.CylinderGeometry(0.28, 0.32, 4.6, 14), 0xe8e2d2, { p: [DX + 5.0, 2.3, DZ + z] });
      boxes.push({ minX: DX + 4.7, maxX: DX + 5.3, minZ: DZ + z - 0.3, maxZ: DZ + z + 0.3 });
    }
    bag.box(0.4, 2.6, 2.1, 0x1c2546, { p: [DX + 7.4, 1.3, DZ + 8.4] });
    hp.add(DX + 7.62, 1.35, DZ + 8.4, 1.95, 2.4, H.guide, PI / 2);
    hp.add(DX + 7.18, 1.35, DZ + 8.4, 1.95, 2.4, H.guide, -PI / 2);
    boxes.push({ minX: DX + 7.1, maxX: DX + 7.7, minZ: DZ + 7.3, maxZ: DZ + 9.5 });
    pv.rect(DX, DX + 16, -146, -104, 0.034, 0xffe6bc).rect(DX, DX + 16, DZ - 3.4, DZ + 3.4, 0.038, 0xe0a890);
    for (const z of [-138, -132, -110.5]) {
      bag.box(2.2, 0.5, 2.2, 0xe8e0d0, { p: [DX + 9, 0.25, z] });
      leaf.ball(DX + 9, 0.8, z, 1.15, 0.55, 60, 0.26);
      boxes.push({ minX: DX + 7.9, maxX: DX + 10.1, minZ: z - 1.1, maxZ: z + 1.1 });
    }
  }

  const tact = (x: number, z: number, w: number, d: number) => {
    bag.box(w, 0.03, d, 0xe6b41c, { p: [x, 0.024, z] });
    const n = Math.round(Math.max(w, d) / 0.6);
    for (let i = 0; i < n; i++)
      bag.box(w > d ? 0.28 : w * 0.7, 0.02, w > d ? d * 0.7 : 0.28, 0xd4a012, {
        p: [w > d ? x - w / 2 + 0.3 + i * 0.6 : x, 0.038, w > d ? z : z - d / 2 + 0.3 + i * 0.6],
      });
  }; // 点字ブロック
  // --- 駅舎（正面は -z 向き）---
  const Z = 15,
    T = 28;
  bag
    .box(46, 20.6, 14, 0xeadfc4, { p: [-2.5, 17.7, Z + 7.05] })
    .box(46.2, 0.7, 14.4, 0xbab39f, { p: [-2.5, T + 0.2, Z + 7] });
  for (let i = 0; i < 6; i++) hp.add(16.7 - i * 7.66, 17.7, Z - 0.02, 7.66, 20.6, H.cream[[0, 2, 1][i % 3]], PI);
  for (let i = 0; i < 5; i++)
    for (const y of [11.6, 17.2, 22.8]) {
      const x = 12.9 - i * 7.66;
      bag
        .box(2.3, 1.9, 1.5, 0xe0d8c4, { p: [x, y, Z - 0.7] })
        .box(2.0, 2.6, 0.1, 0x57554e, { p: [x, y + 2.2, Z - 0.05] });
      for (let q = 0; q < 6; q++) bag.box(2.0, 0.09, 0.12, 0x9a968a, { p: [x, y + 1.2 + q * 0.4, Z - 0.1] });
    } // 張り出しと換気口
  bag.box(4.2, T + 2, 14.6, 0x4c2a34, { p: [22.6, (T + 2) / 2, Z + 6.8] });
  for (let y = 3; y < T; y += 3) bag.box(4.24, 0.05, 14.64, 0x33191f, { p: [22.6, y, Z + 6.8] }); // えび茶の塔
  // 赤い御影石の帯。中央に駅名、右手に駅ビルの名
  bag.box(45.6, 3.2, 15, 0x9d7a6d, { p: [-2.3, 5.9, Z + 6.9] });
  for (let i = 0; i < 4; i++) hp.add(15.2 - i * 11.4, 5.9, Z - 0.62, 11.4, 3.2, H.pink, PI);
  hp.add(0, 5.95, Z - 0.64, 9.2, 3.0, H.name, PI);
  hp.add(-10.6, 5.95, Z - 0.64, 8.8, 3.0, H.mall, PI);
  bag.box(45.6, 0.1, 13, 0xd8d8d2, { p: [-2.3, 4.26, Z + 6] });
  for (let i = 0; i < 11; i++)
    for (const z of [0.6, 3.4])
      bag.add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12), 0xffffff, { p: [18 - i * 4, 4.2, Z + z] });
  // クリーム色の角柱と、灰色の腰石
  for (const x of [20, 14.8, 9.6, 4.6, -4.6, -9.6, -14.8, -20, -25]) {
    bag
      .box(1.7, 4.3, 1.7, 0xd9d3c4, { p: [x, 2.15, Z + 0.5] })
      .box(1.76, 0.5, 1.76, 0x6a6864, { p: [x, 0.25, Z + 0.5] });
    for (const y of [1.5, 2.5, 3.5]) bag.box(1.72, 0.03, 1.72, 0x8d8779, { p: [x, y, Z + 0.5] });
    boxes.push({ minX: x - 0.85, maxX: x + 0.85, minZ: Z - 0.35, maxZ: Z + 1.35 });
  }
  for (const s of [1, -1]) {
    sp.add(s * 17.2, 2.1, Z + 2.6, 15, 4.2, shops[s > 0 ? 5 : 8], PI, 0.9);
    boxes.push({ minX: s > 0 ? 9 : -26, maxX: s > 0 ? 26 : -9, minZ: Z + 2.4, maxZ: Z + 14, tall: true });
    bag.box(0.3, 4.3, 10, 0xd2d2cc, { p: [s * 9, 2.15, Z + 7.4] });
  }
  sp.add(0, 3.72, Z + 1.7, 4.7, 0.83, exit, PI);
  bag.box(4.8, 0.91, 0.16, 0x3c3c3c, { p: [0, 3.72, Z + 1.8] });
  sp.add(0, 3.72, Z + 1.9, 4.7, 0.83, exit);
  // 高架の波板の壁
  sp.add(0, 2.15, Z + 11.9, 18, 4.3, gates, PI);
  for (let i = 0; i < 5; i++) bag.box(5, 0.05, 0.3, 0xffffff, { p: [i % 2 ? 4 : -4, 4.2, Z + 5 + i * 1.4] });
  for (let i = 0; i < 8; i++) {
    const x = -5.6 + i * 1.6;
    bag
      .box(0.3, 1.0, 1.9, 0xb9c0c6, { p: [x, 0.5, Z + 4] })
      .box(0.32, 0.05, 1.9, 0x33383c, { p: [x, 1.02, Z + 4] })
      .box(0.2, 0.03, 0.3, 0x3c8cff, { p: [x, 1.06, Z + 3.4] });
    if (i < 7) bag.box(0.55, 0.5, 0.04, 0xe8702a, { p: [x + 0.45, 0.72, Z + 4.4] });
  }
  // 高架の線路と、中央通りをまたぐ鉄橋
  const steel = 0x6fa08c,
    shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex(),
    RZ = 31;
  for (const s of [1, -1]) {
    bag
      .box(46, 2.7, 0.45, steel, { p: [-117, 8.2, RZ + s * 5] })
      .box(46, 0.24, 0.8, shade(steel, 0.8), { p: [-117, 9.6, RZ + s * 5] })
      .box(46, 0.24, 0.8, shade(steel, 0.8), { p: [-117, 6.85, RZ + s * 5] });
    for (let x = -139; x < -95; x += 2.2) bag.box(0.14, 2.6, 0.6, shade(steel, 0.75), { p: [x, 8.2, RZ + s * 5] });
  }
  bag.box(150, 0.5, 10.4, 0x8a8890, { p: [-90, 6.9, RZ] });
  for (const x of [-137, -100]) bag.box(2.4, 6.8, 10, 0xcfc6b2, { p: [x, 3.4, RZ] });

  // --- 地面 ---
  pv.rect(-300, 150, -380, 150, 0, 0xe6dccc);
  pv.rect(-24, 32, -82, 15.4, 0.022, 0xf6e6c8);
  // 駅前の広場は、赤茶とクリーム色の帯が斜めに交わる
  pv.rect(-25, 24, 6.5, 15.4, 0.036, 0xf4e2bc)
    .poly(
      [
        [-17, 6.5],
        [6, 6.5],
        [-4, -26],
        [-17, -26],
      ],
      0.034,
      0xe0a890,
    )
    .poly(
      [
        [10, 6.5],
        [20, 6.5],
        [10, -26],
        [0, -26],
      ],
      0.034,
      0xf4e2bc,
    )
    .rect(-17, 26, -12, -9.6, 0.04, 0xfff2dc)
    .rect(-17, 26, -30, -27, 0.036, 0xf4e2bc);
  {
    const m = pv.mesh();
    m.renderOrder = 3;
    group.add(m, asphalt());
  }
  const mark = (x: number, z: number, w: number, d: number, c = 0xfffaf0) =>
    bag.box(w, 0.012, d, c, { p: [x, 0.05, z] });
  /** 横断歩道。(x0,z0)から渡る向きに縞を並べる */
  const zebra = (x: number, z: number, w: number, d: number) => {
    const along = w > d,
      n = Math.floor((along ? w : d) / 0.95);
    for (let i = 0; i < n; i++)
      if (along) mark(x - w / 2 + 0.5 + i * 0.95, z, 0.48, d);
      else mark(x, z - d / 2 + 0.5 + i * 0.95, w, 0.48);
  };
  const MX = (ROAD.x0 + ROAD.x1) / 2,
    CROSS = [-80, -103];
  for (const z of CROSS) zebra(MX, z, 22, 5);
  zebra(-99, -91.5, 5, 10);
  zebra(-139, -92, 5, 13);
  zebra(MX, -46, 22, 4);
  const lanesX = [-127, -123.4, -119.9, -116.1, -112.6, -109];
  for (const x of [-125.2, -121.7, -114.3, -110.8])
    for (let z = 18; z > -196; z -= 7) if ((z < -110 || z > -74) && (z < -52 || z > -40)) mark(x, z, 0.14, 3.4);
  for (const [a, b] of [
    [20, -40],
    [-52, -74],
    [-109, -196],
  ])
    for (const x of [-118.2, -117.8]) mark(x, (a + b) / 2, 0.14, a - b, 0xf4b820);
  mark(-123.5, -75.6, 10.6, 0.45);
  mark(-112.5, -107.6, 10.6, 0.45);
  for (let x = 28; x > -92; x -= 7) mark(x, -92.6, 3.4, 0.14);
  for (let x = 28; x > -92; x -= 7) if (x < -14 || x > 2) mark(x, -88.8, 3.4, 0.1);
  mark(-94.8, -88.8, 0.45, 6.6);
  // ターミナルの中：外側線、のりばの枠、進む向きの矢
  for (const [x, z, w, d] of [
    [9.5, -24.9, 42, 0.14],
    [-11.4, -53, 0.14, 56],
    [-5.2, -76, 0.14, 12],
  ])
    mark(x, z, w, d);
  for (const [x, z, w, d] of [
    [3, -27.2, 11, 0.12],
    [3, -30.9, 11, 0.12],
    [-2.5, -29.05, 0.12, 3.7],
    [8.5, -29.05, 0.12, 3.7],
    [-7.4, -46, 0.12, 13],
    [-10.4, -46, 0.12, 13],
    [-8.9, -39.5, 3, 0.12],
    [-8.9, -52.5, 3, 0.12],
  ])
    mark(x, z, w, d, 0xf4c030);
  for (const [x, z, dx, dz] of [
    [14, -71.6, 1, 0],
    [22.6, -50, 0, 1],
    [15, -29, -1, 0],
    [-8.8, -64, 0, -1],
  ]) {
    const a = Math.atan2(dx, dz);
    bag.box(0.16, 0.012, 1.8, 0xfffaf0, { p: [x, 0.05, z], r: [0, a, 0] });
    for (const s of [1, -1])
      bag.box(0.16, 0.012, 0.9, 0xfffaf0, {
        p: [x + dx * 0.72 + s * dz * 0.24, 0.05, z + dz * 0.72 - s * dx * 0.24],
        r: [0, a - s * 0.62, 0],
      });
  }
  const lampMesh = (m: THREE.Material, x: number, y: number, z: number, ry: number, r = 0.15) => {
    const q = new THREE.Mesh(new THREE.CircleGeometry(r, 14), m);
    q.position.set(x, y, z);
    q.rotation.y = ry;
    group.add(q);
    return q;
  };
  tact(2.6, -4, 0.42, 32);
  tact(0, 11.8, 36, 0.42);
  tact(-4, -20, 13.6, 0.42);
  tact(-13, -52, 0.42, 54);
  tact(-46, -81, 60, 0.42);
  tact(-133, -108, 0.42, 9);
  tact(-138, -112.6, 10, 0.42);

  // --- 街路の設備 ---
  const pole = (x: number, z: number, h: number, c = 0x6d7270, r = 0.09) => {
    bag.add(new THREE.CylinderGeometry(r * 0.75, r, h, 9), c, { p: [x, h / 2, z] });
    boxes.push({ minX: x - 0.12, maxX: x + 0.12, minZ: z - 0.12, maxZ: z + 0.12 });
  };
  const lamp = (x: number, z: number) => {
    pole(x, z, 5.2, 0x3a4a5c, 0.08);
    bag
      .add(new THREE.CylinderGeometry(0.3, 0.2, 0.62, 8), 0xfff0c0, { p: [x, 5.4, z] })
      .add(new THREE.ConeGeometry(0.42, 0.34, 8), 0x3a4a5c, { p: [x, 5.9, z] });
  };
  for (const [x, z] of [
    [-17.6, -6],
    [-17.6, -34],
    [-17.6, -62],
    [-40, -76.9],
    [-72, -77],
    [-131, -118],
    [-131, -140],
    [-104.5, -66],
    [-104.5, -30],
    [-131, -60],
    [-131, -30],
    [24, -10],
    [-3.6, -36],
    [16.8, -64],
  ])
    lamp(x, z);
  const lamps: THREE.MeshBasicMaterial[] = ['#19e08a', '#ff3a2c'].map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const carG: THREE.Mesh[] = [],
    carR: THREE.Mesh[] = [],
    pedG: THREE.Mesh[] = [],
    pedR: THREE.Mesh[] = [];
  for (const [x, z, s] of [
    [-131, -108.6, 1],
    [-105, -74.6, -1],
  ]) {
    // 車用信号と通り名の標識
    pole(x, z, 6.4, 0x8a9498, 0.12);
    bag
      .box(6, 0.12, 0.12, 0x8a9498, { p: [x + s * 3, 6, z] })
      .box(1.5, 0.52, 0.3, 0x4a5458, { p: [x + s * 5, 5.9, z] });
    for (const [i, m] of [
      [0, 0],
      [2, 1],
    ])
      (m ? carR : carG).push(lampMesh(lamps[m], x + s * (4.55 + i * 0.45), 5.9, z + s * 0.17, s > 0 ? 0 : PI));
    if (s < 0) for (const q of [1, -1]) sp.add(x + s * 1.9, 4.9, z + q * 0.1, 2.6, 1.1, road, q > 0 ? 0 : PI);
  }
  for (const z of CROSS)
    for (const s of [1, -1]) {
      const x = MX + s * 12.2,
        q = z + 3;
      pole(x, q, 3.2, 0x8a9498);
      bag.box(0.24, 0.76, 0.36, 0x4a5458, { p: [x - s * 0.1, 2.85, q] });
      pedR.push(lampMesh(lamps[1], x - s * 0.23, 3.03, q, (-s * PI) / 2, 0.13));
      pedG.push(lampMesh(lamps[0], x - s * 0.23, 2.69, q, (-s * PI) / 2, 0.13));
    }
  // 中央通りの防護柵
  for (const x of [-129.6, -106.4])
    for (const [a, b] of [
      [12, -34],
      [-52, -72],
      [-112, -150],
    ]) {
      for (let z = a; z >= b; z -= 2) bag.box(0.08, 0.85, 0.08, 0xf4f0e4, { p: [x, 0.43, z] });
      for (const y of [0.45, 0.8]) bag.box(0.06, 0.07, a - b, 0xf4f0e4, { p: [x, y, (a + b) / 2] });
      boxes.push({ minX: x - 0.1, maxX: x + 0.1, minZ: b, maxZ: a });
    }
  const tree = (x: number, z: number, h: number) => {
    bag
      .add(new THREE.CylinderGeometry(0.13, 0.24, h * 0.55, 8), 0x8a6a4c, { p: [x, h * 0.27, z] })
      .box(1.7, 0.1, 1.7, 0xe6dcc8, { p: [x, 0.03, z] })
      .box(1.3, 0.12, 1.3, 0x6a8a44, { p: [x, 0.03, z] });
    leaf.tree(x, z, h, h * 0.27);
    boxes.push({ minX: x - 0.24, maxX: x + 0.24, minZ: z - 0.24, maxZ: z + 0.24 });
  };
  for (const [x, z, h] of [
    [-17.2, -20, 6.8],
    [-17.2, -48, 7],
    [-17.2, -74, 6.6],
    [-30, -77.2, 6.4],
    [-67, -77.2, 6.8],
    [14, -38, 7],
    [-1.6, -52, 6.4],
    [15.4, -50, 6.2],
    [6, -64, 7],
    [-131.4, -46, 7],
    [-131.4, -22, 7],
    [-105, -58, 6.8],
    [-105, -14, 7],
    [-105, -124, 7],
    [-105, -146, 7],
    [-131.4, -128, 7],
    [-131.4, -148, 7.2],
    [-131.4, -166, 7],
    [-30, -106, 7],
    [-10, -106, 7],
    [8, -106, 7],
  ])
    tree(x, z, h);
  // 広場の花壇。石の縁に、生け垣と花
  const bed = (x: number, z: number, w: number, d: number) => {
    bag.box(w, 0.42, d, 0xf0e4cc, { p: [x, 0.21, z] }).box(w - 0.3, 0.06, d - 0.3, 0x7a9a4c, { p: [x, 0.43, z] });
    for (let i = 0; i < w * d * 0.55; i++)
      leaf.ball(x + (R() - 0.5) * (w - 0.8), 0.62, z + (R() - 0.5) * (d - 0.8), 0.5, 0.36, 26, 0.2);
    for (let i = 0; i < w * d * 2.4; i++)
      bag.add(new THREE.IcosahedronGeometry(0.075, 0), [0xff8a9c, 0xffe05a, 0xffffff, 0xff9a4a][i % 4], {
        p: [x + (R() - 0.5) * (w - 0.5), 0.92 + R() * 0.16, z + (R() - 0.5) * (d - 0.5)],
      });
    boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };
  bed(17, -21, 6, 2.6);
  bed(2, -44, 3, 7);
  bed(12, -58, 5, 3);
  bed(0, -62, 3, 5);
  // 並木の裏の植え込み。歩ける幅を、並木から柵までにする
  for (const [a, b] of [
    [-36.6, -42],
    [-47, -54.2],
    [-60, -73],
  ])
    bed(-18.6, (a + b) / 2, 1.8, a - b);
  const barrel = (x: number, z: number, bush: boolean) => {
    const rad = bush ? 0.78 : 0.7,
      h = bush ? 0.95 : 0.7;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2;
      bag.box(rad * 0.33, h, 0.08, [0x9a7050, 0x8a6246, 0xa87c5a, 0x90684a][i % 4], {
        p: [x + Math.sin(a) * rad, h / 2, z + Math.cos(a) * rad],
        r: [0, a, 0],
      });
    }
    for (const y of [0.18, 0.78])
      bag.add(new THREE.CylinderGeometry(rad + 0.06, rad + 0.06, 0.07, 20, 1, true), 0x2c2622, { p: [x, y * h, z] });
    bag.add(new THREE.CylinderGeometry(rad, rad, 0.05, 16), 0x7a8a4c, { p: [x, h - 0.08, z] });
    if (bush) leaf.ball(x, h + 0.55, z, 0.95, 0.78, 150, 0.2);
    else {
      leaf.ball(x, h + 0.08, z, 0.62, 0.24, 46, 0.16);
      for (let i = 0; i < 16; i++)
        bag.add(new THREE.IcosahedronGeometry(0.05, 0), [0xf0a040, 0xe86a3a, 0xf6e6d0][i % 3], {
          p: [x + (R() - 0.5), h + 0.3 + R() * 0.12, z + (R() - 0.5)],
        });
    }
    boxes.push({ minX: x - rad, maxX: x + rad, minZ: z - rad, maxZ: z + rad });
  };
  barrel(9, 0, true);
  barrel(-13, -10.5, true);
  barrel(15, -7.5, false);
  barrel(-14, 7, false);
  barrel(18, 4.5, true);
  barrel(9, -36, true);
  const pillar = (x: number, z: number, k: number) => {
    bag
      .add(new THREE.CylinderGeometry(0.62, 0.62, 1.1, 20), 0x6a3c36, { p: [x, 0.55, z] })
      .add(new THREE.CylinderGeometry(0.6, 0.6, 2.2, 20), 0xe8e6e0, { p: [x, 2.2, z] });
    const u = tall[k];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2,
        f = (i % 10) / 10,
        m = u[2] - u[0];
      sp.add(
        x + Math.sin(a + PI / 20) * 0.615,
        2.2,
        z + Math.cos(a + PI / 20) * 0.615,
        0.197,
        2.15,
        [u[0] + m * f, u[1], u[0] + m * (f + 0.1), u[3]],
        a + PI / 20,
      );
    }
    boxes.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6 });
  };
  pillar(13, -16, 2);
  pillar(-8, -13, 0);
  for (const [x, z] of [[11.4, -23]]) {
    bag.box(0.08, 2.0, 0.08, 0x8a8f8c, { p: [x, 1, z] });
    sp.add(x, 1.75, z + 0.06, 1.5, 0.9, ban);
    sp.add(x, 1.75, z - 0.06, 1.5, 0.9, ban, PI);
    boxes.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.1, maxZ: z + 0.1 });
  }

  terminal(bag, boxes, (text) => {
    const uv = signs.add(260, 36, flat('#2a5a9a', '#fff', text));
    return (x, y, z, w, h, ry) => sp.add(x, y, z, w, h, uv, ry);
  });

  // --- 壁際の暗がり ---
  const [ac, ag] = makeCanvas(4, 64),
    gr = ag.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, 'rgba(40,32,80,.42)');
  gr.addColorStop(1, 'rgba(40,32,80,0)');
  ag.fillStyle = gr;
  ag.fillRect(0, 0, 4, 64);
  const am = ao.mesh(new THREE.CanvasTexture(ac), true);
  am.renderOrder = 3.5;
  group.add(am);
  const st = skyTexture(evening);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(235, 32, 16),
    new THREE.MeshBasicMaterial({
      map: st,
      color: new THREE.Color(1.35, 1.38, 1.42),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  dome.position.set(-60, -8, -60);
  dome.renderOrder = 4;
  group.add(dome);

  const cut = (g: THREE.BufferGeometry, m: THREE.Material, order: number) =>
      splitByArea(g, 45).map((q) => {
        const o = new THREE.Mesh(q, m);
        o.castShadow = o.receiveShadow = true;
        o.renderOrder = order;
        return o;
      }),
    lf = leaf.mesh(),
    // 壁の庇や看板の枠など、遠くでは見分けられない細かい箱
    trim = cut(bag.build(), painted(new THREE.MeshLambertMaterial({ vertexColors: true })), 2),
    pics = [
      sp.mesh(signs.texture(), false, true),
      hp.mesh(hero.texture(), false, true),
      marks.panels.mesh(marks.texture(), false, true),
    ];
  for (const q of pics) q.renderOrder = 1;
  group.add(...trim, ...cut(lf.geometry, lf.material as THREE.Material, 2), ...pics);

  const train = (stripe: number, n: number) => {
    const t = new GeoBag(false, false);
    for (let i = 0; i < n; i++) {
      const z = -i * 20;
      t.box(2.9, 2.9, 19.5, 0xc9ced0, { p: [0, 1.75, z] })
        .box(2.94, 0.32, 19.5, stripe, { p: [0, 1.0, z] })
        .box(2.94, 0.18, 19.5, stripe, { p: [0, 2.95, z] })
        .box(2.5, 0.25, 19, 0x9aa0a2, { p: [0, 3.3, z] });
      for (let q = -4; q <= 4; q++) t.box(2.96, 0.85, 1.35, 0x26323c, { p: [0, 2.1, z + q * 2.1] });
    }
    return new THREE.Mesh(t.build(), painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.6));
  };
  const yellow = train(0xf2c21c, 5),
    green = train(0x6fbf44, 6);
  green.rotation.y = yellow.rotation.y = PI / 2;
  group.add(yellow, green);

  // --- 車。中央通りを南北に流れる（左側通行）---
  const cars = Array.from({ length: 9 }, (_, i) => {
    const x = lanesX[i % 6],
      d = i % 6 < 3 ? -1 : 1;
    const box: Box = { minX: x - 0.9, maxX: x + 0.9, minZ: 0, maxZ: 0, moving: true };
    boxes.push(box);
    return { x, d, z: -170 + Math.floor(i / 6) * 62 + (i % 6) * 7, v: 0, kind: i % 5 === 4 ? 1 : 0, box };
  });
  const CAR = [0x3a4666, 0xfaf4e6, 0xd85a4a, 0xa8b4c4, 0x3a6ab0, 0xf0b820, 0xfaf4e6, 0x6aa080],
    carMat = new THREE.MeshLambertMaterial({ vertexColors: true }),
    o = new THREE.Object3D(),
    c3 = new THREE.Color();
  // 1台ごとの色は、白い車体だけに掛ける。灯火や窓は元の色のまま
  carMat.userData.key = 'car';
  carMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\nif (min(color.r, min(color.g, color.b)) < .97) vColor.rgb = color.rgb;',
    );
  };
  painted(carMat, 0.6);
  /** 止めてある車 [x, z, 色] */
  const parked: { x: number; z: number; tint: number; kind: number; turn: number }[] = (
    [
      [28.6, -36, 0xf0b820],
      [28.6, -42.5, 0x3a4666],
      [28.6, -49, 0xf0b820],
      [28.6, -55.5, 0x3a4666],
    ] as const
  ).map(([x, z, tint]) => {
    boxes.push({ minX: x - 1, maxX: x + 1, minZ: z - 2.3, maxZ: z + 2.3 });
    return { x, z, tint, kind: 3, turn: 0 };
  });
  // 通りの端に寄せて止めた車
  for (const [x, tint, kind] of [
    [-22, 0xfaf4e6, 1],
    [-34, 0xa8b4c4, 0],
    [-55, 0x3a6ab0, 1],
    [-68, 0xd85a4a, 0],
  ] as const) {
    boxes.push({ minX: x - 2.3, maxX: x + 2.3, minZ: -84.6, maxZ: -82.6 });
    parked.push({ x, z: -83.6, tint, kind, turn: -PI / 2 });
  }
  const traffic = new Traffic(boxes);
  /** [車の形][近いか遠いか]。形は 0 乗用車、1 配送車、2 バス、3 タクシー */
  const bus = busGeometry();
  const carMesh = [0, 1, 2, 3].map((k) =>
    [false, true].map((far) => {
      const m = new THREE.InstancedMesh(
        k === 2 ? bus : carGeometry(k === 1, far, k === 3),
        carMat,
        cars.length + parked.length + traffic.cars.length,
      );
      m.frustumCulled = false;
      m.setColorAt(0, c3.set(0xffffff));
      group.add(m);
      return m;
    }),
  );
  /** 冒頭の、人も車もいない夜 */
  let hushed = false;
  const drawCars = (v?: View) => {
    if (hushed) {
      for (const m of carMesh.flat()) m.visible = false;
      return;
    }
    const n = new Map<THREE.InstancedMesh, number>(carMesh.flat().map((m) => [m, 0]));
    const put = (x: number, z: number, turn: number, kind: number, tint: number) => {
      const dx = x - (v?.x ?? 0),
        dz = z - (v?.z ?? 0),
        ahead = v ? dx * v.fx + dz * v.fz : 0;
      if (v && (ahead < -6 || Math.abs(dx * v.fz - dz * v.fx) > Math.max(0, ahead) * v.wide + 6)) return;
      const m = carMesh[kind][Math.hypot(dx, dz) < 12 ? 0 : 1],
        i = n.get(m)!;
      o.position.set(x, 0, z);
      o.rotation.set(0, turn, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c3.set(tint));
      n.set(m, i + 1);
    };
    cars.forEach((c, i) => put(c.x, c.z, c.d > 0 ? 0 : PI, c.kind, CAR[i % CAR.length]));
    for (const c of traffic.cars) put(c.x, c.z, c.turn, c.kind, c.tint);
    for (const c of parked) put(c.x, c.z, c.turn, c.kind, c.tint);
    for (const [m, k] of n) {
      m.count = k;
      m.visible = k > 0;
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    }
  };

  // --- 通行人。1人ずつ歩みの位相を持ち、進んだ距離に合わせて足を運ぶ ---
  const N = 26,
    LOOK = ['walk1', 'walk2', 'walk3', 'walk1'];
  const people = ['walk1', 'walk2', 'walk3'].flatMap((k) => {
    const { near, far, map, bones, go } = walkerGeometry(k),
      mat = walkerMaterial(map, bones);
    return [near, far].map((q) => {
      const g = q.clone(),
        step = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
      step.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aWalk', step);
      g.userData = {};
      const a = new THREE.InstancedMesh(g, mat, N);
      a.setColorAt(0, c3.set(0xffffff)); // 後から色を足すと、塗りの作り直しで止まる
      a.userData = { step, go };
      a.receiveShadow = true;
      a.frustumCulled = false;
      group.add(a);
      if (q === near) group.add(walkerCaster(a, bones, far));
      return a;
    });
  });
  // 同じ服でも少しずつ明るさと色味を変える
  const TINT = [0xffffff, 0xeee4f0, 0xf4e8dc, 0xdce4ec, 0xf0e6dc, 0xffffff, 0xe4ecec];
  type Walk = {
    ax: number;
    az: number;
    dx: number;
    dz: number;
    len: number;
    s: number;
    v: number;
    ph: number;
    /** 1 は中央通り、2 は横の通りの信号で渡る */ cross?: 1 | 2;
    /** 主人公をよけて、横へずれた幅 */ dodge: number;
    /** 立ち止まり具合 */ still: number;
  };
  /** [x0, z0, x1, z1, 道幅, 信号で渡る] */
  const WAY: [number, number, number, number, number, (1 | 2)?][] = [
    [-14.4, -22, -14.4, -79, 2.8],
    [4, 12, 4, -20, 7],
    [-15, -80, -76, -80, 2.4],
    [-82, -83.2, -97, -83.2, 2],
    [-14.2, -22, -14.2, -79, 3],
    [-4, 11, -14.4, -22, 3],
    [28, -101, -60, -101, 2],
    [-99, -84.8, -99, -99.4, 3, 2],
    [-103, 8, -103, -78, 4],
    [-133, -30, -133, -80, 3],
    [-103, -106, -103, -180, 4],
    [-134, -104, -134, -180, 4],
    [-106, -103, -130.5, -103, 3.4, 1],
    [-106, -80, -130.5, -80, 3.4, 1],
    [-148.5, -136, -148.5, -112.5, 1],
    [-150, -125, -163, -125, 2],
    [-163, -117.6, -150, -117.6, 1.4],
  ];
  const walkers: Walk[] = Array.from({ length: N }, (_, i) => {
    const [x0, z0, x1, z1, w, cross] = WAY[i % WAY.length],
      back = R() < 0.5,
      l = Math.hypot(x1 - x0, z1 - z0),
      dx = (x1 - x0) / l,
      dz = (z1 - z0) / l,
      q = (R() - 0.5) * w;
    return {
      ax: (back ? x1 : x0) + dz * q,
      az: (back ? z1 : z0) - dx * q,
      dx: back ? -dx : dx,
      dz: back ? -dz : dz,
      len: l,
      s: R() * l,
      v: 1.0 + R() * 0.6,
      ph: R() * 9,
      cross,
      dodge: 0,
      still: 0,
    };
  });
  const CYCLE = 26,
    RED = 14;
  let clock = 3;
  const night = () => {
    dome.material.color.setRGB(0.05, 0.065, 0.17);
    nightSky(group);
    hushed = true;
    for (const { material: m } of pics)
      if (m instanceof THREE.MeshLambertMaterial) {
        m.emissiveMap = m.map;
        m.emissive.setScalar(0.85);
        m.needsUpdate = true;
      }
  };
  return {
    night,
    group,
    boxes,
    ground,
    update(t, dt, cam) {
      const p: View = cam ?? { x: 0, z: 0, px: 0, pz: 0, wide: 2, fx: 0, fz: -1 };
      clock = (clock + dt) % CYCLE;
      // 遠くの細かい箱は省く。戦いの間は、もっと手前から
      for (const m of trim) {
        const { center: q, radius: r } = m.geometry.boundingSphere!;
        m.visible = Math.hypot(q.x - (p.ring?.x ?? p.x), q.z - (p.ring?.z ?? p.z)) - r < (p.ring ? 40 : 70);
      }
      const inRoad = p.px > ROAD.x0 - 0.6 && p.px < ROAD.x1 + 0.6 && CROSS.some((z) => Math.abs(p.pz - z) < 6),
        go = clock > RED + 1.5 && clock < CYCLE - 2 && !inRoad,
        ped = clock < RED - 3,
        side = clock > RED + 1.5 && clock < CYCLE - 3;
      pedG.forEach((m) => {
        m.visible = ped;
      });
      pedR.forEach((m) => {
        m.visible = !ped;
      });
      carG.forEach((m) => {
        m.visible = clock > RED + 1.5 && clock < CYCLE - 2;
      });
      carR.forEach((m, i) => {
        m.visible = !carG[i].visible;
      });
      for (const c of cars) {
        // 停止線、前の車、目の前の人で止まる
        let gap = 99;
        const line = c.d < 0 ? -74.6 : -108.6,
          q = (line - c.z) * c.d - 2.4;
        if (!go && q > -1.2) gap = Math.min(gap, q);
        for (const e of cars)
          if (e !== c && e.x === c.x) {
            const g = (e.z - c.z) * c.d;
            if (g > 0) gap = Math.min(gap, g - 6.2);
          }
        if (Math.abs(p.px - c.x) < 1.9) {
          const g = (p.pz - c.z) * c.d;
          if (g > 0) gap = Math.min(gap, g - 4);
        }
        const want = Math.max(0, Math.min(10, gap * 1.3));
        c.v += Math.max(-14 * dt, Math.min(4 * dt, want - c.v));
        c.z += c.v * c.d * dt;
        if (c.d < 0 && c.z < -215) c.z = 60;
        if (c.d > 0 && c.z > 60) c.z = -215;
        const h = c.kind ? 2.7 : 2.2;
        c.box.minZ = c.z - h;
        c.box.maxZ = c.z + h;
      }
      // 横の通りは、中央通りが赤の間だけ進む
      traffic.update(dt, clock < RED - 4, p.px, p.pz);
      drawCars(cam);
      const run = (m: THREE.Mesh, s: number, z: number) => {
        m.position.set(s, 7.1, z);
        m.visible = s > -300 && s < 60;
      };
      run(yellow, ((t * 13) % 520) - 300, RZ - 2);
      run(green, 160 - ((t * 11 + 200) % 520), RZ + 2);
      hall.update(t, p.px);
      const floor = floorAt(p.px, p.pz),
        n = people.map(() => 0),
        { fx, fz } = p,
        fl = 1;
      walkers.forEach((w, i) => {
        if (hushed) return;
        // 正面から来た人は、主人公の手前で横へよける
        const fx0 = p.px - (w.ax + w.dx * w.s),
          fz0 = p.pz - (w.az + w.dz * w.s),
          lead = fx0 * w.dx + fz0 * w.dz,
          off = fx0 * w.dz - fz0 * w.dx,
          near = lead > -0.8 && lead < 2.4 && Math.abs(off) < 0.75;
        w.dodge += ((near ? (off > 0 ? off - 0.8 : off + 0.8) : 0) - w.dodge) * (1 - Math.exp(-4 * dt));
        const green = w.cross === 2 ? side : ped,
          wait = w.cross && !green && w.s < 1.6;
        if (!wait) w.s += w.v * (w.cross && !green ? 1.8 : 1) * dt;
        if (w.s > w.len) w.s = 0;
        w.still += ((wait ? 1 : 0) - w.still) * (1 - Math.exp(-7 * dt));
        const x = w.ax + w.dx * w.s + w.dz * w.dodge,
          z = w.az + w.dz * w.s - w.dx * w.dodge;
        if (inHall(p.px, p.pz) ? floor > 3 && inHall(x, z) : false) return;
        if (p.ring && Math.hypot(x - p.ring.x, z - p.ring.z) < CLEAR_R) return;
        // 会話の間に、カメラの目の前を横切らない
        if (cam && Math.hypot(x - p.x, z - p.z) < 1.7) return;
        // 戦いの間は、通行人を少なく粗くして、戦う人たちに描画を回す
        if (Math.hypot(x - p.x, z - p.z) > (p.ring ? 22 : 34) || Math.hypot(x - p.px, z - p.pz) < (p.hush ? 3.6 : 0.7))
          return;
        const ahead = ((x - p.x) * fx + (z - p.z) * fz) / fl;
        if (cam && (ahead < -1 || Math.abs((x - p.x) * fz - (z - p.z) * fx) / fl > ahead * p.wide + 1.6)) return; // 画面の外は描かない

        o.position.set(x, 0, z);
        o.rotation.set(0, Math.atan2(w.dx, w.dz), 0);
        o.scale.setScalar(0.94 + (i % 5) * 0.035);
        o.updateMatrix();
        const size = 0.94 + (i % 5) * 0.035,
          j = ['walk1', 'walk2', 'walk3'].indexOf(LOOK[i % 4]) * 2 + (ahead < 3.5 && !p.ring ? 0 : 1),
          a = people[j];
        (a.userData.step as THREE.InstancedBufferAttribute).setXY(
          n[j],
          (w.s / (a.userData.go * size) + w.ph) % 1,
          w.still,
        );
        a.setMatrixAt(n[j], o.matrix);
        a.setColorAt(n[j]++, c3.set(TINT[i % TINT.length]));
      });
      people.forEach((a, k) => {
        a.count = n[k];
        a.visible = n[k] > 0;
        a.instanceMatrix.needsUpdate = true;
        a.userData.step.needsUpdate = true;
        if (a.instanceColor) a.instanceColor.needsUpdate = true;
      });
    },
    dispose() {
      disposeGroup(group);
      city.dispose();
      void def;
    },
  };
}
