import { fitText, verticalText } from '../render/textures';

type G = CanvasRenderingContext2D;
/** 再現性のある乱数。毎回同じ街並みにする */
export function seeded(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s & 0xfffff) / 0x100000;
  };
}

/** 雨だれと汚れ */
function weather(g: G, w: number, h: number, r: () => number, k = 1) {
  for (let i = 0; i < 26; i++) {
    const x = r() * w,
      y = r() * h,
      l = 20 + r() * h * 0.2,
      gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, `rgba(40,34,30,${0.13 * k})`);
    gr.addColorStop(1, 'rgba(40,34,30,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, 1 + r() * 5, l);
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.045)' : 'rgba(255,255,255,.05)';
    g.fillRect(r() * w, r() * h, 2, 2);
  }
}
/** 描いた窓の場所 [x, y, 幅, 高さ]。壁を奥まらせる所として city.ts が読む */
export const HOLES: [number, number, number, number][] = [];
function windowPane(g: G, x: number, y: number, w: number, h: number, r: () => number) {
  HOLES.push([x, y, w, h]);
  const lit = r() < 0.2,
    gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  if (lit) {
    gr.addColorStop(0, '#fff2cc');
    gr.addColorStop(1, '#d9c79a');
  } else {
    gr.addColorStop(0, '#a9c6da');
    gr.addColorStop(0.45, '#587286');
    gr.addColorStop(1, '#2c3b48');
  }
  g.fillStyle = '#5b5f63';
  g.fillRect(x - 2, y - 2, w + 4, h + 4);
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  if (r() < 0.35) {
    g.fillStyle = 'rgba(236,232,220,.8)';
    g.fillRect(x, y, w, h * (0.25 + r() * 0.5));
  }
  g.fillStyle = 'rgba(255,255,255,.16)';
  g.beginPath();
  g.moveTo(x, y + h * 0.7);
  g.lineTo(x + w * 0.6, y);
  g.lineTo(x + w * 0.85, y);
  g.lineTo(x, y + h);
  g.fill();
  g.fillStyle = '#4c5054';
  g.fillRect(x + w / 2 - 1, y, 2, h);
  g.fillStyle = 'rgba(0,0,0,.28)';
  g.fillRect(x, y + h, w, 3);
}

export type FacadeStyle = 'tile' | 'band' | 'glass' | 'panel';
/** 2階から上の外壁。floors は階数 */
export function facade(g: G, w: number, h: number, base: string, style: FacadeStyle, floors: number, seed: number) {
  const r = seeded(seed),
    fh = h / floors;
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  if (style === 'tile') {
    g.strokeStyle = 'rgba(0,0,0,.07)';
    g.lineWidth = 1;
    for (let y = 0; y < h; y += 5) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    for (let x = 0; x < w; x += 9) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
  }
  if (style === 'panel') {
    g.strokeStyle = 'rgba(0,0,0,.2)';
    g.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) {
      g.beginPath();
      g.moveTo((i * w) / 6, 0);
      g.lineTo((i * w) / 6, h);
      g.stroke();
    }
  }
  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    if (style === 'glass') {
      const gr = g.createLinearGradient(0, y, 0, y + fh);
      gr.addColorStop(0, '#b8d4e4');
      gr.addColorStop(1, '#5f8197');
      g.fillStyle = gr;
      g.fillRect(4, y + 3, w - 8, fh - 9);
      for (let i = 0; i < 9; i++) HOLES.push([5.5 + (i * (w - 8)) / 9, y + 3, (w - 8) / 9 - 2.5, fh - 10]);
      for (let i = 0; i < 9; i++) {
        if (r() < 0.32) {
          g.fillStyle = r() < 0.5 ? 'rgba(255,240,200,.65)' : 'rgba(30,50,64,.45)';
          g.fillRect(4 + (i * (w - 8)) / 9, y + 3, (w - 8) / 9, fh - 9);
        }
        g.fillStyle = '#dfe5e8';
        g.fillRect(3 + (i * (w - 8)) / 9, y, 2.5, fh);
      }
      g.fillStyle = '#cfd6da';
      g.fillRect(0, y + fh - 7, w, 7);
      continue;
    }
    const n = style === 'band' ? 5 : style === 'panel' ? 3 : 4,
      gap = style === 'band' ? 3 : w * 0.05,
      ww = (w - gap * (n + 1)) / n,
      wh = fh * (style === 'panel' ? 0.42 : 0.52);
    for (let i = 0; i < n; i++) windowPane(g, gap + i * (ww + gap), y + fh * 0.2, ww, wh, r);
    // 室外機とテナントの窓広告
    if (style !== 'panel')
      for (let i = 0; i < n; i++)
        if (r() < 0.22) {
          const x = gap + i * (ww + gap),
            yy = y + fh * 0.62;
          g.fillStyle = '#d5d6d2';
          g.fillRect(x, yy, ww * 0.55, fh * 0.2);
          g.fillStyle = '#6d7072';
          g.beginPath();
          g.arc(x + ww * 0.2, yy + fh * 0.1, fh * 0.075, 0, 7);
          g.fill();
        }
    if (r() < 0.3) {
      const c = ['#d42a36', '#1e63b8', '#e8a81c', '#1f8a56', '#e0609a'][Math.floor(r() * 5)],
        i = Math.floor(r() * n),
        x = gap + i * (ww + gap);
      g.fillStyle = c;
      g.fillRect(x, y + fh * 0.2, ww, wh);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(
        g,
        ['PC部品', '買取', '基板', '模型', 'カフェ', '修理', '古本'][Math.floor(r() * 7)],
        x + ww / 2,
        y + fh * 0.2 + wh / 2,
        ww - 4,
        wh * 0.6,
      );
    }
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(0, y + fh - 3, w, 3);
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.fillRect(0, y, w, 2);
  }
  weather(g, w, h, r);
  // 縦の雨どい
  g.fillStyle = 'rgba(70,72,74,.7)';
  g.fillRect(w - 9, 0, 4, h);
}

/** 1階の店先。奥の照明、棚、積み上がる箱、手書きの札まで描く */
export function shopfront(g: G, w: number, h: number, name: string, bg: string, fg: string, seed: number) {
  const r = seeded(seed),
    top = h * 0.27;
  g.fillStyle = '#3a3835';
  g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, top, 0, h);
  gr.addColorStop(0, '#fff8e2');
  gr.addColorStop(0.3, '#d8cdb2');
  gr.addColorStop(1, '#6c6455');
  g.fillStyle = gr;
  g.fillRect(8, top, w - 16, h - top);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#fff';
    g.fillRect(w * (0.08 + i * 0.24), top + 8 + (i % 2) * 5, w * 0.15, 5);
  }
  // 奥の棚
  for (let row = 0; row < 4; row++) {
    const y = top + 26 + row * (h - top) * 0.17;
    for (let x = 12; x < w - 14;) {
      const bw = 8 + r() * 20,
        bh = 12 + r() * 16;
      g.fillStyle = `hsl(${Math.floor(r() * 360)} ${30 + r() * 45}% ${28 + r() * 40}%)`;
      g.fillRect(x, y + 28 - bh, bw, bh);
      x += bw + 2;
    }
    g.fillStyle = '#6a5f4e';
    g.fillRect(8, y + 28, w - 16, 3);
  }
  // 入口
  const dx = w * (0.38 + r() * 0.14),
    dw = w * 0.17;
  g.fillStyle = 'rgba(40,36,30,.62)';
  g.fillRect(dx, top + 16, dw, h);
  g.fillStyle = 'rgba(255,240,200,.35)';
  g.fillRect(dx + dw * 0.15, top + 26, dw * 0.7, h * 0.4);
  // 店頭ワゴン
  for (const s of [0.05, 0.6]) {
    const x = w * s,
      ww = w * 0.3,
      y = h * 0.74;
    g.fillStyle = '#7d8388';
    g.fillRect(x, y, ww, h * 0.2);
    for (let i = 0; i < 11; i++) {
      g.fillStyle = `hsl(${Math.floor(r() * 360)} 50% ${35 + r() * 35}%)`;
      g.fillRect(x + (i * ww) / 11, y - 6 - r() * 16, ww / 11 - 1, 22);
    }
    g.fillStyle = '#ffe34a';
    g.fillRect(x + ww * 0.2, y + 6, ww * 0.6, h * 0.1);
    g.fillStyle = '#d3202c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, `¥${[98, 480, 980, 1980][Math.floor(r() * 4)]}〜`, x + ww / 2, y + 6 + h * 0.05, ww * 0.55, h * 0.09);
  }
  // 看板
  g.fillStyle = bg;
  g.fillRect(0, 0, w, top);
  g.fillStyle = 'rgba(255,255,255,.18)';
  g.fillRect(0, 0, w, top * 0.4);
  g.fillStyle = 'rgba(0,0,0,.3)';
  g.fillRect(0, top - 4, w, 4);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, name, w / 2, top * 0.54, w * 0.9, top * 0.72);
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.fillRect(8, top, w - 16, 12);
  g.fillStyle = 'rgba(0,0,0,.32)';
  g.fillRect(0, h - 10, w, 10);
}
/** 閉まったシャッター */
export function shutter(g: G, w: number, h: number, name: string, seed: number) {
  const r = seeded(seed);
  g.fillStyle = '#8d9295';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 7) {
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(0, y, w, 2);
    g.fillStyle = 'rgba(255,255,255,.2)';
    g.fillRect(0, y + 2, w, 1);
  }
  g.fillStyle = '#e6e2d6';
  g.fillRect(0, 0, w, h * 0.24);
  g.fillStyle = '#2b3340';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, name, w / 2, h * 0.13, w * 0.85, h * 0.16);
  weather(g, w, h, r, 1.6);
}

/** 架空の作品の看板絵。線と面だけで描く */
export function billboard(
  g: G,
  w: number,
  h: number,
  title: string,
  sub: string,
  c: [string, string, string, string],
  seed: number,
) {
  const [bg1, bg2, hair, wear] = c,
    r = seeded(seed),
    gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, bg1);
  gr.addColorStop(1, bg2);
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h * 0.42);
  for (let i = 0; i < 18; i++) {
    g.rotate(Math.PI / 9);
    g.fillStyle = 'rgba(255,255,255,.13)';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-w * 0.09, -h * 1.2);
    g.lineTo(w * 0.09, -h * 1.2);
    g.fill();
  }
  g.restore();
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.5})`;
    g.beginPath();
    g.arc(r() * w, r() * h, 1 + r() * w * 0.018, 0, 7);
    g.fill();
  }
  const wide = w > h,
    S = wide ? h * 0.62 : w * 0.62,
    cx = wide ? w * 0.27 : w / 2,
    cy = wide ? h * 0.5 : h * 0.4;
  const el = (x: number, y: number, a: number, b: number, col: string, rot = 0) => {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(cx + x * S, cy + y * S, a * S, b * S, rot, 0, 7);
    g.fill();
  };
  const dark = 'rgba(20,10,30,.28)';
  // 後ろ髪・首・服
  el(0, 0.1, 0.5, 0.62, hair);
  for (const s of [1, -1]) el(0.44 * s, 0.42, 0.13, 0.42, hair, -0.18 * s);
  g.fillStyle = wear;
  g.beginPath();
  g.moveTo(cx - S * 0.52, cy + S * 1.2);
  g.quadraticCurveTo(cx - S * 0.46, cy + S * 0.56, cx - S * 0.14, cy + S * 0.52);
  g.lineTo(cx + S * 0.14, cy + S * 0.52);
  g.quadraticCurveTo(cx + S * 0.46, cy + S * 0.56, cx + S * 0.52, cy + S * 1.2);
  g.fill();
  g.fillStyle = '#f6cdb0';
  g.fillRect(cx - S * 0.09, cy + S * 0.34, S * 0.18, S * 0.24);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(cx - S * 0.2, cy + S * 0.53);
  g.lineTo(cx, cy + S * 0.76);
  g.lineTo(cx + S * 0.2, cy + S * 0.53);
  g.lineTo(cx, cy + S * 0.62);
  g.fill();
  // 顔
  g.fillStyle = '#ffe0c8';
  g.beginPath();
  g.moveTo(cx - S * 0.35, cy - S * 0.08);
  g.quadraticCurveTo(cx - S * 0.35, cy + S * 0.3, cx, cy + S * 0.44);
  g.quadraticCurveTo(cx + S * 0.35, cy + S * 0.3, cx + S * 0.35, cy - S * 0.08);
  g.quadraticCurveTo(cx, cy - S * 0.5, cx - S * 0.35, cy - S * 0.08);
  g.fill();
  for (const s of [1, -1]) {
    el(0.165 * s, 0.1, 0.085, 0.115, '#fff');
    el(0.16 * s, 0.115, 0.066, 0.1, '#27304e');
    el(0.16 * s, 0.15, 0.05, 0.058, bg2);
    el(0.185 * s - 0.03, 0.07, 0.022, 0.03, '#fff');
    g.strokeStyle = '#2a1a28';
    g.lineWidth = S * 0.026;
    g.beginPath();
    g.ellipse(cx + 0.165 * s * S, cy + 0.1 * S, 0.092 * S, 0.12 * S, 0, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
    el(0.24 * s, 0.24, 0.05, 0.024, 'rgba(255,110,120,.5)');
  }
  g.strokeStyle = '#a03a40';
  g.lineWidth = S * 0.018;
  g.beginPath();
  g.arc(cx, cy + S * 0.26, S * 0.05, 0.2, Math.PI - 0.2);
  g.stroke();
  // 前髪
  g.fillStyle = hair;
  g.beginPath();
  g.moveTo(cx - S * 0.44, cy + S * 0.16);
  g.quadraticCurveTo(cx - S * 0.5, cy - S * 0.56, cx, cy - S * 0.54);
  g.quadraticCurveTo(cx + S * 0.5, cy - S * 0.56, cx + S * 0.44, cy + S * 0.16);
  g.lineTo(cx + S * 0.31, cy - S * 0.1);
  g.lineTo(cx + S * 0.2, cy + S * 0.03);
  g.lineTo(cx + S * 0.08, cy - S * 0.14);
  g.lineTo(cx - S * 0.06, cy + S * 0.04);
  g.lineTo(cx - S * 0.18, cy - S * 0.12);
  g.lineTo(cx - S * 0.31, cy + S * 0.02);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.5)';
  g.lineWidth = S * 0.04;
  g.beginPath();
  g.arc(cx, cy - S * 0.05, S * 0.38, Math.PI * 1.25, Math.PI * 1.55);
  g.stroke();
  void dark;
  // 題字
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = '#fff';
  g.fillStyle = '#d81e48';
  const put = (t: string, x: number, y: number, m: number, s: number) => {
    fitText(g, t, x, y, m, s);
    g.lineWidth = s * 0.16;
    g.strokeText(t, x, y);
    g.fillText(t, x, y);
  };
  if (wide) {
    put(title, w * 0.7, h * 0.42, w * 0.5, h * 0.34);
    g.fillStyle = '#1c1830';
    put(sub, w * 0.7, h * 0.74, w * 0.5, h * 0.14);
  } else {
    put(title, w / 2, h * 0.8, w * 0.9, w * 0.24);
    g.fillStyle = '#1c1830';
    put(sub, w / 2, h * 0.92, w * 0.9, w * 0.1);
  }
  g.strokeStyle = '#e8e8e8';
  g.lineWidth = 6;
  g.strokeRect(0, 0, w, h);
}
export function vsign(g: G, w: number, h: number, t: string, bg: string, fg: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, 'rgba(255,255,255,.22)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0)');
  gr.addColorStop(1, 'rgba(0,0,0,.16)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d8d8d4';
  g.lineWidth = 6;
  g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = fg;
  verticalText(g, t, w / 2, 16, h - 32, w * 0.72);
}
