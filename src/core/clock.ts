import { QUALITY } from '../config/tuning';

/** 1コマの長さの決まり。物や体を進める幅を、画面の更新の揺れから切り離す */
export const FRAME = {
  /** 体を進める1歩の長さ（秒） */ step: 1 / 60,
  /** 1コマで進める上限（秒）。重いコマの後に、動きが跳ばないようにする */ max: 1 / 15,
  /** 画面の更新の揺れとみなして、1歩ちょうどにそろえる幅（秒） */ jitter: 0.0022,
  /** 毎秒120回の画面の1コマと、その揺れの幅（秒） */ fast: 1 / 120,
  sway: 0.0015,
};
/** 前のコマからのミリ秒を、このコマで進める秒数にする */
export const steady = (ms: number) => {
  const s = Math.min(FRAME.max, Math.max(0, ms / 1000)),
    n = Math.round(s / FRAME.step);
  if (Math.abs(s - FRAME.fast) < FRAME.sway) return FRAME.fast;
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
  /** この区切りの大半が、毎秒120回の速さで回っていた */ fast = false;
  private quick = 0;
  /** 直前の区切りの、1コマの平均（ms） */ mean = 0;
  private sum = 0;
  private n = 0;
  private late = 0;
  private was = 0;
  reset() {
    this.n = this.late = this.was = this.quick = this.sum = 0;
  }
  add(ms: number): 'late' | 'even' | 'fine' | null {
    // 読み込みなどの一瞬の引っかかりは数えない
    if (ms > 120) return null;
    this.n++;
    this.sum += ms;
    this.mean = this.sum / this.n;
    if (ms > this.beat * QUALITY.late) this.late++;
    if (ms < QUALITY.quick) this.quick++;
    const { late, was } = this;
    if (late >= QUALITY.many) {
      this.reset();
      return 'late';
    }
    if (this.n < QUALITY.frames) return null;
    this.fast = this.quick > QUALITY.frames * 0.6;
    this.n = this.late = this.quick = this.sum = 0;
    this.was = late;
    if (late >= QUALITY.some && was >= QUALITY.some) {
      this.was = 0;
      return 'late';
    }
    return late ? 'even' : 'fine';
  }
}

/** 画面に出すコマ数。half 秒ごとに、その間の平均と、いちばん遅かったコマから出す */
export class Meter {
  private n = 0;
  private sum = 0;
  private worst = 0;
  private calc = 0;
  private draw = 0;
  /** このコマの、計算と描画の命令にかかった時間（ms） */
  spent(calc: number, draw: number) {
    this.calc += calc;
    this.draw += draw;
  }
  /** 新しい値が出たときだけ返す */
  add(ms: number): { fps: number; low: number; calc: number; draw: number } | null {
    if (ms <= 0) return null;
    this.n++;
    this.sum += ms;
    this.worst = Math.max(this.worst, ms);
    if (this.sum < 500) return null;
    const each = (v: number) => Math.round((v / this.n) * 10) / 10,
      out = {
        fps: Math.round((this.n * 1000) / this.sum),
        low: Math.round(1000 / this.worst),
        calc: each(this.calc),
        draw: each(this.draw),
      };
    this.n = this.sum = this.worst = this.calc = this.draw = 0;
    return out;
  }
}
