import type { homeTools, Shadow, Steam, Tv } from './suite';
import type { Room } from '../life/room';
import * as THREE from 'three';
import { caster } from '../render/shade';
import { akiba } from './akiba';
import { BOSSES } from '../config/bosses';
import type { StageDef } from '../config/stages';
import { GeoBag } from '../render/geo';
import { toonMaterial } from '../render/materials';
import { painted } from '../render/paint';
import { Atlas, fitText, makeCanvas, repeatTexture } from '../render/textures';
import type { Ground } from './city';
import { home } from './home';
import { office } from './office';
import type { Box } from './collision';
import { disposeGroup, Panels } from './panels';

/** x,z はカメラ、px,pz は主人公 */
export interface View {
  x: number;
  z: number;
  px: number;
  pz: number;
  /** カメラの向き（水平） */ fx: number;
  fz: number;
  /** 画面の半分の幅÷奥行き */ wide: number;
  /** 会話の間。話している人のまわりに、通行人を入れない */ hush?: boolean;
  /** 戦いの場の中心。この周りには人を置かない */ ring?: { x: number; z: number };
}
export interface Scenery {
  group: THREE.Group;
  boxes: Box[];
  /** 自宅の湯気 */ steam?: Steam;
  /** シャワーの磨りガラス越しに見える主人公 */ shadow?: Shadow;
  /** 見ている間だけ、番組が映る画面 */ tv?: Tv | null;
  /** 読む本 */ book?: THREE.Object3D;
  /** 朝の身支度の姿見 */ glass?: THREE.Object3D;
  /** 料理と模型作りの道具 */ tools?: ReturnType<typeof homeTools>;
  /** 猫の世話の道具 */ cares?: Record<'bowl' | 'rod' | 'tip' | 'brush', THREE.Mesh>;
  /** 掛け布団を、人が入った形にする。thick はふくらみの倍率 */ tuck?(on: boolean, thick?: number): void;
  update(t: number, dt: number, v?: View): void;
  dispose(): void;
  /** 実測データの歩ける範囲 */ ground?: Ground;
  /** 天井と明かりを外す。空へ抜ける技に使う */ open?(on: boolean): void;
  /** 戦いの間だけ天井を上げる */ loft?(on: boolean): void;
  /** 空を夜にして、看板を光らせる。元には戻せないので、見終えたら景色ごと作り直す */ night?(): void;
  takeWalker?(x: number, z: number, r: number, peek?: boolean): { look: string; x: number; z: number } | null;
}

function floorMesh(w: number, d: number, x: number, z: number, tex: THREE.Texture, y = 0) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    painted(new THREE.MeshLambertMaterial({ map: tex }), 0.7),
  );
  m.position.set(x, y, z);
  return m;
}
function interior(def: StageDef): Scenery {
  const group = new THREE.Group(),
    boxes: Box[] = [],
    bag = new GeoBag(false, false),
    atlas = new Atlas(1024, 1024),
    panels = new Panels();
  const H = def.half,
    len = def.zMax - def.zMin,
    mid = (def.zMax + def.zMin) / 2,
    top = def.theme === 'top';
  const tile = repeatTexture(
    (g, s) => {
      g.fillStyle = '#6a2430';
      g.fillRect(0, 0, s, s);
      if (top) {
        g.strokeStyle = '#8c3a40';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(s / 2, 6);
        g.lineTo(s - 6, s / 2);
        g.lineTo(s / 2, s - 6);
        g.lineTo(6, s / 2);
        g.closePath();
        g.stroke();
      } else {
        g.fillStyle = '#ae9b80';
        g.fillRect(0, 0, s / 2, s / 2);
        g.fillRect(s / 2, s / 2, s / 2, s / 2);
      }
    },
    H,
    len / 2 + 7,
  );
  // 入口より手前にも床を延ばし、画面下に空白を出さない
  group.add(floorMesh(H * 2, len + 14, 0, mid + 7, tile));

  const wlen = len + 14,
    wmid = mid + 7,
    wall = top ? 0x4a2c2c : 0xf0e4cc,
    trim = top ? 0xc89a40 : 0x7a8a5c,
    wh = top ? 7 : 3.4;
  for (const s of [1, -1]) {
    bag
      .box(0.4, wh, wlen, wall, { p: [s * (H + 0.2), wh / 2, wmid] })
      .box(0.46, 0.18, wlen, trim, { p: [s * (H + 0.2), wh, wmid] })
      .box(0.46, 0.25, wlen, trim, { p: [s * (H + 0.18), 0.12, wmid] });
    for (let z = def.zMax - 3; z > def.zMin; z -= 6) bag.box(0.55, wh, 0.35, trim, { p: [s * (H + 0.14), wh / 2, z] });
  }
  // 天井と入口側の壁は片面だけにして、戦闘中に上や外から見下ろすカメラを遮らない
  const lid = repeatTexture(
    (g, s) => {
      g.fillStyle = top ? '#3a2226' : '#f4ecdc';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = top ? '#5c363a' : '#d4c8b0';
      g.lineWidth = 3;
      g.strokeRect(0, 0, s, s);
      if (!top)
        for (let i = 0; i < 260; i++) {
          g.fillStyle = 'rgba(90,100,106,.22)';
          g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
        }
    },
    H * 1.2,
    wlen * 0.6,
  );
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2, wlen).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: lid, color: 0xf0e8dc }),
  );
  ceil.position.set(0, wh, wmid);
  ceil.userData.roof = true;
  group.add(ceil);
  const lights = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: top ? 0xffc070 : 0xffffff }),
    ),
    rows: [number, number][] = [];
  for (let z = def.zMax - 2; z > def.zMin + 1; z -= 5) for (const s of [1, -1]) rows.push([s * 2.1, z]);
  const li = new THREE.InstancedMesh(lights.geometry, lights.material, rows.length);
  rows.forEach(([x, z], i) =>
    li.setMatrixAt(i, new THREE.Matrix4().makeScale(0.62, 1, 2.4).setPosition(x, wh - 0.02, z)),
  );
  li.frustumCulled = false;
  group.add(li);
  const uvIn = atlas.add(500, 220, (g, w, h) => {
    g.fillStyle = top ? '#4a2c2c' : '#ece0c8';
    g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#dff0fa');
    gr.addColorStop(1, '#8fa6b2');
    g.fillStyle = gr;
    g.fillRect(w * 0.3, h * 0.16, w * 0.4, h * 0.84);
    g.fillStyle = '#4a545c';
    for (const x of [0.29, 0.495, 0.7]) g.fillRect(w * x, h * 0.14, 6, h);
    g.fillRect(w * 0.29, h * 0.12, w * 0.42, 7);
    g.fillStyle = '#1c7a46';
    g.fillRect(w * 0.44, 2, w * 0.12, h * 0.09);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, '出口', w / 2, h * 0.055, w * 0.1, h * 0.07);
  });
  panels.add(0, wh / 2, def.zMax + 1.6, H * 2, wh, uvIn, Math.PI);
  // 奥の壁
  bag.box(H * 2 + 1, wh + 1.5, 0.4, wall, { p: [0, (wh + 1.5) / 2, def.zMin - 0.2] });

  // ポスター（噂の伏線）
  for (const p of def.posters) {
    const uv = atlas.add(200, 260, (g, w, h) => {
      g.fillStyle = '#f6eed8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#c01020';
      g.fillRect(0, 0, w, 40);
      g.fillRect(0, h - 14, w, 14);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, '社 訓', w / 2, 21, w, 28);
      g.fillStyle = '#181010';
      const ls = p.text.split('\n');
      ls.forEach((l, i) => fitText(g, l, w / 2, 145 + (i - (ls.length - 1) / 2) * 58, w - 18, 44));
    });
    panels.add(p.x * (H - 0.06), 1.85, p.z, 1.5, 1.95, uv, (-p.x * Math.PI) / 2);
  }
  // 窓
  for (let z = def.zMax - 6; z > def.zMin + 2; z -= 6)
    for (const s of [1, -1])
      if (!def.posters.some((p) => p.x === s && Math.abs(p.z - z) < 2.6)) {
        bag
          .box(0.08, 1.5, 3, top ? 0x301018 : 0x9ad0f0, { p: [s * (H - 0.02), 1.95, z] })
          .box(0.1, 0.08, 3.1, trim, { p: [s * (H - 0.03), 1.95, z] });
      }
  // 床への蛍光灯の映り込み
  if (!top)
    for (let z = def.zMax - 4; z > def.zMin; z -= 5)
      for (const s of [1, -1]) bag.box(0.5, 0.012, 2.4, 0xfff8e4, { p: [s * 2.1, 0.005, z] });

  const crestMats: THREE.MeshBasicMaterial[] = [];
  let doorPanels: THREE.Mesh | null = null;
  const extra = new THREE.Group();
  group.add(extra);
  if (def.crestDoorZ !== undefined) {
    const z = def.crestDoorZ;
    for (const s of [1, -1]) {
      const w = H - 2.6,
        x = s * (2.6 + w / 2);
      bag
        .box(w, 1.1, 0.3, 0x5a3434, { p: [x, 0.55, z] })
        .box(w, 0.1, 0.4, trim, { p: [x, 1.12, z] })
        .box(0.45, 4.4, 0.45, trim, { p: [s * 2.65, 2.2, z] });
      boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - 0.2, maxZ: z + 0.2 });
    }
    const db = new GeoBag(false, false)
      .box(2.55, 4.1, 0.24, 0x7a2a22, { p: [-1.28, 2.05, 0] })
      .box(2.55, 4.1, 0.24, 0x7a2a22, { p: [1.28, 2.05, 0] })
      .box(0.05, 4.1, 0.27, 0x100808)
      .box(4.8, 0.12, 0.28, trim, { p: [0, 3.6, 0] })
      .box(4.8, 0.12, 0.28, trim, { p: [0, 0.6, 0] });
    doorPanels = new THREE.Mesh(db.build(), toonMaterial());
    doorPanels.position.set(0, 0, z);
    (['M', 'C', 'G'] as const).forEach((l, i) => {
      const [c, k] = makeCanvas(128, 128);
      k.fillStyle = '#fff';
      k.beginPath();
      k.arc(64, 64, 62, 0, 7);
      k.fill();
      k.fillStyle = '#200808';
      k.beginPath();
      k.arc(64, 64, 52, 0, 7);
      k.fill();
      k.fillStyle = '#fff';
      k.textAlign = 'center';
      k.textBaseline = 'middle';
      fitText(k, l, 64, 70, 100, 88);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0x3a3030 });
      m.userData.lit = new THREE.Color(BOSSES[l].accent).multiplyScalar(2.2);
      crestMats.push(m);
      const q = new THREE.Mesh(new THREE.CircleGeometry(0.66, 24), m);
      q.position.set((i - 1) * 1.5, 2.15, 0.16);
      doorPanels!.add(q);
    });
    extra.add(doorPanels);
    // 奥の壁に稟議の大看板
    const uv = atlas.add(300, 300, (g, w) => {
      g.fillStyle = '#20060a';
      g.fillRect(0, 0, w, w);
      g.strokeStyle = '#ff3030';
      g.lineWidth = 16;
      g.beginPath();
      g.arc(w / 2, w / 2, 130, 0, 7);
      g.stroke();
      g.fillStyle = '#ff3030';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, '承認', w / 2, w / 2 + 6, 210, 110);
    });
    panels.add(0, 3.2, def.zMin + 0.05, 4.2, 4.2, uv);
  }
  const things = bag.build();
  group.add(
    new THREE.Mesh(things, painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)),
    caster(new THREE.Mesh(things)),
  );
  group.add(panels.mesh(atlas.texture()));
  const sc: Scenery & { crests: THREE.MeshBasicMaterial[]; door: THREE.Mesh | null } = {
    group,
    boxes,
    crests: crestMats,
    door: doorPanels,
    update() {},
    dispose() {
      disposeGroup(group);
    },
  };
  return sc;
}

export const buildScenery = (
  def: StageDef,
  evening = false,
  room?: Room,
): Scenery & { crests?: THREE.MeshBasicMaterial[]; door?: THREE.Mesh | null } =>
  def.theme === 'akiba'
    ? akiba(def, evening)
    : def.theme === 'home'
      ? home(def, evening, room)
      : def.theme === 'office'
        ? office(def, evening)
        : interior(def);
