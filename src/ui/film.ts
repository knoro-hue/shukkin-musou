/**
 * 起動画面と題名の一覧の後ろで流す、ぼかした夜の映像。作り方は tools/title/README.md。
 * 読み終わるまでと、動画を自動で流せない端末（省電力のときなど）では、同じ場面の静止画を見せる
 */
export class Film {
  readonly el = document.createElement('div');
  private v = document.createElement('video');
  private asked = false;
  constructor() {
    this.el.id = 'film';
    const { v } = this;
    v.muted = v.loop = v.playsInline = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.disablePictureInPicture = true;
    v.tabIndex = -1;
    v.addEventListener('playing', () => this.el.classList.add('on'));
    this.el.append(v);
    // 自動で流せなかったときは、最初に触ったときに流し直す
    addEventListener('pointerdown', () => this.shown && v.paused && this.play());
    document.addEventListener('visibilitychange', () => !document.hidden && this.shown && this.play());
  }
  private shown = false;
  /** 見えている間だけ流す */
  show(on: boolean) {
    if (on === this.shown) return;
    this.shown = on;
    this.el.hidden = !on;
    if (!on) {
      this.v.pause();
      return;
    }
    if (!this.asked) {
      this.asked = true;
      void this.load();
    } else this.play();
  }
  private async load() {
    try {
      // 通信なしの入れ物から出しても途中から読めるよう、丸ごと受け取ってから渡す
      const r = await fetch(`${import.meta.env.BASE_URL}title/night.mp4`);
      if (!r.ok) return;
      this.v.src = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' }));
      if (this.shown) this.play();
    } catch {
      /* 静止画のまま */
    }
  }
  private play() {
    if (this.v.src) void this.v.play().catch(() => undefined);
  }
}
