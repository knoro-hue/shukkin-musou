import './style.css';
import { loadKit } from './save/fetchkit';
import { firstRun, rolling } from './ui/film';

const root = document.getElementById('app')!;

// ブラウザ標準の操作（スクロール・拡大・長押しメニュー・引っ張り更新）を止める
// 感想を書く紙の中だけは、文字の入力・選択・送りをふつうに使う
const native = (e: Event) => e.target instanceof Element && !!e.target.closest('.native');
const stop = (e: Event) => {
  if (e.cancelable && !native(e)) e.preventDefault();
};
document.addEventListener('touchmove', stop, { passive: false });
for (const t of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange', 'dblclick'])
  document.addEventListener(t, stop, { passive: false });
// ボタン以外での touchstart 既定動作（虫眼鏡・ダブルタップ拡大）を止める
document.addEventListener(
  'touchstart',
  (e) => {
    if (!(e.target as Element).closest('button')) stop(e);
  },
  { passive: false },
);

try {
  const boot = document.getElementById('boot'),
    bar = boot?.querySelector('i'),
    text = boot?.querySelector('span'),
    rate = boot?.querySelector('b');
  let goal = 0,
    now = 0,
    was = performance.now();
  const paint = () => {
      if (bar) bar.style.transform = `scaleX(${now})`;
      if (rate) rate.textContent = `${(now * 100).toFixed(2)}%`;
    },
    // 実際に進んだ所まで、数字と棒をなめらかに追わせる。進んでいないのに先へは行かない
    chase = (t: number) => {
      if (!boot?.isConnected) return;
      now += (goal - now) * (1 - Math.exp(-Math.max(0, t - was) / 90));
      was = t;
      paint();
      requestAnimationFrame(chase);
    },
    // 場所や中身の名前は出さない。何をしているかだけを、英語で短く見せる
    show = (k: number, what: string) => {
      goal = Math.max(goal, Math.min(1, k));
      if (text) text.textContent = what ? `${what} LOADING` : 'READY';
    };
  // 映像だけを先に読み、流れ始めたら、その裏ですぐに本体を読み込む。映像は別の働き手が描くので、重い組み立ての間も止まらない
  const debug = new URLSearchParams(location.search).has('debug'),
    film = !debug && (await rolling()),
    // はじめの1周は映像だけを見せる。読み込みがまだなら、そのあとで題名と進み具合を出す
    seen = (film ? firstRun() : Promise.resolve()).then(() => boot?.classList.remove('wait'));
  was = performance.now();
  requestAnimationFrame(chase);
  show(0.02, 'DATA');
  // 本体は素材を使いながら組み立つので、素材がそろってから読み込む
  await loadKit((k) => show(0.02 + k * 0.38, 'DATA'));
  show(0.4, 'CHARACTER');
  const { boot: start } = await import('./boot');
  await start(root, (k, what) => show(0.45 + k * 0.55, what));
  // 100.00% を見せてから、幕を外す。映像の途中なら、1周を見終わるまで待ち、題名が浮かび上がってから外す
  show(1, '');
  now = 1;
  paint();
  const early = !!boot?.classList.contains('wait');
  await seen;
  await new Promise((go) => setTimeout(go, early ? 750 : 180));
  boot?.remove();
} catch (err) {
  console.error(err);
  document.getElementById('boot')?.remove();
  const p = document.createElement('p');
  p.style.cssText = 'padding:30vh 24px 0;text-align:center;font-weight:700';
  p.textContent = 'ゲームを開始できませんでした。通信を確かめて読み込み直すか、別のブラウザで開いてください。';
  root.append(p);
}
