import { tidy } from './tidy';
import type { StyleId } from '../config/moves';
import { Bgm } from './bgm';
import type { CueId } from './cues';
import { Flow, type FlowId } from './flow';
import { Kit } from './kit';
import type { TrackId } from './tracks';
import { BUSES, DUCK, lineOf, NAMED, SLOTS, type Bus } from '../config/voice';
import { VoiceController } from './voice';

type Sfx =
  | 'meow'
  | 'swing'
  | 'swingHeavy'
  | 'shoot'
  | 'reload'
  | 'hit'
  | 'heavy'
  | 'hurt'
  | 'dodge'
  | 'perfect'
  | 'guard'
  | 'break'
  | 'pickup'
  | 'coin'
  | 'throw'
  | 'special'
  | 'stamp'
  | 'warn'
  | 'leave'
  | 'ui'
  | 'heal'
  | 'crest'
  | 'shout'
  | 'inhale'
  | 'paper'
  | 'elevator'
  | 'clear'
  | 'charge'
  | 'copier'
  | 'push';

/** 録音の音に置き換えるもの [音, 大きさ, 高さ]。~ は、いま持っている武器の音になる */
const RECORDED: Partial<Record<Sfx, [CueId | '~swing' | '~big' | '~hit' | '~smash', number, number?]>> = {
  swing: ['~swing', 0.9],
  swingHeavy: ['~big', 1],
  hit: ['~hit', 1],
  heavy: ['~smash', 1],
  shoot: ['stapler.shot', 0.9],
  throw: ['leap', 1],
  dodge: ['dash', 0.9],
  hurt: ['hurt', 1],
  guard: ['guard', 0.9],
  perfect: ['parry', 0.75],
  break: ['smash', 0.8],
  stamp: ['boom', 1],
  copier: ['boom', 0.9, 1.15],
  coin: ['coin', 0.6],
  heal: ['heal', 0.7],
  paper: ['paper.swing', 0.8],
  charge: ['psy.big', 0.8, 0.8],
  inhale: ['psy.big', 0.9, 0.55],
};

/** 戦いの音は録音（kit.ts）、画面の合図はその場で合成し、BGM は音源を流す。最初のタップまで何も鳴らさない */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private volume = 0.7;
  private bgm = new Bgm();
  private kit = new Kit();
  private flows = new Flow();
  readonly voice = new VoiceController();
  /** 曲・効果音・声・カットインの声。別々の大きさで、master にまとまる */ private bus!: Record<Bus, GainNode>;
  /** 強い一撃の間だけ曲を下げる */ private dip!: GainNode;
  /** いま持っている武器。振りと当たりの音が変わる */ arm: StyleId = 'fists';
  private last = new Map<string, number>();
  private paused = false;

  /** ユーザー操作の中から呼ぶこと（iOS の制限対策） */
  unlock() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.volume;
      const comp = c.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(c.destination);
      this.bus = Object.fromEntries(
        (Object.entries(BUSES) as [Bus, number][]).map(([k, v]) => {
          const g = c.createGain();
          g.gain.value = v;
          g.connect(this.master);
          return [k, g];
        }),
      ) as Record<Bus, GainNode>;
      this.music = c.createGain();
      this.dip = c.createGain();
      this.music.connect(this.dip).connect(this.bus.BGM);
      this.voice.attach(c, this.bus);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.bgm.attach(c, this.music);
    }
    void this.kit.open(this.ctx);
    if (!this.paused && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }
  get running() {
    return this.ctx?.state === 'running';
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }
  suspend() {
    this.paused = true;
    void this.ctx?.suspend().catch(() => undefined);
  }
  resume() {
    this.paused = false;
    void this.ctx?.resume().catch(() => undefined);
  }
  private ducked = false;
  duck(on: boolean) {
    if (this.ctx && on !== this.ducked) {
      this.ducked = on;
      this.music.gain.setTargetAtTime(on ? 0.25 : 1, this.ctx.currentTime, 0.08);
    }
  }

  /** 曲を切り替える。空文字で止める */
  play(id: TrackId | '') {
    this.bgm.play(id);
  }
  /** まだ使っていない曲も、裏で先に読み込む */
  preload() {
    void this.kit.fetch().catch(() => undefined);
    this.bgm.preload();
  }

  private tone(
    at: number,
    f0: number,
    f1: number,
    len: number,
    type: OscillatorType,
    g: number,
    out: AudioNode = this.bus.SFX,
  ) {
    const c = this.ctx!,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len);
    a.gain.setValueAtTime(g, at);
    a.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(a);
    a.connect(out);
    tidy(o, a);
    o.start(at);
    o.stop(at + len + 0.02);
  }
  private burst(
    at: number,
    len: number,
    freq: number,
    g: number,
    type: BiquadFilterType = 'bandpass',
    out: AudioNode = this.bus.SFX,
    freq1 = freq,
  ) {
    const c = this.ctx!,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      a = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(freq, at);
    f.frequency.exponentialRampToValueAtTime(freq1, at + len);
    f.Q.value = 0.8;
    a.gain.setValueAtTime(g, at);
    a.gain.exponentialRampToValueAtTime(0.001, at + len);
    s.connect(f);
    f.connect(a);
    a.connect(out);
    tidy(s, f, a);
    s.start(at, Math.random() * 0.5);
    s.stop(at + len + 0.02);
  }

  /** 流れ続ける音。null で止める。毎コマ呼んでよい */
  flow(id: FlowId | null) {
    if (this.ctx) this.flows.set(this.ctx, this.bus.SFX, id);
  }
  /** 自宅に入ったら、使う前に取り寄せておく */
  readyFlow() {
    for (const id of ['shower', 'sizzle'] as const) void this.flows.fetch(id).catch(() => undefined);
  }
  /** 録音の音を鳴らす。まだ読めていなければ false */
  cue(id: CueId, gain = 1, rate = 1, delay = 0): boolean {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.kit.ready) return false;
    // 同じ音の重なりすぎを防ぐ
    if (c.currentTime + delay - (this.last.get(id) ?? -1) < 0.035) return true;
    this.last.set(id, c.currentTime + delay);
    this.kit.play(c, this.bus.SFX, id, gain, rate, delay);
    if (id.endsWith('.smash') || id === 'boom') this.duckFor(0.3);
    return true;
  }
  /** 声を出す。who は主人公か強敵の id、line は鍵か奥義の名前。音源の無い声は何も起きない */
  /** 鳴り始めた声の長さ（秒）を返す。鳴らなければ 0 */
  say(who: string | undefined, line: string): number {
    // セリフの間は、曲を下げる
    const sec = this.voice.say(who, line);
    if (!sec) return 0;
    const { slot } = lineOf(NAMED.get(line) ?? line);
    if (SLOTS[slot].duck) this.duckFor(sec);
    // 決め台詞の出だしは、曲をもう一段下げて言葉を立たせる
    if (slot === 'cutin') this.duckFor(DUCK.sting.sec, DUCK.sting.to);
    return sec;
  }
  /** いま話している声の、口の開きと進み具合 */
  mouth(who: string) {
    return this.voice.mouth(who);
  }
  /** 顔のカットイン。曲を下げて、声と技名を前に出す */
  cutin() {
    if (this.running) this.duckFor(DUCK.cutin);
  }
  /** 決め台詞の技が当たる瞬間。声の響きと、曲の下げを同時に効かせる */
  land() {
    if (!this.running) return;
    this.duckFor(DUCK.sting.sec, DUCK.sting.to);
    this.voice.accent();
  }
  /** ほんの一瞬、曲を消して息をのませる */
  hush(sec: number) {
    if (this.running) this.duckFor(sec, 0.05);
  }
  private dipEnd = 0;
  /** 曲を sec 秒だけ下げる。先に始まった、もっと長いものは縮めない */
  private duckFor(sec: number, to = DUCK.to) {
    const g = this.dip.gain,
      t = this.ctx!.currentTime,
      end = (this.dipEnd = Math.max(this.dipEnd, t + sec));
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, DUCK.into);
    if (end > t + sec) g.setTargetAtTime(DUCK.to, t + sec, DUCK.into);
    g.setTargetAtTime(1, end, DUCK.out / 3);
  }

  /** arm は、持っている武器と違う音で鳴らすとき */
  sfx(id: Sfx, arm: StyleId = this.arm) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const r = RECORDED[id];
    if (r && this.cue((r[0][0] === '~' ? `${arm}.${r[0].slice(1)}` : r[0]) as CueId, r[1], r[2])) return;
    const t = c.currentTime;
    if (t - (this.last.get(id) ?? -1) < 0.035) return;
    this.last.set(id, t);
    switch (id) {
      case 'swing':
        this.burst(t, 0.12, 900, 0.22, 'bandpass', this.bus.SFX, 2400);
        break;
      case 'swingHeavy':
        this.burst(t, 0.22, 420, 0.4, 'bandpass', this.bus.SFX, 1500);
        break;
      case 'shoot':
        this.burst(t, 0.05, 3800, 0.55, 'highpass');
        this.tone(t, 900, 180, 0.06, 'square', 0.22);
        break;
      case 'reload':
        this.tone(t + 0.25, 1500, 900, 0.04, 'square', 0.16);
        this.burst(t + 0.25, 0.05, 3000, 0.3);
        this.tone(t + 0.8, 700, 1500, 0.05, 'square', 0.18);
        this.burst(t + 0.8, 0.06, 2600, 0.35);
        break;
      case 'hit':
        this.burst(t, 0.09, 1400, 0.6);
        this.tone(t, 210, 70, 0.11, 'square', 0.35);
        break;
      case 'heavy':
        this.burst(t, 0.28, 700, 0.9, 'lowpass', this.bus.SFX, 120);
        this.tone(t, 150, 32, 0.34, 'sine', 1);
        this.tone(t, 320, 60, 0.12, 'sawtooth', 0.3);
        break;
      case 'hurt':
        this.tone(t, 260, 90, 0.2, 'sawtooth', 0.35);
        this.burst(t, 0.1, 600, 0.5);
        break;
      case 'dodge':
        this.burst(t, 0.2, 2600, 0.3, 'bandpass', this.bus.SFX, 700);
        break;
      case 'perfect':
        this.tone(t, 1300, 2600, 0.35, 'sine', 0.3);
        this.tone(t + 0.04, 1950, 3900, 0.4, 'triangle', 0.18);
        break;
      case 'guard':
        this.tone(t, 1500, 900, 0.16, 'square', 0.18);
        this.burst(t, 0.06, 4200, 0.4);
        break;
      case 'break':
        this.burst(t, 0.35, 3400, 0.55, 'highpass', this.bus.SFX, 1200);
        this.tone(t, 180, 50, 0.2, 'square', 0.3);
        break;
      case 'pickup':
        this.tone(t, 420, 840, 0.09, 'square', 0.2);
        break;
      case 'coin':
        this.tone(t, 1320, 1320, 0.05, 'square', 0.12);
        this.tone(t + 0.05, 1980, 1980, 0.12, 'square', 0.12);
        break;
      case 'throw':
        this.burst(t, 0.25, 500, 0.5, 'bandpass', this.bus.SFX, 1800);
        break;
      case 'special':
        [0, 4, 7, 12].forEach((n, i) =>
          this.tone(t + i * 0.05, 330 * 2 ** (n / 12), 330 * 2 ** (n / 12), 0.35, 'sawtooth', 0.18),
        );
        break;
      case 'stamp':
        this.tone(t, 110, 24, 0.55, 'sine', 1.1);
        this.burst(t, 0.25, 380, 1, 'lowpass', this.bus.SFX, 80);
        break;
      case 'warn':
        this.tone(t, 880, 880, 0.07, 'square', 0.1);
        this.tone(t + 0.1, 880, 880, 0.07, 'square', 0.1);
        break;
      case 'leave':
        [0, 3, 7].forEach((n, i) =>
          this.tone(t + i * 0.09, 520 * 2 ** (-n / 12), 480 * 2 ** (-n / 12), 0.12, 'triangle', 0.28),
        );
        break;
      case 'ui':
        this.tone(t, 660, 990, 0.07, 'square', 0.14);
        break;
      case 'heal':
        [0, 4, 7, 12].forEach((n, i) =>
          this.tone(t + i * 0.06, 520 * 2 ** (n / 12), 520 * 2 ** (n / 12), 0.16, 'sine', 0.28),
        );
        break;
      case 'crest':
        this.tone(t, 520, 1040, 0.4, 'triangle', 0.35);
        this.tone(t, 180, 60, 0.3, 'sine', 0.7);
        break;
      case 'shout':
        this.burst(t, 0.7, 500, 1, 'bandpass', this.bus.SFX, 200);
        this.tone(t, 180, 90, 0.7, 'sawtooth', 0.6);
        break;
      case 'inhale':
        this.burst(t, 1.2, 300, 0.4, 'bandpass', this.bus.SFX, 2600);
        break;
      case 'paper':
        this.burst(t, 0.12, 5200, 0.24, 'highpass');
        break;
      case 'meow':
        this.tone(t, 620, 1150, 0.1, 'triangle', 0.3);
        this.tone(t + 0.09, 1150, 560, 0.24, 'triangle', 0.3);
        this.tone(t + 0.09, 2300, 1120, 0.2, 'sine', 0.07);
        break;
      case 'elevator':
        this.tone(t, 784, 784, 0.5, 'sine', 0.3);
        this.tone(t + 0.28, 587, 587, 0.7, 'sine', 0.3);
        break;
      case 'clear':
        [0, 4, 7, 12, 16].forEach((n, i) =>
          this.tone(t + i * 0.08, 392 * 2 ** (n / 12), 392 * 2 ** (n / 12), 0.3, 'square', 0.16),
        );
        break;
      case 'charge':
        this.tone(t, 160, 520, 0.6, 'triangle', 0.16);
        break;
      case 'copier':
        this.tone(t, 90, 30, 0.6, 'square', 0.6);
        this.burst(t, 0.4, 900, 1, 'lowpass', this.bus.SFX, 100);
        break;
      case 'push':
        this.tone(t, 240, 330, 0.07, 'square', 0.22);
        this.burst(t, 0.05, 1000, 0.4);
        break;
    }
  }
}
export const audio = new AudioEngine();

/** 非対応端末や設定オフでは何もしない */
let vibrateOn = true;
export const setVibrate = (on: boolean) => {
  vibrateOn = on;
};
export function vibrate(ms: number | number[]) {
  if (!vibrateOn) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 非対応 */
  }
}
