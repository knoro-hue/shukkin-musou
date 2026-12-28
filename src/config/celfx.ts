/**
 * 技の光の見せ方。形の縁ははっきりさせ、中の色は温度のようになめらかに変え、芯を光らせる（render/heat.ts）。
 * 動きは毎コマ。消えるときは、渦の模様に食われて消える
 */
export const CELFX = {
  /** 1秒あたりのコマ数。手描きの拍子にする。0 で毎コマなめらかに動く */ stepFps: { shape: 0, sweep: 0, spray: 0 },
  /** 芯・主の色・影の色の明るさ。芯だけが、わずかににじむ */ tone: { core: 1.12, main: 0.96, shade: 0.42 },
  /** 重ね塗りの濃さ */ alpha: { body: 0.92, trail: 0.66, ghost: 0.5, smoke: 0.78 },
  /** 光の後ろに敷く影（乗算）の濃さ */ under: 0.5,
  /** 解放の瞬間。negative=明暗が反転する秒数、lines=集中線の秒数、bloom=にじみを抑える割合 */
  peak: { negative: 0.05, lines: 0.2, bloom: 0.75 },
  /** 画面を白く飛ばす量の上限 */ white: 0.3,
};
/** 時刻を、決めたコマ数で刻む */
export const onTwos = (t: number, fps: number) => (fps > 0 ? Math.floor(t * fps + 1e-6) / fps : t);
