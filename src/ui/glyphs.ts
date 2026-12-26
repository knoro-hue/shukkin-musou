import type { StyleId } from '../config/moves';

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
const CARD = '<rect x="-8" y="-12" width="16" height="24" rx="1.5"/>' + cut('M-4 -6h8M-4 -1h8M-4 4h4', 1.8);
const RULER =
  '<rect x="-3.6" y="-25" width="7.2" height="50" rx="1"/>' +
  cut('M3 -20h-3M3 -15h-4.6M3 -10h-3M3 -5h-4.6M3 0h-3M3 5h-4.6M3 10h-3M3 15h-4.6', 1.6);
const STAPLE = '<path d="M-6 5v-9h12v9h-3v-6h-6v6z"/>';

const WEAPON: Record<StyleId, string> = {
  fists:
    '<path d="M-18 -9c0-3 2-5 5-5 1-3 7-4 9-1 2-3 8-3 9 1 3-2 8-1 9 3 3 1 4 3 4 6v8c0 9-6 15-15 15h-6c-9 0-15-6-15-14z"/>' +
    cut('M-9 -12v10M0 -13v11M9 -11v9M-17 3h17c4 0 5 6 1 6h-7'),
  umbrella:
    '<path d="M-1.3 -28h2.6l1 6c3 9 6 18 6.500 28l-3 4h-11.600l-3 -4c.5 -10 3.500 -19 6.500 -28z"/>' +
    cut('M0 -20v28M-8 4c5 3 11 3 16 0', 1.8) +
    line('M0 9v11c0 8 -11 8 -11 0', 3.6),
  rulers:
    at(RULER, 38, 1, 0, 0) +
    `<g stroke="var(--cut)" stroke-width="2.4">${at('<rect x="-3.6" y="-25" width="7.2" height="50" rx="1"/>', -38)}</g>` +
    at(cut('M3 -20h-3M3 -15h-4.6M3 -10h-3M3 -5h-4.6M3 0h-3M3 5h-4.6M3 10h-3M3 15h-4.6', 1.6), -38),
  harisen:
    '<path d="M-4 9 -17 -21l5.700 -4 5.700 2.500L0 -27l5.700 4.500 5.700 -2.500 5.700 4L4 9z"/>' +
    cut('M-2.500 7 -11 -24M-1 7 -5.500 -22M0 7V-26M1 7 5.500 -22M2.500 7 11 -24', 1.8) +
    '<rect x="-3.600" y="11" width="7.200" height="16" rx="3"/>',
  hammer:
    '<rect x="-2.600" y="-6" width="5.200" height="34" rx="2.600"/><path d="M-20 -25h7v19h-7a3 3 0 0 1-3-3v-13a3 3 0 0 1 3-3zM20 -25h-7v19h7a3 3 0 0 0 3-3v-13a3 3 0 0 0-3-3zM-11 -23h22v15h-22z"/>' +
    cut('M-6 -22v13M0 -22v13M6 -22v13'),
  stapler:
    '<path d="M-22 -13 14 -16c5 0 9 3 9 7v2h-45z"/><path d="M-22 -4h41c0 4 -3 6 -7 6h-3l4 18c0 3 -10 4 -11 0l-4 -13h-6c-2 0 -3 -1 -3 -3v-2h-11z"/>' +
    cut('M4 7l-4 0M-14 -10l22 -2', 1.8),
  cards:
    at(CARD, -24, 1, -9, 2) +
    `<g stroke="var(--cut)" stroke-width="2.200">${at('<rect x="-8" y="-12" width="16" height="24" rx="1.5"/>', 24, 1, 9, 2)}${at('<rect x="-8" y="-12" width="16" height="24" rx="1.5"/>', 0, 1.08, 0, -3)}</g>` +
    at(cut('M-4 -6h8M-4 -1h8M-4 4h4', 1.8), 0, 1.08, 0, -3),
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
  // 満員電車
  fists:
    '<path d="M-15 -17c0 -7 6 -9 15 -9s15 2 15 9v27c0 5 -3 8 -8 8h-14c-5 0 -8 -3 -8 -8z"/>' +
    cut('M-10 -15h20v12h-20zM0 -15v12', 2.4) +
    '<circle cx="-8" cy="8" r="3" fill="var(--cut)"/><circle cx="8" cy="8" r="3" fill="var(--cut)"/>' +
    line('M-9 22l-6 6M9 22l6 6', 3.4),
  umbrella:
    '<path d="M-26 0a26 24 0 0 1 52 0c-3 -4 -10 -4 -13 0 -3 -4 -10 -4 -13 0 -3 -4 -10 -4 -13 0 -3 -4 -10 -4 -13 0z"/>' +
    cut('M0 -22c-7 5 -12 12 -13 20M0 -22c7 5 12 12 13 20', 1.8) +
    line('M0 -1v20c0 7 -9 7 -9 1', 3.4),
  rulers:
    '<circle cx="4" cy="0" r="21"/><circle cx="4" cy="0" r="16" fill="var(--cut)"/>' +
    line('M4 -10v10l7 5', 3.6) +
    line('M-27 -9h9M-29 0h9M-27 9h9', 3),
  harisen: line(
    'M-24 -9h31c9 0 9 -13 0 -13 -4 0 -6 2 -7 5M-26 1h43c10 0 10 14 0 14 -4 0 -6 -2 -7 -5M-20 11h19c8 0 8 12 0 12 -3 0 -5 -1 -6 -4',
    4.2,
  ),
  hammer: at(WEAPON.hammer, 0, 0.72, 0, 8) + line('M-13 -21 0 -29 13 -21', 4),
  stapler: Array.from({ length: 6 }, (_, i) => at(at(STAPLE, 180, 1.15, 0, -20), i * 60)).join('') + '<circle r="6"/>',
  cards:
    '<circle r="6.500"/>' +
    Array.from({ length: 5 }, (_, i) =>
      at(at('<rect x="-5.500" y="-8" width="11" height="16" rx="1.200"/>', 62, 1, 0, -20), i * 72),
    ).join(''),
  bulky: line('M-27 18c6 -2 11 -6 14 -11M-20 26c7 -2 13 -6 17 -11', 3.4),
  bat: line('M-27 16c6 -2 11 -6 14 -11M-20 25c7 -2 13 -6 17 -11', 3.4),
};
/** 身をかがめて駆け抜ける人 */
const DODGE =
  '<circle cx="13" cy="-18" r="6"/>' +
  line('M7 -8 -2 6', 9) +
  line('M7 -8 17 0 24 -5M4 -9 -9 -8 -13 1', 4.6) +
  line('M-1 6 11 12 7 25M-3 7 -11 16 -23 15', 5.4) +
  line('M-28 -14h12M-30 -4h9', 3, 0.7);
const RANGED = new Set<StyleId>(['stapler', 'cards']);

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
