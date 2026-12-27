import { openPack, type Pack } from './pack';
import { VOICES } from './voices';

/** 展開するときの音の細かさ。元の音源に合わせ、メモリを減らす */
const RATE = 24000;
/** 読み込みを待ってでも言う長さ（秒）。これを過ぎたら、場面に合わないので言わない */
const LATE = 0.9;
/** 大切さ。話している間に、それより軽い声は割り込まない */
const RANK: Record<string, number> = { atk: 1, end: 2, hurt: 2 };

/** 声の種類。技・必殺技・奥義は、その名前がそのまま鍵になる */
export type Line = 'intro' | 'start' | 'atk' | 'end' | 'hurt' | 'win' | 'big' | 'down' | (string & {});

/** セリフと掛け声。話す人ごとの音源を、必要になってから読む */
export class Voice {
  on = true;
  private packs = new Map<string, Promise<Pack | null>>();
  private now = new Map<string, { s: AudioBufferSourceNode; g: GainNode; rank: number; end: number }>();
  private was = new Map<string, number>();
  private hero = '';

  has(who: string) {
    return who in VOICES;
  }
  /** 声を用意する。主人公は1人分だけを持つ */
  load(who: string, hero = false) {
    if (!this.on || !this.has(who)) return null;
    if (hero && who !== this.hero) {
      this.packs.delete(this.hero);
      this.hero = who;
    }
    let p = this.packs.get(who);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}voice/${who}.mp3`)
        .then((r) => {
          if (!r.ok) throw new Error(`voice: ${r.status}`);
          return r.arrayBuffer();
        })
        .then((b) => openPack(new OfflineAudioContext(1, 1, RATE), b))
        .catch(() => {
          // 通信が切れていたときは、次の機会に読み直す。声が無くても遊びは続く
          this.packs.delete(who);
          return null;
        });
      this.packs.set(who, p);
    }
    return p;
  }
  /** 言わせる。同じ人は、一度に1つだけ話す */
  async say(ctx: AudioContext, out: AudioNode, who: string, line: Line) {
    const L = VOICES[who]?.[line],
      rank = RANK[line] ?? 3,
      t0 = ctx.currentTime,
      wait = this.load(who, who === this.hero);
    if (!L || !wait) return;
    const pack = await wait;
    if (!pack || !this.on || ctx.state !== 'running' || ctx.currentTime - t0 > LATE) return;
    const t = ctx.currentTime,
      old = this.now.get(who);
    if (old && old.end > t) {
      if (old.rank > rank) return;
      old.g.gain.setTargetAtTime(0, t, 0.02);
      old.s.stop(t + 0.1);
    }
    let n = Math.floor(Math.random() * L.length);
    const key = `${who}.${line}`;
    if (L.length > 1 && n === this.was.get(key)) n = (n + 1) % L.length;
    this.was.set(key, n);
    const s = ctx.createBufferSource(),
      g = ctx.createGain();
    s.buffer = pack.buffer;
    s.connect(g).connect(out);
    s.start(t, pack.zero + L[n][0], L[n][1] + 0.03);
    this.now.set(who, { s, g, rank, end: t + L[n][1] });
  }
}
