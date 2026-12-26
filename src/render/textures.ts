import * as THREE from 'three';

export const GOTHIC =
  '"Hiragino Kaku Gothic StdN","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",sans-serif';
export const MINCHO = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",serif';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
export type UV = [number, number, number, number];

/** 看板・ポスターを1枚のテクスチャへ詰める */
export class Atlas {
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private x = 0;
  private y = 0;
  private row = 0;
  constructor(
    readonly w = 1024,
    readonly h = 2048,
  ) {
    [this.cv, this.g] = makeCanvas(w, h);
  }
  /** 描き終えた全体に手を加える */
  finish(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    draw(this.g, this.w, this.h);
    return this;
  }
  add(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): UV {
    if (this.x + w > this.w) {
      this.x = 0;
      this.y += this.row + 4;
      this.row = 0;
    }
    const { x, y } = this;
    this.g.save();
    this.g.translate(x, y);
    this.g.beginPath();
    this.g.rect(0, 0, w, h);
    this.g.clip();
    draw(this.g, w, h);
    this.g.restore();
    this.x += w + 4;
    this.row = Math.max(this.row, h);
    if (x + w > this.w || y + h > this.h) throw new Error(`画像の置き場が足りません: ${this.w}x${this.h}`);
    return [(x + 1) / this.w, 1 - (y + h - 1) / this.h, (x + w - 1) / this.w, 1 - (y + 1) / this.h];
  }
  texture(): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(this.cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
}

export function fitText(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  font = GOTHIC,
  weight = 900,
) {
  let px = size;
  do {
    g.font = `${weight} ${px}px ${font}`;
    px -= 2;
  } while (g.measureText(s).width > maxW && px > 10);
  g.fillText(s, x, y);
}
export function verticalText(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  top: number,
  h: number,
  maxSize: number,
  font = GOTHIC,
) {
  const ch = [...s],
    size = Math.min(maxSize, (h / ch.length) * 0.95),
    step = h / ch.length;
  g.font = `900 ${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ch.forEach((c, i) => {
    const y = top + step * (i + 0.5);
    if (c === 'ー' || c === '〜') {
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 2);
      g.fillText(c, 0, 0);
      g.restore();
    } else g.fillText(c, x, y);
  });
}

/** 頭文字を、毛筆風の多数の線で描く */
export function brushLetter(letter: 'M' | 'C' | 'G' | 'H', size = 512, color = '#fff'): HTMLCanvasElement {
  const [cv, g] = makeCanvas(size, size);
  type P = [number, number];
  const arc = (a0: number, a1: number): P[] =>
    Array.from({ length: 18 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / 17;
      return [0.5 + Math.cos(a) * 0.32, 0.5 + Math.sin(a) * 0.36];
    });
  const STROKES: Record<string, P[][]> = {
    M: [
      [
        [0.2, 0.9],
        [0.22, 0.12],
      ],
      [
        [0.2, 0.14],
        [0.5, 0.66],
      ],
      [
        [0.5, 0.66],
        [0.8, 0.1],
      ],
      [
        [0.79, 0.12],
        [0.82, 0.92],
      ],
    ],
    C: [arc(-0.75, -5.45)],
    G: [
      arc(-0.75, -5.75),
      [
        [0.55, 0.56],
        [0.86, 0.54],
      ],
      [
        [0.82, 0.54],
        [0.8, 0.88],
      ],
    ],
    H: [
      [
        [0.24, 0.1],
        [0.22, 0.92],
      ],
      [
        [0.78, 0.08],
        [0.8, 0.93],
      ],
      [
        [0.18, 0.52],
        [0.86, 0.47],
      ],
    ],
  };
  g.strokeStyle = color;
  g.lineCap = 'round';
  for (const st of STROKES[letter]) {
    const pts =
      st.length === 2
        ? Array.from({ length: 14 }, (_, i): P => [
            st[0][0] + ((st[1][0] - st[0][0]) * i) / 13,
            st[0][1] + ((st[1][1] - st[0][1]) * i) / 13,
          ])
        : st;
    const n = 46,
      w = size * 0.15;
    for (let b = 0; b < n; b++) {
      const off = (b / (n - 1) - 0.5) * w,
        edge = Math.abs(b / (n - 1) - 0.5) * 2;
      const end = Math.round(pts.length * (1 - Math.random() * 0.28 * (0.35 + edge)));
      g.globalAlpha = 0.65 + Math.random() * 0.35;
      g.lineWidth = size * (0.006 + Math.random() * 0.008);
      g.beginPath();
      for (let i = 0; i < end; i++) {
        const a = pts[Math.max(0, i - 1)],
          c = pts[Math.min(pts.length - 1, i + 1)];
        const dx = c[0] - a[0],
          dy = c[1] - a[1],
          d = Math.hypot(dx, dy) || 1,
          press = 1.12 - (i / pts.length) * 0.32;
        const x = pts[i][0] * size + (-dy / d) * off * press,
          y = pts[i][1] * size + (dx / d) * off * press;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
  }
  g.globalAlpha = 0.9;
  g.fillStyle = color;
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    g.arc(Math.random() * size, Math.random() * size, Math.random() * size * 0.009, 0, 7);
    g.fill();
  }
  return cv;
}

export function repeatTexture(
  draw: (g: CanvasRenderingContext2D, s: number) => void,
  rx: number,
  ry: number,
  size = 128,
): THREE.CanvasTexture {
  const [c, g] = makeCanvas(size, size);
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
