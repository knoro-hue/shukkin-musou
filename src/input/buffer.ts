import { INPUT } from '../config/tuning';

export type Action =
  | { type: 'light' }
  | { type: 'dodge'; dx: number; dy: number }
  | { type: 'heavy' }
  | { type: 'skill' }
  | { type: 'special' }
  | { type: 'magic' }
  | { type: 'grab' };

/** 技の途中の操作を bufferMs だけ覚えておく。最新の1件を優先する */
export class ActionBuffer {
  private item: Action | null = null;
  private age = 0;
  push(a: Action) {
    this.item = a;
    this.age = 0;
  }
  peek(): Action | null {
    return this.item;
  }
  take(): Action | null {
    const a = this.item;
    this.item = null;
    return a;
  }
  clear() {
    this.item = null;
  }
  /** ヒットストップやスロー中は dt が縮むため、受付も同じだけ伸びる */
  tick(dt: number) {
    if (!this.item) return;
    this.age += dt * 1000;
    if (this.age > INPUT.bufferMs) this.item = null;
  }
}
