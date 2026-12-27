import { CUES, type CueId } from './cues';

/** 目印の音より小さい値は、圧縮で出るにじみとみなす */
const MARK = 0.35;

/** 録音から組んだ効果音。1つの音源に全部入っていて、位置の表（cues.ts）から切り出して鳴らす */
export class Kit {
  private buffer: AudioBuffer | null = null;
  private zero = 0;
  private file: Promise<ArrayBuffer> | null = null;
  private busy = false;
  /** 前に鳴らした番号。同じ音を続けて鳴らさない */
  private was = new Map<string, number>();

  /** 音源を取り寄せる。タップの前から始めてよい */
  fetch() {
    this.file ??= fetch(`${import.meta.env.BASE_URL}sfx/pack.mp3`).then((r) => {
      if (!r.ok) throw new Error(`sfx: ${r.status}`);
      return r.arrayBuffer();
    });
    // 通信が切れていたときは、次の機会に読み直す
    this.file.catch(() => (this.file = null));
    return this.file;
  }
  async open(ctx: AudioContext) {
    if (this.buffer || this.busy) return;
    this.busy = true;
    try {
      const b = await ctx.decodeAudioData((await this.fetch()).slice(0)),
        d = b.getChannelData(0),
        end = Math.min(d.length, b.sampleRate * 0.4);
      let i = 0;
      while (i < end && Math.abs(d[i]) < MARK) i++;
      // MP3 の先頭の空白は端末によって違う。目印が見つからない音源は使わない
      if (i < end) {
        this.zero = i / b.sampleRate;
        this.buffer = b;
      }
    } catch {
      // 読めなくても、合成した音で遊びは続く
    }
    this.busy = false;
  }
  get ready() {
    return !!this.buffer;
  }
  play(ctx: AudioContext, out: AudioNode, id: CueId, gain: number, rate: number, delay: number) {
    const L = CUES[id] as [number, number][];
    let n = Math.floor(Math.random() * L.length);
    if (L.length > 1 && n === this.was.get(id)) n = (n + 1) % L.length;
    this.was.set(id, n);
    const s = ctx.createBufferSource(),
      g = ctx.createGain();
    s.buffer = this.buffer;
    // 同じ録音でも、毎回わずかに高さを変える
    s.playbackRate.value = rate * (0.965 + Math.random() * 0.07);
    g.gain.value = gain;
    s.connect(g).connect(out);
    s.start(ctx.currentTime + delay, this.zero + L[n][0], L[n][1] + 0.02);
  }
}
