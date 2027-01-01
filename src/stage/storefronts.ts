import * as THREE from 'three';
import { STORES, type StoreId } from '../config/items';
import type { GeoBag } from '../render/geo';
import { overlay } from '../render/paint';
import { Atlas, fitText, verticalText, type UV } from '../render/textures';
import type { Front } from './city';
import type { Box } from './collision';
import { billboard, seeded, vsign } from './facade';
import { Panels } from './panels';

type G = CanvasRenderingContext2D;
/**
 * 場所を覚える目印になる店。並びと色、入口の形は現地に合わせ、店名・絵・文字は架空のもの。
 * 駅前ビルの1階のパン屋、中央通りの角の家電量販店とハンバーガー店、会社の南の質屋
 */
const BAKERY = '9860f880',
  DENKI = 'd4bca89e',
  PAWN = '61b1b8a2';
const text = (g: G, t: string, x: number, y: number, m: number, s: number, c: string) => {
  g.fillStyle = c;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, t, x, y, m, s);
};
const outline = (g: G, t: string, x: number, y: number, m: number, s: number, c: string, e: string, w = 0.14) => {
  fitText(g, t, x, y, m, s);
  g.strokeStyle = e;
  g.lineJoin = 'round';
  g.lineWidth = s * w;
  g.strokeText(t, x, y);
  text(g, t, x, y, m, s, c);
};
/** 明るい店内。奥の照明と棚 */
const inside = (g: G, x: number, y: number, w: number, h: number, r: () => number, warm = '#ffe2a8') => {
  const q = g.createLinearGradient(0, y, 0, y + h);
  q.addColorStop(0, '#fff8e0');
  q.addColorStop(0.4, warm);
  q.addColorStop(1, '#6a5038');
  g.fillStyle = q;
  g.fillRect(x, y, w, h);
  for (let i = 0; i < w / 60; i++) {
    g.fillStyle = '#fff';
    g.fillRect(x + 14 + i * 60, y + 9, 34, 5);
  }
  for (let j = 0; j < 3; j++)
    for (let a = x + 5; a < x + w - 16; a += 15) {
      g.fillStyle = `hsl(${20 + r() * 40} ${40 + r() * 40}% ${36 + r() * 34}%)`;
      g.fillRect(a, y + h * (0.36 + j * 0.2), 12, h * 0.1);
    }
};

/** 駅前ビル：ガラス張りの7階建て。1階パン屋、2階パブ、3階寿司、4階食堂 */
function station(g: G, w: number, h: number) {
  const r = seeded(17),
    F = h / 5.2,
    y0 = h - F * 0.95,
    bay = w / 11;
  g.fillStyle = '#9fb0b8';
  g.fillRect(0, 0, w, h);
  for (let f = 0; f < 5; f++)
    for (let i = 0; i < 11; i++) {
      const y = y0 - (f + 1) * F * 0.85,
        q = g.createLinearGradient(0, y, 0, y + F * 0.85);
      q.addColorStop(0, ['#6e8894', '#a8bcc4', '#7d97a2'][Math.floor(r() * 3)]);
      q.addColorStop(1, '#3a4850');
      g.fillStyle = q;
      g.fillRect(i * bay, y, bay, F * 0.85);
      g.fillStyle = 'rgba(255,240,200,.5)';
      g.fillRect(i * bay + bay * 0.3, y + 16, bay * 0.3, 5);
    }
  const fl = (n: number) => y0 - n * F * 0.85;
  // 4階：赤い帯の食堂
  g.fillStyle = '#c42a34';
  g.fillRect(bay * 1.6, fl(3) - 8, w - bay * 1.6, 40);
  text(g, '4F', bay * 2.5, fl(3) + 13, 90, 52, '#fff');
  text(g, 'CAFE RESTAURANT 銀のさじ', w * 0.52, fl(3) + 13, w * 0.4, 28, '#fff');
  text(g, '6:30-23:30', w * 0.88, fl(3) + 13, 170, 28, '#fff');
  outline(g, '食堂', w * 0.42, fl(4) + F * 0.42, 150, 62, '#ffd21e', '#7a4a10');
  outline(g, '銀のさじ', w * 0.68, fl(4) + F * 0.42, 360, 96, '#fff', '#8a96a0');
  // 3階：寿司
  g.fillStyle = 'rgba(20,28,44,.86)';
  g.fillRect(bay * 3.6, fl(3) + 40, bay * 6.2, F * 0.52);
  g.fillStyle = '#1c4a9a';
  g.fillRect(bay * 3.8, fl(3) + 56, 76, 76);
  text(g, '寿', bay * 3.8 + 38, fl(3) + 96, 70, 58, '#fff');
  text(g, '回転寿司 潮まわり', w * 0.66, fl(3) + 94, bay * 4.6, 54, '#fff');
  // 2階：赤いカーテンのパブ
  g.fillStyle = '#241812';
  g.fillRect(bay * 3.6, fl(1) - F * 0.42, w - bay * 3.6, F * 0.92 - 10);
  g.fillStyle = '#1a2c22';
  g.fillRect(bay * 5.4, fl(2) + 34, bay * 4.4, 62);
  g.strokeStyle = '#d8a848';
  g.lineWidth = 3;
  g.strokeRect(bay * 5.4 + 4, fl(2) + 38, bay * 4.4 - 8, 54);
  text(g, 'PUB 真鍮のやかん亭', bay * 7.6, fl(2) + 66, bay * 4, 36, '#e8c068');
  text(g, 'ローストビーフ & 生ビール', bay * 7.6, fl(2) + 124, bay * 4, 32, '#ffe23c');
  for (let i = 3.6; i < 11; i += 1.05) {
    g.fillStyle = '#b8483c';
    g.beginPath();
    g.moveTo(i * bay, fl(2) + 8);
    g.quadraticCurveTo(i * bay + bay * 0.5, fl(2) + 54, i * bay + bay * 1.05, fl(2) + 8);
    g.fill();
    g.fillStyle = '#ffc870';
    g.beginPath();
    g.arc(i * bay + bay * 0.5, fl(1) - 48, 9, 0, 7);
    g.fill();
  }
  g.fillStyle = '#b8483c';
  g.fillRect(bay * 3.6, fl(2) + 8, 26, F * 0.7);
  g.fillRect(w - 26, fl(2) + 8, 26, F * 0.7);
  // 白い縦桟と階の境
  for (let i = 0; i <= 11; i++) {
    g.fillStyle = '#dfe5e8';
    g.fillRect(i * bay - 3, 0, i < 3 ? 14 : 6, y0);
  }
  for (let f = 0; f <= 5; f++) {
    g.fillStyle = '#c4ccd0';
    g.fillRect(0, fl(f) - 6, w, 9);
  }
  // 1階：左は階段の入口と品書き、右がパン屋
  g.fillStyle = '#4c5254';
  g.fillRect(0, y0, w, h - y0);
  g.fillStyle = '#2a2a2c';
  g.fillRect(bay * 0.6, y0 + 22, bay * 2.6, h);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = '#8a8a86';
    g.fillRect(bay * 1.6 + i * 15, h - 18 - i * 15, bay * 1.5 - i * 15, 5);
  }
  g.fillStyle = '#1c5ca8';
  g.fillRect(bay * 0.9, y0 + 40, bay * 0.95, 106);
  text(g, 'HAPPY', bay * 1.37, y0 + 64, bay * 0.85, 24, '#fff');
  text(g, 'HOUR', bay * 1.37, y0 + 90, bay * 0.85, 24, '#fff');
  text(g, '490円', bay * 1.37, y0 + 124, bay * 0.85, 26, '#ffe23c');
  g.fillStyle = '#f4f0e4';
  g.fillRect(bay * 2.2, y0 + 70, bay * 0.8, 108);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = ['#d8783c', '#a83c2c', '#e8b84c'][i % 3];
    g.beginPath();
    g.arc(bay * (2.4 + (i % 2) * 0.4), y0 + 96 + Math.floor(i / 2) * 30, 12, 0, 7);
    g.fill();
  }
  inside(g, bay * 3.9, y0 + 20, w - bay * 4.1, h - y0 - 20, r);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = ['#c8843c', '#e0a458', '#a8642c'][i % 3];
    g.beginPath();
    g.ellipse(bay * 4.1 + (i % 13) * 48, h - 74 + Math.floor(i / 13) * 26, 17, 9, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = '#7a3a34';
  g.fillRect(bay * 3.9, h - 44, bay * 2.3, 44);
  text(g, '焼きたて', bay * 5, h - 22, bay * 2, 26, '#ffe8c8');
  g.fillStyle = 'rgba(40,40,40,.5)';
  g.fillRect(bay * 7.5, y0 + 74, bay * 1.1, h);
  g.fillStyle = '#4a4e50';
  for (const i of [3.9, 6.2, 8.6, 10.9]) g.fillRect(bay * i, y0, 9, h);
  g.fillStyle = '#fbf6ea';
  g.fillRect(bay * 6, y0 + 4, bay * 4.7, 52);
  text(g, 'ブーランジェリー 麦の音', bay * 8.5, y0 + 31, bay * 4.2, 44, '#b02838');
  g.strokeStyle = '#d8a030';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(bay * 6.2, y0 + 50);
  g.quadraticCurveTo(bay * 6.3, y0 + 26, bay * 6.45, y0 + 10);
  g.stroke();
}
/** 角の家電量販店。免税の看板、大画面、赤い店名、開け放した入口 */
function denki(g: G, w: number, h: number) {
  const r = seeded(29);
  g.fillStyle = '#f0f2f4';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#77706a';
  g.fillRect(0, 0, w, 16);
  g.fillRect(0, 0, 18, h);
  g.fillRect(w - 18, 0, 18, h);
  outline(g, 'Tax Free', w * 0.32, h * 0.075, w * 0.46, 76, '#d02a34', '#fff', 0.05);
  g.fillStyle = '#d02a34';
  g.fillRect(w * 0.56, h * 0.045, w * 0.17, 64);
  text(g, '免税', w * 0.645, h * 0.077, w * 0.15, 50, '#fff');
  text(g, '면세', w * 0.84, h * 0.077, w * 0.18, 58, '#d02a34');
  const sy = h * 0.13,
    sh = h * 0.27,
    q = g.createLinearGradient(0, sy, w, sy + sh);
  q.addColorStop(0, '#2c1c5c');
  q.addColorStop(1, '#a8346c');
  g.fillStyle = '#15151a';
  g.fillRect(36, sy - 6, w - 72, sh + 12);
  g.fillStyle = q;
  g.fillRect(42, sy, w - 84, sh);
  for (const x of [42, w - 122]) {
    g.fillStyle = '#e8303c';
    g.fillRect(x, sy, 80, sh);
    verticalText(g, 'テラ電館', x + 40, sy + 16, sh - 32, 50);
  }
  g.fillStyle = '#ffe23c';
  g.save();
  g.translate(w / 2, sy + 40);
  g.rotate(-0.06);
  g.fillRect(-150, -24, 300, 48);
  text(g, '定時退社セール', 0, 2, 280, 40, '#1c1420');
  g.restore();
  ['37,800', '20,800', '29,800'].forEach((t, i) =>
    outline(g, `¥${t}`, w * (0.32 + i * 0.18), sy + sh * (0.5 + (i % 2) * 0.24), 104, 34, '#ffe23c', '#c01c2c'),
  );
  g.fillStyle = '#fbfcfc';
  g.fillRect(20, h * 0.43, w - 40, h * 0.15);
  g.fillStyle = '#d8202c';
  g.beginPath();
  g.moveTo(66, h * 0.505);
  g.lineTo(104, h * 0.445);
  g.lineTo(148, h * 0.445);
  g.lineTo(124, h * 0.49);
  g.lineTo(152, h * 0.49);
  g.lineTo(88, h * 0.565);
  g.lineTo(108, h * 0.505);
  g.fill();
  text(g, 'テラ電館', w * 0.61, h * 0.507, w * 0.66, 116, '#d8202c');
  const y = h * 0.62;
  inside(g, 20, y, w - 40, h - y, r, '#f0ead8');
  g.fillStyle = 'rgba(30,30,36,.55)';
  g.fillRect(w * 0.4, y + 40, w * 0.26, h);
  for (let i = 0; i < 7; i++) {
    g.fillStyle = '#f4f4f0';
    g.fillRect(30 + i * 78, y + 14, 70, 34);
    g.fillStyle = '#c83440';
    g.fillRect(34 + i * 78, y + 18, 18, 26);
    g.fillStyle = '#5a6068';
    g.fillRect(56 + i * 78, y + 22, 38, 4);
    g.fillRect(56 + i * 78, y + 32, 30, 4);
  }
  for (const [x, c, a, b] of [
    [24, '#fff', '免税店', '手数料 ¥0'],
    [w - 146, '#ffc81e', '会員なら', '10%還元'],
  ] as [number, string, string, string][]) {
    g.fillStyle = c;
    g.fillRect(x, y + 70, 122, h - y - 80);
    text(g, a, x + 61, y + 110, 112, 34, '#c81c2c');
    text(g, b, x + 61, y + 164, 112, 32, '#1c1c24');
    g.fillStyle = '#c81c2c';
    g.fillRect(x + 10, y + 200, 102, 60);
    text(g, 'OPEN', x + 61, y + 231, 90, 36, '#fff');
  }
}
/** 量販店の西面：青い大看板 */
function denkiAd(g: G, w: number, h: number) {
  const q = g.createLinearGradient(0, 0, w, h);
  q.addColorStop(0, '#123c8c');
  q.addColorStop(1, '#0a1c50');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = 'rgba(120,190,255,.12)';
    g.beginPath();
    g.arc(w * 0.3, h * 0.4, 40 + i * 34, 0, 7);
    g.fill();
  }
  g.fillStyle = '#fff';
  verticalText(g, '自分を', w * 0.86, 24, h * 0.5, 74);
  verticalText(g, '定時で超えろ', w * 0.73, 60, h * 0.82, 74);
  for (let i = 0; i < 6; i++) {
    const x = 40 + (i % 3) * 150,
      y = h * (0.14 + Math.floor(i / 3) * 0.42);
    g.fillStyle = ['#e8ecf0', '#c8ccd4', '#30343c'][i % 3];
    g.fillRect(x, y, 122, 150);
    g.fillStyle = '#5a6470';
    g.beginPath();
    g.arc(x + 61, y + 86, 46, 0, 7);
    g.fill();
    g.fillStyle = '#a8d8f0';
    g.beginPath();
    g.arc(x + 61, y + 86, 34, 0, 7);
    g.fill();
    g.fillStyle = '#38c8a0';
    g.fillRect(x + 76, y + 12, 34, 12);
  }
  text(g, '洗濯は機械に、残業は誰にも。', w * 0.33, h * 0.95, w * 0.6, 30, '#ffe23c');
}
/** 量販店の南面：左にハンバーガー店、右に文具と青いコンタクト店 */
function burger(g: G, w: number, h: number) {
  const r = seeded(43),
    B = w * 0.6,
    y = h * 0.5;
  g.fillStyle = '#eceff2';
  g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 82) {
    g.fillStyle = 'rgba(90,100,112,.35)';
    g.fillRect(x, 0, 2, h);
  }
  outline(g, 'AKIBA', B * 0.5, h * 0.2, B * 0.7, 108, '#e86a4c', '#fbe0d8', 0.05);
  g.fillStyle = '#b8c4cc';
  g.fillRect(0, h * 0.36, B, h * 0.13);
  for (let x = 6; x < B; x += 78) {
    g.fillStyle = '#7c929e';
    g.fillRect(x, h * 0.375, 68, h * 0.1);
  }
  g.fillStyle = '#26303c';
  g.fillRect(0, y, B, h * 0.15);
  outline(g, 'Teiji Burger', B * 0.5, y + h * 0.08, B * 0.7, 62, '#fff', '#10141a', 0.08);
  inside(g, 8, y + h * 0.15, B - 16, h, r, '#f0a04c');
  g.fillStyle = '#f8c020';
  g.fillRect(B * 0.62, y + h * 0.2, 96, h * 0.26);
  text(g, 'ご注文は', B * 0.62 + 48, y + h * 0.25, 88, 20, '#2a1a10');
  text(g, 'ご自分で', B * 0.62 + 48, y + h * 0.31, 88, 24, '#c01c1c');
  g.fillStyle = '#fbf4e4';
  g.fillRect(24, y + h * 0.2, 88, h * 0.3);
  text(g, '特大ドリンク', 68, y + h * 0.24, 80, 18, '#c01c1c');
  text(g, '¥500', 68, y + h * 0.31, 80, 34, '#c01c1c');
  g.fillStyle = '#5a2c1c';
  g.fillRect(52, y + h * 0.37, 32, 50);
  for (const x of [B * 0.24, B * 0.42, B * 0.8]) {
    g.fillStyle = '#3c3430';
    g.fillRect(x, y + h * 0.15, 6, h);
  }
  g.fillStyle = '#e8662c';
  g.fillRect(B, 0, 66, h * 0.6);
  g.save();
  g.translate(B + 33, h * 0.3);
  g.rotate(Math.PI / 2);
  text(g, 'BUNGU-DO', 0, 2, h * 0.52, 46, '#fff');
  g.restore();
  g.fillStyle = '#9fb4be';
  g.fillRect(B + 66, 0, w - B - 66, h * 0.44);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#5e7480';
    g.fillRect(B + 76 + i * 80, 14, 68, h * 0.36);
  }
  text(g, '文具・事務用品', B + 230, h * 0.4, 260, 28, '#26343c');
  const q = g.createLinearGradient(0, h * 0.44, 0, h);
  q.addColorStop(0, '#2c9ae0');
  q.addColorStop(1, '#1c6cc0');
  g.fillStyle = q;
  g.fillRect(B + 66, h * 0.44, w - B - 66, h);
  text(g, 'コンタクト', B + 230, h * 0.58, 270, 58, '#fff');
  text(g, 'ひとみ堂', B + 230, h * 0.7, 220, 40, '#d8f0ff');
  g.fillStyle = '#c4ccd2';
  g.fillRect(B + 190, h * 0.78, 180, h);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.fillRect(B + 190, h * 0.78 + i * 12, 180, 3);
  }
}
/** 橙色の質屋。上は広告板 */
function pawn(k: number) {
  return (g: G, w: number, h: number) => {
    const r = seeded(51 + k);
    g.fillStyle = '#e4e6e8';
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(8, 8);
    g.beginPath();
    g.rect(0, 0, w - 16, h * 0.33);
    g.clip();
    billboard(
      g,
      w - 16,
      h * 0.33,
      ['蒼天プロトコル', '雲海ドミトリー'][k],
      ['本日配信', '第2期 決定'][k],
      k ? ['#ffd0e4', '#ff8cc0', '#b8a0ff', '#ff7aa8'] : ['#8cc8ff', '#5a68d8', '#dfe8ff', '#2c4aa8'],
      90 + k,
    );
    g.restore();
    const y = h * 0.38;
    g.fillStyle = '#f07a1c';
    g.fillRect(0, y, w, h - y);
    const c = Math.min(w * 0.2, h * 0.1);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(w * 0.25, y + h * 0.13, c, 0, 7);
    g.fill();
    g.strokeStyle = '#1c1c1c';
    g.lineWidth = 7;
    g.stroke();
    text(g, '質', w * 0.25, y + h * 0.135, c * 1.6, c * 1.4, '#1c1c1c');
    outline(g, '金福屋', w * 0.68, y + h * 0.1, w * 0.52, h * 0.1, '#1c1c1c', '#ffb868', 0.1);
    text(g, '切符・時計・鞄', w * 0.68, y + h * 0.18, w * 0.5, h * 0.045, '#5a2408');
    g.fillStyle = '#2c6cc8';
    g.fillRect(0, y + h * 0.235, w, h * 0.05);
    text(g, '高価買取　今日も明日も', w / 2, y + h * 0.262, w * 0.9, h * 0.036, '#fff');
    inside(g, 8, y + h * 0.29, w - 16, h, r, '#ffe0b0');
    g.fillStyle = 'rgba(30,24,20,.6)';
    g.fillRect(w * 0.42, y + h * 0.34, w * 0.2, h);
    for (const x of [0.06, 0.68]) {
      g.fillStyle = '#fff';
      g.fillRect(w * x, y + h * 0.42, w * 0.26, h * 0.13);
      text(g, ['金', '鞄'][k], w * (x + 0.13), y + h * 0.47, w * 0.2, h * 0.07, '#d8202c');
      g.fillStyle = '#d8202c';
      g.fillRect(w * x, y + h * 0.52, w * 0.26, h * 0.03);
    }
  };
}

/** 目印の店を張る。扱った建物の面なら true を返し、ふつうの店先は置かれない */
export function storefronts(bag: GeoBag, boxes: Box[]) {
  const at = new Atlas(2048, 2048),
    pn = new Panels();
  // 1つの枠に、入口の奥の絵と、屋台の看板6枚を縦に並べる
  const CELL = 464,
    STAND = [
      ['drug', '薬', '#2c8a5a'],
      ['burger', '食', '#c83a2c'],
      ['cafe', '茶', '#5a3c2c'],
      ['dark', '闇', '#2a1e40'],
      ['wear', '服', '#23395c'],
      ['salon', '髪', '#a8446a'],
    ] as const;
  let cell: UV | null = null;
  const part = (y: number, h: number): UV => {
    cell ??= at.add(620, CELL, (g, w) => {
      const q = g.createLinearGradient(0, 0, 0, 120);
      q.addColorStop(0, '#20282c');
      q.addColorStop(1, '#4a5658');
      g.fillStyle = q;
      g.fillRect(0, 0, w, 120);
      for (let x = 0; x < w; x += 62) {
        g.fillStyle = '#11161a';
        g.fillRect(x, 0, 5, 120);
        g.fillStyle = 'rgba(255,236,190,.4)';
        g.fillRect(x + 20, 10, 24, 5);
      }
      STAND.forEach(([id, mark, c], i) => {
        const y = 124 + i * 57;
        g.fillStyle = c;
        g.fillRect(0, y, w, 54);
        g.fillStyle = '#fff';
        g.beginPath();
        g.ellipse(110, y + 27, 42, 23, 0, 0, 7);
        g.fill();
        text(g, mark, 110, y + 29, 70, 36, c);
        text(g, STORES[id].name, 375, y + 29, 420, 40, '#fff');
      });
    });
    const [u0, v0, u1, v1] = cell,
      v = (k: number) => v1 - ((v1 - v0) * k) / CELL;
    return [u0, v(y + h), u1, v(y)];
  };
  const U = {
    station: at.add(1000, 1090, station),
    denki: at.add(600, 1040, denki),
    pawn: at.add(420, 760, pawn(0)),
    burger: at.add(1000, 465, burger),
    ad: at.add(760, 465, denkiAd),
    white: at.add(270, 465, (g, w, h) => {
      g.fillStyle = '#eef1f4';
      g.fillRect(0, 0, w, h);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 2; i++) {
          g.strokeStyle = 'rgba(80,92,106,.55)';
          g.lineWidth = 2;
          g.strokeRect((i * w) / 2, (j * h) / 4, w / 2, h / 4);
        }
      g.fillStyle = '#5a7486';
      g.fillRect(w * 0.62, h * 0.32, 44, 54);
      overlay(g, w, h, 'wall', 0.4);
    }),
    pawn2: at.add(420, 470, pawn(1)),
    louver: at.add(620, 300, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, '#dfeae6');
      q.addColorStop(1, '#a4bab6');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 13) {
        g.fillStyle = 'rgba(255,255,255,.75)';
        g.fillRect(x, 0, 4, h);
        g.fillStyle = 'rgba(70,96,98,.45)';
        g.fillRect(x + 4, 0, 3, h);
      }
      for (const y of [0.3, 0.66]) {
        g.fillStyle = 'rgba(80,104,106,.5)';
        g.fillRect(0, h * y, w, 4);
      }
    }),
    lobby: part(0, 120),
    // 屋台の看板
    drug: part(124, 54),
    stand: part(181, 54),
    cafe: part(238, 54),
    dark: part(295, 54),
    wear: part(352, 54),
    salon: part(409, 54),
    stone: at.add(150, 420, (g, w, h) => {
      g.fillStyle = '#c2bfb8';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 34) {
        g.fillStyle = 'rgba(80,76,70,.4)';
        g.fillRect(0, y, w, 2);
      }
      g.fillRect(w / 2, 0, 2, h);
      overlay(g, w, h, 'wall', 0.8);
    }),
    blue: at.add(110, 420, (g, w, h) => vsign(g, w, h, 'カードの殿堂', '#1c4ab0', '#ffe23c')),
  };
  const gacha = (x: number, z: number, ry: number, n: number, i0: number) => {
    const c = Math.cos(ry),
      s = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.62,
        px = x + c * u,
        pz = z - s * u;
      bag.box(0.58, 1.65, 0.5, 0xf2f2ee, { p: [px, 0.83, pz], r: [0, ry, 0] });
      for (const y of [0.5, 1.15])
        bag.box(0.46, 0.34, 0.06, [0xe85a7a, 0x4ab0e0, 0xf0c03c, 0x6ac08a, 0xa87ad8][(i + i0 + (y > 1 ? 2 : 0)) % 5], {
          p: [px + s * 0.25, y, pz + c * 0.25],
          r: [0, ry, 0],
        });
    }
    const hw = n * 0.31 * Math.abs(c) + 0.25 * Math.abs(s),
      hd = n * 0.31 * Math.abs(s) + 0.25 * Math.abs(c);
    boxes.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  };
  // --- 広場の西の高層ビル：角の太い石柱、宙に浮いた塔、白い縦格子の低層 ---
  const X = -19.7;
  bag.box(1.0, 8.6, 20, 0xb8ccc8, { p: [X + 0.3, 8.9, -29.4] });
  pn.add(X + 0.84, 8.9, -29.4, 20, 8.6, U.louver, Math.PI / 2);
  pn.add(X + 0.08, 2.3, -29.4, 20, 4.6, U.lobby, Math.PI / 2);
  bag.box(0.9, 0.5, 34, 0x22282c, { p: [X + 0.3, 13.4, -58.4] });
  for (let i = 0; i < 2; i++) pn.add(X + 0.1, 6.6, -50.4 - i * 16.2, 16.2, 13.2, U.lobby, Math.PI / 2);
  for (const z of [-41, -73.8]) {
    bag.box(1.7, 13.6, 3, 0xb4b0a8, { p: [X + 0.1, 6.8, z] });
    pn.add(X + 0.97, 6.8, z, 3, 13.6, U.stone, Math.PI / 2);
    boxes.push({ minX: X - 1, maxX: X + 0.98, minZ: z - 1.5, maxZ: z + 1.5 });
  }

  // --- 薬局・バーガー・喫茶の売り場：日よけの付いた屋台。看板は遠くからも読める大きさにする ---
  for (const id of Object.keys(STORES) as StoreId[]) {
    const [x, z, ry] = STORES[id].at,
      c = Math.cos(ry),
      s = Math.sin(ry),
      [main, pale] = {
        drug: [0x2c8a5a, 0xf0f8f2],
        burger: [0xc83a2c, 0xfbe8c0],
        cafe: [0x5a3c2c, 0xf0e2cc],
        dark: [0x2a1e40, 0x5c4a78],
        wear: [0x23395c, 0xe8e2d4],
        salon: [0xa8446a, 0xfbeaf0],
      }[id],
      p = (u: number, y: number, o: number): [number, number, number] => [x + c * u + s * o, y, z - s * u + c * o],
      b = (u: number, y: number, o: number, w: number, h: number, d: number, col: number, tilt = 0) =>
        bag.box(w, h, d, col, { p: p(u, y, o), r: [tilt, ry, 0] });
    b(0, 0.5, 0.1, 3, 1, 0.8, pale);
    b(0, 0.28, 0.52, 3.04, 0.56, 0.06, main);
    b(0, 1.04, 0.1, 3.2, 0.09, 1, 0x4a3a32);
    b(0, 1.3, -1, 3.2, 2.6, 0.12, pale);
    for (const u of [-1.55, 1.55]) for (const o of [-0.95, 0.75]) b(u, 1.35, o, 0.1, 2.7, 0.1, 0x3a4048);
    for (let i = 0; i < 9; i++) b((i - 4) * 0.38, 2.62, 0.15, 0.38, 0.06, 2, i % 2 ? pale : main, 0.16);
    b(0, 3.25, 0.35, 3.3, 1.1, 0.18, main);
    for (const q of [0, Math.PI]) {
      const [a, , d] = p(0, 0, 0.35 + (q ? -0.11 : 0.11));
      pn.add(a, 3.25, d, 3.14, 0.96, U[id === 'burger' ? 'stand' : id], ry + q);
    }
    // 洋装店は、つるした服と、店の前の着せ替え人形
    if (id === 'wear') {
      b(0, 2.2, -0.7, 2.9, 0.05, 0.05, 0xb8c0c8);
      [0x7c2434, 0x26304e, 0xd59a2c, 0x59633f, 0xe6adb8, 0x24242a, 0x8fb9dc, 0xc4a87c, 0xf1f0ec, 0x33564a].forEach(
        (col, i) => {
          const u = (i - 4.5) * 0.28;
          b(u, 1.78, -0.7, 0.07, 0.72, 0.42, col);
          b(u, 2.16, -0.7, 0.02, 0.09, 0.02, 0xb8c0c8);
        },
      );
      for (const [u, top, low, skirt] of [
        [-2.15, 0xd59a2c, 0x282932, false],
        [2.15, 0xe6adb8, 0x2b3a60, true],
      ] as [number, number, number, boolean][]) {
        const cy = (y: number, r0: number, r1: number, h: number, col: number, o = 0) => {
          const q = p(u + o, y, 0.35);
          bag.add(new THREE.CylinderGeometry(r0, r1, h, 14), col, { p: q, r: [0, ry, 0] });
        };
        cy(0.03, 0.24, 0.26, 0.06, 0x3a4048);
        if (skirt) {
          cy(0.72, 0.13, 0.3, 0.46, low);
          for (const o of [-0.08, 0.08]) cy(0.28, 0.05, 0.04, 0.5, 0xe8dcc8, o);
        } else for (const o of [-0.09, 0.09]) cy(0.5, 0.1, 0.09, 0.9, low, o);
        cy(1.18, 0.19, 0.16, 0.5, top);
        for (const o of [-0.25, 0.25]) cy(1.14, 0.062, 0.05, 0.56, top, o);
        cy(1.49, 0.045, 0.06, 0.14, 0xe8dcc8);
        const h = p(u, 1.65, 0.35);
        bag.add(new THREE.SphereGeometry(0.11, 14, 10), 0xe8dcc8, { p: h, s: [0.9, 1.15, 1] });
        const [mx, , mz] = p(u, 0, 0.35);
        boxes.push({ minX: mx - 0.3, maxX: mx + 0.3, minZ: mz - 0.3, maxZ: mz + 0.3 });
      }
    }
    // 美容院は、大きな鏡と椅子、回る看板
    if (id === 'salon') {
      for (const u of [-0.8, 0.8]) {
        b(u, 1.85, -0.9, 0.86, 1.2, 0.06, 0xe8c06a);
        b(u, 1.85, -0.86, 0.74, 1.08, 0.04, 0xcfe6f2);
      }
      const pole = p(-2.05, 0, 0.35);
      for (let i = 0; i < 8; i++)
        bag.add(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 14), [0xf6f6f6, 0xc8384a, 0xf6f6f6, 0x2c5aa8][i % 4], {
          p: [pole[0], 0.78 + i * 0.16, pole[2]],
        });
      bag.add(new THREE.CylinderGeometry(0.17, 0.2, 0.7, 14), 0xb8c0c8, { p: [pole[0], 0.35, pole[2]] });
      bag.add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14), 0xb8c0c8, { p: [pole[0], 2.03, pole[2]] });
      boxes.push({ minX: pole[0] - 0.25, maxX: pole[0] + 0.25, minZ: pole[2] - 0.25, maxZ: pole[2] + 0.25 });
    }
    // 棚と、台に並べた品物
    for (let r = 0; r < (id === 'wear' || id === 'salon' ? 0 : 3); r++) {
      b(0, 1.45 + r * 0.42, -0.82, 2.9, 0.04, 0.26, 0x6a5a4c);
      for (let i = 0; i < 12; i++)
        b(
          (i - 5.5) * 0.23,
          1.57 + r * 0.42,
          -0.82,
          0.14,
          0.2,
          0.14,
          (id === 'dark' ? [0x7ad0ff, 0xff6a7a, 0xb07aff, 0x6affb0] : [0xffffff, main, 0xe8b84a, 0x7ab0d0])[
            (i * 5 + r) % 4
          ],
        );
    }
    for (let i = 0; i < 5; i++) b((i - 2) * 0.5, 1.16, 0.25, 0.24, 0.16, 0.24, [main, 0xe8b84a, 0xffffff][i % 3]);
    const hw = 1.65 * Math.abs(c) + 1.05 * Math.abs(s),
      hd = 1.65 * Math.abs(s) + 1.05 * Math.abs(c),
      [mx, , mz] = p(0, 0, -0.3);
    boxes.push({ minX: mx - hw, maxX: mx + hw, minZ: mz - hd, maxZ: mz + hd });
  }

  const put = (f: Front) => {
    const nx = Math.sin(f.ry),
      nz = Math.cos(f.ry),
      tx = nz,
      tz = -nx,
      pt = (u: number, o: number): [number, number] => [f.x + tx * u + nx * o, f.z + tz * u + nz * o],
      face = (uv: typeof U.white, y0: number, y1: number, u = 0, w = f.w, o = 0.1) => {
        const [x, z] = pt(u, o);
        pn.add(x, (y0 + y1) / 2, z, w, y1 - y0, uv, f.ry);
      },
      box = (u: number, y: number, o: number, w: number, h: number, d: number, c: number, tilt = 0) => {
        const [x, z] = pt(u, o);
        bag.box(w, h, d, c, { p: [x, y, z], r: [tilt, f.ry, 0] });
      };
    if (f.id === BAKERY && nx > 0.9) {
      face(U.station, 0, 22);
      for (let i = 0; i <= 11; i++) box(-f.w / 2 + (i * f.w) / 11, 13, 0.22, i < 3 ? 0.3 : 0.12, 17.6, 0.3, 0xe4eaee);
      for (const y of [4.1, 22.1]) box(0, y, 0.2, f.w, 0.22, 0.34, 0x8a9498);
      const [ax, az] = pt(f.w * 0.268, 0.75);
      for (let i = 0; i < 18; i++) {
        const u = f.w * 0.268 + (i - 8.5) * 0.48,
          [x, z] = pt(u, 0.75);
        void ax;
        void az;
        bag.add(new THREE.BoxGeometry(0.48, 0.07, 1.3).rotateX(0.42), i % 2 ? 0xc03848 : 0xf8f0e4, {
          p: [x, 2.72, z],
          r: [0, f.ry, 0],
        });
      }
      for (const [u, w] of [
        [-1.2, 1.8],
        [7.6, 1.4],
      ]) {
        box(u, 0.45, 0.5, w, 0.9, 0.6, 0x8a5a38);
        for (let i = 0; i < 6; i++)
          box(u - w / 2 + 0.2 + i * (w / 6.4), 1.0, 0.5, 0.2, 0.18, 0.4, [0xd89848, 0xb8702c, 0xe8b868][i % 3]);
      }
      return true;
    }
    if (f.id === DENKI) {
      if (nx < -0.5 && nz > 0.5) {
        face(U.denki, 0, 16.5);
        face(U.white, 16.5, 35.5);
        box(0, 16.6, 0.4, f.w, 0.3, 0.8, 0x6a6460);
        box(0, 6.25, 0.8, f.w * 0.94, 0.12, 1.5, 0xf4f0ea, 0.12);
        const [a, b] = pt(1.5, 0.75);
        gacha(a, b, f.ry, 5, 0);
        const [c, d] = pt(-3.4, 0.6);
        gacha(c, d, f.ry, 3, 2);
        return true;
      }
      if (nx < -0.9) {
        face(U.ad, 4.6, 16.5);
        for (const u of [-0.25, 0.25]) face(U.white, 16.5, 35.5, u * f.w, f.w / 2);
        face(U.white, 0, 4.6);
        box(0, 4.6, 0.25, f.w, 0.24, 0.5, 0x6a6460);
        for (const u of [-5.6, 0.2, 6]) {
          const [a, b] = pt(u, 0.4);
          gacha(a, b, f.ry, 8, Math.round(u) + 6);
        }
        return true;
      }
      if (nz > 0.9) {
        face(U.burger, 0, 12);
        for (let i = 0; i < 3; i++) face(U.white, 12, 35.5, (i - 1) * (f.w / 3), f.w / 3);
        box(-f.w * 0.2, 6.1, 0.35, f.w * 0.59, 0.16, 0.7, 0x1c242c);
        box(0, 12.05, 0.25, f.w, 0.24, 0.5, 0x6a6460);
        for (const u of [-11.4, -3.4]) {
          box(u, 1.0, 1.1, 0.7, 1.9, 0.06, 0xf8c020);
          box(u, 1.0, 1.14, 0.56, 1.0, 0.04, 0xc8281c);
        }
        return true;
      }
    }
    if (f.id === PAWN) {
      face(nx > 0.9 ? U.pawn2 : U.pawn, 0, 12.8);
      box(0, 12.95, 0.2, f.w, 0.3, 0.5, 0xb8bcc0);
      if (nx > 0.5 && nz < -0.5) {
        const [a, b] = pt(-2.6, 0.7);
        for (const q of [0, Math.PI])
          pn.add(
            a + tx * 0.2 * (q ? -1 : 1),
            14.6,
            b + tz * 0.2 * (q ? -1 : 1),
            1.7,
            8,
            U.blue,
            f.ry + Math.PI / 2 + q,
          );
        bag.box(1.8, 8.2, 0.36, 0xd8dce0, { p: [a, 14.6, b], r: [0, f.ry + Math.PI / 2, 0] });
      }
      return true;
    }
    return false;
  };
  return { put, texture: () => at.texture(), panels: pn };
}
