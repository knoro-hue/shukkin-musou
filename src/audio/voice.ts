import FILES from 'virtual:voices';
import { lineOf, NAMED, REVERB, SLOTS, type Slot } from '../config/voice';

/** 展開するときの音の細かさ */
const RATE = 44100;
interface Playing {
  s: AudioBufferSourceNode;
  g: GainNode;
  rank: number;
  from: number;
  end: number;
}
/** at は、声が始まる位置。録音や MP3 の先頭の空白を飛ばす */
interface Clip {
  b: AudioBuffer;
  at: number;
}
type Clips = Map<string, Clip>;

/** その人の、その鍵に使える音源の名前。無ければ代わりの鍵、それも無ければ空 */
export function filesOf(who: string, key: string, all: Record<string, Record<string, string>> = FILES): string[] {
  const L = all[who];
  if (!L) return [];
  // <鍵>.mp3 と、番号の付いた <鍵>-1.mp3 <鍵>-2.mp3 …が、同じ鍵の別の言い方になる
  const own = (k: string) =>
      Object.keys(L).filter((f) => f === k || (f.startsWith(`${k}-`) && /^\d+$/.test(f.slice(k.length + 1)))),
    mine = own(key),
    or = lineOf(key).or;
  return mine.length ? mine : or ? own(or) : [];
}

/**
 * 書き出してある声を、先に読み込んで鳴らす。
 * 掛け声・セリフ・詠唱・決め台詞は別のスロット（config/voice.ts）で、大きさと響きを別々に決める。同じ人の声は、強いスロットが優先
 * 音源の一覧はビルドのときに public/voice を調べて作るので、置いていない声を取りに行くことはない
 */
export class VoiceController {
  private live = true;
  private packs = new Map<string, Promise<Clips>>();
  private ready = new Map<string, Clips>();
  private now = new Map<string, Playing>();
  private was = new Map<string, number>();
  private hero = '';
  private ctx: AudioContext | null = null;
  private slots!: Record<Slot, GainNode>;
  private hall!: ConvolverNode;

  /** 出口につなぐ。スロットごとの大きさと、響きの通り道を作る */
  attach(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    const bus = (v: number) => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(out);
      return g;
    };
    this.slots = Object.fromEntries(Object.entries(SLOTS).map(([k, d]) => [k, bus(d.gain)])) as Record<Slot, GainNode>;
    this.hall = ctx.createConvolver();
    this.hall.buffer = echo(ctx);
    this.hall.connect(bus(REVERB.wet));
  }
  get on() {
    return this.live;
  }
  set on(v: boolean) {
    this.live = v;
    if (!v) for (const k of this.now.keys()) this.cut(k);
  }
  /** その声を鳴らせるか */
  has(who: string | undefined, key: string) {
    return !!who && filesOf(who, NAMED.get(key) ?? key).length > 0;
  }
  /** 声を先に読み込む。主人公は1人分だけを持つ。読めない音源は飛ばす */
  load(who: string, hero = false): Promise<Clips> | null {
    const L = FILES[who];
    if (!this.live || !L) return null;
    if (hero && who !== this.hero) {
      this.packs.delete(this.hero);
      this.ready.delete(this.hero);
      this.hero = who;
    }
    let p = this.packs.get(who);
    if (p) return p;
    let lost = false;
    const one = async (file: string) => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}voice/${who}/${file}`);
        if (!r.ok) throw new Error(`voice: ${r.status}`);
        return trim(await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await r.arrayBuffer()));
      } catch {
        lost = true;
        return null;
      }
    };
    p = Promise.all(Object.entries(L).map(async ([key, file]) => [key, await one(file)] as const)).then((L) => {
      const m: Clips = new Map(L.filter((q): q is [string, Clip] => !!q[1]));
      // 途中で別の人に替わっていたら捨てる。通信が切れていた分は、次の機会に読み直す
      if (this.packs.get(who) === p) {
        this.ready.set(who, m);
        if (lost) this.packs.delete(who);
      }
      return m;
    });
    this.packs.set(who, p);
    return p;
  }
  /** 言わせる。name は鍵か、技の名前。鳴らす音源があれば true */
  say(who: string | undefined, name: string): boolean {
    const c = this.ctx,
      want = NAMED.get(name) ?? name,
      keys = who ? filesOf(who, want) : [];
    if (!who || !keys.length || !this.live || c?.state !== 'running') return false;
    const pick = (m: Clips) => keys.flatMap((k) => m.get(k) ?? []),
      m = this.ready.get(who);
    if (m) return this.play(who, want, pick(m));
    const t0 = c.currentTime;
    void this.load(who, who === this.hero)?.then((m) => {
      if (this.live && c.state === 'running' && c.currentTime - t0 < SLOTS[lineOf(want).slot].late)
        this.play(who, want, pick(m));
    });
    return true;
  }
  private play(who: string, key: string, list: Clip[]): boolean {
    if (!list.length) return false;
    const c = this.ctx!,
      d = lineOf(key),
      t = c.currentTime,
      id = `${who}.${d.slot}`,
      old = this.now.get(id),
      others = (Object.keys(SLOTS) as Slot[]).filter((k) => k !== d.slot);
    if (old && t < old.end && (d.rank < old.rank || (d.rank === old.rank && t - old.from < SLOTS[d.slot].hold)))
      return false;
    // 1人が同時に話すのは1つだけ。強いスロットが勝つ
    if (others.some((k) => SLOTS[k].over > SLOTS[d.slot].over && t < (this.now.get(`${who}.${k}`)?.end ?? 0)))
      return false;
    for (const k of [d.slot, ...others]) this.cut(`${who}.${k}`);
    // 続けて同じ声にしない
    let n = Math.floor(Math.random() * list.length);
    if (list.length > 1 && n === this.was.get(`${who}.${key}`)) n = (n + 1) % list.length;
    this.was.set(`${who}.${key}`, n);
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = list[n].b;
    s.connect(g).connect(this.slots[d.slot]);
    if (d.reverb) {
      const send = c.createGain();
      send.gain.value = d.reverb;
      g.connect(send).connect(this.hall);
      s.onended = () => send.disconnect();
    }
    s.start(t, list[n].at);
    this.now.set(id, { s, g, rank: d.rank, from: t, end: t + list[n].b.duration - list[n].at });
    return true;
  }
  /** 鳴っている声を、ぷつっと言わせずに止める */
  private cut(id: string) {
    const q = this.now.get(id),
      t = this.ctx?.currentTime ?? 0;
    if (!q) return;
    this.now.delete(id);
    if (t >= q.end) return;
    q.g.gain.setTargetAtTime(0, t, 0.02);
    q.s.stop(t + 0.1);
  }
}
/** 先頭の空白の長さを測る */
function trim(b: AudioBuffer): Clip {
  const d = b.getChannelData(0);
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < 0.02) i++;
  return { b, at: i < d.length ? Math.max(0, i / b.sampleRate - 0.004) : 0 };
}
/** 響きの元。だんだん消える雑音で、小さな広間の響きを作る */
function echo(c: AudioContext) {
  const n = Math.round(c.sampleRate * REVERB.sec),
    pre = Math.round(c.sampleRate * REVERB.pre),
    b = c.createBuffer(2, n + pre, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      // 後になるほど高い音から消える
      low += (Math.random() * 2 - 1 - low) * (0.7 - 0.55 * k);
      d[pre + i] = low * (1 - k) ** REVERB.decay;
    }
  }
  return b;
}
