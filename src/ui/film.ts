/**
 * 起動画面と題名の一覧の後ろで流す映像。作り方は tools/title/README.md。
 * 要素は index.html に初めから置いてあり、ゲーム本体より先に読んで流す。iPhone では動かすと止まるので、置き場所は変えない。
 * 流れ始めるまでと、流せない端末では、同じ場面の静止画を見せる
 */
const box = () => document.getElementById('film'),
  video = () => box()?.querySelector('video') ?? null;

const URL_ = `${import.meta.env.BASE_URL}title/night.mp4`,
  nap = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));
/** 見せている間は流し続けたいか */
let wanted = true;
/** 止まっていたら流し直す。別のアプリから開いた直後などは、初めの1回だけ断られることがあるので、何度でも頼む */
function push() {
  const v = video();
  if (!v || !wanted || document.hidden || !v.src || !v.paused) return;
  v.muted = true;
  void v.play().catch(() => undefined);
}
/**
 * 動画として流すのを端末に断られ続けるとき（省電力など）は、動く絵として見せる。Safari は img で mp4 を流せる。
 * 読めないブラウザでは、静止画のまま
 */
function picture(src: string) {
  return new Promise<void>((go) => {
    const im = new Image();
    im.alt = '';
    im.onerror = () => go();
    im.onload = () => {
      // 待つ間に動画が流れ始めていたら、そちらを使う
      if (!box()?.classList.contains('on')) {
        video()?.remove();
        box()?.append(im);
        box()?.classList.add('on');
      }
      go();
    };
    im.src = src;
  });
}
/**
 * 映像だけを丸ごと読み、流れ始めるのを見届ける。本体の読み込みと取り合って止まらないよう、これが済んでから先へ進む。
 * 電波が遅いときは most ミリ秒で先へ進み、映像は届きしだい流れる
 * 返すのは、流れているか
 */
export async function rolling(most = 12000) {
  const v = video();
  if (!v) return false;
  v.addEventListener('playing', () => box()?.classList.add('on'));
  setInterval(push, 250);
  const run = async () => {
    const r = await fetch(URL_);
    if (!r.ok) return;
    const src = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' }));
    v.src = src;
    push();
    for (let t = 0; t < 2500 && v.currentTime < 0.05 && !v.error; t += 50) await nap(50);
    if (v.currentTime < 0.05) await picture(src);
  };
  await Promise.race([run().catch(() => undefined), nap(most)]);
  return !!box()?.classList.contains('on');
}
/** はじめの1周を見終わるまで待つ。画面に触れたら、そこで切り上げる */
export function firstRun(long = 10000) {
  return new Promise<void>((go) => {
    const v = video(),
      t0 = performance.now(),
      end = () => {
        clearInterval(id);
        removeEventListener('pointerdown', end);
        go();
      };
    let was = 0;
    const id = setInterval(() => {
      const t = v?.currentTime ?? 0;
      if (t < was - 1 || performance.now() - t0 > long + 2500) end();
      was = t;
    }, 60);
    addEventListener('pointerdown', end);
  });
}
export class Film {
  private el = box();
  constructor() {
    addEventListener('pointerdown', push);
    document.addEventListener('visibilitychange', push);
  }
  /** 見えている間だけ流す */
  show(on: boolean) {
    if (on === wanted) return;
    wanted = on;
    if (this.el) this.el.hidden = !on;
    if (on) push();
    else video()?.pause();
  }
}
