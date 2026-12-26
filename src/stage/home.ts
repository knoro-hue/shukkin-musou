import * as THREE from 'three';
import type { StageDef } from '../config/stages';
import { GeoBag } from '../render/geo';
import { painted } from '../render/paint';
import { Atlas, fitText, repeatTexture } from '../render/textures';
import { disposeGroup, Panels } from './panels';
import type { Scenery } from './scenery';

/** 自宅の一間。手前(+z)の壁を抜いて、カメラが中を見られるようにする */
export function home(def: StageDef, night: boolean): Scenery {
  const group = new THREE.Group(),
    b = new GeoBag(),
    atlas = new Atlas(1024, 512),
    panels = new Panels(),
    H = def.half,
    back = def.zMin,
    len = def.zMax - back + 4,
    mid = back + len / 2,
    wh = 2.7;
  const wood = repeatTexture(
    (g, s) => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = ['#d8bc98', '#d0b28c', '#dec4a2', '#d4b894'][i];
        g.fillRect(0, (i * s) / 4, s, s / 4);
        g.fillStyle = 'rgba(110,80,50,.3)';
        g.fillRect(0, (i * s) / 4, s, 2);
        g.fillRect((((i * 37) % 100) * s) / 100, (i * s) / 4, 2, s / 4);
      }
    },
    H,
    len / 2,
  );
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, len).rotateX(-Math.PI / 2),
    painted(new THREE.MeshLambertMaterial({ map: wood }), 0.7),
  );
  floor.position.set(0, 0, mid);
  group.add(floor);
  const wall = 0xf4ecdc,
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
  // 敷物・ソファ（左を向いて座る）・低い机
  b.box(2.9, 0.02, 2.3, 0x6f9a7c, { p: [-0.5, 0.01, -1.2] }).box(2.6, 0.022, 2.0, 0x86b092, { p: [-0.5, 0.012, -1.2] });
  b.box(0.62, 0.34, 1.9, 0xd0785a, { p: [0.5, 0.21, -1.2] }).box(0.24, 0.86, 1.9, 0xb8644a, { p: [0.84, 0.43, -1.2] });
  for (const s of [1, -1])
    b.box(0.74, 0.56, 0.2, 0xb8644a, { p: [0.55, 0.28, -1.2 + s * 1.02] }).box(0.13, 0.34, 0.4, 0xf0d890, {
      p: [0.68, 0.56, -1.2 + s * 0.68],
      r: [0, 0, -0.18],
    });
  b.box(0.6, 0.05, 1.1, 0x9a6a40, { p: [-0.95, 0.36, -1.2] });
  for (const x of [-1.2, -0.7]) for (const z of [-1.7, -0.7]) b.box(0.06, 0.35, 0.06, 0x7a5030, { p: [x, 0.17, z] });
  b.box(0.1, 0.12, 0.1, 0xffffff, { p: [-0.9, 0.44, -0.9] })
    .box(0.3, 0.03, 0.22, 0xe85a50, { p: [-1, 0.4, -1.45], r: [0, 0.4, 0] })
    .box(0.2, 0.03, 0.12, 0x30343c, { p: [-0.85, 0.4, -1.2], r: [0, 0.2, 0] });
  // テレビとゲーム機
  b.box(0.45, 0.42, 1.7, 0x8a5a34, { p: [-H + 0.28, 0.21, -1.5] })
    .box(0.07, 0.8, 1.35, 0x20242c, { p: [-H + 0.24, 0.88, -1.5] })
    .box(0.26, 0.07, 0.3, 0xf0f0f0, { p: [-H + 0.34, 0.46, -0.95] });
  // 寝台
  b.box(1.15, 0.34, 2.1, 0x9a6a40, { p: [H - 0.62, 0.17, back + 1.1] })
    .box(1.08, 0.18, 2.0, 0xfafafa, { p: [H - 0.62, 0.42, back + 1.1] })
    .box(1.14, 0.14, 1.35, 0x5a8ac0, { p: [H - 0.62, 0.5, back + 1.45] })
    .box(0.7, 0.13, 0.4, 0xffffff, { p: [H - 0.62, 0.55, back + 0.38], r: [0.12, 0, 0] })
    .box(1.18, 0.7, 0.07, 0x8a5a34, { p: [H - 0.62, 0.35, back + 0.05] });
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
  panels.add(-H + 0.29, 0.88, -1.5, 1.25, 0.7, tv, Math.PI / 2);
  const cal = atlas.add(150, 200, (g, w, h) => {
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
  });
  panels.add(1.55, 1.75, back + 0.02, 0.42, 0.56, cal);
  group.add(
    new THREE.Mesh(b.build(), painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)),
    panels.mesh(atlas.texture()),
  );
  return {
    group,
    boxes: [],
    update() {},
    dispose() {
      disposeGroup(group);
    },
  };
}
