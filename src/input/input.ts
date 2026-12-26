import { INPUT, STICK } from '../config/tuning';
import type { Screen } from '../ui/screen';
import type { Action } from './buffer';
import { Stick } from './stick';

export interface InputSink {
  action(a: Action): void;
  /** 強ボタンを押している間 true。cancel は撃たずにやめるとき */
  charge(on: boolean, cancel?: boolean, /** 実際に押していた秒数 */ held?: number): void;
  /** 画面に触れた瞬間（とどめの連打・演出スキップ用） */
  press(): void;
  pause(): void;
  /** 画面の右側を左右になぞった量（px） */
  look(px: number): void;
  /** 画面の右側を短く触れた所。狙う相手を替える（null は次の相手） */
  tap(at: { x: number; y: number } | null): void;
}
export type Pad = 'light' | 'heavy' | 'skill' | 'dodge' | 'magic';

/** 左手の移動、右手のボタンと見回し、キーボードをまとめる。指はそれぞれ独立して動く */
export class Input {
  readonly stick = new Stick();
  private keys = new Set<string>();
  enabled = false;
  /** 左右を入れ替える（左がボタン、右が移動） */
  mirrored = false;
  private eye: { id: number; x: number; x0: number; y0: number; at: number } | null = null;
  private heavy: number | string | null = null;
  private heavyAt = 0;

  constructor(
    layer: HTMLElement,
    screen: Screen,
    private sink: InputSink,
  ) {
    layer.addEventListener('pointerdown', (e) => {
      if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const [x, y] = screen.at(e.clientX, e.clientY);
      sink.press();
      const move = this.mirrored ? x > screen.w * (1 - STICK.area) : x < screen.w * STICK.area;
      if (move) {
        if (!this.stick.active) this.stick.down(e.pointerId, x, y);
      } else if (!this.eye) this.eye = { id: e.pointerId, x, x0: x, y0: y, at: e.timeStamp };
    });
    window.addEventListener('pointermove', (e) => {
      const [x, y] = screen.at(e.clientX, e.clientY);
      this.stick.move(e.pointerId, x, y);
      const q = this.eye;
      if (q?.id === e.pointerId) {
        if (this.enabled) sink.look(x - q.x);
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
      if (this.heavy === e.pointerId) {
        this.heavy = null;
        sink.charge(false, cancel, (e.timeStamp - this.heavyAt) / 1000);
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
        sink.press();
        this.pad('light');
      }
      if (k === 'k') this.pad('heavy', 'k', e.timeStamp);
      if (k === 'i') this.pad('skill');
      if (k === 'l' || k === 'shift') this.pad('dodge');
      if (k === 'm') this.pad('magic');
      if (k === 'q') sink.tap(null);
      if (k === 'u') sink.action({ type: 'special' });
      if (k === 'e') sink.action({ type: 'grab' });
      if (k.startsWith('arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (this.keys.delete(k) && k === 'k' && this.heavy === 'k') {
        this.heavy = null;
        sink.charge(false, false, (e.timeStamp - this.heavyAt) / 1000);
      }
    });
  }

  /** 右手のボタン。押した瞬間に出る。by は押している指、at は触れた時刻（コマ落ちしても短押しと長押しを取り違えないように使う） */
  pad(b: Pad, by: number | string = '', at = performance.now()) {
    if (!this.enabled) return;
    if (b === 'heavy') {
      this.heavy = by;
      this.heavyAt = at;
      this.sink.charge(true);
      this.sink.action({ type: 'heavy' });
    } else if (b === 'dodge') {
      const m = this.move;
      this.sink.action({ type: 'dodge', dx: m.mag ? m.x : 0, dy: m.mag ? m.y : 0 });
    } else this.sink.action({ type: b });
  }

  private keyMove() {
    const h = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    const x = h('d', 'arrowright') - h('a', 'arrowleft'),
      y = h('s', 'arrowdown') - h('w', 'arrowup'),
      d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d, mag: x || y ? 1 : 0 };
  }
  get move() {
    if (!this.enabled) return { x: 0, y: 0, mag: 0 };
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
    if (this.heavy !== null) this.sink.charge(false, true);
    this.heavy = null;
    this.keys.clear();
  }
}
