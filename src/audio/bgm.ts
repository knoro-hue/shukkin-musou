import { tidy } from './tidy';
import { LEAD, TRACK_IDS, TRACKS, type TrackId } from './tracks';

/** 切り替えの長さ（秒） */
const FADE_IN = 0.75;
const FADE_OUT = 0.7;
/** 展開した曲を持つ数。1曲で約25MB使うので絞る */
const KEEP = 2;
/** 展開するときの音の細かさ。元の音源の高音の上限に合わせ、メモリを減らす */
const RATE = 32000;

interface Playing {
  id: TrackId;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** 曲の頭が鳴ったとみなす時刻 */
  origin: number;
}

/** 曲の読み込みと、なめらかな切り替え */
export class Bgm {
  private ctx: AudioContext | null = null;
  private out!: AudioNode;
  private want: TrackId | '' = '';
  private now: Playing | null = null;
  private files = new Map<TrackId, Promise<ArrayBuffer>>();
  /** 古いものから順に並ぶ */
  private decoded = new Map<TrackId, AudioBuffer>();
  private position = new Map<TrackId, number>();

  attach(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    void this.sync();
  }

  play(id: TrackId | '') {
    if (this.want === id) return;
    this.want = id;
    if (id) void this.file(id).catch(() => undefined);
    void this.sync();
  }

  /** 残りの曲を1つずつ取り寄せる。通信量を抑える設定の端末では、必要になってから読む */
  preload() {
    const link = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
    if (link?.saveData) return;
    void (async () => {
      for (const id of TRACK_IDS) await this.file(id).catch(() => undefined);
    })();
  }

  private file(id: TrackId): Promise<ArrayBuffer> {
    let f = this.files.get(id);
    if (!f) {
      f = fetch(`${import.meta.env.BASE_URL}bgm/${id}.mp3`).then((r) => {
        if (!r.ok) throw new Error(`${id}: ${r.status}`);
        return r.arrayBuffer();
      });
      this.files.set(id, f);
      // 通信が切れていたときは、次の機会に読み直す
      f.catch(() => this.files.delete(id));
    }
    return f;
  }

  private async buffer(id: TrackId): Promise<AudioBuffer> {
    let b = this.decoded.get(id);
    if (!b) {
      // 展開すると元のデータは使えなくなるので、写しを渡す
      const bytes = (await this.file(id)).slice(0);
      b = await decoder(this.ctx!).decodeAudioData(bytes);
    }
    this.decoded.delete(id);
    this.decoded.set(id, b);
    for (const old of this.decoded.keys()) {
      if (this.decoded.size <= KEEP) break;
      if (old !== 'fight' && old !== this.now?.id && old !== this.want) this.decoded.delete(old);
    }
    return b;
  }

  /** 流したい曲と、いま流れている曲を合わせる */
  private async sync() {
    const id = this.want;
    if (!this.ctx || this.now?.id === id) return;
    this.stop();
    if (!id) return;
    try {
      const b = await this.buffer(id);
      // 読み込みを待つ間に、別の曲へ変わっていることがある
      if (this.want !== id || this.now) return;
      this.start(id, b);
      // 喧嘩はいつでも始まるので、すぐ鳴らせるようにしておく
      if (id === 'town' || id === 'office') await this.buffer('fight');
    } catch {
      // 曲が読めなくても、遊びは続ける
    }
  }

  private start(id: TrackId, buffer: AudioBuffer) {
    const ctx = this.ctx!;
    const { sec, keep } = TRACKS[id];
    const from = keep ? (this.position.get(id) ?? 0) : 0;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LEAD;
    source.loopEnd = LEAD + sec;
    gain.gain.setValueAtTime(from ? 0.001 : 1, ctx.currentTime);
    if (from) gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + FADE_IN);
    source.connect(gain).connect(this.out);
    source.start(0, LEAD + from);
    this.now = { id, source, gain, origin: ctx.currentTime - from };
  }

  private stop() {
    const p = this.now;
    if (!p) return;
    const at = this.ctx!.currentTime;
    this.now = null;
    this.position.set(p.id, (at - p.origin) % TRACKS[p.id].sec);
    p.gain.gain.cancelScheduledValues(at);
    p.gain.gain.setTargetAtTime(0, at, FADE_OUT / 4);
    p.source.stop(at + FADE_OUT);
    tidy(p.source, p.gain);
  }
}

let shared: BaseAudioContext | null = null;
/** 展開専用の口。細かさを選べない端末では、再生用をそのまま使う */
function decoder(ctx: AudioContext): BaseAudioContext {
  if (shared) return shared;
  try {
    shared = new OfflineAudioContext(2, 1, RATE);
  } catch {
    shared = ctx;
  }
  return shared;
}
