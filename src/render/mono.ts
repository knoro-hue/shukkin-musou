import * as THREE from 'three';

/** 白・灰・黒と青だけの配色に寄せる。r, g, b は 0〜1 の画面の色で、その場で書き換える */
export function monoAt(a: { [i: number]: number }, i: number, top = 1) {
  const r = a[i] / top,
    g = a[i + 1] / top,
    b = a[i + 2] / top,
    hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo,
    // 見た目の明るさ。木の色は明るめの灰にする
    y = r * 0.3 + g * 0.59 + b * 0.11;
  let u = 0;
  if (d > 0.03) {
    const blue = b === hi && b - r > 0.02,
      green = g === hi && g - r > 0.03;
    u = blue ? Math.min(0.62, d) : green ? Math.min(0.2, d * 0.5) : 0;
  }
  const v = u || y < 0.3 ? y : Math.min(1, y + (1 - y) * 0.22);
  // 青は1色相だけを使う
  a[i] = Math.max(0, v - u * 0.62) * top;
  a[i + 1] = Math.max(0, v - u * 0.12) * top;
  a[i + 2] = Math.min(1, v + u * 0.62) * top;
}
/** 頂点の色を寄せる */
export function monoGeometry<T extends THREE.BufferGeometry>(g: T): T {
  const q = g.attributes.color,
    c = new THREE.Color(),
    p = [0, 0, 0];
  for (let i = 0; i < q.count; i++) {
    c.fromBufferAttribute(q as THREE.BufferAttribute, i).convertLinearToSRGB();
    p[0] = c.r;
    p[1] = c.g;
    p[2] = c.b;
    monoAt(p, 0);
    c.setRGB(p[0], p[1], p[2]).convertSRGBToLinear();
    q.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}
/** 絵の色を寄せる */
export function monoCanvas(g: CanvasRenderingContext2D, w: number, h: number) {
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3]) monoAt(d.data, i, 255);
  g.putImageData(d, 0, 0);
}
