import { audio } from './audio/audio';
import { Game } from './game/game';
import { loadFonts } from './render/fonts';
import { loadLook, loadPeople } from './render/people';
import { loadPhotos } from './render/photo';

// 最初のタップで音を有効にする
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
  document.addEventListener(t, () => audio.unlock(), { passive: true });

/** ゲーム本体の始まり。main.ts が、素材（save/kit.ts）をそろえてから呼ぶ */
export async function boot(root: HTMLElement, show: (k: number, what: string) => void) {
  await Promise.all([loadFonts(), loadPeople(), loadPhotos(), loadLook('f-suit'), loadLook('m-suit')]);
  await new Game(root).start(show);
}
