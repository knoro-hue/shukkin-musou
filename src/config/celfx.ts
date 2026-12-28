/**
 * 技の光の設定。人物はアニメ調のまま、光・炎・煙は本物に寄せる。色は熱でなめらかに変わり、毎コマ動き、芯だけがにじむ。
 * 足し算の合成には頼らず、明るい芯を重ね塗りで見せる
 */
export const CELFX = {
  /** 1秒あたりのコマ数。手描きの拍子にする。0 で毎コマなめらかに動く */ stepFps: { shape: 0, sweep: 0 },
  /** 重ね塗りの濃さ */ alpha: { body: 0.92, trail: 0.66, ghost: 0.5, smoke: 0.78 },
  /** 光の後ろに敷く影（乗算）の濃さ */ under: 0.5,
  /** 解放の瞬間。negative=明暗が反転する秒数、lines=集中線の秒数、bloom=にじみを抑える割合 */
  peak: { negative: 0.05, lines: 0.2, bloom: 0.75 },
  /** 画面を白く飛ばす量の上限 */ white: 0.3,
};
/** 時刻を、決めたコマ数で刻む */
export const onTwos = (t: number, fps: number) => (fps > 0 ? Math.floor(t * fps + 1e-6) / fps : t);
