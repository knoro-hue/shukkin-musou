import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sounding, tidy } from '../../src/audio/tidy';

describe('音の後始末', () => {
  it('鳴り終わったら、つないだ部品を全て外す', () => {
    const off: string[] = [],
      node = (k: string) => ({ disconnect: () => off.push(k), onended: null as null | (() => void) }),
      s = node('音源');
    tidy(s as unknown as AudioScheduledSourceNode, node('大きさ') as unknown as AudioNode);
    expect(sounding.n).toBe(1);
    s.onended!();
    expect(off).toEqual(['音源', '大きさ']);
    expect(sounding.n).toBe(0);
  });
  it('音源を作る所は、必ず後始末も付ける', () => {
    for (const f of readdirSync('src/audio')) {
      const t = readFileSync(`src/audio/${f}`, 'utf8'),
        made = t.match(/\.create(BufferSource|Oscillator)\(/g)?.length ?? 0;
      expect(t.match(/\btidy\(\w/g)?.length ?? 0, f).toBeGreaterThanOrEqual(made);
    }
  });
});
