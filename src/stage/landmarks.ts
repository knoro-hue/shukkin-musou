import * as THREE from 'three';
import { fitText, makeCanvas } from '../render/textures';
import { overlay, painted } from '../render/paint';
import { photoTexture } from '../render/photo';
import { seeded } from './facade';

type G = CanvasRenderingContext2D;
const cloud = (g: G, x: number, y: number, s: number, r: () => number, a: number) => {
  for (let j = 0; j < 22; j++) {
    const px = x + (r() - 0.5) * s * 4,
      py = y + (r() - 0.5) * s * 1.1,
      pr = s * (0.25 + r() * 0.6),
      c = g.createRadialGradient(px, py, 0, px, py, pr);
    c.addColorStop(0, `rgba(244,246,240,${a})`);
    c.addColorStop(1, 'rgba(244,246,240,0)');
    g.fillStyle = c;
    g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
};

/** 空と向かいの看板が映り込む、黒い桟のガラス壁（職場ビル） */
export function mirrorGlass(g: G, w: number, h: number, nx = 16, ny = 17) {
  const r = seeded(41),
    sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3d6796');
  sky.addColorStop(0.55, '#7fa3bd');
  sky.addColorStop(1, '#9fb2b4');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 13; i++) cloud(g, r() * w, h * (0.08 + r() * 0.62), 36 + r() * 52, r, 0.2);
  // 映り込んだ向かい側の街。左右が逆になる
  const T = ['丸源堂', '模型', '買取', '電池', '無線', '基板'],
    C = ['#8c2a2c', '#25395c', '#5e6266', '#7c3a30', '#304a44', '#6d5a3a'];
  if (nx > 8)
    for (let x = -10, i = 0; x < w; i++) {
      const bw = w * (0.12 + r() * 0.1),
        bh = h * (0.12 + r() * 0.17);
      g.fillStyle = ['#39434a', '#4a4844', '#2f3a42', '#55534e'][i % 4];
      g.fillRect(x, h - bh, bw, bh);
      for (let y = h - bh + 8; y < h; y += 15) {
        g.fillStyle = 'rgba(170,190,196,.3)';
        g.fillRect(x + 5, y, bw - 10, 6);
      }
      g.fillStyle = C[i % 6];
      g.fillRect(x + bw * 0.12, h - bh * 0.82, bw * 0.7, bh * 0.4);
      g.save();
      g.translate(x + bw * 0.47, h - bh * 0.62);
      g.scale(-1, 1);
      g.fillStyle = 'rgba(240,232,220,.85)';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, T[i % 6], 0, 0, bw * 0.6, bh * 0.3);
      g.restore();
      x += bw;
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = r();
      if (k < 0.5) {
        g.fillStyle = k < 0.25 ? `rgba(10,20,34,${r() * 0.2})` : `rgba(255,255,255,${r() * 0.09})`;
        g.fillRect((i * w) / nx, (j * h) / ny, w / nx, h / ny);
      }
    }
  for (let i = 0; i <= nx; i++) {
    g.fillStyle = '#10141a';
    g.fillRect((i * w) / nx - 1.5, 0, 3, h);
  }
  for (let j = 0; j <= ny; j++) {
    const y = (j * h) / ny;
    g.fillStyle = '#0e1218';
    g.fillRect(0, y - 3, w, 6);
    g.fillStyle = 'rgba(150,170,184,.5)';
    g.fillRect(0, y + 3, w, 1.5);
  }
}
/** 細い横桟の黒い外装 */
export function louver(g: G, w: number, h: number, base: string, pitch: number, seam: number) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += pitch) {
    g.fillStyle = 'rgba(255,255,255,.075)';
    g.fillRect(0, y, w, 1);
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.fillRect(0, y + pitch * 0.55, w, pitch * 0.4);
  }
  for (let x = 0; x <= w; x += seam) {
    g.fillStyle = 'rgba(0,0,0,.32)';
    g.fillRect(x, 0, 2, h);
  }
  for (let y = 0; y < h; y += h / 6) {
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fillRect(0, y, w, 4);
    g.fillStyle = 'rgba(190,196,206,.3)';
    g.fillRect(0, y + 4, w, 1.5);
  }
  overlay(g, w, h, 'wall', 0.6, 512);
}
/** 縦筋の入った灰色の金属板 */
export function metalPanel(g: G, w: number, h: number) {
  const r = seeded(9),
    gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#b4bcc8');
  gr.addColorStop(1, '#9098a8');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 5) {
    g.fillStyle = 'rgba(0,0,0,.11)';
    g.fillRect(x, 0, 2, h);
    g.fillStyle = 'rgba(255,255,255,.07)';
    g.fillRect(x + 2, 0, 1, h);
  }
  for (let i = 0; i <= 11; i++) {
    const y = (i * h) / 11;
    g.fillStyle = `rgba(255,255,255,${r() * 0.06})`;
    g.fillRect(0, y, w, h / 11);
    g.fillStyle = 'rgba(20,24,30,.55)';
    g.fillRect(0, y, w, 2);
  }
  for (const x of [0.33, 0.67]) {
    g.fillStyle = 'rgba(20,24,30,.4)';
    g.fillRect(w * x, 0, 2, h);
  }
  overlay(g, w, h, 'wall', 0.8, 512);
}
/** 白い縦桟の青緑のガラス塔 */
export function finTower(g: G, w: number, h: number, nx: number, ny: number, seed: number) {
  const r = seeded(seed),
    sky = g.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#6f9fc6');
  sky.addColorStop(0.5, '#8fb6c6');
  sky.addColorStop(1, '#5f8790');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) cloud(g, r() * w, r() * h, 34 + r() * 40, r, 0.16);
  const cw = w / nx,
    ch = h / ny;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = r();
      g.fillStyle = k < 0.2 ? 'rgba(22,48,64,.5)' : k < 0.42 ? 'rgba(210,236,236,.3)' : `rgba(30,70,96,${r() * 0.24})`;
      g.fillRect(i * cw, j * ch, cw, ch);
    }
    g.fillStyle = 'rgba(176,206,204,.85)';
    g.fillRect(0, (j + 0.78) * ch, w, ch * 0.18);
    g.fillStyle = '#e4e8e6';
    g.fillRect(0, (j + 0.96) * ch, w, Math.max(2, ch * 0.07));
    g.fillStyle = 'rgba(20,34,42,.5)';
    g.fillRect(0, j * ch + ch * 0.03, w, 2);
  }
  for (let i = 0; i <= nx; i++) {
    g.fillStyle = '#dfe5e4';
    g.fillRect(i * cw - 1.5, 0, 3, h);
    g.fillStyle = 'rgba(20,40,50,.3)';
    g.fillRect(i * cw + 1.5, 0, 1.5, h);
  }
}
/** 白い帯と青い連続窓の高層ビル。片側の角だけガラス */
export function bandTower(g: G, w: number, h: number) {
  const r = seeded(23),
    n = 26,
    ch = h / n;
  g.fillStyle = '#dcdcd6';
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < n; j++) {
    const y = j * ch;
    g.fillStyle = '#5f93b4';
    g.fillRect(w * 0.24, y + ch * 0.62, w * 0.76, ch * 0.32);
    for (let x = w * 0.24; x < w; x += w * 0.038) {
      g.fillStyle = r() < 0.3 ? 'rgba(22,54,80,.5)' : 'rgba(200,226,236,.25)';
      g.fillRect(x, y + ch * 0.62, w * 0.034, ch * 0.32);
    }
    g.fillStyle = 'rgba(0,0,0,.12)';
    g.fillRect(w * 0.24, y + ch * 0.94, w * 0.76, 1.5);
    for (let x = w * 0.24; x < w; x += w * 0.076) {
      g.fillStyle = 'rgba(0,0,0,.09)';
      g.fillRect(x, y, 1, ch * 0.6);
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `hsl(${204 + r() * 10} ${40 + r() * 14}% ${28 + r() * 32}%)`;
      g.fillRect((i * w * 0.24) / 6, y, (w * 0.24) / 6 - 1.5, ch - 2);
    }
  }
}
/** 御影石の板張り */
export function granite(
  g: G,
  w: number,
  h: number,
  base: string,
  tw: number,
  th: number,
  seed: number,
  name?: [string, string],
) {
  const r = seeded(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += th)
    for (let x = 0; x < w; x += tw) {
      g.fillStyle = r() < 0.5 ? `rgba(60,30,20,${r() * 0.1})` : `rgba(255,240,230,${r() * 0.12})`;
      g.fillRect(x, y, tw, th);
    }
  overlay(g, w, h, 'wall', 0.9, 200);
  g.fillStyle = 'rgba(50,34,30,.5)';
  for (let y = 0; y <= h; y += th) g.fillRect(0, y, w, 1.5);
  for (let x = 0; x <= w; x += tw) g.fillRect(x, 0, 1.5, h);
  if (name)
    for (const [d, c] of [
      [4, 'rgba(40,24,20,.55)'],
      [2, '#6e6c6c'],
      [0, '#f1f3f4'],
    ] as [number, string][]) {
      g.fillStyle = c;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, [...name[0]].join(' '), w / 2 + d, h * 0.37 + d, w * 0.84, h * 0.44);
      fitText(g, name[1], w / 2 + d, h * 0.75 + d, w * 0.8, h * 0.2);
    }
}
/** 駅ビルの2階から上：クリーム色の壁板とアーチの広告枠 */
export function creamWall(
  g: G,
  w: number,
  h: number,
  art: ((g: G, w: number, h: number) => void) | null,
  seed: number,
) {
  granite(g, w, h, '#ded6c0', w / 5, h / 14, seed);
  const x = w * 0.16,
    aw = w * 0.68,
    y = h * 0.34,
    ah = h * 0.6;
  g.fillStyle = '#c3b99f';
  g.beginPath();
  g.moveTo(x - 9, y + ah + 9);
  g.lineTo(x - 9, y);
  g.quadraticCurveTo(w / 2, y - h * 0.15, x + aw + 9, y);
  g.lineTo(x + aw + 9, y + ah + 9);
  g.fill();
  g.fillStyle = '#efe9d6';
  g.beginPath();
  g.moveTo(x, y + ah);
  g.lineTo(x, y + 4);
  g.quadraticCurveTo(w / 2, y - h * 0.125, x + aw, y + 4);
  g.lineTo(x + aw, y + ah);
  g.fill();
  if (art) {
    g.save();
    g.translate(x + aw * 0.07, y + h * 0.02);
    art(g, aw * 0.86, ah - h * 0.03);
    g.restore();
  } else
    for (let j = 0; j < 3; j++) {
      g.fillStyle = '#5d7f94';
      g.fillRect(x + aw * 0.12, y + 14 + j * ah * 0.31, aw * 0.76, ah * 0.22);
      g.fillStyle = '#d8d6cc';
      g.fillRect(w / 2 - 2, y + 14 + j * ah * 0.31, 4, ah * 0.22);
    }
}
/** 各階に青い案内板が並ぶ、角の丸い雑居ビル */
export function floorSigns(g: G, w: number, h: number) {
  const T = [
      '8F 基板・工具',
      '7F ゲーム機修理',
      '6F 自作PC',
      '5F 中古パソコン',
      '4F 映像機材',
      '3F カメラ・時計',
      '2F スマホ買取',
    ],
    top = h * 0.3;
  g.fillStyle = '#dfe1df';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f6fc4';
  g.fillRect(0, 0, w, top - 10);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, 'デンパ館', w / 2, top * 0.6, w * 0.8, top * 0.34);
  g.beginPath();
  g.arc(w / 2, top * 0.24, top * 0.14, 0, 7);
  g.fill();
  g.fillStyle = '#1f6fc4';
  fitText(g, '電', w / 2, top * 0.25, 60, top * 0.17);
  T.forEach((t, i) => {
    const fh = (h - top) / 7,
      y = top + i * fh,
      gr = g.createLinearGradient(0, y, 0, y + fh * 0.45);
    gr.addColorStop(0, '#8aa7b6');
    gr.addColorStop(1, '#40545f');
    g.fillStyle = gr;
    g.fillRect(0, y, w, fh * 0.46);
    g.fillStyle = '#2f8ad4';
    g.fillRect(8, y + fh * 0.48, w * 0.62, fh * 0.4);
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    fitText(g, t, 18, y + fh * 0.69, w * 0.56, fh * 0.28);
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(0, y + fh - 3, w, 3);
  });
}

/** 葉の絵を貼った小さな板をたくさん重ねる植え込み。光は玉の外向きに受けさせて丸く見せる */
export class Leaves {
  private pos: number[] = [];
  private uv: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  constructor(private r: () => number) {}
  card(x: number, y: number, z: number, s: number, n: THREE.Vector3, tint: number) {
    const a = this.r() * Math.PI,
      b = (this.r() - 0.5) * 1.6,
      u = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
      v = new THREE.Vector3(-Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)),
      k = this.pos.length / 3;
    const q = Math.floor(this.r() * 4),
      u0 = (q % 2) / 2,
      v0 = Math.floor(q / 2) / 2;
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      this.pos.push(x + (u.x * i + v.x * j) * s, y + v.y * j * s, z + (u.z * i + v.z * j) * s);
      this.uv.push(u0 + (i + 1) / 4, v0 + (j + 1) / 4);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(tint, tint, tint * 0.94);
    }
    this.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** 楕円の玉 */
  ball(x: number, y: number, z: number, rx: number, ry: number, n: number, s: number) {
    for (let i = 0; i < n; i++) {
      const t = Math.acos(1 - 2 * ((i + 0.5) / n)),
        p = i * 2.4,
        d = new THREE.Vector3(Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)),
        k = 0.8 + this.r() * 0.2;
      this.card(
        x + d.x * rx * k,
        y + d.y * ry * k,
        z + d.z * rx * k,
        s * (0.8 + this.r() * 0.4),
        d,
        0.72 + d.y * 0.22 + this.r() * 0.16,
      );
    }
  }
  /** もこもこと丸い葉のかたまりを重ねた街路樹 */
  tree(x: number, z: number, h: number, rad: number) {
    this.ball(x, h * 0.68, z, rad * 1.02, h * 0.2, 74, 0.52);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + x,
        q = rad * 0.72;
      this.ball(x + Math.cos(a) * q, h * (0.5 + (i % 2) * 0.12), z + Math.sin(a) * q, rad * 0.62, h * 0.12, 24, 0.44);
    }
    this.ball(x + 0.2, h * 0.88, z, rad * 0.6, h * 0.1, 26, 0.42);
  }
  hedge(x0: number, x1: number, z: number, h: number, d: number) {
    const n = Math.round((x1 - x0) * 13);
    for (let i = 0; i < n; i++) {
      const top = this.r() < 0.45,
        f = this.r() < 0.7 ? 1 : -1;
      this.card(
        x0 + this.r() * (x1 - x0),
        top ? h : this.r() * h,
        z + (top ? (this.r() - 0.5) * d : (f * d) / 2),
        0.24,
        new THREE.Vector3(0, top ? 1 : 0.35, top ? 0 : f).normalize(),
        0.7 + this.r() * 0.3,
      );
    }
  }
  mesh() {
    const [c, g] = makeCanvas(256, 256),
      r = this.r;
    for (let q = 0; q < 4; q++)
      for (let i = 0; i < 95; i++) {
        const a = r() * 6.28,
          d = Math.sqrt(r()) * 50,
          x = 64 + (q % 2) * 128 + Math.cos(a) * d,
          y = 64 + Math.floor(q / 2) * 128 + Math.sin(a) * d;
        g.fillStyle = `hsl(${88 + r() * 34 - (i / 95) * 14} ${46 + r() * 20}% ${22 + (i / 95) * 30 + r() * 8}%)`;
        g.beginPath();
        g.ellipse(x, y, 10, 5, r() * 3.14, 0, 7);
        g.fill();
      }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    b.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    b.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    b.setIndex(this.idx);
    // 裏側でも外向きの法線のまま光らせる
    const m = new THREE.MeshLambertMaterial({ map: t, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      );
    };
    painted(m, 0, { flat: true });
    const k = new THREE.Mesh(b, m);
    k.castShadow = k.receiveShadow = true;
    return k;
  }
}

/** 石畳。1枚の模様を実寸で繰り返し、区画ごとに色を掛ける */
export class Paving {
  private pos: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();
  poly(p: [number, number][], y: number, color: number) {
    const n = this.pos.length / 3;
    this.c.set(color);
    for (const [x, z] of p) {
      this.pos.push(x, y, z);
      this.uv.push(x / 2.4, z / 2.4);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    for (let i = 1; i < p.length - 1; i++) this.idx.push(n, n + i, n + i + 1);
    return this;
  }
  rect(x0: number, x1: number, z0: number, z1: number, y: number, color: number) {
    return this.poly(
      [
        [x0, z1],
        [x1, z1],
        [x1, z0],
        [x0, z0],
      ],
      y,
      color,
    );
  }
  mesh() {
    const t = photoTexture('pavers'),
      b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    b.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    b.setIndex(this.idx);
    b.computeVertexNormals();
    const m = new THREE.Mesh(
      b,
      painted(new THREE.MeshLambertMaterial({ map: t, vertexColors: true }), 0.9, { relief: 'pavers' }),
    );
    m.receiveShadow = true;
    return m;
  }
}
