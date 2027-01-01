import { audio } from '../audio/audio';
import { Hud } from './hud';

/** 見出しに添える欧文 */
const HEADS: Record<string, string> = {
  小休憩: 'Pause',
  メニュー: 'Menu',
  技表: 'Arts',
  武器: 'Arms',
  属性: 'Element',
  押していない判: 'Chronicle',
  おつかれさま: 'Day end',
  休日の夜: 'Day end',
  '急な出費！': 'Notice',
  '鍛える・学ぶ': 'Training',
  服と返済: 'Trade',
  操作説明: 'Manual',
  設定: 'System',
  環境設定: 'Settings',
  開発者モード: 'Developer',
  続きから: 'Continue',
  ホームに追加: 'Install',
  素材の出典: 'Credits',
  本日は体調不良: 'Down',
  戦闘終了: 'Victory',
  エグゼクティブ名簿: 'Archive',
  覇晶の集め方: 'Material',
  猫錬金: 'Alchemy',
};
interface Sheet {
  el: HTMLElement;
  back?: () => void;
}

/** 上に重ねる1枚の画面：左に内容、右にボタン */
export abstract class SheetUi extends Hud {
  protected sheet: Sheet | null = null;
  /** 読み込みが終わって同じ画面を描き直すとき。連打とみなさず、次の指をすぐ受ける */ private again = false;
  /** 同じ画面を、送った位置のまま描き直す */
  protected refresh(draw: () => void) {
    const y = this.scroll;
    this.again = true;
    try {
      draw();
    } finally {
      this.again = false;
    }
    this.scroll = y;
  }

  get menuOpen() {
    return this.sheet !== null;
  }
  closeSheet() {
    this.sheet?.el.remove();
    this.sheet = null;
  }
  /** 送れる所。表のある画面では、見出しを残して表の中だけが動く */
  private get roll() {
    return this.sheet?.el.querySelector('.scroller') ?? this.sheet?.el.querySelector('.main');
  }
  /** 送った位置。描き直しても同じ所を見せる */
  protected get scroll() {
    return this.roll?.scrollTop ?? 0;
  }
  protected set scroll(y: number) {
    this.roll?.scrollTo(0, y);
  }
  protected open(html: string, cls: string, acts: Record<string, () => void>) {
    this.closeSheet();
    const el = document.createElement('div');
    el.className = `sheet ${cls}`;
    el.innerHTML = html;
    const head = el.querySelector('h2');
    if (head && HEADS[head.textContent!])
      head.insertAdjacentHTML('beforeend', `<i class="en">${HEADS[head.textContent!]}</i>`);
    // 上に内容、親指の届く下にボタンを並べる
    const main = document.createElement('div'),
      side = document.createElement('div');
    main.className = 'main';
    side.className = 'side';
    for (const c of [...el.children]) (c.matches('.btn, .row, .to-side') ? side : main).append(c);
    el.append(main, side);
    this.drag(el.querySelector<HTMLElement>('.scroller') ?? main);
    this.root.append(el);
    this.sheet = { el };
    // 直前の連打がそのままボタンを押してしまうのを防ぐ
    const born = this.again ? -1e9 : performance.now();
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) =>
      b.addEventListener('click', () => {
        if (performance.now() - born < 250) return;
        audio.unlock();
        audio.sfx('ui');
        acts[b.dataset.a!]?.();
      }),
    );
    return el;
  }
  /** 内容が画面より長いとき、指でなぞって送る */
  protected drag(m: HTMLElement) {
    const more = () => m.classList.toggle('more', m.scrollTop + m.clientHeight < m.scrollHeight - 2);
    requestAnimationFrame(more);
    m.addEventListener('scroll', more, { passive: true });
    let id = -1,
      y0 = 0,
      top = 0,
      moved = false;
    m.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      y0 = this.screen.at(e.clientX, e.clientY)[1];
      top = m.scrollTop;
      moved = false;
    });
    m.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const d = this.screen.at(e.clientX, e.clientY)[1] - y0;
      if (Math.abs(d) > 8) moved = true;
      if (moved) m.scrollTop = top - d;
    });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const)
      m.addEventListener(n, () => {
        id = -1;
      });
    m.addEventListener(
      'click',
      (e) => {
        if (moved) {
          e.stopPropagation();
          moved = false;
        }
      },
      true,
    );
    m.addEventListener(
      'wheel',
      (e) => {
        m.scrollTop += e.deltaY;
      },
      { passive: true },
    );
  }
}
