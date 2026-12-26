import type { Practice, World } from './combat/world';
import type { Ui } from './ui/ui';
import { audio } from './audio/audio';

const STEPS = ['command', 'timing', 'dodge', 'parry', 'skill'] as const;

/** 実際に操作させる練習。時計は止まり、双方ダメージを受けない */
export class Tutorial {
  private i = -1;
  private taps = 0;
  private doneT = 0;
  constructor(
    private w: World,
    private ui: Ui,
    private finished: () => void,
  ) {}
  get active() {
    return this.i >= 0;
  }
  get step() {
    return STEPS[this.i] ?? null;
  }

  start() {
    this.i = 0;
    this.taps = this.doneT = 0;
    this.show();
  }
  private show() {
    const s = STEPS[this.i];
    this.w.practice = s === 'dodge' || s === 'parry' ? 'guard' : 'calm';
    // 技の番には、やる気を満たしておく
    if (s === 'skill') this.w.player.gauge = 100;
    this.ui.tutorial(s, this.i + 1);
  }
  private next() {
    audio.sfx('pickup');
    this.i++;
    this.taps = 0;
    if (this.i >= STEPS.length) {
      this.doneT = 0.9;
      this.ui.tutorial('done');
    } else this.show();
  }
  /** 操作が決まったときの通知 */
  notify(kind: Practice) {
    if (!this.active || this.doneT > 0) return;
    const s = this.step;
    if (s === kind && (s !== 'timing' || ++this.taps >= 3)) this.next();
  }
  update(dt: number) {
    if (!this.active) return;
    if (this.doneT > 0) this.doneT = Math.max(0.001, this.doneT - dt);
    if (this.doneT === 0.001 && !this.w.fight?.busyTurn) this.stop(true);
  }
  stop(done: boolean) {
    if (!this.active) return;
    this.i = -1;
    this.doneT = 0;
    this.w.practice = null;
    this.ui.tutorial(null);
    if (done) this.finished();
  }
}
