import { ORDER } from '../config/prologue';
import { WORLD } from '../config/world';

/** 冒頭の場面に重ねる字幕・指令書・題字 */
export class ReelView {
  private el = document.createElement('div');
  private q = <T extends HTMLElement>(k: string) => this.el.querySelector<T>(k)!;
  constructor(root: HTMLElement, name: string, next: () => void, skip: () => void) {
    this.el.id = 'reel';
    this.el.className = 'dark';
    this.el.innerHTML = `<p class="when"></p><div class="order"><em>極秘指令</em>${ORDER.map(([k, v], i) => `<span>${k}</span><b>${i === ORDER.length - 1 ? `${v}　${name}` : v}</b>`).join('')}</div><p class="sub"></p><div class="end"><img src="${import.meta.env.BASE_URL}title/logo.webp" alt="${WORLD.title}"><span>任務、開始</span></div><button class="skip">スキップ</button>`;
    root.append(this.el);
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if ((e.target as HTMLElement).closest('.skip')) skip();
      else next();
    });
  }
  /** 黒い幕を上げ下げする */
  dark(on: boolean) {
    this.el.classList.toggle('dark', on);
  }
  /** 場面の始まりに、日時と場所を1文字ずつ打つ */
  when(text: string) {
    const e = this.q('.when');
    e.replaceChildren(
      ...[...text].map((c, i) => {
        const s = document.createElement('span');
        s.textContent = c;
        s.style.animationDelay = `${i * 55}ms`;
        return s;
      }),
    );
  }
  say(text: string) {
    const e = this.q('.sub');
    // 言葉の途中で折り返さないよう、読点ごとにまとめる
    e.replaceChildren(
      ...(text.match(/[^、。]+[、。]*/g) ?? []).map((t) => {
        const s = document.createElement('span');
        s.textContent = t;
        return s;
      }),
    );
    e.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: 'ease-out' },
    );
  }
  /** 指令書を n 行目まで見せる。0 でしまう */
  order(n: number) {
    const e = this.q('.order');
    e.classList.toggle('on', n > 0);
    e.querySelectorAll(':is(span, b)').forEach((x, i) => x.classList.toggle('on', i >> 1 < n));
  }
  /** 題字。画面を黒く閉じて、中央に出す */
  title() {
    this.say('');
    this.order(0);
    this.when('');
    this.el.classList.add('final');
  }
  close(ms = 600) {
    this.el.style.pointerEvents = 'none';
    this.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }).onfinish = () =>
      this.el.remove();
  }
}
