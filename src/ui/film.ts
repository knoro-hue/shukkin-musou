import { playOn } from './filmcore';
/**
 * 起動画面と題名の一覧の後ろで流す映像。作り方は tools/title/README.md。
 * #film は index.html に初めから置いてあり、ゲーム本体より先に読んで流す。
 * 1コマずつ自分で描く（filmcore.ts）。それができない端末では動画として流し、どちらもだめなら同じ場面の静止画のまま
 */
const box = () => document.getElementById('film'),
  nap = (ms: number) => new Promise<void>((go) => setTimeout(go, ms)),
  W = 720,
  H = 1560;
/** いまの流し方での、流す・止める */
let drive: (on: boolean) => void = () => undefined,
  wanted = true,
  laps = 0,
  /** 流せなかった訳。どの流し方もだめだったときだけ、画面の隅に小さく出す */ why = '';
const live = () => drive(wanted && !document.hidden);

function sheet() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  box()?.append(c);
  return c;
}
/** 画面の側から見て、ほんとうに絵が変わり続けているか */
async function moving(c: HTMLCanvasElement) {
  const t = document.createElement('canvas');
  t.width = 18;
  t.height = 39;
  const g = t.getContext('2d', { willReadFrequently: true })!,
    look = () => {
      g.drawImage(c, 0, 0, 18, 39);
      return g.getImageData(0, 0, 18, 39).data;
    },
    a = look();
  for (let i = 0; i < 8; i++) {
    await nap(50);
    if (look().some((v, k) => Math.abs(v - a[k]!) > 6)) return true;
  }
  return false;
}
/** 1つの流し方を試す。ms ミリ秒のうちに動き出さなければ、片付けて false */
async function attempt(ms: number, begin: (ok: () => void, no: () => void) => { el: HTMLElement; end(): void }) {
  let made: ReturnType<typeof begin> | undefined;
  const good = await Promise.race([
    new Promise<boolean>((go) => {
      try {
        made = begin(
          () => go(true),
          () => go(false),
        );
      } catch (e) {
        why += ` ${String(e).slice(0, 60)}`;
        go(false);
      }
    }),
    nap(ms).then(() => false),
  ]);
  if (good && made && (!(made.el instanceof HTMLCanvasElement) || (await moving(made.el)))) {
    box()?.classList.add('on');
    return true;
  }
  drive = () => undefined;
  made?.end();
  box()?.replaceChildren();
  return false;
}
const byWorker = (buf: ArrayBuffer) =>
    attempt(2500, (ok, no) => {
      const el = sheet(),
        w = new Worker(new URL('./filmworker.ts', import.meta.url), { type: 'module' });
      let n = 0;
      w.onerror = no;
      w.onmessage = (e) => {
        if (e.data === 'drew' && ++n === 3) ok();
        else if (e.data === 'lap') laps++;
        else if (typeof e.data === 'object') {
          why += ` W ${e.data.why}`;
          no();
        }
      };
      const canvas = el.transferControlToOffscreen();
      w.postMessage({ canvas, buf }, [canvas]);
      drive = (on) => w.postMessage({ on });
      return { el, end: () => w.terminate() };
    }),
  byHand = (buf: ArrayBuffer) =>
    attempt(2500, (ok, no) => {
      const el = sheet(),
        p = playOn(el, buf, {
          drew: (n) => n === 3 && ok(),
          lap: () => laps++,
          fail: (e) => ((why += ` H ${String(e).slice(0, 60)}`), no()),
        });
      drive = (on) => p.run(on);
      return { el, end: () => p.stop() };
    }),
  byVideo = (buf: ArrayBuffer) =>
    attempt(2500, (ok, no) => {
      const el = document.createElement('video');
      el.muted = el.loop = el.playsInline = true;
      el.setAttribute('muted', '');
      el.setAttribute('playsinline', '');
      el.disablePictureInPicture = true;
      el.tabIndex = -1;
      el.src = URL.createObjectURL(new Blob([buf], { type: 'video/mp4' }));
      let was = 0;
      el.ontimeupdate = () => {
        if (el.currentTime > 0.05) ok();
        if (el.currentTime < was - 1) laps++;
        was = el.currentTime;
      };
      el.onerror = no;
      drive = (on) => (on ? void el.play().catch((e) => (why += ` V ${String(e).slice(0, 60)}`)) : el.pause());
      box()?.append(el);
      drive(true);
      return { el, end: () => el.pause() };
    });
/**
 * 映像だけを丸ごと読み、流れ始めるのを見届ける。返すのは、流れているか。
 * 電波が遅いときは most ミリ秒で先へ進み、映像は届きしだい流れる
 */
export async function rolling(most = 12000) {
  document.addEventListener('visibilitychange', live);
  const run = async () => {
    const r = await fetch(`${import.meta.env.BASE_URL}title/night.mp4`);
    if (!r.ok) return;
    const buf = await r.arrayBuffer(),
      own = typeof VideoDecoder === 'function';
    void ((own && (await byWorker(buf))) || (own && (await byHand(buf))) || (await byVideo(buf)));
    live();
    const el = box();
    if (el && !el.classList.contains('on')) el.dataset.why = `MOVIE${own ? '' : ' -'}${why}`;
  };
  await Promise.race([run().catch((e) => console.warn('映像を流せません', e)), nap(most)]);
  return !!box()?.classList.contains('on');
}
/** はじめの1周を見終わるまで待つ。画面に触れたら、そこで切り上げる */
export function firstRun(most = 14000) {
  return new Promise<void>((go) => {
    const t0 = performance.now(),
      end = () => {
        clearInterval(id);
        removeEventListener('pointerdown', end);
        go();
      },
      id = setInterval(() => (laps > 0 || performance.now() - t0 > most) && end(), 60);
    addEventListener('pointerdown', end);
  });
}
export class Film {
  /** 見えている間だけ流す */
  show(on: boolean) {
    if (on === wanted) return;
    wanted = on;
    const el = box();
    if (el) el.hidden = !on;
    live();
  }
}
