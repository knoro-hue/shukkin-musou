import { tidy } from './tidy';
/** 流れ続ける音。録音を、継ぎ目なく繰り返す（tools/sfx/flow.py） */
export type FlowId = 'shower' | 'sizzle';
const GAIN: Record<FlowId, number> = { shower: 0.55, sizzle: 0.4 },
  /** 繰り返す範囲（秒） */ FROM = 0.3,
  LOOP = 4;

export class Flow {
  private files = new Map<FlowId, Promise<ArrayBuffer>>();
  private buffers = new Map<FlowId, AudioBuffer>();
  private now: { id: FlowId; s: AudioBufferSourceNode; g: GainNode } | null = null;
  private want: FlowId | null = null;

  fetch(id: FlowId) {
    let f = this.files.get(id);
    if (!f) {
      f = fetch(`${import.meta.env.BASE_URL}sfx/${id}.mp3`).then((r) => {
        if (!r.ok) throw new Error(`sfx: ${r.status}`);
        return r.arrayBuffer();
      });
      this.files.set(id, f);
      // 通信が切れていたときは、次の機会に読み直す
      f.catch(() => this.files.delete(id));
    }
    return f;
  }
  /** id の音を流す。null で止める。毎コマ呼んでよい */
  set(ctx: AudioContext, out: AudioNode, id: FlowId | null) {
    if (id === this.want) return;
    this.want = id;
    this.stop(ctx);
    if (id) void this.start(ctx, out, id).catch(() => undefined);
  }
  private async start(ctx: AudioContext, out: AudioNode, id: FlowId) {
    let b = this.buffers.get(id);
    if (!b) {
      b = await ctx.decodeAudioData((await this.fetch(id)).slice(0));
      this.buffers.set(id, b);
    }
    // 読んでいる間に、止められていることがある
    if (this.want !== id || this.now) return;
    const s = ctx.createBufferSource(),
      g = ctx.createGain(),
      t = ctx.currentTime;
    s.buffer = b;
    s.loop = true;
    s.loopStart = FROM;
    s.loopEnd = FROM + LOOP;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(GAIN[id], t + 0.25);
    s.connect(g).connect(out);
    tidy(s, g);
    s.start(t, FROM);
    this.now = { id, s, g };
  }
  private stop(ctx: AudioContext) {
    if (!this.now) return;
    const { s, g } = this.now,
      t = ctx.currentTime;
    this.now = null;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0, t, 0.09);
    s.stop(t + 0.5);
  }
}
