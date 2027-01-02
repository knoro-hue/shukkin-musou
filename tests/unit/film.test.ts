import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from '../../src/ui/filmcore';

it('題名の映像の目次を、1コマずつ読み解ける', () => {
  const b = readFileSync('public/title/night.mp4'),
    buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer,
    c = parse(buf),
    d = new DataView(buf);
  expect(c.codec).toMatch(/^avc1\.64/);
  expect(c.samples[0]!.key).toBe(true);
  // どのコマも、長さの付いた切れ端が、ちょうど終わりまで続く
  for (const s of c.samples) {
    let p = s.at;
    while (p < s.at + s.size) p += 4 + d.getUint32(p);
    expect(p).toBe(s.at + s.size);
  }
  // 見せる時刻は、0 から同じ間隔で抜けなく並ぶ
  const t = c.samples.map((s) => s.ts).sort((a, b) => a - b);
  t.forEach((v, i) => expect(Math.abs(v - (i * c.long) / t.length)).toBeLessThan(40));
});
