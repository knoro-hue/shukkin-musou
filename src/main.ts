import './style.css';
import { audio } from './audio/audio';
import { Game } from './game/game';
import { lookName } from './config/hairs';
import { HERO_IDS } from './config/heroes';
import { loadLook, loadPeople } from './render/people';
import { loadFonts } from './render/fonts';
import { loadPhotos } from './render/photo';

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

// 最初のタップで音を有効にする
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
  document.addEventListener(t, () => audio.unlock(), { passive: true });

try {
  const boot = document.getElementById('boot'),
    bar = boot?.querySelector('i'),
    text = boot?.querySelector('span'),
    show = (k: number, what: string) => {
      if (bar) bar.style.transform = `scaleX(${k})`;
      if (text) text.textContent = `準備中　${what}`;
    };
  show(0.02, '人物');
  await Promise.all([loadFonts(), loadPeople(), loadPhotos(), ...HERO_IDS.map((h) => loadLook(lookName(h, 'suit')))]);
  await new Game(root).start((k, what) => show(0.1 + k * 0.9, what));
  boot?.remove();
} catch (err) {
  console.error(err);
  document.getElementById('boot')?.remove();
  const p = document.createElement('p');
  p.style.cssText = 'padding:30vh 24px 0;text-align:center;font-weight:700';
  p.textContent = 'ゲームを開始できませんでした。通信を確かめて読み込み直すか、別のブラウザで開いてください。';
  root.append(p);
}
