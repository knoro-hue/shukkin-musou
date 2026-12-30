/**
 * iPhone のホーム画面から開いたか。印は index.html が、描き始める前に付ける。
 * iOS 26 以降は、ページの丈が画面に満たないと、描ける範囲が上の時計の帯の分だけ短くなり、そこから下は何も描かれない
 * （WebKit 301108）。style.css の html.own でページを画面の丈まで伸ばし、描ける範囲を広げてもらう。
 * 広がらなかったときもボタンが欠けないよう、中身は必ず、いま描ける高さ（innerHeight）に収める
 */
const OWN = document.documentElement.classList.contains('own');
/**
 * 縦画面専用。スマホを横へ倒して画面が回っても、中身を反対へ回して、端末に対して縦のまま見せる。
 * PC やタブレットでは、縦長の枠を中央に置く。
 */
export class Screen {
  /** 横へ倒れた画面に合わせて、中身を回しているか。1 は右回り、-1 は左回り */
  spin: 0 | 1 | -1 = 0;
  w = 1;
  h = 1;
  private left = 0;
  private vw = 1;
  private vh = 1;
  constructor(private root: HTMLElement) {}
  /** 描ける大きさが、前に合わせたときから変わったか。知らせの来ない変わり方もあるので、折々に確かめる */
  get stale() {
    return Math.max(1, window.innerWidth) !== this.vw || Math.max(1, window.innerHeight) !== this.vh;
  }
  get turned() {
    return this.spin !== 0;
  }
  fit() {
    const vw = (this.vw = Math.max(1, window.innerWidth)),
      vh = (this.vh = Math.max(1, window.innerHeight)),
      phone = window.matchMedia('(pointer: coarse)').matches && Math.min(vw, vh) < 600,
      s = this.root.style;
    // ホーム画面から開いたときに丈を詰めると、描ける範囲が広がらない
    document.documentElement.style.height = document.body.style.height = OWN ? '' : `${vh}px`;
    this.spin = !phone || vh >= vw ? 0 : this.angle() === 270 ? 1 : -1;
    this.w = this.spin ? vh : Math.min(vw, Math.round(vh * (phone ? 1 : 0.6)));
    this.h = this.spin ? vw : vh;
    this.left = this.spin ? 0 : (vw - this.w) / 2;
    s.width = `${this.w}px`;
    s.height = `${this.h}px`;
    s.left = `${this.left}px`;
    s.top = '0px';
    s.transform =
      this.spin > 0 ? `translateX(${vw}px) rotate(90deg)` : this.spin < 0 ? `translateY(${vh}px) rotate(-90deg)` : '';
    this.root.classList.toggle('cw', this.spin > 0);
    this.root.classList.toggle('ccw', this.spin < 0);
  }
  /** 端末がどちらへ倒れているか（90 か 270） */
  private angle() {
    const a = window.screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 90;
    return ((a % 360) + 360) % 360;
  }
  /** 触れた位置を、画面の中身の座標へ直す */
  at(x: number, y: number): [number, number] {
    return this.spin > 0 ? [y, this.vw - x] : this.spin < 0 ? [this.vh - y, x] : [x - this.left, y];
  }
}
