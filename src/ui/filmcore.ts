/**
 * 題名の映像を、1コマずつ自分で読み解いて絵に描く。
 * 動画の再生はスマホの側に断られることがある（自動再生の制限）ので、video には頼らない
 */
export interface Sample {
  at: number;
  size: number;
  /** 見せる時刻（マイクロ秒） */ ts: number;
  key: boolean;
}
export interface Clip {
  codec: string;
  description?: Uint8Array;
  samples: Sample[];
  /** 1周の長さ（マイクロ秒） */ long: number;
}
/** mp4 の目次を読む。tools/title/join.py が書き出す、映像が1本だけの形を相手にする */
export function parse(buf: ArrayBuffer): Clip {
  const d = new DataView(buf),
    u32 = (p: number) => d.getUint32(p),
    name = (p: number) => String.fromCharCode(...new Uint8Array(buf, p, 4)),
    /** a から b までの箱の中から、名前の合う箱の中身の範囲を返す */
    find = (a: number, b: number, want: string): [number, number] | null => {
      for (let p = a; p + 8 <= b;) {
        const n = u32(p) || b - p;
        if (name(p + 4) === want) return [p + 8, p + n];
        p += Math.max(8, n);
      }
      return null;
    },
    need = (a: [number, number], ...path: string[]) =>
      path.reduce<[number, number]>((r, w) => {
        const q = find(r[0], r[1], w);
        if (!q) throw new Error(`映像に ${w} がありません`);
        return q;
      }, a),
    trak = need([0, buf.byteLength], 'moov', 'trak'),
    rate = u32(need(trak, 'mdia', 'mdhd')[0] + 12),
    stbl = need(trak, 'mdia', 'minf', 'stbl'),
    /** 回数と値の並びを、1コマずつに広げる */
    runs = (w: string) => {
      const b = find(stbl[0], stbl[1], w),
        out: number[] = [];
      if (b)
        for (let i = 0, n = u32(b[0] + 4); i < n; i++)
          for (let k = u32(b[0] + 8 + i * 8); k > 0; k--) out.push(d.getInt32(b[0] + 12 + i * 8));
      return out;
    },
    entry = need(stbl, 'stsd')[0] + 8,
    kind = name(entry + 4),
    avcC = find(entry + 86, entry + u32(entry), 'avcC'),
    description = avcC ? new Uint8Array(buf.slice(avcC[0], avcC[1])) : undefined,
    hex = (n: number) => n.toString(16).padStart(2, '0'),
    codec = description
      ? `avc1.${hex(description[1]!)}${hex(description[2]!)}${hex(description[3]!)}`
      : kind === 'vp09'
        ? 'vp09.00.40.08'
        : kind,
    [sz] = need(stbl, 'stsz'),
    count = u32(sz + 8),
    [ss] = find(stbl[0], stbl[1], 'stss') ?? [0],
    keys = new Set(ss ? Array.from({ length: u32(ss + 4) }, (_, i) => u32(ss + 8 + i * 4) - 1) : [0]),
    [co] = need(stbl, 'stco'),
    [sc] = need(stbl, 'stsc'),
    durs = runs('stts'),
    shift = runs('ctts'),
    samples: Sample[] = [];
  let i = 0,
    t = 0;
  for (let c = 0, chunks = u32(co + 4), e = 0, ends = u32(sc + 4); c < chunks; c++) {
    while (e + 1 < ends && u32(sc + 8 + (e + 1) * 12) <= c + 1) e++;
    let at = u32(co + 8 + c * 4);
    for (let k = u32(sc + 12 + e * 12); k > 0 && i < count; k--, i++) {
      const size = u32(sz + 4) || u32(sz + 12 + i * 4);
      samples.push({ at, size, ts: t + (shift[i] ?? 0), key: keys.has(i) });
      at += size;
      t += durs[i] ?? durs[durs.length - 1]!;
    }
  }
  const first = Math.min(...samples.map((s) => s.ts)),
    us = (v: number) => Math.round((v * 1e6) / rate);
  for (const s of samples) s.ts = us(s.ts - first);
  return { codec, samples, long: us(t), ...(description && { description }) };
}
type Canvas = HTMLCanvasElement | OffscreenCanvas;
export interface Tell {
  /** 何コマ描いたか */ drew(n: number): void;
  /** 1周した */ lap(): void;
  fail(e: unknown): void;
}
/** canvas に繰り返し描き続ける。返すのは、流す・止めるの切り替え */
export function playOn(canvas: Canvas, buf: ArrayBuffer, tell: Tell) {
  const clip = parse(buf),
    g = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    ready: VideoFrame[] = [],
    next = (f: () => void) =>
      typeof requestAnimationFrame === 'function' ? void requestAnimationFrame(f) : void setTimeout(f, 15);
  let i = 0,
    fed = 0,
    lap = 0,
    drawn = 0,
    start = -1,
    on = true,
    dead = false;
  const die = (e: unknown) => {
      if (dead) return;
      dead = true;
      for (const f of ready) f.close();
      tell.fail(e);
    },
    dec = new VideoDecoder({
      output: (f) => {
        if (dead) f.close();
        else ready.push(f);
      },
      error: die,
    });
  dec.configure({
    codec: clip.codec,
    codedWidth: canvas.width,
    codedHeight: canvas.height,
    ...(clip.description && { description: clip.description }),
  });
  const tick = () => {
    if (dead) return;
    next(tick);
    if (!on) return;
    try {
      while (dec.decodeQueueSize + ready.length < 8) {
        const s = clip.samples[i]!;
        dec.decode(
          new EncodedVideoChunk({
            type: s.key ? 'key' : 'delta',
            timestamp: s.ts + fed * clip.long,
            data: new Uint8Array(buf, s.at, s.size),
          }),
        );
        if (++i === clip.samples.length) {
          i = 0;
          fed++;
        }
      }
      if (!ready.length) return;
      const now = performance.now() * 1000;
      // 始まりと、長く止まっていたあとは、いまのコマから時計を合わせ直す
      if (start < 0 || now - start - ready[0]!.timestamp > 4e5) start = now - ready[0]!.timestamp;
      let show: VideoFrame | undefined;
      while (ready.length && ready[0]!.timestamp <= now - start) {
        show?.close();
        show = ready.shift();
      }
      if (!show) return;
      g.drawImage(show, 0, 0, canvas.width, canvas.height);
      const n = Math.floor(show.timestamp / clip.long);
      show.close();
      tell.drew(++drawn);
      if (n > lap) {
        lap = n;
        tell.lap();
      }
    } catch (e) {
      die(e);
    }
  };
  tick();
  return {
    run(v: boolean) {
      on = v;
    },
    stop() {
      die('止めた');
    },
  };
}
