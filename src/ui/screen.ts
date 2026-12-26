/**
 * 常に横画面で遊べるようにする。端末や表示アプリが縦のままなら、中身を90度回して横長に置く。
 * 縦に固定した端末では、左へ倒して持つと正しい向きになる。
 */
export class Screen {
  turned = false;
  w = 1;
  h = 1;
  private left = 0;
  private top = 0;
  private vw = 1;
  constructor(private root: HTMLElement) {}
  fit() {
    const vw = Math.max(1, window.innerWidth),
      vh = Math.max(1, window.innerHeight),
      touch = window.matchMedia('(pointer: coarse)').matches,
      s = this.root.style;
    this.vw = vw;
    this.turned = touch && vh > vw;
    this.w = this.turned ? vh : vw;
    // PC の縦に長い窓では、横長の枠を中央に置く
    this.h = this.turned ? vw : touch ? vh : Math.min(vh, vw * 0.62);
    this.left = 0;
    this.top = this.turned ? 0 : (vh - this.h) / 2;
    s.width = `${this.w}px`;
    s.height = `${this.h}px`;
    s.left = '0px';
    s.top = `${this.top}px`;
    s.transform = this.turned ? `translateX(${vw}px) rotate(90deg)` : '';
    this.root.classList.toggle('turned', this.turned);
  }
  /** 触れた位置を、画面の中身の座標へ直す */
  at(x: number, y: number): [number, number] {
    return this.turned ? [y, this.vw - x] : [x - this.left, y - this.top];
  }
}
