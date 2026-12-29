import type { Element } from './look';
import type { StyleId } from './moves';

/**
 * 技の締めの光。全ての技・必殺・奥義・ユニット必殺が、ここの6つの型と色の組から1つを選ぶ。
 * 描くのは render/finishvfx.ts の FinishVFXRunner だけ。進み具合（0〜1）が、形・粒・カメラ・声の親になる
 */
export type FinishPhase = 'ANTICIPATION' | 'HOLD' | 'STRIKE' | 'IMPACT' | 'RECOVERY';
/** それぞれの段階が占める、進み具合の範囲 */
export const FINISH_PHASES: Record<FinishPhase, readonly [number, number]> = {
  ANTICIPATION: [0, 0.3],
  HOLD: [0.3, 0.38],
  STRIKE: [0.38, 0.68],
  IMPACT: [0.68, 0.86],
  RECOVERY: [0.86, 1],
};
export const FINISH_ORDER = Object.keys(FINISH_PHASES) as FinishPhase[];

export type FinishPreset =
  /** 手元からうねって伸びる、黒い炎の龍 */
  | 'black_dragon'
  /** 足元から時間差で突き出す、六角の氷柱 */
  | 'ice_pillars'
  /** 螺旋の帯を引いて飛ぶ、鋭い矢 */
  | 'light_arrows'
  /** 相手を横切る、細い断絶線 */
  | 'slash_cross'
  /** 向きを持って広がる輪と、床の割れ目の線画 */
  | 'shockwave_ring'
  /** 光を呑む黒い球。中心へ縮んで消える */
  | 'void_collapse';

/** 色の組。deep=影 main=主 core=芯 rim=縁。残滓は消えるときに残る粒 */
export interface Palette {
  deep: number;
  main: number;
  core: number;
  rim: number;
  dust: 'soot' | 'ice' | 'mote' | 'spark';
}
export type PaletteId = 'self' | 'black_flame' | 'ice' | 'gold' | 'azure' | 'ink' | 'void';
export const PALETTES: Record<Exclude<PaletteId, 'self'>, Palette> = {
  black_flame: { deep: 0x040106, main: 0x16060f, core: 0x000000, rim: 0xd8122e, dust: 'soot' },
  ice: { deep: 0x46687e, main: 0x9cc2d6, core: 0xe8f8ff, rim: 0xffffff, dust: 'ice' },
  gold: { deep: 0x8a4a06, main: 0xf2a828, core: 0xffffff, rim: 0xffc648, dust: 'mote' },
  azure: { deep: 0x123a9c, main: 0x4aa0ff, core: 0xffffff, rim: 0x9adcff, dust: 'mote' },
  ink: { deep: 0x000000, main: 0x0a0a12, core: 0x000000, rim: 0xf4f7ff, dust: 'soot' },
  void: { deep: 0x020006, main: 0x150828, core: 0x000000, rim: 0xa468ff, dust: 'soot' },
};
/** self は、いま武器に付けている属性の色から作る */
export function paletteOf(id: PaletteId, el: Element): Palette {
  if (id !== 'self') return PALETTES[id];
  const mul = (c: number, k: number) => [16, 8, 0].reduce((n, s) => n | (Math.round(((c >> s) & 255) * k) << s), 0);
  return { deep: mul(el.a, 0.3), main: el.a, core: 0xffffff, rim: el.b, dust: 'spark' };
}
/** 粒や、技の途中の光に渡す色 */
export const lightOf = (p: Palette, el: Element): Element =>
  // 芯が黒い組は、縁の色だけを光にする
  ({ kind: el.kind, a: p.core ? p.main : p.rim, b: p.rim });

export interface FinishVfx {
  preset: FinishPreset;
  palette: PaletteId;
  /** 当たって止まる長さ（ミリ秒） */ hitStopMs: number;
  /** 放つ間、画角が広がる角度（度） */ fovKick: number;
  /** 主な形の数（柱・矢・線・輪） */ n: number;
  /** 大きさの倍率 */ size: number;
  /** 線の傾き、矢の来る向き（rad）。線は 0 で水平、矢は 0 で手元から、1.57 で真上から、−1.57 で床から */ tilt?: number;
  /** 線を扇に開く幅（rad）。輪では、立てる（省略）か寝かせる（flat）か */ fan?: number;
  flat?: boolean;
  /** 床の割れ目 */ crack?: boolean;
  /** 手元から相手へ届くまでの秒数。省けば型ごとの長さ */ strike?: number;
}
type Opt = Partial<Omit<FinishVfx, 'preset' | 'palette'>>;
/** 止まる長さと画角は、上の段の技ほど大きい */
const make =
  (preset: FinishPreset, n: number) =>
  (palette: PaletteId, hitStopMs: number, fovKick: number, o: Opt = {}): FinishVfx => ({
    preset,
    palette,
    hitStopMs,
    fovKick,
    n,
    size: 1,
    ...o,
  });
const dragon = make('black_dragon', 1),
  ice = make('ice_pillars', 9),
  arrow = make('light_arrows', 7),
  slash = make('slash_cross', 2),
  wave = make('shockwave_ring', 4),
  hole = make('void_collapse', 1);

/** 5武器×10技。並びは定義書の Slot 1〜10（1〜8 技、9 必殺、10 奥義） */
export const WEAPON_SKILLS_50: Record<StyleId, readonly FinishVfx[]> = {
  fists: [
    wave('self', 60, 6, { n: 2, size: 0.7 }),
    wave('self', 65, 6, { n: 3, size: 0.75 }),
    wave('self', 120, 7, { flat: true, crack: true, size: 0.9 }),
    wave('self', 80, 7, { n: 3, size: 0.85 }),
    wave('self', 100, 8, { flat: true, crack: true, size: 1 }),
    wave('self', 90, 8, { n: 4 }),
    wave('self', 90, 9, { n: 6, size: 1.5, crack: true }),
    wave('self', 110, 7, { n: 2, size: 0.8 }),
    wave('self', 160, 11, { n: 6, size: 1.7, crack: true }),
    wave('self', 280, 12, { n: 7, size: 1.9, crack: true }),
  ],
  harisen: [
    slash('ice', 70, 6, { n: 1, tilt: 0.05 }),
    ice('ice', 80, 7, { n: 7, size: 0.75 }),
    slash('ice', 180, 7, { n: 1, tilt: 1.57, size: 1.1 }),
    slash('ice', 80, 8, { n: 3, tilt: 1.35, fan: 0.36 }),
    slash('ice', 120, 9, { n: 1, tilt: 1.57, size: 1.4 }),
    slash('ice', 90, 8, { n: 2, tilt: 0.06, fan: 0.05, size: 1.3 }),
    slash('ice', 90, 9, { n: 4, tilt: 0, fan: 0.5, size: 1.2 }),
    ice('ice', 110, 8, { n: 9 }),
    slash('ice', 240, 10, { n: 1, tilt: 0.04, size: 2.4 }),
    slash('ice', 260, 12, { n: 5, tilt: 1.57, fan: 2.2, size: 2 }),
  ],
  rulers: [
    slash('self', 60, 6, { fan: 0.7, size: 0.8 }),
    slash('self', 70, 6, { n: 4, fan: 2.2, size: 0.8 }),
    slash('self', 90, 7, { fan: 1.5 }),
    slash('self', 80, 7, { n: 5, tilt: 1.57, fan: 0.7, size: 1.1 }),
    slash('self', 100, 8, { n: 4, tilt: 1.2, fan: 1.4 }),
    slash('self', 130, 8, { fan: 1.44, size: 1.1 }),
    slash('self', 90, 9, { n: 6, fan: 2.6, size: 1.1 }),
    slash('self', 110, 8, { n: 4, fan: 2.36, size: 0.9 }),
    slash('self', 150, 10, { fan: 1.44, size: 2.2 }),
    slash('self', 220, 12, { n: 12, fan: 2.9, size: 2.4 }),
  ],
  stapler: [
    wave('self', 60, 6, { n: 2, size: 0.7 }),
    wave('self', 65, 6, { n: 3, size: 0.7 }),
    wave('self', 120, 7, { flat: true, crack: true, size: 0.8 }),
    wave('self', 80, 7, { n: 2, size: 0.8 }),
    wave('self', 100, 8, { n: 3, size: 0.9 }),
    wave('self', 80, 8, { n: 2, size: 0.7 }),
    wave('self', 90, 9, { flat: true, n: 3, size: 1 }),
    wave('self', 110, 8, { n: 4 }),
    wave('self', 160, 11, { n: 5, size: 1.6, crack: true }),
    wave('self', 240, 12, { n: 7, size: 1.9, crack: true }),
  ],
  psy: [
    wave('self', 70, 6, { n: 3, crack: true, size: 0.9 }),
    slash('self', 80, 7, { n: 5, tilt: 1.2, fan: 2, size: 1.1 }),
    wave('self', 110, 7, { flat: true, crack: true }),
    ice('ice', 90, 7, { n: 11, size: 1.1 }),
    arrow('gold', 100, 8, { n: 12, tilt: 1.2 }),
    wave('void', 110, 8, { flat: true, crack: true, size: 1.4 }),
    wave('self', 110, 9, { flat: true, n: 5, size: 1.6 }),
    hole('void', 110, 8, { size: 0.8 }),
    wave('gold', 280, 12, { flat: true, crack: true, size: 2 }),
    dragon('black_flame', 240, 12, { size: 1.15, strike: 1.5 }),
  ],
};
/** 猫と組む5つ。同じ型を使う */
export const UNIT_FINISH: Record<StyleId, FinishVfx> = {
  fists: wave('self', 170, 10, { n: 5, size: 1.5, crack: true }),
  harisen: slash('ice', 170, 10, { n: 3, tilt: 1.3, fan: 0.6, size: 1.9 }),
  rulers: slash('self', 160, 10, { n: 5, tilt: 0.75, fan: 0.5, size: 1.8 }),
  stapler: wave('self', 160, 10, { n: 5, size: 1.4, crack: true }),
  psy: hole('void', 180, 11, { size: 1.6 }),
};
/** 型に共通の決まり */
export const FINISH_FEEL = {
  /** 音も動きも止まる溜め（秒） */ hold: 0.1,
  /** 当たる直前に、形が中心へ縮む長さ（秒） */ squeeze: 0.08,
  /** 当たってから、形が残る長さと、欠けて消える長さ（秒） */ impact: 0.3,
  rest: 0.45,
  /** 明暗が反転する長さ（秒）。60コマなら3コマ */ invert: 0.05,
  /** 周りを暗くする深さ。技と、必殺・奥義 */ duck: { tech: 0.5, big: 0.9 },
};

/** 当たる瞬間を 0 とした秒を、進み具合（0〜1）へ直す。antic と strike は、技ごとの長さ */
export interface FinishSpan {
  antic: number;
  strike: number;
  impact: number;
  rest: number;
}
export function progressAt(t: number, s: FinishSpan): number {
  const P = FINISH_PHASES,
    F = FINISH_FEEL,
    line: [number, number][] = [
      [-F.squeeze - s.strike - F.hold - s.antic, 0],
      [-F.squeeze - s.strike - F.hold, P.HOLD[0]],
      [-F.squeeze - s.strike, P.STRIKE[0]],
      [-F.squeeze, P.IMPACT[0]],
      [s.impact, P.RECOVERY[0]],
      [s.impact + s.rest, 1],
    ];
  if (t <= line[0][0]) return 0;
  for (let i = 1; i < line.length; i++) {
    const [a, x] = line[i - 1],
      [b, y] = line[i];
    if (t < b) return x + ((t - a) / (b - a)) * (y - x);
  }
  return 1;
}
export const finishPhaseOf = (p: number): FinishPhase =>
  FINISH_ORDER.find((k) => p < FINISH_PHASES[k][1]) ?? 'RECOVERY';
