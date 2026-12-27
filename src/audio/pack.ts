/** 目印の音より小さい値は、圧縮で出るにじみとみなす */
const MARK = 0.35;

/** 1つにまとめた音源。zero は、位置の表の 0 秒にあたる時刻 */
export interface Pack {
  buffer: AudioBuffer;
  zero: number;
}
/** 音源を展開し、先頭の目印を探す。MP3 の先頭の空白は端末によって違うため。目印が無ければ使わない */
export async function openPack(ctx: BaseAudioContext, bytes: ArrayBuffer): Promise<Pack | null> {
  const buffer = await ctx.decodeAudioData(bytes.slice(0)),
    d = buffer.getChannelData(0),
    end = Math.min(d.length, buffer.sampleRate * 0.4);
  let i = 0;
  while (i < end && Math.abs(d[i]) < MARK) i++;
  return i < end ? { buffer, zero: i / buffer.sampleRate } : null;
}
