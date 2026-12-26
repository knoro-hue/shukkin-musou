import type { Practice, World } from './combat/world';
import type { Ui } from './ui/ui';
import { audio } from './audio/audio';

const STEPS = ['move', 'attack', 'chain', 'just', 'dodge', 'skill'] as const;

/** 実際に操作させる練習。時計は止まり、双方ダメージを受けない */
export class Tutorial {
  private i = -1;
  private moved = 0;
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
    this.moved = this.taps = this.doneT = 0;
    this.show();
  }
  private show() {
    const s = STEPS[this.i];
    this.w.practice = s === 'dodge' ? 'dodge' : 'calm';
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
  /** 主人公が技を出したときの通知 */
  notify(kind: Practice) {
    if (!this.active || this.doneT > 0) return;
    const s = this.step;
    if (s === 'attack' && kind === 'light' && ++this.taps >= 4) this.next();
    else if (s === kind) this.next();
  }
  update(dt: number) {
    if (!this.active) return;
    if (this.doneT > 0) {
      if ((this.doneT -= dt) <= 0) this.stop(true);
      return;
    }
    if (this.step === 'move' && this.w.player.stick.mag > 0) {
      this.moved += dt;
      if (this.moved > 0.7) this.next();
    }
  }
  stop(done: boolean) {
    if (!this.active) return;
    this.i = -1;
    this.doneT = 0;
    this.w.practice = null;
    this.w.clearHazards();
    this.ui.tutorial(null);
    if (done) this.finished();
  }
}
