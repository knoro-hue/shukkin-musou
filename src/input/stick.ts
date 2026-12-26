import { STICK } from '../config/tuning';

/** 触れた所を中心に出る移動スティック。DOM に依存しない */
export class Stick {
  id: number | null = null;
  ox = 0;
  oy = 0;
  x = 0;
  y = 0;
  constructor(private cfg: typeof STICK = STICK) {}
  get active() {
    return this.id !== null;
  }
  down(id: number, x: number, y: number) {
    if (this.id !== null) return false;
    this.id = id;
    this.ox = this.x = x;
    this.oy = this.y = y;
    return true;
  }
  move(id: number, x: number, y: number) {
    if (id !== this.id) return;
    this.x = x;
    this.y = y;
    // 中心から離れすぎたら中心が付いて行く。向きを変えたいとき、大きく戻さなくて済む
    const dx = x - this.ox,
      dy = y - this.oy,
      d = Math.hypot(dx, dy),
      L = this.cfg.leashPx;
    if (d > L) {
      this.ox = x - (dx / d) * L;
      this.oy = y - (dy / d) * L;
    }
  }
  up(id?: number) {
    if (id === undefined || id === this.id) this.id = null;
  }
  /** x右 / y下 の向きと強さ(0〜1) */
  get value(): { x: number; y: number; mag: number } {
    const dx = this.x - this.ox,
      dy = this.y - this.oy,
      d = Math.hypot(dx, dy),
      c = this.cfg;
    if (this.id === null || d < c.deadPx) return { x: 0, y: 0, mag: 0 };
    return {
      x: dx / d,
      y: dy / d,
      mag: c.minSpeed + (1 - c.minSpeed) * Math.min(1, (d - c.deadPx) / (c.fullPx - c.deadPx)),
    };
  }
}
