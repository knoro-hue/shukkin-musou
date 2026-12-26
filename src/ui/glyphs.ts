import type { StyleId } from '../config/moves';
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
const STAR = 'M0 -7 1.800 -2.200 7 -2.200 2.800 1 4.400 6 0 3 -4.400 6 -2.800 1 -7 -2.200 -1.800 -2.200z',
  BACK = '<rect x="-8.500" y="-14" width="17" height="28" rx="1.500"/>',
  CARD = BACK + `<path d="${STAR}" fill="var(--cut)"/>` + cut('M-5 -10.500h10M-5 10.500h10', 1.4);
const SWORD = '<path d="M-3.400 9V-19l3.400 -9 3.400 9V9zM-9 10h18v4h-18zM-2 15h4v10h-4z"/>' + cut('M0 -18v24', 1.6);
const BULLET = '<path d="M-3.500 6v-9l3.500 -7 3.500 7v9z"/>';
const CRYSTAL = '<path d="M0 -26 11 -7 0 26 -11 -7z"/>' + cut('M-10 -7h20M0 -25l-4 18 4 32 4 -32z', 1.6);

const WEAPON: Record<StyleId, string> = {
  fists:
    '<path d="M-18 -9c0-3 2-5 5-5 1-3 7-4 9-1 2-3 8-3 9 1 3-2 8-1 9 3 3 1 4 3 4 6v8c0 9-6 15-15 15h-6c-9 0-15-6-15-14z"/>' +
    '<path d="M-14 -15l3 -8 3 7zM-4 -17l4 -9 3 9zM7 -16l4 -8 3 9z"/>' +
    cut('M-9 -12v10M0 -13v11M9 -11v9M-17 3h17c4 0 5 6 1 6h-7'),
  legs:
    '<path d="M-9 -27h15l-1 20c0 5 2 8 7 10l10 5c4 2 5 9 1 12h-31c-3 0 -4 -2 -4 -5z"/>' +
    cut('M-9 -19h14M-10 -12h15M-11 13h34M4 -5l-6 6', 1.8) +
    '<path d="M-13 -3c-8 0 -13 -4 -16 -11 5 2 10 2 16 1zM-13 7c-6 1 -11 -1 -14 -6 5 1 9 0 14 -2z"/>',
  umbrella:
    '<path d="M0 -31 6 -17 3.500 -8h-7L-6 -17z"/><path d="M-4 -8h8l9 -6c0 8 -4 12 -10 12h-6c-6 0 -10 -4 -10 -12z"/><rect x="-1.900" y="-3" width="3.800" height="30" rx="1.500"/>' +
    '<path d="M0 32l-3 -5h6z"/>' +
    cut('M0 -26v16', 1.6),
  rulers: at(SWORD, 40, 1, 0, 1) + `<g stroke="var(--cut)" stroke-width="1.600">${at(SWORD, -40, 1, 0, 1)}</g>`,
  harisen:
    '<path d="M-8 6 -9 -16l-2.500 -5L0 -31 11.500 -21 9 -16 8 6z"/><path d="M-15 7h30l-3 5h-24z"/><rect x="-2.500" y="12" width="5" height="13"/><circle cy="27" r="3.500"/>' +
    cut('M0 -24V4M-5.500 -16 -4.500 4M5.500 -16 4.500 4', 1.8),
  hammer:
    '<rect x="-2.200" y="-27" width="4.400" height="56" rx="2"/><path d="M2 -20c6 0 9 -3 12 -8 9 8 9 24 0 32 -3 -5 -6 -8 -12 -8zM-2 -20c-6 0 -9 -3 -12 -8 -9 8 -9 24 0 32 3 -5 6 -8 12 -8z"/>' +
    cut('M8 -15v6M-8 -15v6', 2.4) +
    '<circle cy="-12" r="3.600"/>',
  stapler:
    '<path d="M-26 -15h30v-3h19v14h-15l-2 4h-7l5 17c0 3 -10 4 -11 0l-4 -14h-3v-10h-12z"/>' +
    cut('M-22 -10h22M6 -10h12', 1.8) +
    '<circle cx="-15" cy="1" r="3"/>',
  cards:
    at(BACK, -24, 1, -9, 2) +
    `<g stroke="var(--cut)" stroke-width="1.600">${at(BACK, 24, 1, 9, 2)}</g>` +
    `<g stroke="var(--cut)" stroke-width="1.600">${at(BACK, 0, 1.08, 0, -3)}</g>` +
    at(CARD, 0, 1.08, 0, -3),
  psy:
    at(CRYSTAL, 0, 0.86, 0, -2) +
    at(CRYSTAL, 0, 0.38, -20, -10) +
    at(CRYSTAL, 0, 0.38, 20, 2) +
    line('M-15 11c-9 3 -13 7 -9 10 8 6 45 1 49 -7 1 -3 -3 -4 -9 -4', 2.6),
  bulky:
    '<path d="M-14 -25c0 -3 2 -4 5 -4h12c3 0 4 2 4 4l2 18c0 2 -1 3 -3 3h-15c-2 0 -4 -1 -4 -3zM-12 -1h24c4 0 5 7 1 7h-25c-4 0 -4 -7 0 -7z"/>' +
    line('M0 7v10M-13 23l13 -7 13 7M0 17v7', 3.4) +
    '<circle cx="-13" cy="25" r="3"/><circle cx="13" cy="25" r="3"/><circle cx="0" cy="26" r="3"/>',
  bat: '<path d="M-3.500 -27h7l3 11h-13zM-7.400 -13h14.800l2.600 10h-20zM-10.800 0h21.600l3 12h-27.600z"/><rect x="-20" y="15" width="40" height="7" rx="2"/>',
};
/** 拾った物は、同じ振り方でも形が違う */
const THING: Record<string, string> = {
  monitor:
    '<rect x="-24" y="-22" width="48" height="32" rx="3"/>' +
    '<rect x="-19.500" y="-17.500" width="39" height="23" rx="1" fill="var(--cut)"/>' +
    line('M-12 -3l6 -7M-3 -2l9 -10', 2.6, 0.8) +
    '<path d="M-4 10h8l1.500 9h7a2 2 0 0 1 0 5h-25a2 2 0 0 1 0 -5h7z"/>',
  keyboard:
    '<rect x="-10.500" y="-27" width="21" height="54" rx="3"/>' +
    cut(
      'M-5.500 -21v0M0 -21v0M5.500 -21v0M-5.500 -14v0M0 -14v0M5.500 -14v0M-5.500 -7v0M0 -7v0M5.500 -7v0M-5.500 0v0M0 0v0M5.500 0v0M-5.500 7v0M0 7v0M5.500 7v0M-5.500 14v5M0 14v0M5.500 14v0M0 21v0M5.500 21v0',
      3.6,
    ),
};
/** 技のボタンの絵 */
const SKILL: Record<StyleId, string> = {
  // 拳の嵐
  fists:
    at(WEAPON.fists, 0, 0.62, 7, 5) +
    at(WEAPON.fists, 0, 0.4, -14, -12) +
    line('M-28 -4h9M-30 6h10M-27 16h12M4 -24h12M10 -17h14', 3),
  legs: at(WEAPON.legs, -28, 0.68, 8, 2) + line('M-28 -12h13M-30 -1h11M-28 10h10M-20 21h9', 3.2),
  // 竜の鱗の盾
  umbrella:
    '<path d="M0 -28c8 5 15 7 23 7 1 22 -6 38 -23 49 -17 -11 -24 -27 -23 -49 8 0 15 -2 23 -7z"/>' +
    cut('M-15 -11c5 5 10 5 15 0 5 5 10 5 15 0M-15 1c5 5 10 5 15 0 5 5 10 5 15 0M-10 13c4 4 7 4 10 0 3 4 6 4 10 0', 2.2),
  // 三日月
  rulers:
    '<path d="M8 -26a26 26 0 1 0 18 34 21 21 0 1 1 -18 -34z"/>' +
    at(`<path d="${STAR}"/>`, 0, 1, 14, -10) +
    line('M-29 -14h8M-31 -4h7', 3),
  harisen: line(
    'M-24 -9h31c9 0 9 -13 0 -13 -4 0 -6 2 -7 5M-26 1h43c10 0 10 14 0 14 -4 0 -6 -2 -7 -5M-20 11h19c8 0 8 12 0 12 -3 0 -5 -1 -6 -4',
    4.2,
  ),
  hammer: at(WEAPON.hammer, 0, 0.72, 0, 8) + line('M-13 -21 0 -29 13 -21', 4),
  stapler: Array.from({ length: 6 }, (_, i) => at(at(BULLET, 0, 1.25, 0, -19), i * 60)).join('') + '<circle r="6"/>',
  cards:
    at(`<path d="${STAR}"/>`, 0, 1.1) +
    Array.from({ length: 5 }, (_, i) =>
      at(at('<rect x="-5.500" y="-8" width="11" height="16" rx="1.200"/>', 62, 1, 0, -20), i * 72),
    ).join(''),
  // 浮かぶ瓦礫
  psy:
    '<path d="M-6 -10 4 -13 12 -4 8 8 -5 9 -12 0z"/><path d="M-24 -18l8 -4 5 6 -5 6 -8 -1zM14 -25l8 1 2 8 -7 3 -6 -5zM-23 10l7 -3 6 6 -4 7 -8 -1zM15 11l8 -2 4 7 -6 6 -7 -4z"/>' +
    cut('M-5 -9l5 8 -5 9M0 -1l11 -3', 1.8),
  bulky: line('M-27 18c6 -2 11 -6 14 -11M-20 26c7 -2 13 -6 17 -11', 3.4),
  bat: line('M-27 16c6 -2 11 -6 14 -11M-20 25c7 -2 13 -6 17 -11', 3.4),
};
/** 魔晶石の絵。種類ごとの印 */
export const ORB: Record<OrbId, string> = {
  fire:
    '<path d="M2 -27c2 9 14 13 14 29 0 13 -7 20 -16 20s-16 -7 -16 -18c0 -8 5 -12 7 -18 2 4 3 6 5 7 2 -6 3 -12 6 -20z"/>' +
    cut('M0 16c-5 0 -7 -4 -6 -8 1 -4 5 -6 6 -11 3 5 7 8 6 13 -1 4 -3 6 -6 6', 2),
  ice:
    line('M0 -26v52M-22 -13 22 13M-22 13 22 -13', 4) +
    line('M-6 -22l6 6 6 -6M-6 22l6 -6 6 6M-22 -5l7 -3 -1 -8M22 5l-7 3 1 8M-22 5l7 3 -1 8M22 -5l-7 -3 1 -8', 3),
  bolt: '<path d="M6 -28-16 4h13l-6 24L16 -6H3z"/>',
  wind: line('M-24 -8h31c9 0 9 -14 0 -14 -4 0 -6 2 -7 5M-26 3h43c10 0 10 15 0 15 -4 0 -6 -2 -7 -5M-20 14h19', 4.4),
  earth: '<path d="M0 -26 24 -8 15 22h-30L-24 -8z"/>' + cut('M0 -25 -5 -3 12 3 14 21M-5 -3l-18 -4M-5 -3l-9 24', 2.2),
  light: '<circle r="9"/>' + Array.from({ length: 8 }, (_, i) => at('<path d="M-3 -13h6L0 -28z"/>', i * 45)).join(''),
  cure: '<path d="M-7 -25h14v18h18v14h-18v18h-14v-18h-18v-14h18z"/>',
  all:
    '<circle r="7"/>' +
    Array.from({ length: 6 }, (_, i) => at('<circle cy="-21" r="4.500"/>' + line('M0 -8v5', 2.4), i * 60)).join(''),
  twin:
    at('<path d="M0 -20 13 0 0 20 -13 0z"/>', 0, 1, -10, 0) +
    `<g stroke="var(--cut)" stroke-width="2.400">${at('<path d="M0 -20 13 0 0 20 -13 0z"/>', 0, 1, 10, 0)}</g>`,
  drain:
    '<path d="M0 25C-16 12 -25 3 -25 -9c0 -14 18 -18 25 -5 7 -13 25 -9 25 5C25 3 16 12 0 25z"/>' +
    cut('M0 -6v18M-6 6l6 6 6 -6', 3),
  swift: '<path d="M-24 -20 2 0 -24 20zM-1 -20 25 0 -1 20z"/>',
  power: at(SWORD, 0, 1.05),
  keen: '<path d="M-28 0C-16 -18 16 -18 28 0 16 18 -16 18 -28 0z"/><circle r="9.500" fill="var(--cut)"/><circle r="4.500"/>',
  life: '<path d="M0 25C-16 12 -25 3 -25 -9c0 -14 18 -18 25 -5 7 -13 25 -9 25 5C25 3 16 12 0 25z"/>',
  zeal: line('M0 -26a26 26 0 1 1 -22 12', 4.4) + '<path d="M0 -14 9 4H2l0 12 -11 -18h7z"/>',
  haste: '<circle r="24"/><circle r="18.500" fill="var(--cut)"/>' + line('M0 -12V0l9 6', 4),
  guard:
    '<path d="M0 -28c8 5 15 7 23 7 1 22 -6 38 -23 49 -17 -11 -24 -27 -23 -49 8 0 15 -2 23 -7z"/>' +
    cut('M0 -18v34M-14 -4h28', 2.6),
};
export const orbGlyph = (id: OrbId) =>
  `<svg viewBox="-32 -32 64 64" fill="currentColor" aria-hidden="true">${ORB[id]}</svg>`;
/** 身をかがめて駆け抜ける人 */
const DODGE =
  '<circle cx="13" cy="-18" r="6"/>' +
  line('M7 -8 -2 6', 9) +
  line('M7 -8 17 0 24 -5M4 -9 -9 -8 -13 1', 4.6) +
  line('M-1 6 11 12 7 25M-3 7 -11 16 -23 15', 5.4) +
  line('M-28 -14h12M-30 -4h9', 3, 0.7);
const RANGED = new Set<StyleId>(['stapler', 'cards', 'psy']);

export type PadIcon = 'light' | 'heavy' | 'skill' | 'dodge' | 'special';
export function glyph(id: StyleId, k: PadIcon, thing = ''): string {
  const w = THING[thing] ?? WEAPON[id];
  let s = '';
  if (k === 'dodge') s = DODGE;
  else if (k === 'skill') s = (id === 'bulky' || id === 'bat' ? at(w, 28, 0.74, 7, -6) : '') + SKILL[id];
  else if (k === 'special')
    s =
      Array.from({ length: 12 }, (_, i) =>
        at(`<path d="M-2.200 -${i % 2 ? 23 : 21}L0 -${i % 2 ? 30 : 34}L2.200 -${i % 2 ? 23 : 21}z"/>`, i * 30),
      ).join('') + at(w, 0, 0.66);
  else if (RANGED.has(id))
    s =
      k === 'light'
        ? at(w, id === 'cards' ? 12 : 0, 0.8, 4, 3) + line('M-27 -7h-3M-25 -16l-3 -2', 3.4)
        : at(w, id === 'cards' ? 12 : -10, 0.86, 6, 4) + line('M-24 -8h-6M-22 -18l-5 -4M-24 2l-5 3M-14 -23l-2 -6', 3.8);
  else if (id === 'fists' || id === 'legs')
    s =
      k === 'light'
        ? at(w, 0, 0.88, 4, 3) + line('M-27 -9h7M-29 1h7M-27 11h7', 3)
        : at(w, 0, 0.98, 0, 5) + line('M0 -19v-9M-13 -17l-6 -8M13 -17l6 -8', 4);
  // 弱は軽い一筋、強は振り抜いた太い弧
  else if (k === 'light') s = at(w, 36, 0.86, 2, 2) + line('M-22 -8a24 24 0 0 1 14 -16', 3);
  else s = at(w, -38, 0.92, 1, 3) + line('M3 -27a27 27 0 0 1 24 25', 5) + line('M11 -17a19 19 0 0 1 8 11', 3, 0.7);
  return `<svg viewBox="-32 -32 64 64" fill="currentColor" aria-hidden="true">${s}</svg>`;
}
