import { QUALITY } from '../config/tuning';

/** 1コマの長さの決まり。物や体を進める幅を、画面の更新の揺れから切り離す */
export const FRAME = {
  /** 体を進める1歩の長さ（秒） */ step: 1 / 60,
  /** 1コマで進める上限（秒）。重いコマの後に、動きが跳ばないようにする */ max: 1 / 15,
  /** 画面の更新の揺れとみなして、1歩ちょうどにそろえる幅（秒） */ jitter: 0.0022,
};
/** 前のコマからのミリ秒を、このコマで進める秒数にする */
export const steady = (ms: number) => {
  const s = Math.min(FRAME.max, Math.max(0, ms / 1000)),
    n = Math.round(s / FRAME.step);
  return n && Math.abs(s - n * FRAME.step) < FRAME.jitter ? n * FRAME.step : s;
};
/** 進める秒数を、同じ長さに分ける回数。端数の短い1歩を作ると、そこだけ勢いの計算が乱れて体が震える */
export const steps = (dt: number) => (dt <= 1e-5 ? 0 : Math.max(1, Math.ceil(dt / FRAME.step - 0.25)));

/**
 * 間に合わなかったコマを数える。平均では、10コマに1つ落ちていても分からないが、目には引っかかって見える。
 * 'late' なら軽くする、'fine' なら余裕がある、'even' ならそのまま。区切りの途中では null
 */
export class Pace {
  /** 端末の更新の間隔（ms） */ beat: number = QUALITY.beat;
  private n = 0;
  private late = 0;
  private was = 0;
  reset() {
    this.n = this.late = this.was = 0;
  }
  add(ms: number): 'late' | 'even' | 'fine' | null {
    // 読み込みなどの一瞬の引っかかりは数えない
    if (ms > 120) return null;
    this.n++;
    if (ms > this.beat * QUALITY.late) this.late++;
    const { late, was } = this;
    if (late >= QUALITY.many) {
      this.reset();
      return 'late';
    }
    if (this.n < QUALITY.frames) return null;
    this.n = this.late = 0;
    this.was = late;
    if (late >= QUALITY.some && was >= QUALITY.some) {
      this.was = 0;
      return 'late';
    }
    return late ? 'even' : 'fine';
  }
}
