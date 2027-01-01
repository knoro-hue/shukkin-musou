import { DYE_IDS, DYES, type Colors, type DyeId } from '../config/avatars';
import { WARDROBE } from '../config/wear';

/** 着せ替えを止めている間は、髪と目だけ */
const PARTS = WARDROBE ? DYE_IDS : DYE_IDS.filter((k) => k === 'hair' || k === 'eye');

/** 色を選ぶパレット。上で場所（髪・目・服）を選び、四角で濃さと明るさ、帯で色みを選ぶ */
export class Palette {
  readonly el = document.createElement('div');
  private part: DyeId = 'hair';
  private h = 0;
  private s = 0.5;
  private v = 0.8;
  constructor(
    private colors: () => Colors,
    private pick: (part: DyeId, hex: string) => void,
  ) {
    this.el.className = 'palette';
    this.el.innerHTML = `<div class="parts">${PARTS.map((k) => `<button data-p="${k}"><i></i>${DYES[k]}</button>`).join('')}</div>
      <div class="pad"><canvas width="96" height="48"></canvas><b></b></div><div class="hue"><b></b></div><button class="plain">元の色に戻す</button>`;
    this.el
      .querySelectorAll<HTMLElement>('[data-p]')
      .forEach((b) => (b.onclick = () => this.open(b.dataset.p as DyeId)));
    this.el.querySelector<HTMLElement>('.plain')!.onclick = () => {
      this.pick(this.part, '');
      this.draw();
    };
    const turn = [0, 1, 2, 3, 4, 5, 6].map((k) => toHex((k % 6) / 6, 1, 1));
    this.el.querySelector<HTMLElement>('.hue')!.style.background = `linear-gradient(90deg, ${turn.join()})`;
    this.slide('.pad', (x, y) => {
      this.s = x;
      this.v = 1 - y;
    });
    this.slide('.hue', (x) => (this.h = Math.min(0.999, x)));
    this.open('hair');
  }
  private open(part: DyeId) {
    this.part = part;
    const hex = this.colors()[part];
    if (hex) [this.h, this.s, this.v] = toHsv(hex);
    this.draw();
  }
  /** 指でなぞって選ぶ。画面を90度回して置いていても、要素の中での位置で測るのでずれない */
  private slide(at: string, put: (x: number, y: number) => void) {
    const m = this.el.querySelector<HTMLElement>(at)!;
    let id = -1;
    const move = (e: PointerEvent) => {
      const k = (v: number) => Math.min(1, Math.max(0, v));
      put(k(e.offsetX / m.clientWidth), k(e.offsetY / m.clientHeight));
      this.pick(this.part, toHex(this.h, this.s, this.v));
      this.draw();
    };
    m.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      id = e.pointerId;
      m.setPointerCapture?.(id);
      move(e);
    });
    m.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    for (const n of ['pointerup', 'pointercancel'] as const) m.addEventListener(n, () => (id = -1));
  }
  private draw() {
    const c = this.colors(),
      now = c[this.part],
      cv = this.el.querySelector('canvas')!,
      g = cv.getContext('2d')!,
      pin = this.el.querySelector<HTMLElement>('.pad b')!,
      bar = this.el.querySelector<HTMLElement>('.hue b')!;
    this.el.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => {
      b.classList.toggle('on', b.dataset.p === this.part);
      b.querySelector('i')!.style.background = c[b.dataset.p as DyeId] || 'none';
    });
    const across = g.createLinearGradient(0, 0, cv.width, 0),
      down = g.createLinearGradient(0, 0, 0, cv.height);
    across.addColorStop(0, '#fff');
    across.addColorStop(1, toHex(this.h, 1, 1));
    down.addColorStop(0, 'rgba(0,0,0,0)');
    down.addColorStop(1, '#000');
    for (const f of [across, down]) {
      g.fillStyle = f;
      g.fillRect(0, 0, cv.width, cv.height);
    }
    pin.style.cssText = `left:${this.s * 100}%;top:${(1 - this.v) * 100}%;opacity:${now ? 1 : 0.35}`;
    bar.style.cssText = `left:${this.h * 100}%;opacity:${now ? 1 : 0.35}`;
    this.el.querySelector('.plain')!.classList.toggle('on', !now);
  }
}
export const toHex = (h: number, s: number, v: number) => {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`;
};
export const toHsv = (hex: string): [number, number, number] => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b),
    h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, v ? d / v : 0, v];
};
