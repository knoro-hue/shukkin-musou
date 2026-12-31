import { QUALITY } from '../config/tuning';
import { Pace } from './clock';

/** 目標にする毎秒の枚数。0 は、枚数も画質も自動では変えない */
export type Cap = 0 | 30 | 60 | 120;
export const CAPS: Cap[] = [120, 60, 30, 0];
export const capName = (c: Cap) => (c ? `${c}` : 'なし');

/** 画面の更新が目標より速いとき、このコマは描かずに待つか。全力で描き続けると端末が熱を持ち、かえって遅くなる */
export const early = (ms: number, cap: Cap) => cap > 0 && cap < 120 && ms < 1000 / cap - QUALITY.slack;

/**
 * 目標の枚数を守る。届かなければ段を下り、落ち着いたら1段ずつ必ず戻る。段は場所ごとに覚える。
 * 熱などで端末が遅くなると、同じ絵でも元の速さに戻れない。そのときは大きく下げて、負担を抜く
 */
export class Governor {
  private pace = new Pace();
  private depths = new Map<string, number>();
  private place = '';
  private goal: Cap = 60;
  private clock = 0;
  /** この時刻までは、下げた効き目が出るのを待つ */ private hold = 0;
  /** この時刻までは、下げない。効かないと分かった後に使う */ private rest = 0;
  private naps = 0;
  /** 余裕のある区切りが続いた数 */ private calm = 0;
  /** 上げたら、すぐ下げることになった回数 */ private fails = 0;
  private rose = -1e9;
  /** 下げ始める前の、1コマの長さと時刻、そこから下げた段の数 */ private trial = 0;
  private since = 0;
  private tries = 0;

  constructor() {
    this.cap = 60;
  }
  get cap() {
    return this.goal;
  }
  set cap(c: Cap) {
    this.goal = c;
    this.reset();
  }
  /** いまの場所の、上からの段の数 */
  get depth() {
    return this.goal ? (this.depths.get(this.place) ?? 0) : 0;
  }
  private get beat() {
    return 1000 / (this.goal || 60);
  }
  /** 全部の場所を、いちばん上の段から始める */
  reset() {
    this.depths.clear();
    this.fails = this.naps = this.rest = this.hold = 0;
    this.pace.beat = this.beat;
    this.enter(this.place);
  }
  enter(place: string) {
    this.place = place;
    this.pace.reset();
    this.calm = this.trial = 0;
  }
  /** 1コマごとに呼ぶ。bottom はいちばん下の段。段が変わったら、その訳を返す */
  add(ms: number, bottom: number): '下げる' | '上げる' | '戻す' | null {
    if (!this.goal) return null;
    // 裏に回して休んだ後は、端末の速さも戻っている
    if (ms > QUALITY.away) {
      this.fails = this.naps = this.rest = 0;
      this.pace.beat = this.beat;
      this.pace.reset();
      return null;
    }
    this.clock += ms;
    const { clock } = this;
    if (clock < this.hold) return null;
    if (this.rest && clock > this.rest) {
      this.rest = 0;
      this.pace.beat = this.beat;
    }
    const mark = this.pace.add(ms);
    if (!mark) return null;
    const { mean } = this.pace,
      at = this.depth;
    if (this.pace.beat > this.beat * 1.05 && mean < this.pace.beat * 0.75) this.pace.beat = this.beat;
    if (mark !== 'late') {
      if (mark === 'fine') {
        this.trial = 0;
        this.calm++;
      }
      if (clock - this.rose > QUALITY.proof) this.fails = 0;
      if (at && this.calm >= QUALITY.calm * 2 ** this.fails * (this.goal / 60)) {
        this.depths.set(this.place, at - 1);
        this.calm = 0;
        this.rose = clock;
        this.hold = clock + QUALITY.settle;
        return '上げる';
      }
      return null;
    }
    this.calm = 0;
    if (clock - this.rose < QUALITY.proof) {
      this.fails = Math.min(QUALITY.fails, this.fails + 1);
      this.rose = -1e9;
    }
    if (this.rest) return null;
    // 下げた分だけ速くなったか。変わらないなら絵の重さのせいではない（省電力で枚数が抑えられているなど）
    if (this.trial && mean <= this.trial * QUALITY.worth) this.trial = 0;
    if (this.trial && (this.tries >= QUALITY.tries || at >= bottom) && clock - this.since > QUALITY.patience) {
      this.depths.set(this.place, 0);
      this.trial = 0;
      this.rest = clock + QUALITY.rest * 2 ** Math.min(3, this.naps++);
      this.hold = clock + QUALITY.settle;
      this.pace.beat = Math.max(this.beat, mean);
      return '戻す';
    }
    if (!this.trial) {
      this.trial = mean;
      this.since = clock;
      this.tries = 0;
    }
    if (at >= bottom) {
      this.hold = clock + QUALITY.settle;
      return null;
    }
    // 目標から大きく遅れているなら、まとめて下げる
    const down = Math.min(bottom - at, mean > this.pace.beat * 1.6 ? 3 : 1);
    this.tries += down;
    this.depths.set(this.place, at + down);
    this.hold = clock + QUALITY.settle;
    return '下げる';
  }
}
