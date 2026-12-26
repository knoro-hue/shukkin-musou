import { TRACKS, type Track } from './tracks';

type Sfx = 'swing' | 'swingHeavy' | 'shoot' | 'reload' | 'hit' | 'heavy' | 'hurt' | 'dodge' | 'perfect' | 'guard' | 'break' | 'pickup' | 'throw' | 'special' | 'stamp' | 'warn' | 'leave' | 'ui' | 'heal' | 'crest' | 'shout' | 'inhale' | 'paper' | 'elevator' | 'clear' | 'charge' | 'copier' | 'push';

/** 効果音とBGMをその場で合成する。最初のタップまで何も鳴らさない */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private noise!: AudioBuffer;
  private volume = 0.7;
  private track: Track | null = null; private trackId = '';
  private step = 0; private nextAt = 0; private timer = 0;
  private last = new Map<Sfx, number>();
  private paused = false;

  /** ユーザー操作の中から呼ぶこと（iOS の制限対策） */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.volume;
      const comp = c.createDynamicsCompressor();
      this.master.connect(comp); comp.connect(c.destination);
      this.music = c.createGain(); this.music.gain.value = 0.28; this.music.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.timer = window.setInterval(() => this.schedule(), 40);
      if (this.track) this.restart();
    }
    if (!this.paused && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }
  get running() { return this.ctx?.state === 'running'; }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  suspend() { this.paused = true; void this.ctx?.suspend().catch(() => undefined); }
  resume() { this.paused = false; void this.ctx?.resume().catch(() => undefined); }
  private ducked = false;
  duck(on: boolean) { if (this.ctx && on !== this.ducked) { this.ducked = on; this.music.gain.setTargetAtTime(on ? 0.06 : 0.28, this.ctx.currentTime, 0.08); } }

  play(id: string) {
    if (this.trackId === id) return;
    this.trackId = id; this.track = TRACKS[id] ?? null;
    if (this.ctx) this.restart();
  }
  private restart() { this.step = 0; this.nextAt = this.ctx!.currentTime + 0.06; }

  private schedule() {
    const c = this.ctx, t = this.track;
    if (!c || !t || c.state !== 'running' || !this.timer) return;
    if (this.nextAt < c.currentTime) this.nextAt = c.currentTime + 0.02;
    const len = 60 / t.bpm / 4;
    while (this.nextAt < c.currentTime + 0.14) {
      const s = this.step++, at = this.nextAt, i = s % 16;
      if (t.kick[i] === 'x') this.tone(at, 130, 42, 0.13, 'sine', 0.9 * t.gain, this.music);
      if (t.snare[i] === 'x') this.burst(at, 0.12, 1800, 0.5 * t.gain, 'bandpass', this.music);
      if (t.hat[i] === 'x') this.burst(at, 0.035, 7500, 0.2 * t.gain, 'highpass', this.music);
      const b = t.bass[s % t.bass.length];
      if (b !== '.') this.note(at, t.root + +b, len * 1.5, t.wave, 0.34 * t.gain, 700);
      const l = t.lead[s % t.lead.length];
      // 4周のうち1周はメロディを休ませて単調さを減らす
      if (l !== '.' && Math.floor(s / 64) % 4 !== 3) this.note(at, t.root + 12 + +l, len * 1.7, 'square', 0.13 * t.gain, 2600);
      this.nextAt += len;
    }
  }
  private note(at: number, midi: number, len: number, type: OscillatorType, g: number, cut: number) {
    const c = this.ctx!, o = c.createOscillator(), a = c.createGain(), f = c.createBiquadFilter();
    o.type = type; o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    f.type = 'lowpass'; f.frequency.value = cut;
    a.gain.setValueAtTime(g, at); a.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(f); f.connect(a); a.connect(this.music); o.start(at); o.stop(at + len + 0.02);
  }
  private tone(at: number, f0: number, f1: number, len: number, type: OscillatorType, g: number, out: AudioNode = this.master) {
    const c = this.ctx!, o = c.createOscillator(), a = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len);
    a.gain.setValueAtTime(g, at); a.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(a); a.connect(out); o.start(at); o.stop(at + len + 0.02);
  }
  private burst(at: number, len: number, freq: number, g: number, type: BiquadFilterType = 'bandpass', out: AudioNode = this.master, freq1 = freq) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(freq, at); f.frequency.exponentialRampToValueAtTime(freq1, at + len); f.Q.value = 0.8;
    a.gain.setValueAtTime(g, at); a.gain.exponentialRampToValueAtTime(0.001, at + len);
    s.connect(f); f.connect(a); a.connect(out); s.start(at, Math.random() * 0.5); s.stop(at + len + 0.02);
  }

  sfx(id: Sfx) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    // 同じ音の重なりすぎを防ぐ
    if (t - (this.last.get(id) ?? -1) < 0.035) return;
    this.last.set(id, t);
    switch (id) {
      case 'swing': this.burst(t, 0.12, 900, 0.22, 'bandpass', this.master, 2400); break;
      case 'swingHeavy': this.burst(t, 0.22, 420, 0.4, 'bandpass', this.master, 1500); break;
      case 'shoot': this.burst(t, 0.05, 3800, 0.55, 'highpass'); this.tone(t, 900, 180, 0.06, 'square', 0.22); break;
      case 'reload': this.tone(t + 0.25, 1500, 900, 0.04, 'square', 0.16); this.burst(t + 0.25, 0.05, 3000, 0.3); this.tone(t + 0.8, 700, 1500, 0.05, 'square', 0.18); this.burst(t + 0.8, 0.06, 2600, 0.35); break;
      case 'hit': this.burst(t, 0.09, 1400, 0.6); this.tone(t, 210, 70, 0.11, 'square', 0.35); break;
      case 'heavy': this.burst(t, 0.28, 700, 0.9, 'lowpass', this.master, 120); this.tone(t, 150, 32, 0.34, 'sine', 1); this.tone(t, 320, 60, 0.12, 'sawtooth', 0.3); break;
      case 'hurt': this.tone(t, 260, 90, 0.2, 'sawtooth', 0.35); this.burst(t, 0.1, 600, 0.5); break;
      case 'dodge': this.burst(t, 0.2, 2600, 0.3, 'bandpass', this.master, 700); break;
      case 'perfect': this.tone(t, 1300, 2600, 0.35, 'sine', 0.3); this.tone(t + 0.04, 1950, 3900, 0.4, 'triangle', 0.18); break;
      case 'guard': this.tone(t, 1500, 900, 0.16, 'square', 0.18); this.burst(t, 0.06, 4200, 0.4); break;
      case 'break': this.burst(t, 0.35, 3400, 0.55, 'highpass', this.master, 1200); this.tone(t, 180, 50, 0.2, 'square', 0.3); break;
      case 'pickup': this.tone(t, 420, 840, 0.09, 'square', 0.2); break;
      case 'throw': this.burst(t, 0.25, 500, 0.5, 'bandpass', this.master, 1800); break;
      case 'special': [0, 4, 7, 12].forEach((n, i) => this.tone(t + i * 0.05, 330 * 2 ** (n / 12), 330 * 2 ** (n / 12), 0.35, 'sawtooth', 0.18)); break;
      case 'stamp': this.tone(t, 110, 24, 0.55, 'sine', 1.1); this.burst(t, 0.25, 380, 1, 'lowpass', this.master, 80); break;
      case 'warn': this.tone(t, 880, 880, 0.07, 'square', 0.1); this.tone(t + 0.1, 880, 880, 0.07, 'square', 0.1); break;
      case 'leave': [0, 3, 7].forEach((n, i) => this.tone(t + i * 0.09, 520 * 2 ** (-n / 12), 480 * 2 ** (-n / 12), 0.12, 'triangle', 0.28)); break;
      case 'ui': this.tone(t, 660, 990, 0.07, 'square', 0.14); break;
      case 'heal': [0, 4, 7, 12].forEach((n, i) => this.tone(t + i * 0.06, 520 * 2 ** (n / 12), 520 * 2 ** (n / 12), 0.16, 'sine', 0.28)); break;
      case 'crest': this.tone(t, 520, 1040, 0.4, 'triangle', 0.35); this.tone(t, 180, 60, 0.3, 'sine', 0.7); break;
      case 'shout': this.burst(t, 0.7, 500, 1, 'bandpass', this.master, 200); this.tone(t, 180, 90, 0.7, 'sawtooth', 0.6); break;
      case 'inhale': this.burst(t, 1.2, 300, 0.4, 'bandpass', this.master, 2600); break;
      case 'paper': this.burst(t, 0.12, 5200, 0.24, 'highpass'); break;
      case 'elevator': this.tone(t, 784, 784, 0.5, 'sine', 0.3); this.tone(t + 0.28, 587, 587, 0.7, 'sine', 0.3); break;
      case 'clear': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(t + i * 0.08, 392 * 2 ** (n / 12), 392 * 2 ** (n / 12), 0.3, 'square', 0.16)); break;
      case 'charge': this.tone(t, 160, 520, 0.6, 'triangle', 0.16); break;
      case 'copier': this.tone(t, 90, 30, 0.6, 'square', 0.6); this.burst(t, 0.4, 900, 1, 'lowpass', this.master, 100); break;
      case 'push': this.tone(t, 240, 330, 0.07, 'square', 0.22); this.burst(t, 0.05, 1000, 0.4); break;
    }
  }
}
export const audio = new AudioEngine();

/** 非対応端末や設定オフでは何もしない */
let vibrateOn = true;
export const setVibrate = (on: boolean) => { vibrateOn = on; };
export function vibrate(ms: number | number[]) {
  if (!vibrateOn) return;
  try { navigator.vibrate?.(ms); } catch { /* 非対応 */ }
}
