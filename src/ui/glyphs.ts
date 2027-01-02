import type { StyleId } from '../config/moves';
import { ELEMENT, type ElementId } from '../config/elements';
import type { ItemId } from '../config/items';

/**
 * 操作ボタンの絵。武器の影絵を1つ描いておき、弱・強・奥義で傾きと軌跡を変えて使う。
 * 原点が中心、上向き、おおよそ ±24 の大きさ。色はボタンの文字色、切れ目は --cut。
 */
const cut = (d: string, w = 2) =>
  `<path d="${d}" fill="none" stroke="var(--cut)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const line = (d: string, w = 3, o = 1) =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
const at = (s: string, r = 0, k = 1, x = 0, y = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${s}</g>`;
const STAR = 'M0 -7 1.800 -2.200 7 -2.200 2.800 1 4.400 6 0 3 -4.400 6 -2.800 1 -7 -2.200 -1.800 -2.200z';
/** 日本刀。反った刃・小さな鍔・長い柄 */
const SWORD =
  '<path d="M-2.600 8C-3 -8 -0.500 -20 6 -30 5.500 -16 3 -4 2.600 8z"/><path d="M-6.500 9.500h13v2.600h-13zM-2.200 13.600h4.400l0.600 14h-5.600z"/>' +
  cut('M1 6C1 -6 2.500 -16 5 -24M-2 17.500l4.500 3M-2.400 22l5 3', 1.1);
const BULLET = '<path d="M-3.500 6v-9l3.500 -7 3.500 7v9z"/>';

const WEAPON: Record<StyleId, string> = {
  fists:
    '<path d="M-18 -9c0-3 2-5 5-5 1-3 7-4 9-1 2-3 8-3 9 1 3-2 8-1 9 3 3 1 4 3 4 6v8c0 9-6 15-15 15h-6c-9 0-15-6-15-14z"/>' +
    '<path d="M-14 -15l3 -8 3 7zM-4 -17l4 -9 3 9zM7 -16l4 -8 3 9z"/>' +
    cut('M-9 -12v10M0 -13v11M9 -11v9M-17 3h17c4 0 5 6 1 6h-7'),
  rulers: at(SWORD, 40, 1, 0, 1) + `<g stroke="var(--cut)" stroke-width="1.600">${at(SWORD, -40, 1, 0, 1)}</g>`,
  harisen: at(SWORD, 8, 1.12, -1, 0),
  // 大型の回転式拳銃
  stapler:
    '<path d="M-29 -14h3v-2h3v2h27v-1h9l5 -4 3 2 -4 5v4c3 2 6 9 7 18 0 3 -9 5 -11 2l-5 -11h-4c-1 4 -9 4 -10 -1v-1h-3v-4h-20z"/>' +
    cut('M-24 -9h15M-7 -12h9v9h-9zM-7 -9h9M-7 -6h9M-3 0c0 3 5 3 5 0', 1.5),
  // 開いた本
  psy:
    '<path d="M-1.200 -15C-8 -20 -18 -21 -28 -19v35c10 -2 20 -1 26.800 4zM1.200 -15C8 -20 18 -21 28 -19v35c-10 -2 -20 -1 -26.800 4z"/>' +
    cut('M-23 -12c6 -1 12 0 17 2M-23 -5c6 -1 12 0 17 2M-23 2c6 -1 12 0 17 2', 1.8) +
    '<circle cx="15" cy="-2" r="7.500" fill="none" stroke="var(--cut)" stroke-width="1.800"/>' +
    cut('M15 -8l5 9h-10z', 1.4),
};
/** 技のボタンの絵 */
const SKILL: Record<StyleId, string> = {
  // 拳の嵐
  fists:
    at(WEAPON.fists, 0, 0.62, 7, 5) +
    at(WEAPON.fists, 0, 0.4, -14, -12) +
    line('M-28 -4h9M-30 6h10M-27 16h12M4 -24h12M10 -17h14', 3),
  // 三日月
  rulers:
    '<path d="M8 -26a26 26 0 1 0 18 34 21 21 0 1 1 -18 -34z"/>' +
    at(`<path d="${STAR}"/>`, 0, 1, 14, -10) +
    line('M-29 -14h8M-31 -4h7', 3),
  harisen: line(
    'M-24 -9h31c9 0 9 -13 0 -13 -4 0 -6 2 -7 5M-26 1h43c10 0 10 14 0 14 -4 0 -6 -2 -7 -5M-20 11h19c8 0 8 12 0 12 -3 0 -5 -1 -6 -4',
    4.2,
  ),
  stapler: Array.from({ length: 6 }, (_, i) => at(at(BULLET, 0, 1.25, 0, -19), i * 60)).join('') + '<circle r="6"/>',
  // 手のひらの陣
  psy:
    '<circle r="26" fill="none" stroke="currentColor" stroke-width="3"/><circle r="20" fill="none" stroke="currentColor" stroke-width="1.600"/>' +
    line('M0 -20 17.300 10h-34.600zM0 20 17.300 -10h-34.600z', 2.2) +
    '<circle r="5"/>',
};
/** 道具の絵 */
export const ITEM: Record<ItemId | 'bag', string> = {
  bag:
    '<path d="M-11 -13v-5c0 -14 22 -14 22 0v5h-5v-5c0 -7 -12 -7 -12 0v5z"/><path d="M-21 -14h42l4 40h-50z"/>' +
    cut('M0 -5v20M-10 5h20', 5),
  bandage: at(
    '<rect x="-28" y="-10" width="56" height="20" rx="10"/>' +
      cut('M-9 -9v18M9 -9v18M-3 -3v.1M3 -3v.1M-3 3v.1M3 3v.1', 2.4),
    -35,
  ),
  salve:
    '<rect x="-16" y="-26" width="32" height="10" rx="2"/><path d="M-21 -13h42v32c0 5 -3 8 -8 8h-26c-5 0 -8 -3 -8 -8z"/>' +
    cut('M0 -4v20M-10 6h20', 5),
  elixir:
    '<path d="M-6 -28h12v13l15 28c3 7 -1 14 -8 14h-26c-7 0 -11 -7 -8 -14l15 -28z"/>' + cut('M-13 8h26M-9 -20h18', 2.4),
  drink: '<path d="M-6 -29h12v7l5 8v38c0 3 -2 5 -5 5h-12c-3 0 -5 -2 -5 -5v-38l5 -8z"/>' + cut('M3 -7-5 7H4L-2 19', 3),
  // 雪の結晶の付いた缶
  cooler:
    '<rect x="-15" y="-29" width="30" height="7" rx="2"/><path d="M-19 -19h38v38c0 5 -3 8 -8 8h-22c-5 0 -8 -3 -8 -8z"/>' +
    cut('M0 -11v26M-11.300 -4.500 11.300 8.500M-11.300 8.500 11.300 -4.500', 3),
  cell:
    '<rect x="-8" y="-30" width="16" height="7" rx="2"/><rect x="-17" y="-21" width="34" height="50" rx="5"/>' +
    cut('M4 -13-7 5H6L-4 21', 3.6),
  // 弾
  boost: [-15, 0, 15]
    .map(
      (x) =>
        `<path d="M${x - 6} 24v-30c0 -9 3 -16 6 -20 3 4 6 11 6 20v30z"/>` + cut(`M${x - 6} 14h12M${x - 6} -5h12`, 2.4),
    )
    .join(''),
  plate: '<path d="M-22 -24h44l6 14v20l-14 18h-28l-14 -18v-20z"/>' + cut('M-12 -12h24M-16 2h32M-10 15h20', 3.4),
  smoke:
    '<circle cx="-14" cy="-8" r="12"/><circle cx="4" cy="-15" r="14"/><circle cx="18" cy="-3" r="10"/><circle cx="0" cy="0" r="13"/><rect x="-9" y="15" width="18" height="14" rx="3"/>' +
    cut('M-9 21h18', 2.4),
  flash:
    '<circle r="10"/>' +
    line(
      'M0 -29v12M0 29V17M-29 0h12M29 0H17M-20.500 -20.500l8 8M20.500 -20.500l-8 8M-20.500 20.500l8 -8M20.500 20.500l-8 -8',
      5,
    ),
};
export const itemGlyph = (id: ItemId | 'bag') =>
  `<svg viewBox="-32 -32 64 64" fill="currentColor" aria-hidden="true">${ITEM[id]}</svg>`;
/** 渦を巻いて噴き上がる炎。左右に小さな火の舌が立つ */
const BLAZE =
  '<path d="M0 32C-13 30 -24 22 -26 9 -28 -3 -22 -11 -27 -25 -19 -20 -15 -14 -14 -7 -12 -17 -12 -24 -3 -33 -3 -25 2 -20 7 -12 10 -17 11 -22 8 -30 19 -23 21 -14 20 -6 23 -8 25 -11 26 -16 31 -3 29 9 24 17 19 26 11 31 0 32z"/><path d="M17 -32C21 -29 23 -26 22 -21 19 -24 18 -27 17 -32zM-20 -31C-16 -29 -15 -26 -16 -22 -19 -24 -20 -27 -20 -31z"/>';
/** 炎の中に抜く武器の、傾き・大きさ・位置 */
const CORE: Record<StyleId, [number, number, number, number]> = {
  fists: [0, 0.72, 0, 11],
  rulers: [0, 0.74, 0, 9],
  harisen: [32, 0.78, 0, 8],
  stapler: [-14, 0.74, 3, 11],
  psy: [0, 0.68, 0, 11],
};
/** 身をかがめて駆け抜ける人 */
const DODGE =
  '<circle cx="13" cy="-18" r="6"/>' +
  line('M7 -8 -2 6', 9) +
  line('M7 -8 17 0 24 -5M4 -9 -9 -8 -13 1', 4.6) +
  line('M-1 6 11 12 7 25M-3 7 -11 16 -23 15', 5.4) +
  line('M-28 -14h12M-30 -4h9', 3, 0.7);
const SHIELD =
  '<path d="M0 -28c8 5 15 7 23 7 1 22 -6 38 -23 49 -17 -11 -24 -27 -23 -49 8 0 15 -2 23 -7z"/>' +
  cut('M0 -18v34M-14 -4h28', 2.6);
const RANGED = new Set<StyleId>(['stapler', 'psy']);

export type PadIcon = 'light' | 'heavy' | 'skill' | 'dodge' | 'guard' | 'special';
export function glyph(id: StyleId, k: PadIcon): string {
  const w = WEAPON[id];
  let s = '';
  if (k === 'dodge') s = DODGE;
  else if (k === 'guard') s = SHIELD;
  else if (k === 'skill') s = SKILL[id];
  // 奥義：燃え上がる炎の中に、武器を白く抜く
  else if (k === 'special') s = BLAZE + `<g fill="var(--cut)">${at(w, ...CORE[id])}</g>`;
  else if (RANGED.has(id))
    s =
      k === 'light'
        ? at(w, 0, 0.8, 4, 3) + line('M-27 -7h-3M-25 -16l-3 -2', 3.4)
        : at(w, -10, 0.86, 6, 4) + line('M-24 -8h-6M-22 -18l-5 -4M-24 2l-5 3M-14 -23l-2 -6', 3.8);
  else if (id === 'fists')
    s =
      k === 'light'
        ? at(w, 0, 0.88, 4, 3) + line('M-27 -9h7M-29 1h7M-27 11h7', 3)
        : at(w, 0, 0.98, 0, 5) + line('M0 -19v-9M-13 -17l-6 -8M13 -17l6 -8', 4);
  // 弱は軽い一筋、強は振り抜いた太い弧
  else if (k === 'light') s = at(w, 36, 0.86, 2, 2) + line('M-22 -8a24 24 0 0 1 14 -16', 3);
  else s = at(w, -38, 0.92, 1, 3) + line('M3 -27a27 27 0 0 1 24 25', 5) + line('M11 -17a19 19 0 0 1 8 11', 3, 0.7);
  return `<svg viewBox="-32 -32 64 64" fill="currentColor" aria-hidden="true">${s}</svg>`;
}

/** 肉球の絵 */
export const pawMark = () =>
  `<svg class="paw" viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="16" rx="6.4" ry="5.2"/><ellipse cx="4.6" cy="10.4" rx="2.3" ry="3"/><ellipse cx="9.4" cy="6" rx="2.4" ry="3.2"/><ellipse cx="14.8" cy="6" rx="2.4" ry="3.2"/><ellipse cx="19.5" cy="10.4" rx="2.3" ry="3"/></svg>`;

/** 右の縦の札の絵 */
export const railGlyph = (k: 'arms' | 'wear' | 'board' | 'brew') =>
  `<svg viewBox="-32 -32 64 64" aria-hidden="true"><g fill="currentColor">${
    {
      arms: at(SWORD, 42, 1.12, 0, 1) + `<g stroke="var(--cut)" stroke-width="1.600">${at(SWORD, -42, 1.12, 0, 1)}</g>`,
      // 襟の付いた上着
      wear:
        '<path d="M-9 -25 0 -17 9 -25 20 -20 29 -4 20 2 17 -3v29h-34v-29l-3 5 -9 -6 9 -16z"/>' +
        cut('M-9 -25 0 -4 9 -25M0 -4v29M5 6h6', 2.2),
      // 光る結晶
      board:
        '<path d="M0 -29 17 -11 0 29 -17 -11z"/>' +
        cut('M-17 -11h34M-7 -11 0 -29 7 -11 0 29z', 2) +
        line('M-26 10v10M-31 15h10M25 -26v8M21 -22h8', 2.6),
      // 魔法陣の上の肉球
      brew:
        line('M0 -29a29 29 0 1 0 .01 0', 2.6) +
        '<ellipse cx="0" cy="8" rx="11" ry="9"/><ellipse cx="-14" cy="-2" rx="4" ry="5.4"/><ellipse cx="-5.4" cy="-10" rx="4" ry="5.6"/><ellipse cx="5.4" cy="-10" rx="4" ry="5.6"/><ellipse cx="14" cy="-2" rx="4" ry="5.4"/>',
    }[k]
  }</g></svg>`;

/** 属性の絵。炎・雪の結晶・稲妻・渦・岩・光 */
const ELEMENT_ART: Record<ElementId, string> = {
  fire:
    '<path d="M3 -30C6 -17 21 -11 20 8 19 21 10 29 0 29 -12 29 -20 20 -20 8 -20 -2 -14 -8 -11 -16 -8 -12 -6 -9 -5 -5 0 -12 4 -19 3 -30z"/>' +
    '<path d="M1 -3C3 5 10 8 10 16 10 22 6 26 0 26 -6 26 -10 22 -10 16 -10 9 0 6 1 -3z" fill="var(--in)"/>',
  water: [0, 60, 120].map((r) => at(line('M0 -28V28M-7 -24 0 -17 7 -24M-7 24 0 17 7 24', 4.4), r)).join(''),
  bolt: '<path d="M6 -31 -18 4H-3L-8 31 18 -7H3z"/>',
  wind:
    line('M-27 -7H10a8.5 8.500 0 1 0 -8.500 -8.500', 5) +
    line('M-22 5H19a7.500 7.500 0 1 1 -7.500 7.500', 5) +
    line('M-27 17H-2a6 6 0 1 1 -6 6', 5),
  light:
    '<path d="M0 -31 5.500 -5.500 31 0 5.500 5.500 0 31 -5.500 5.500 -31 0 -5.500 -5.500z"/>' +
    [45, 135, 225, 315].map((r) => at('<path d="M-2.400 -11 0 -23 2.400 -11z"/>', r)).join(''),
  // 欠けた月と、吸い込まれる影
  dark: '<path d="M8 -29A29 29 0 1 0 29 9 23 23 0 1 1 8 -29z"/><path d="M14 -15 16.500 -7.500 24 -5 16.500 -2.500 14 5 11.500 -2.500 4 -5 11.500 -7.500z" fill="var(--in)"/>',
};
/** 絵の色と、内側の明るい色 */
const ELEMENT_INK: Record<ElementId, [string, string]> = {
  fire: ['#ff7a3c', '#ffe3a6'],
  water: ['#8fdcff', '#ffffff'],
  bolt: ['#b9a8ff', '#ffffff'],
  wind: ['#8ff0c0', '#ffffff'],
  light: ['#ffe48a', '#ffffff'],
  dark: ['#b07cff', '#f0dcff'],
};
export const elementGlyph = (id: ElementId) =>
  `<svg class="el" viewBox="-32 -32 64 64" fill="currentColor" style="color:${ELEMENT_INK[id][0]};--in:${ELEMENT_INK[id][1]}" role="img" aria-label="${ELEMENT[id].mark}属性">${ELEMENT_ART[id]}</svg>`;
