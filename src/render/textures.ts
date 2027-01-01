import * as THREE from 'three';

const GOTHIC =
  '"Hiragino Kaku Gothic StdN","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",sans-serif';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
export type UV = [number, number, number, number];

/** 看板・ポスターを1枚のテクスチャへ詰める */
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
export class Atlas {
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private x = 0;
  private y = 0;
  private row = 0;
  /** 描いた手順。下絵を手放した後、描き直すときに使う */
  private made: { x: number; y: number; w: number; h: number; draw: Draw }[] = [];
  private static live = new Set<WeakRef<Atlas>>();
  private tex: THREE.CanvasTexture | null = null;
  constructor(
    readonly w = 1024,
    readonly h = 2048,
  ) {
    [this.cv, this.g] = makeCanvas(w, h);
    Atlas.live.add(new WeakRef(this));
  }
  /** 描画装置が失われたとき、手放した下絵を描き直して送り直す */
  static revive() {
    for (const r of Atlas.live) {
      const a = r.deref();
      if (!a) Atlas.live.delete(r);
      else if (a.tex && !a.cv.width) {
        a.cv.width = a.w;
        a.cv.height = a.h;
        for (const m of a.made) a.put(m);
        a.tex.needsUpdate = true;
      }
    }
  }
  private put({ x, y, w, h, draw }: { x: number; y: number; w: number; h: number; draw: Draw }) {
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    draw(g, w, h);
    g.restore();
  }
  /** 描き終えた全体に手を加える */
  finish(draw: Draw) {
    const m = { x: 0, y: 0, w: this.w, h: this.h, draw };
    this.made.push(m);
    this.put(m);
    return this;
  }
  add(w: number, h: number, draw: Draw): UV {
    if (this.x + w > this.w) {
      this.x = 0;
      this.y += this.row + 4;
      this.row = 0;
    }
    const { x, y } = this;
    const m = { x, y, w, h, draw };
    this.made.push(m);
    this.put(m);
    this.x += w + 4;
    this.row = Math.max(this.row, h);
    if (x + w > this.w || y + h > this.h) throw new Error(`画像の置き場が足りません: ${this.w}x${this.h}`);
    return [(x + 1) / this.w, 1 - (y + h - 1) / this.h, (x + w - 1) / this.w, 1 - (y + 1) / this.h];
  }
  texture(): THREE.CanvasTexture {
    const t = (this.tex = new THREE.CanvasTexture(this.cv));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    // GPU へ送り終えたら、下絵のメモリを空ける。大きい物では1枚 24MB ある
    t.onUpdate = () => {
      this.cv.width = this.cv.height = 0;
    };
    // 貼り絵が生きている間は、描き直しの手順も残す
    t.userData.atlas = this;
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
