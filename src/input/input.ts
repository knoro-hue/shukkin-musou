import { INPUT, STICK } from '../config/tuning';
import type { Screen } from '../ui/screen';
import { Stick } from './stick';

export interface InputSink {
  /** 画面に触れた瞬間（タイミングの判定・とどめの連打・演出スキップ用）。at は触れた時刻 */
  press(at: number): void;
  /** キーボードで守る */
  guard(k: 'dodge' | 'parry', at: number): void;
  /** キーボードで命令を選ぶ（0 から） */
  command(n: number): void;
  /** 街や会社で、殴る・話す */
  act(k: 'punch' | 'talk'): void;
  pause(): void;
  /** 画面の右側を左右になぞった量（px） */
  look(px: number): void;
  /** 短く触れた所。狙う相手を替える（null は次の相手） */
  tap(at: { x: number; y: number } | null): void;
}

/** 左手の移動、右手のボタンと見回し、キーボードをまとめる。指はそれぞれ独立して動く */
export class Input {
  readonly stick = new Stick();
  private keys = new Set<string>();
  enabled = false;
  /** 左右を入れ替える（左がボタン、右が移動） */
  mirrored = false;
  private eye: { id: number; x: number; x0: number; y0: number; at: number } | null = null;
  /** 歩ける場面か。戦いの間は、触れた所を全て「押した」として扱う */
  walking = true;

  constructor(layer: HTMLElement, screen: Screen, sink: InputSink) {
    layer.addEventListener('pointerdown', (e) => {
      if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const [x, y] = screen.at(e.clientX, e.clientY);
      sink.press(e.timeStamp);
      const move = this.walking && (this.mirrored ? x > screen.w * (1 - STICK.area) : x < screen.w * STICK.area);
      if (move) {
        if (!this.stick.active) this.stick.down(e.pointerId, x, y);
      } else if (!this.eye) this.eye = { id: e.pointerId, x, x0: x, y0: y, at: e.timeStamp };
    });
    window.addEventListener('pointermove', (e) => {
      const [x, y] = screen.at(e.clientX, e.clientY);
      this.stick.move(e.pointerId, x, y);
      const q = this.eye;
      if (q?.id === e.pointerId) {
        if (this.enabled && this.walking) sink.look(x - q.x);
        q.x = x;
      }
    });
    const lift = (e: PointerEvent, cancel: boolean) => {
      this.stick.up(e.pointerId);
      const q = this.eye;
      if (q?.id === e.pointerId) {
        this.eye = null;
        const [x, y] = screen.at(e.clientX, e.clientY);
        if (this.enabled && !cancel && e.timeStamp - q.at < INPUT.tapMs && Math.hypot(x - q.x0, y - q.y0) < INPUT.tapPx)
          sink.tap({ x, y });
      }
    };
    window.addEventListener('pointerup', (e) => lift(e, false));
    window.addEventListener('pointercancel', (e) => lift(e, true));
    window.addEventListener('blur', () => this.release());

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (e.repeat) return;
      if (k === 'escape' || k === 'p') {
        sink.pause();
        return;
      }
      if (!this.enabled) return;
      this.keys.add(k);
      if (k === 'j' || k === ' ') {
        e.preventDefault();
        sink.press(e.timeStamp);
        if (this.walking) sink.act('punch');
      }
      if (k === 'k') sink.guard('parry', e.timeStamp);
      if (k === 'l' || k === 'shift') sink.guard('dodge', e.timeStamp);
      if (k >= '1' && k <= '9') sink.command(Number(k) - 1);
      if (k === 'q') sink.tap(null);
      if (k === 'e') sink.act('talk');
      if (k.startsWith('arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  private keyMove() {
    const h = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    const x = h('d', 'arrowright') - h('a', 'arrowleft'),
      y = h('s', 'arrowdown') - h('w', 'arrowup'),
      d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d, mag: x || y ? 1 : 0 };
  }
  get move() {
    if (!this.enabled || !this.walking) return { x: 0, y: 0, mag: 0 };
    const s = this.stick.value;
    return s.mag > 0 ? s : this.keyMove();
  }

  setEnabled(on: boolean) {
    if (this.enabled !== on) {
      this.enabled = on;
      if (!on) this.release();
    }
  }
  /** 全入力を離した状態に戻す */
  release() {
    this.eye = null;
    this.stick.up();
    this.keys.clear();
  }
}
