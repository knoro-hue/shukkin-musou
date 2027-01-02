import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBag } from '../render/geo';
import { painted } from '../render/paint';
import { disposeGroup } from './panels';

/** 乗り場の姿。hall は3階、front は18階の受付前、top は最上階 */
export type Landing = 'hall' | 'front' | 'top';
/** 1階ぶんの高さ（m）と、扉の片側の幅 */
const STOREY = 4.2,
  LEAF = 0.74,
  /** かごの半分の幅・奥・高さ */ CAB = { w: 1.2, back: -2.35, h: 2.62 };
const LOOK: Record<Landing, { wall: number; floor: number; line: number; sign: string; ink: string }> = {
  hall: { wall: 0x2a3242, floor: 0x8f98a6, line: 0x59d8ff, sign: '#141c2a', ink: '#a8e8ff' },
  front: { wall: 0xe9ecf1, floor: 0xc9ced6, line: 0x2f569c, sign: '#22437f', ink: '#ffffff' },
  top: { wall: 0x3a1c24, floor: 0x5c2a34, line: 0xd8a850, sign: '#240f16', ink: '#f0d090' },
};

/** canvas に描いた絵 */
function picture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!,
    t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const paint = (f = draw) => {
    f(g);
    t.needsUpdate = true;
  };
  paint();
  return { t, paint };
}

/**
 * エレベーターの映像に使う、小さな舞台。乗り場と、奥がガラスのかごと、外の街。
 * 扉は z = 0、乗り場は +z、かごは -z。上り下りは、外の街と鉄骨を動かして見せる
 */
export class LiftSet {
  readonly group = new THREE.Group();
  private leaves: THREE.Mesh[] = [];
  private cab = new THREE.Group();
  private town = new THREE.Group();
  private beams: THREE.Mesh;
  private lands: Partial<Record<Landing, THREE.Group>> = {};
  private led = picture(256, 96, () => {});
  private shown = '';

  constructor(
    private evening: boolean,
    landings: [Landing, string, string][],
  ) {
    for (const [k, big, small] of landings) {
      this.lands[k] = this.landing(k, big, small);
      this.group.add(this.lands[k]!);
    }
    // --- かご ---
    const { w, back, h } = CAB,
      d = -back,
      mid = back / 2,
      b = new GeoBag(false, false)
        .box(w * 2, 0.06, d, 0x4a505c, { p: [0, -0.03, mid] })
        .box(w * 2, 0.06, d, 0xdfe3e8, { p: [0, h, mid] });
    for (const s of [-1, 1]) {
      b.box(0.06, h, d, 0xaeb6c2, { p: [s * w, h / 2, mid] })
        .box(0.02, 0.9, d, 0x8b6a4c, { p: [s * (w - 0.035), 0.45, mid] })
        .box(0.05, 0.05, d - 0.3, 0xe6e9ee, { p: [s * (w - 0.1), 0.95, mid] })
        .box(0.09, h, 0.09, 0x6c7686, { p: [s * (w - 0.04), h / 2, back] });
    }
    for (const y of [0.06, 0.98, h - 0.34]) b.box(w * 2, 0.07, 0.07, 0x8c96a6, { p: [0, y, back] });
    b.box(0.05, h, 0.05, 0x6c7686, { p: [0, h / 2, back - 0.02] }).box(w * 2, 0.36, 0.05, 0x1a2130, {
      p: [0, h - 0.17, back + 0.01],
    });
    const glow = new GeoBag(false, false).box(1.5, 0.02, 1.5, 0xffffff, { p: [0, h - 0.04, mid] });
    this.cab.add(this.solid(b), this.flat(glow));
    // 行き先のボタン。押した階だけ光る
    const keys = new GeoBag(false, false),
      lit = new GeoBag(false, false);
    keys.box(0.02, 0.9, 0.26, 0x2a303c, { p: [w - 0.05, 1.3, -0.5] });
    for (let i = 0; i < 12; i++)
      (i === 10 ? lit : keys).box(0.02, 0.05, 0.05, i === 10 ? 0xffd070 : 0xc8ced8, {
        p: [w - 0.065, 0.98 + Math.floor(i / 2) * 0.12, -0.45 - (i % 2) * 0.1],
      });
    this.cab.add(this.solid(keys), this.flat(lit));
    this.cab.add(this.plate(0.74, 0.28, 0, h - 0.17, back + 0.04));
    this.group.add(this.cab);

    // --- 扉。中は銀、合わせ目に細い線 ---
    for (const s of [-1, 1]) {
      const g = new GeoBag(false, false)
          .box(LEAF, 2.36, 0.05, 0xc2c8d2, { p: [0, 1.18, 0] })
          .box(0.02, 2.36, 0.06, 0x59616e, { p: [(-s * LEAF) / 2, 1.18, 0] })
          .box(LEAF, 0.02, 0.056, 0x8f98a6, { p: [0, 1.0, 0] }),
        m = this.solid(g);
      m.userData.s = s;
      this.leaves.push(m);
      this.group.add(m);
    }

    // --- 外。空は動かさず、街と、昇降路の鉄骨だけが流れる ---
    const sky = picture(8, 256, (g) => {
      const q = g.createLinearGradient(0, 0, 0, 256);
      (evening ? ['#3a3c78', '#c8788c', '#ffc890'] : ['#5aa0e4', '#a8d4f6', '#eef7fd']).forEach((c, i) =>
        q.addColorStop(i / 2, c),
      );
      g.fillStyle = q;
      g.fillRect(0, 0, 8, 256);
    });
    const dome = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 200),
      new THREE.MeshBasicMaterial({ map: sky.t, fog: false }),
    );
    dome.position.set(0, 30, -170);
    const wins = picture(64, 64, (g) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 4; i++)
        for (let k = 0; k < 4; k++) {
          g.fillStyle = evening && (i * 3 + k * 5) % 7 < 3 ? '#fff0b0' : evening ? '#5a5a80' : '#8fb0cc';
          g.fillRect(i * 16 + 3, k * 16 + 3, 10, 8);
        }
    });
    wins.t.wrapS = wins.t.wrapT = THREE.RepeatWrapping;
    const L: THREE.BufferGeometry[] = [],
      c = new THREE.Color(),
      tint = evening
        ? [0x8a6a80, 0xa07a80, 0x6a5c80, 0xb08880, 0x786a88]
        : [0xdfe6ee, 0xc8d2de, 0xeee4d8, 0xb8c8d8, 0xd8d8e0];
    for (let i = 0; i < 46; i++) {
      const r = (n: number) => ((i * 7919 + n * 104729) % 1000) / 1000,
        z = -(16 + (i % 6) * 15 + r(1) * 8),
        bw = 7 + r(2) * 9,
        bh = 14 + r(3) * 44 + (i % 6) * 5,
        x = (r(4) - 0.5) * (40 + -z * 1.5),
        g = new THREE.BoxGeometry(bw, bh, 8),
        uv = g.attributes.uv,
        col = new Float32Array(uv.count * 3);
      c.set(tint[i % tint.length]);
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, (uv.getX(k) * (k < 8 ? 8 : bw)) / 6, (uv.getY(k) * bh) / 6);
        c.toArray(col, k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.translate(x, bh / 2, z);
      L.push(g);
    }
    const ground = new THREE.BoxGeometry(400, 0.1, 160),
      dark = new Float32Array(ground.attributes.position.count * 3).fill(evening ? 0.2 : 0.42);
    ground.setAttribute('color', new THREE.BufferAttribute(dark, 3));
    ground.translate(0, 0, -90);
    (ground.attributes.uv as THREE.BufferAttribute).array.fill(0);
    L.push(ground);
    this.town.add(
      new THREE.Mesh(mergeGeometries(L), new THREE.MeshBasicMaterial({ map: wins.t, vertexColors: true, fog: false })),
    );
    L.forEach((g) => g.dispose());
    const steel = new GeoBag(false, false);
    for (let i = -2; i < 4; i++) steel.box(3.6, 0.3, 0.12, 0x3a4250, { p: [0, i * STOREY, -2.9] });
    this.beams = this.solid(steel);
    const posts = new GeoBag(false, false);
    for (const s of [-1, 1]) posts.box(0.12, 30, 0.14, 0x3a4250, { p: [s * 1.5, 0, -2.95] });
    this.cab.add(dome, this.town, this.beams, this.solid(posts));
  }
  private solid(b: GeoBag) {
    return new THREE.Mesh(b.build(), painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.4));
  }
  private flat(b: GeoBag) {
    return new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  }
  /** 階の数字が出る板 */
  private plate(w: number, h: number, x: number, y: number, z: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.led.t }));
    m.position.set(x, y, z);
    return m;
  }
  /** 扉の外の、1つの階 */
  private landing(k: Landing, big: string, small: string) {
    const c = LOOK[k],
      g = new THREE.Group(),
      H = 3.3,
      gap = LEAF * 2,
      b = new GeoBag(false, false)
        .box(12, 0.06, 9, c.floor, { p: [0, -0.03, 4.5] })
        .box(12, 0.06, 9, k === 'front' ? 0xf2f4f7 : 0x1c2230, { p: [0, H, 4.5] })
        .box(12, H - 2.36, 0.12, c.wall, { p: [0, (H + 2.36) / 2, 0.1] });
    for (const s of [-1, 1]) {
      const w = 6 - gap / 2;
      b.box(w, 2.36, 0.12, c.wall, { p: [s * (gap / 2 + w / 2), 1.18, 0.1] })
        .box(0.1, 2.46, 0.2, 0x5d6676, { p: [s * (gap / 2 + 0.05), 1.2, 0.12] })
        // 隣の基
        .box(1.5, 2.3, 0.02, 0xa8b0bc, { p: [s * 2.9, 1.15, 0.17] })
        .box(0.02, 2.3, 0.03, 0x4a5260, { p: [s * 2.9, 1.15, 0.18] })
        .box(1.7, 0.1, 0.06, 0x5d6676, { p: [s * 2.9, 2.35, 0.18] });
    }
    b.box(gap + 0.2, 0.1, 0.2, 0x5d6676, { p: [0, 2.41, 0.12] });
    const line = new GeoBag(false, false);
    for (const x of [-4.4, 0, 4.4]) line.box(0.1, 0.02, 8, 0xffffff, { p: [x, H - 0.04, 4.5] });
    line
      .box(12, 0.03, 0.03, c.line, { p: [0, 2.62 + 0.42, 0.18] })
      .box(0.1, 0.16, 0.02, 0xffd070, { p: [1.15, 1.15, 0.18] });
    const sign = picture(512, 288, (q) => {
      q.fillStyle = c.sign;
      q.fillRect(0, 0, 512, 288);
      q.fillStyle = c.ink;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.font = '700 150px "Zen Old Mincho", serif';
      q.fillText(big, 256, 112, 470);
      q.font = '700 40px "Zen Kaku Gothic New", sans-serif';
      q.fillText(small, 256, 232, 470);
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.55), new THREE.MeshBasicMaterial({ map: sign.t }));
    s.position.set(-1.5, 1.62, 0.175);
    g.add(this.solid(b), this.flat(line), s, this.plate(0.62, 0.24, 0, 2.66, 0.18));
    return g;
  }
  /** 扉の開き具合。0 で閉じ、1 で開ききる */
  open(k: number) {
    for (const m of this.leaves) m.position.set(m.userData.s * (LEAF / 2 + k * (LEAF - 0.03)), 0, 0);
  }
  /** どの階の乗り場を見せるか。null なら、かごの中（扉と乗り場は写さない） */
  show(k: Landing | null) {
    for (const [id, g] of Object.entries(this.lands)) g.visible = id === k;
    for (const m of this.leaves) m.visible = !!k;
  }
  /** いまいる階。小数でよい。up は上りか下りか、止まっているか */
  at(floor: number, way: number, name = String(Math.round(floor))) {
    const y = -(floor - 1) * STOREY;
    this.town.position.y = y;
    this.beams.position.y = ((y % STOREY) + STOREY) % STOREY;
    const text = `${way > 0 ? '▲' : way < 0 ? '▼' : ''} ${name}`.trim();
    if (text === this.shown) return;
    this.shown = text;
    this.led.paint((g) => {
      g.fillStyle = '#0a0f1a';
      g.fillRect(0, 0, 256, 96);
      g.fillStyle = this.evening ? '#ffb060' : '#7ce4ff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '600 74px "Rajdhani", "Zen Kaku Gothic New", sans-serif';
      g.fillText(text, 128, 52, 240);
    });
  }
  dispose() {
    this.group.removeFromParent();
    disposeGroup(this.group);
  }
}
