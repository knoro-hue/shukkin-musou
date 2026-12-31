import { tidy } from './tidy';
import { journal } from '../core/journal';
import FILES, { type Pack } from 'virtual:voices';
import { castOf, CROWD, FEELS, lineOf, NAMED, REVERB, RING, SLOTS, SWAY, type Bus, type Slot } from '../config/voice';

/** 展開するときの音の細かさ */
const RATE = 24000;
interface Playing {
  s: AudioBufferSourceNode;
  g: GainNode;
  /** 響きへ送る量と、その基準。響きの無い声は null */ send: GainNode | null;
  wet: number;
  rank: number;
  from: number;
  end: number;
  /** 鳴らしている音源と、始まる位置、再生の速さ。口の動きに使う */
  b: AudioBuffer;
  at: number;
  rate: number;
}
/** at は、声が始まる位置。録音や MP3 の先頭の空白を飛ばす */
interface Clip {
  b: AudioBuffer;
  at: number;
}
type Clips = Map<string, Clip>;

/** その人の、その鍵に使える音源の名前。無ければ代わりの鍵、それも無ければ空 */
export function filesOf(who: string, key: string, all: Record<string, Record<string, Pack>> = FILES): string[] {
  const L = Object.values(all[who] ?? {}).flatMap((p) => Object.keys(p.clips));
  // <鍵>.mp3 と、番号の付いた <鍵>-1.mp3 <鍵>-2.mp3 …が、同じ鍵の別の言い方になる
  const own = (k: string) => L.filter((f) => f === k || (f.startsWith(`${k}-`) && /^\d+$/.test(f.slice(k.length + 1)))),
    mine = own(key),
    or = lineOf(key).or;
  return mine.length ? mine : or ? own(or) : [];
}

/**
 * 書き出してある声を、先に読み込んで鳴らす。遊んでいる最中に声を合成することはない。
 *   通り道：掛け声と一言は VOICE、詠唱と決め台詞は CUTIN_VOICE へ流す
 *   優先度：同じ人の声は、強いスロットが弱いスロットを止める。全員で鳴らすのは CROWD 個まで
 *   間合い：同じ種類の声は rest 秒あけ、同じ音源は続けて使わず、掛け声は max 秒で切り上げる
 * 音源は人物ごと（主人公は武器ごと）の束にして読む。置いていない声は取りに行かず、無音で進む
 */
export class VoiceController {
  private live = true;
  private packs = new Map<string, Promise<Clips>>();
  private ready = new Map<string, Clips>();
  private now = new Map<string, Playing>();
  /** 前に使った音源と、そのときの揺らぎ */ private was = new Map<string, { n: number; sway: number }>();
  private rest = new Map<string, number>();
  /** 止めるたびに増える。読み込みを待っていた声が、場面が変わってから鳴るのを防ぐ */ private scene = 0;
  private hero = '';
  private arm = '';
  private ctx: AudioContext | null = null;
  private slots!: Record<Slot, GainNode>;
  private hall!: ConvolverNode;

  /** 出口につなぐ。スロットごとの大きさと、響きの通り道を作る */
  attach(ctx: AudioContext, bus: Record<Bus, AudioNode>) {
    this.ctx = ctx;
    const gain = (v: number, out: AudioNode) => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(out);
      return g;
    };
    this.slots = Object.fromEntries(Object.entries(SLOTS).map(([k, d]) => [k, gain(d.gain, bus[d.bus])])) as Record<
      Slot,
      GainNode
    >;
    this.hall = ctx.createConvolver();
    this.hall.buffer = echo(ctx);
    this.hall.connect(gain(REVERB.wet, bus.CUTIN_VOICE));
  }
  get on() {
    return this.live;
  }
  set on(v: boolean) {
    this.live = v;
    if (!v) this.stopAll();
  }
  /** 鳴っている声も、鳴る予定の声も全て止める。再戦・離脱・場面の切り替えで呼ぶ */
  stopAll() {
    this.scene++;
    this.rest.clear();
    for (const k of [...this.now.keys()]) this.cut(k);
  }
  /** 主人公のほかの声を手放す。戦いを離れるときに呼ぶ */
  release() {
    this.stopAll();
    for (const id of [...this.packs.keys()]) if (id.split('/')[0] !== this.hero) this.drop(id);
  }
  private drop(id: string) {
    this.packs.delete(id);
    this.ready.delete(id);
  }
  /** 主人公の声を読み込む。1人と武器1つ分だけを持つ */
  equip(who: string, arm: string) {
    if (who !== this.hero || arm !== this.arm)
      for (const id of [...this.packs.keys()]) {
        const [w, a] = id.split('/');
        if (w === this.hero && (w !== who || (a && a !== arm))) this.drop(id);
      }
    this.hero = who;
    this.arm = arm;
    return this.load(who);
  }
  /** 声を先に読み込む。読めない音源は飛ばす */
  load(who: string): Promise<unknown> | null {
    const L = FILES[who];
    if (!this.live || !L) return null;
    return Promise.all(
      ['', who === this.hero ? this.arm : ''].map((a) => (L[a] ? this.fetch(`${who}/${a}`, L[a]) : null)),
    );
  }
  private fetch(id: string, pack: Pack): Promise<Clips> {
    const old = this.packs.get(id);
    if (old) return old;
    let lost = false;
    let p: Promise<Clips> | null = null;
    p = (async () => {
      const m: Clips = new Map();
      await null;
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}voice/${pack.file}`);
        if (!r.ok) throw new Error(`voice: ${r.status}`);
        const all = await r.arrayBuffer();
        // 1つずつほどく。数十本を同時にほどくと、その間、絵の処理が後回しになる
        await journal.span(`声 ${id}`, async () => {
          const c = new OfflineAudioContext(1, 1, RATE);
          for (const [key, [at, n]] of Object.entries(pack.clips))
            try {
              m.set(key, trim(await c.decodeAudioData(all.slice(at, at + n))));
            } catch {
              /* 壊れた音源は飛ばす */
            }
        });
      } catch {
        lost = true;
      }
      // 途中で別の人に替わっていたら捨てる。通信が切れていた分は、次の機会に読み直す
      if (this.packs.get(id) === p) {
        if (lost) this.packs.delete(id);
        else this.ready.set(id, m);
      }
      return m;
    })();
    this.packs.set(id, p);
    return p;
  }
  private clips(who: string, keys: string[]): Clip[] | null {
    const L = [...this.ready].filter(([id]) => id.split('/')[0] === who).map(([, m]) => m),
      out = keys.flatMap((k) => L.flatMap((m) => m.get(k) ?? []));
    return out.length ? out : null;
  }
  /** 言わせる。name は鍵か、奥義の名前。鳴り始めた声の長さ（秒）を返す。鳴らなければ 0 */
  say(who: string | undefined, name: string): number {
    const c = this.ctx,
      want = NAMED.get(name) ?? name,
      keys = who ? filesOf(who, want) : [];
    if (!who || !keys.length || !this.live || c?.state !== 'running') return 0;
    const L = this.clips(who, keys);
    if (L) return this.play(who, want, L);
    const t0 = c.currentTime,
      scene = this.scene;
    void this.load(who)?.then(() => {
      const L = this.clips(who, keys),
        on = this.live && c.state === 'running' && scene === this.scene;
      if (L && on && c.currentTime - t0 < SLOTS[lineOf(want).slot].late) this.play(who, want, L);
    });
    return 0;
  }
  private play(who: string, key: string, list: Clip[]): number {
    const c = this.ctx!,
      d = lineOf(key),
      t = c.currentTime,
      id = `${who}.${d.slot}`,
      kind = `${who}.${key.split('-')[0]}`,
      old = this.now.get(id),
      others = (Object.keys(SLOTS) as Slot[]).filter((k) => k !== d.slot);
    if (t < (this.rest.get(kind) ?? 0)) return 0;
    if (old && t < old.end && (d.rank < old.rank || (d.rank === old.rank && t - old.from < SLOTS[d.slot].hold)))
      return 0;
    // 1人が同時に話すのは1つだけ。強いスロットが勝つ
    if (others.some((k) => SLOTS[k].over > SLOTS[d.slot].over && t < (this.now.get(`${who}.${k}`)?.end ?? 0))) return 0;
    for (const k of [d.slot, ...others]) this.cut(`${who}.${k}`);
    // 全員で鳴らす数の上限。いちばん軽い声が譲る。自分がいちばん軽ければ、黙る
    const weight = (k: string, rank: number) => SLOTS[k.split('.')[1] as Slot].over * 10 + rank,
      busy = [...this.now].filter(([, q]) => t < q.end);
    if (busy.length >= CROWD) {
      const [k, q] = busy.reduce((a, b) => (weight(b[0], b[1].rank) < weight(a[0], a[1].rank) ? b : a));
      if (weight(k, q.rank) >= weight(id, d.rank)) return 0;
      this.cut(k);
    }
    // 続けて同じ声にしない。1つしか無い声が続くときは、速さを変えて同じに聞かせない
    const mark = `${who}.${key}`,
      was = this.was.get(mark);
    let n = Math.floor(Math.random() * list.length);
    if (list.length > 1 && n === was?.n) n = (n + 1) % list.length;
    const sway = swayOf(was?.n === n ? was.sway : null, Math.random());
    this.was.set(mark, { n, sway });
    const cast = castOf(who, d.slot),
      feel = FEELS[d.slot],
      k = 2 ** ((cast.pitchSemitones + feel.cents / 100) / 12) * (1 + sway),
      [r0, r1] = feel.rate.map((r) => r * k),
      s = c.createBufferSource(),
      g = c.createGain(),
      loud = 10 ** (cast.gainDb / 20),
      full = (list[n].b.duration - list[n].at) / ((r0 + r1) / 2),
      sec = d.max ? Math.min(full, d.max) : full;
    s.buffer = list[n].b;
    // detune は iOS で効かないので、高さも再生の速さで変える
    s.playbackRate.setValueAtTime(r0, t);
    s.playbackRate.linearRampToValueAtTime(r1, t + full);
    s.connect(g).connect(this.slots[d.slot]);
    const [rise, fall] = feel.fade;
    if (rise) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud, t + rise);
    } else g.gain.setValueAtTime(loud, t);
    let send: GainNode | null = null;
    if (d.reverb) {
      const w = (send = c.createGain());
      w.gain.setValueAtTime(d.reverb, t);
      // 決め台詞は、言い終わりだけ響きを増やして余韻を残す
      if (d.slot === 'cutin') {
        w.gain.setValueAtTime(d.reverb, t + sec * (1 - RING.tail));
        w.gain.linearRampToValueAtTime(d.reverb * RING.throw, t + sec);
      }
      g.connect(w).connect(this.hall);
    }
    tidy(s, g, ...(send ? [send] : []));
    s.start(t, list[n].at);
    g.gain.setTargetAtTime(0, t + sec - fall, fall / 3);
    if (sec < full) s.stop(t + sec + 0.05);
    this.now.set(id, {
      s,
      g,
      send,
      wet: d.reverb,
      rank: d.rank,
      from: t,
      end: t + sec,
      b: list[n].b,
      at: list[n].at,
      rate: (r0 + r1) / 2,
    });
    this.rest.set(kind, t + d.rest);
    return sec;
  }
  /** いま話している声の、口の開き（0〜1）と、どこまで話したか（0〜1）。話していなければ null */
  mouth(who: string): { open: number; k: number } | null {
    const t = this.ctx?.currentTime ?? 0;
    for (const [id, q] of this.now) {
      if (!id.startsWith(`${who}.`) || t < q.from || t > q.end) continue;
      const L = q.b.getChannelData(0),
        r = q.b.sampleRate,
        i0 = Math.floor((q.at + (t - q.from) * q.rate) * r),
        n = Math.floor(r * 0.03);
      let sum = 0;
      for (let i = 0; i < n; i += 4) sum += (L[i0 + i] ?? 0) ** 2;
      return { open: Math.min(1, Math.sqrt((sum * 4) / n) * 3.6), k: (t - q.from) / (q.end - q.from) };
    }
    return null;
  }
  /** 技が当たる瞬間。鳴っている決め台詞の響きを、一瞬だけふくらませる */
  accent() {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    for (const [id, q] of this.now) {
      if (!q.send || t >= q.end || !id.endsWith('.cutin')) continue;
      q.send.gain.cancelScheduledValues(t);
      q.send.gain.setTargetAtTime(q.wet * RING.land, t, 0.015);
      q.send.gain.setTargetAtTime(q.wet * RING.throw, t + RING.back, 0.08);
    }
  }
  /** 鳴っている声を、ぷつっと言わせずに止める */
  private cut(id: string) {
    const q = this.now.get(id),
      t = this.ctx?.currentTime ?? 0;
    if (!q) return;
    this.now.delete(id);
    if (t >= q.end) return;
    q.g.gain.cancelScheduledValues(t);
    q.g.gain.setTargetAtTime(0, t, 0.02);
    q.s.stop(t + 0.1);
  }
}
/** 再生の速さの揺らぎ。was は、同じ音源を続けて使うときの前回の値。x は 0〜1 の乱数 */
export function swayOf(was: number | null, x: number): number {
  if (was === null) return (x * 2 - 1) * SWAY.soft;
  // 前回の値のまわりを除いた、残りの範囲から選ぶ
  const lo = Math.max(0, was - SWAY.must + SWAY.again),
    hi = Math.max(0, SWAY.again - was - SWAY.must),
    v = x * (lo + hi);
  return v < lo ? -SWAY.again + v : was + SWAY.must + (v - lo);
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
