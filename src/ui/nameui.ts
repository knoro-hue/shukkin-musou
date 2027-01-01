import { WORLD } from '../config/world';
import { esc } from './named';

/** 名前の長さの上限 */
export const NAME_MAX = 8;
/** 打った名前を整える。空なら、はじめの名前 */
export const tidyName = (s: string) => [...s.replace(/\s+/g, '')].slice(0, NAME_MAX).join('') || WORLD.hero;

/** 「はじめから」の名前決め。文字を打つので、端末の向きのまま出す */
export function askName(done: (name: string) => void, back: () => void) {
  const el = document.createElement('div');
  el.className = 'native naming';
  el.innerHTML = `<form><small>NEW GAME</small><h2>主人公の名前</h2><input type="text" value="${esc(WORLD.hero)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="主人公の名前"><p>${NAME_MAX}文字まで</p><button type="submit" data-a="go">この名前で始める</button><button type="button" data-a="back">もどる</button></form>`;
  const input = el.querySelector('input')!,
    shut = () => {
      input.blur();
      el.remove();
      // 文字盤で押し上げられた画面を戻す
      window.scrollTo(0, 0);
    };
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = tidyName(input.value);
    shut();
    done(name);
  });
  el.querySelector('[data-a=back]')!.addEventListener('click', () => {
    shut();
    back();
  });
  // 文字の入力や指が、ゲームの操作にならないようにする
  for (const n of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'touchstart'] as const)
    el.addEventListener(n, (e) => e.stopPropagation());
  document.body.append(el);
}
