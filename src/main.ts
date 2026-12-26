import './style.css';
import { audio } from './audio/audio';
import { Game } from './game';
import { loadPeople } from './render/people';
import { loadPhotos } from './render/photo';

const root = document.getElementById('app')!;

// ブラウザ標準の操作（スクロール・拡大・長押しメニュー・引っ張り更新）を止める
const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
document.addEventListener('touchmove', stop, { passive: false });
for (const t of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, stop, { passive: false });
// ボタン以外での touchstart 既定動作（虫眼鏡・ダブルタップ拡大）を止める
document.addEventListener('touchstart', (e) => { if (!(e.target as Element).closest('button')) stop(e); }, { passive: false });

// 最初のタップで音を有効にする
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(t, () => audio.unlock(), { passive: true });

try {
  await Promise.all([loadPeople(), loadPhotos()]);
  new Game(root);
} catch (err) {
  console.error(err);
  const p = document.createElement('p');
  p.style.cssText = 'padding:30vh 24px 0;text-align:center;font-weight:700';
  p.textContent = '3D表示を開始できませんでした。ブラウザを更新するか、別のブラウザで開いてください。';
  root.append(p);
}
