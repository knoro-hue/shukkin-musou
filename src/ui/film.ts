/**
 * 起動画面と題名の一覧の後ろで流す映像。作り方は tools/title/README.md。
 * 要素は index.html に初めから置いてあり、ゲーム本体より先に読んで流れ始める。iPhone では動かすと止まるので、置き場所は変えない。
 * 流れ始めるまでと、自動で流せない端末（省電力のときなど）では、同じ場面の静止画を見せる
 */
const box = () => document.getElementById('film'),
  video = () => box()?.querySelector('video') ?? null;

/** 映像が流れ始め、先まで読み終わるのを待つ。流せない・電波が遅いときは、待ちすぎずに先へ進む */
export function rolling(most = 9000, full = 5000) {
  return new Promise<void>((go) => {
    const v = video();
    if (!v) return go();
    const t0 = performance.now(),
      mark = () => box()?.classList.add('on');
    v.muted = true;
    v.addEventListener('playing', mark);
    let stuck = false;
    void v.play().catch(() => (stuck = true));
    const look = () => {
      const t = performance.now() - t0,
        ran = v.currentTime > 0.05,
        ahead = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
      if (ran) mark();
      if (v.error || (stuck && !ran) || t > most || (ran && (ahead >= v.duration - 0.3 || t > full))) go();
      else setTimeout(look, 60);
    };
    look();
  });
}
export class Film {
  private el = box();
  private v = video();
  private shown = true;
  constructor() {
    // 自動で流せなかったときは、最初に触ったときに流し直す
    addEventListener('pointerdown', () => this.shown && this.play());
    document.addEventListener('visibilitychange', () => !document.hidden && this.shown && this.play());
  }
  /** 見えている間だけ流す */
  show(on: boolean) {
    if (on === this.shown) return;
    this.shown = on;
    if (this.el) this.el.hidden = !on;
    if (on) this.play();
    else this.v?.pause();
  }
  private play() {
    if (this.v?.paused) void this.v.play().catch(() => undefined);
  }
}
