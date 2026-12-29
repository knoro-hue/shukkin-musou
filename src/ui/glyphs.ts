import type { StyleId } from '../config/moves';
import type { ItemId } from '../config/items';
import type { OrbId } from '../config/orbs';

/**
 * 操作ボタンの絵。武器の影絵を1つ描いておき、弱・強・必殺で傾きと軌跡を変えて使う。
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
/** 魔晶石の絵。種類ごとの印 */
export const ORB: Record<OrbId, string> = {
  power: at(SWORD, 0, 1.05),
  keen: '<path d="M-28 0C-16 -18 16 -18 28 0 16 18 -16 18 -28 0z"/><circle r="9.500" fill="var(--cut)"/><circle r="4.500"/>',
  life: '<path d="M0 25C-16 12 -25 3 -25 -9c0 -14 18 -18 25 -5 7 -13 25 -9 25 5C25 3 16 12 0 25z"/>',
  zeal: line('M0 -26a26 26 0 1 1 -22 12', 4.4) + '<path d="M0 -14 9 4H2l0 12 -11 -18h7z"/>',
  haste: '<circle r="24"/><circle r="18.500" fill="var(--cut)"/>' + line('M0 -12V0l9 6', 4),
  guard:
    '<path d="M0 -28c8 5 15 7 23 7 1 22 -6 38 -23 49 -17 -11 -24 -27 -23 -49 8 0 15 -2 23 -7z"/>' +
    cut('M0 -18v34M-14 -4h28', 2.6),
  // 黒い太陽
  ruin:
    Array.from({ length: 8 }, (_, i) => at('<path d="M-4 -17 0 -30l4 13z"/>', i * 45)).join('') +
    '<circle r="16"/><circle cx="5" cy="-3" r="10" fill="var(--cut)"/>',
  tyrant: '<path d="M-27 18 -28 -14l14 12L0 -24l14 22 14 -12 -1 32z"/>' + cut('M-26 11h52', 3),
  ogre:
    '<path d="M-20 -4C-28 -12 -28 -20 -24 -28c2 9 7 12 13 14h22c6 -2 11 -5 13 -14 4 8 4 16 -4 24 2 18 -8 30 -20 30S-22 14 -20 -4z"/>' +
    cut('M-13 0l9 5M13 0l-9 5M-9 14h18', 3.4),
  reaper: line('M-12 28 10 -22', 4.4) + '<path d="M11 -26C-4 -30 -22 -24 -28 -8c12 -8 24 -9 34 -4z"/>',
  truth:
    '<path d="M-28 4C-16 -13 16 -13 28 4 16 20 -16 20 -28 4z"/><circle cy="4" r="9" fill="var(--cut)"/><path d="M0 -5v18" stroke="currentColor" stroke-width="4"/>' +
    line('M0 -18v-10M-15 -14l-5 -9M15 -14l5 -9', 3.4),
  heaven:
    line('M0 -28 26 17h-52z', 3.6) +
    '<path d="M-14 4C-8 -4 8 -4 14 4 8 12 -8 12 -14 4z"/><circle cy="4" r="3.600" fill="var(--cut)"/>',
  aurora:
    '<path d="M0 -30 6 -6 30 0 6 6 0 30 -6 6 -30 0 -6 -6z"/>' +
    line('M-19 -19l7 7M19 -19l-7 7M-19 19l7 -7M19 19l-7 -7', 3),
  phoenix:
    '<path d="M0 -26c5 5 5 9 3 13 9 -1 18 -7 26 -15 0 18 -8 28 -20 31L0 28 -9 3C-21 0 -29 -10 -29 -28c8 8 17 14 26 15 -2 -4 -2 -8 3 -13z"/>',
  ocean: line(
    'M-28 -14c7 -9 14 -9 19 0s12 9 19 0 11 -9 18 0M-28 3c7 -9 14 -9 19 0s12 9 19 0 11 -9 18 0M-28 20c7 -9 14 -9 19 0s12 9 19 0 11 -9 18 0',
    5,
  ),
  fount: '<path d="M0 -29C10 -13 18 -4 18 8A18 18 0 0 1 -18 8C-18 -4 -10 -13 0 -29z"/>' + cut('M0 -2v18M-9 7H9', 4),
  fang: '<path d="M-26 -18c16 7 36 7 52 0L20 -4 14 24 7 -1h-14L-14 24 -20 -4z"/>',
  adamant: '<path d="M-15 -22h30L29 -6 0 27 -29 -6z"/>' + cut('M-28 -6h56M-11 -6 0 26 11 -6M-11 -6 0 -21 11 -6', 2.4),
  mirror: '<ellipse cy="-7" rx="19" ry="21"/><path d="M-4 13h8v17h-8z"/>' + cut('M-9 -2 3 -17M-2 3 10 -12', 3),
  sun: '<circle r="13"/>' + Array.from({ length: 8 }, (_, i) => at(line('M0 -19v-9', 4.4), i * 45)).join(''),
  nought: line('M14 -20A24 24 0 1 0 23 -6', 6),
  epoch:
    '<path d="M-20 -28h40v7C20 -8 8 -4 6 0c2 4 14 8 14 21v7h-40v-7C-20 8 -8 4 -6 0 -8 -4 -20 -8 -20 -21z"/>' +
    cut('M-12 -17h24M-11 20 0 11l11 9', 3),
  gemini: at(`<path d="${STAR}"/>`, 0, 2.6, -11, 6) + at(`<path d="${STAR}"/>`, 0, 1.9, 15, -11),
  midas: '<path d="M-14 -10h28l12 28h-52z"/><path d="M-7 -26H7l5 12h-24z"/>' + cut('M-17 -2h34M-21 8h42', 2.4),
  sage:
    '<path d="M-28 -18c10 -4 20 -3 28 3 8 -6 18 -7 28 -3v38c-10 -4 -20 -3 -28 3 -8 -6 -18 -7 -28 -3z"/>' +
    cut('M0 -14v36M-20 -6h11M-20 4h11M9 -6h11M9 4h11', 2.6),
};
export const orbGlyph = (id: OrbId) =>
  `<svg viewBox="-32 -32 64 64" fill="currentColor" aria-hidden="true">${ORB[id]}</svg>`;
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
  burger:
    '<path d="M-25 -5c0 -26 50 -26 50 0zM-25 11h50v4c0 6 -4 9 -9 9h-32c-5 0 -9 -3 -9 -9z"/><rect x="-28" y="-2" width="56" height="10" rx="5"/>' +
    cut('M-10 -15v.1M0 -18v.1M10 -15v.1M-27 3c9 5 9 -4 18 0s9 4 18 0 9 -4 18 0', 2.6),
  meal:
    at(
      '<path d="M-25 -5c0 -26 50 -26 50 0zM-25 11h50v4c0 6 -4 9 -9 9h-32c-5 0 -9 -3 -9 -9z"/><rect x="-28" y="-2" width="56" height="10" rx="5"/>',
      0,
      0.68,
      -11,
      9,
    ) +
    '<path d="M9 -17h20l-3 42h-14z"/>' +
    line('M19 -17l3 -12h6', 3) +
    cut('M10 -8h18', 2.4),
  coffee:
    '<path d="M-24 -8h38v19c0 9 -6 15 -15 15h-8c-9 0 -15 -6 -15 -15z"/>' +
    line('M14 -3h6c9 0 9 15 0 15h-7M-13 -15c-4 -5 4 -7 0 -13M1 -15c-4 -5 4 -7 0 -13', 3.6),
  sandwich: '<path d="M-27 19 0 -24l27 43z"/>' + cut('M-21 9h42M-17 2.500h34', 2.8),
  cake:
    '<path d="M-26 -4 18 -20c6 4 8 10 8 16z"/><path d="M-26 -1h52v25h-52z"/>' +
    cut('M-26 11h52', 3) +
    '<circle cx="6" cy="-22" r="6"/>',
};
export const itemGlyph = (id: ItemId | 'bag') =>
  `<svg viewBox="-32 -32 64 64" fill="currentColor" aria-hidden="true">${ITEM[id]}</svg>`;
/** 身をかがめて駆け抜ける人 */
const DODGE =
  '<circle cx="13" cy="-18" r="6"/>' +
  line('M7 -8 -2 6', 9) +
  line('M7 -8 17 0 24 -5M4 -9 -9 -8 -13 1', 4.6) +
  line('M-1 6 11 12 7 25M-3 7 -11 16 -23 15', 5.4) +
  line('M-28 -14h12M-30 -4h9', 3, 0.7);
const RANGED = new Set<StyleId>(['stapler', 'psy']);

export type PadIcon = 'light' | 'heavy' | 'skill' | 'dodge' | 'guard' | 'special';
export function glyph(id: StyleId, k: PadIcon): string {
  const w = WEAPON[id];
  let s = '';
  if (k === 'dodge') s = DODGE;
  else if (k === 'guard') s = ORB.guard;
  else if (k === 'skill') s = SKILL[id];
  else if (k === 'special')
    s =
      Array.from({ length: 12 }, (_, i) =>
        at(`<path d="M-2.200 -${i % 2 ? 23 : 21}L0 -${i % 2 ? 30 : 34}L2.200 -${i % 2 ? 23 : 21}z"/>`, i * 30),
      ).join('') + at(w, 0, 0.66);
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
