import './style.css';
import { loadKit } from './save/fetchkit';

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
    // 場所や中身の名前は出さない。何をしているかだけを、英語で短く見せる
    show = (k: number, what: string) => {
      if (bar) bar.style.transform = `scaleX(${k})`;
      if (text) text.textContent = what ? `${what} LOADING` : 'READY';
    };
  show(0.02, 'DATA');
  // 本体は素材を使いながら組み立つので、素材がそろってから読み込む
  await loadKit((k) => show(0.02 + k * 0.38, 'DATA'));
  show(0.4, 'CHARACTER');
  const { boot: start } = await import('./boot');
  await start(root, (k, what) => show(0.45 + k * 0.55, what));
  boot?.remove();
} catch (err) {
  console.error(err);
  document.getElementById('boot')?.remove();
  const p = document.createElement('p');
  p.style.cssText = 'padding:30vh 24px 0;text-align:center;font-weight:700';
  p.textContent = 'ゲームを開始できませんでした。通信を確かめて読み込み直すか、別のブラウザで開いてください。';
  root.append(p);
}
